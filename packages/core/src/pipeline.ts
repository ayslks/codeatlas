import {
  buildRepoAnalysisContext,
  createDefaultAnalyzerRegistry,
} from "./analyzers/registry.js";
import { buildArchitectureGraph } from "./graph/graphEngine.js";
import { prepareRepository, scanRepositoryFiles } from "./ingest/ingest.js";
import { enrichBundleWithLLM } from "./llm/enrichment.js";
import { resolveLLMConfigFromEnv } from "./llm/providers.js";
import {
  AtlasBundleSchema,
  type AnalyzeRepoOptions,
  type AtlasBundle,
} from "./schema.js";
import { buildHeuristicTour } from "./tour/heuristicTour.js";

export async function analyzeRepository(
  options: AnalyzeRepoOptions,
): Promise<AtlasBundle> {
  const startedAt = Date.now();
  const lang = options.lang ?? "en";
  const emit = options.onProgress ?? (() => {});

  emit({ stage: "ingest", message: `Preparing repository: ${options.target}`, progress: 8 });
  const prepared = await prepareRepository(options.target, { branch: options.branch });

  try {
    emit({ stage: "scan", message: `Scanning source files in ${prepared.repoName}...`, progress: 22 });
    const scanned = await scanRepositoryFiles(prepared.rootDir, {
      maxFiles: options.maxFiles,
      maxFileSizeBytes: options.maxFileSizeBytes,
      includeTests: options.includeTests,
    });

    if (scanned.files.length === 0) {
      throw new Error(`No scannable files found in "${options.target}".`);
    }

    emit({
      stage: "analyze",
      message: `Parsing imports and symbols across ${scanned.files.length} files...`,
      progress: 42,
    });
    const ctx = buildRepoAnalysisContext(prepared.rootDir, scanned.files);
    const registry = createDefaultAnalyzerRegistry();
    const analysisResults = registry.analyzeAll(scanned.files, ctx);

    emit({
      stage: "graph",
      message: "Computing module topology, centrality hubs, and cycle diagnostics...",
      progress: 60,
    });
    const graph = buildArchitectureGraph(scanned.files, analysisResults, {
      maxExcerptLines: options.maxExcerptLines,
    });

    emit({
      stage: "tour",
      message: "Constructing progressive source code walkthrough...",
      progress: 72,
    });
    const heuristic = buildHeuristicTour({
      repoName: prepared.repoName,
      modules: graph.modules,
      files: graph.files,
      edges: graph.edges,
      cycles: graph.cycles,
      languages: graph.languages,
      lang,
    });

    let bundle: AtlasBundle = {
      schemaVersion: "1.0.0",
      generatedAt: new Date().toISOString(),
      mode: "static",
      language: lang,
      repo: {
        name: prepared.repoName,
        source: prepared.source,
        commitHash: prepared.commitHash,
        defaultBranch: prepared.defaultBranch,
        languages: graph.languages,
        totalFiles: graph.files.length,
        totalLoc: graph.files.reduce((sum, f) => sum + f.loc, 0),
      },
      modules: graph.modules,
      files: graph.files,
      edges: graph.edges,
      cycles: graph.cycles,
      tour: heuristic.tour,
      overview: heuristic.overview,
      diagnostics: {
        warnings: scanned.warnings,
        durationMs: Date.now() - startedAt,
      },
    };

    const resolvedLLM = options.noAi ? undefined : resolveLLMConfigFromEnv(options.llm);
    if (resolvedLLM) {
      emit({
        stage: "llm",
        message: `Enriching architecture & tour via ${resolvedLLM.provider}${resolvedLLM.model ? ` (${resolvedLLM.model})` : ""}...`,
        progress: 84,
      });
      bundle = await enrichBundleWithLLM({
        bundle,
        readmeContent: scanned.readmeContent,
        llmConfig: resolvedLLM,
        lang,
        fetchImpl: options.fetchImpl,
      });
    }

    bundle.diagnostics.durationMs = Date.now() - startedAt;
    const validated = AtlasBundleSchema.parse(bundle);
    emit({ stage: "done", message: "CodeAtlas analysis complete!", progress: 100 });
    return validated;
  } finally {
    await prepared.cleanup();
  }
}
