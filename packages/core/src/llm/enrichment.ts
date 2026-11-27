import { z } from "zod";
import {
  ModuleRoleSchema,
  type AtlasBundle,
  type LLMConfig,
  type TourStep,
} from "../schema.js";
import { createLLMProvider } from "./providers.js";
import type { LLMMessage } from "./types.js";

const AIEnrichmentPayloadSchema = z.object({
  overview: z.object({
    summary: z.string().min(1),
    architectureStyle: z.string().optional(),
    keyInsights: z.array(z.string()).default([]),
  }),
  modules: z
    .array(
      z.object({
        id: z.string(),
        displayName: z.string().optional(),
        description: z.string().min(1),
        layer: z.string().optional(),
        role: ModuleRoleSchema.optional(),
      }),
    )
    .default([]),
  tour: z
    .array(
      z.object({
        title: z.string().min(1),
        summary: z.string().min(1),
        explanation: z.string().min(1),
        moduleIds: z.array(z.string()).default([]),
        focusFile: z.string().optional(),
        lineStart: z.number().int().positive().optional(),
        lineEnd: z.number().int().positive().optional(),
        keyTakeaways: z.array(z.string()).default([]),
      }),
    )
    .min(1),
});

function buildCompactContextDigest(bundle: AtlasBundle, readmeContent?: string): string {
  const modEdges = bundle.edges.filter((e) => e.level === "module");
  const moduleSummary = bundle.modules.map((m) => ({
    id: m.id,
    role: m.role,
    files: m.fileCount,
    loc: m.loc,
    inDegree: m.inDegree,
    outDegree: m.outDegree,
    centrality: m.centrality,
    isEntryPoint: m.isEntryPoint,
    inCycle: m.inCycle,
    keyFiles: m.keyFiles.slice(0, 3),
  }));

  const edgeSummary = modEdges.slice(0, 60).map((e) => ({
    from: e.source,
    to: e.target,
    weight: e.weight,
    cycle: e.isCycle,
  }));

  const keyFilePaths = Array.from(
    new Set(
      [...bundle.files]
        .sort(
          (a, b) =>
            Number(b.isEntryPoint) - Number(a.isEntryPoint) ||
            b.centrality - a.centrality ||
            b.loc - a.loc,
        )
        .slice(0, 10)
        .map((f) => f.path),
    ),
  );

  const fileById = new Map(bundle.files.map((f) => [f.id, f]));
  const fileSnippets = keyFilePaths.map((p) => {
    const f = fileById.get(p)!;
    const shortExcerpt = f.excerpt.split(/\r?\n/).slice(0, 35).join("\n").slice(0, 1200);
    return {
      path: f.path,
      moduleId: f.moduleId,
      lineCount: f.lineCount,
      symbols: f.symbols.slice(0, 10).map((s) => `${s.kind} ${s.name}@L${s.line}`),
      snippet: shortExcerpt,
    };
  });

  return JSON.stringify(
    {
      repo: bundle.repo,
      readmeExcerpt: readmeContent?.slice(0, 1800),
      modules: moduleSummary,
      moduleDependencies: edgeSummary,
      cycles: bundle.cycles,
      keyFiles: fileSnippets,
    },
    null,
    2,
  );
}

export async function enrichBundleWithLLM(params: {
  bundle: AtlasBundle;
  readmeContent?: string;
  llmConfig: LLMConfig;
  lang: "en" | "zh";
  fetchImpl?: typeof fetch;
}): Promise<AtlasBundle> {
  const { bundle, readmeContent, llmConfig, lang, fetchImpl } = params;
  const provider = createLLMProvider(llmConfig, fetchImpl);
  const digest = buildCompactContextDigest(bundle, readmeContent);

  const languageDirective =
    lang === "zh"
      ? "Respond strictly in concise, natural Simplified Chinese (keep code identifiers, module IDs, and file paths verbatim)."
      : "Respond strictly in crisp, developer-friendly English.";

  const systemPrompt = `You are a Principal Software Architect creating a zero-hallucination interactive architecture guide and 15-minute progressive codebase walkthrough.
CRITICAL GROUND-TRUTH RULES:
1. You MUST ONLY reference module "id" values and "focusFile" paths that appear verbatim in the provided JSON digest.
2. NEVER invent files, modules, or dependencies not present in the static analysis graph.
3. Return ONLY a valid JSON object matching this exact schema:
{
  "overview": {
    "summary": "2-3 sentence executive architectural summary",
    "architectureStyle": "short architecture style label",
    "keyInsights": ["insight 1", "insight 2", "insight 3"]
  },
  "modules": [
    { "id": "<exact module id>", "displayName": "Readable Module Name", "description": "1-2 sentence responsibility", "layer": "Entry|Application|Core|Infrastructure|UI|Shared", "role": "entrypoint|core|feature|infrastructure|ui|cli|shared|test|config" }
  ],
  "tour": [
    {
      "title": "Step title",
      "summary": "1 sentence step preview",
      "explanation": "2-4 sentence deep walkthrough explaining how this piece fits in the call flow",
      "moduleIds": ["<exact module id>"],
      "focusFile": "<exact file path from digest>",
      "lineStart": 1,
      "lineEnd": 40,
      "keyTakeaways": ["takeaway 1", "takeaway 2"]
    }
  ]
}
Create 5 to 7 progressive tour steps ordered from Entry Point -> Core Execution Pipeline -> Supporting/Data Layers.
${languageDirective}`;

  const messages: LLMMessage[] = [
    { role: "system", content: systemPrompt },
    { role: "user", content: `Analyze this statically verified repository graph and generate the enrichment JSON:\n\n${digest}` },
  ];

  let lastError: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await provider.completeJson(
        attempt === 0
          ? messages
          : [
              ...messages,
              {
                role: "user",
                content:
                  "Your previous output failed JSON schema validation. Return ONLY a strict JSON object with overview, modules, and tour arrays.",
              },
            ],
      );

      const parsed = AIEnrichmentPayloadSchema.parse(response.parsed);

      // Ground-truth validation & merging
      const validModuleIds = new Set(bundle.modules.map((m) => m.id));
      const fileByPath = new Map(bundle.files.map((f) => [f.path, f]));
      const modEdges = bundle.edges.filter((e) => e.level === "module");

      const annotationById = new Map(
        parsed.modules
          .filter((m) => validModuleIds.has(m.id))
          .map((m) => [m.id, m]),
      );

      const enrichedModules = bundle.modules.map((mod) => {
        const ann = annotationById.get(mod.id);
        if (!ann) return mod;
        return {
          ...mod,
          displayName: ann.displayName?.trim() || mod.displayName,
          description: ann.description.trim(),
          layer: ann.layer?.trim() || mod.layer,
          role: ann.role ?? mod.role,
        };
      });

      const validatedTour: TourStep[] = [];
      let prunedRefs = 0;
      for (const rawStep of parsed.tour) {
        const validStepMods = rawStep.moduleIds.filter((id) => {
          const ok = validModuleIds.has(id);
          if (!ok) prunedRefs++;
          return ok;
        });

        let focusFile: string | undefined;
        let lineRange: { start: number; end: number } | undefined;
        if (rawStep.focusFile) {
          const fileObj = fileByPath.get(rawStep.focusFile);
          if (fileObj) {
            focusFile = fileObj.path;
            if (!validStepMods.includes(fileObj.moduleId)) {
              validStepMods.push(fileObj.moduleId);
            }
            const maxLine = Math.max(1, fileObj.lineCount);
            const start = Math.min(maxLine, Math.max(1, rawStep.lineStart ?? 1));
            const end = Math.min(maxLine, Math.max(start, rawStep.lineEnd ?? start + 35));
            lineRange = { start, end };
          } else {
            prunedRefs++;
          }
        }

        if (validStepMods.length === 0) continue;

        const modSet = new Set(validStepMods);
        const highlightedEdgeIds = modEdges
          .filter((e) => modSet.has(e.source) || modSet.has(e.target))
          .slice(0, 8)
          .map((e) => e.id);

        validatedTour.push({
          id: `step-${validatedTour.length + 1}`,
          order: validatedTour.length + 1,
          title: rawStep.title.trim(),
          summary: rawStep.summary.trim(),
          explanation: rawStep.explanation.trim(),
          moduleIds: validStepMods,
          focusFile,
          lineRange,
          highlightedEdgeIds,
          keyTakeaways: rawStep.keyTakeaways.slice(0, 4),
        });
      }

      const warnings = [...bundle.diagnostics.warnings];
      if (prunedRefs > 0) {
        warnings.push(
          `Ground-truth validator pruned ${prunedRefs} unverified module/file reference(s) from LLM output.`,
        );
      }

      return {
        ...bundle,
        mode: "ai",
        modules: enrichedModules,
        tour: validatedTour.length > 0 ? validatedTour : bundle.tour,
        overview: {
          ...bundle.overview,
          summary: parsed.overview.summary.trim(),
          architectureStyle: parsed.overview.architectureStyle?.trim() || bundle.overview.architectureStyle,
          keyInsights:
            parsed.overview.keyInsights.length > 0
              ? parsed.overview.keyInsights
              : bundle.overview.keyInsights,
        },
        diagnostics: {
          ...bundle.diagnostics,
          warnings,
          llmUsage: {
            provider: response.provider,
            model: response.model,
            inputTokens: response.inputTokens,
            outputTokens: response.outputTokens,
            durationMs: response.durationMs,
          },
        },
      };
    } catch (err) {
      lastError = err;
    }
  }

  const reason = lastError instanceof Error ? lastError.message : String(lastError);
  return {
    ...bundle,
    mode: "static",
    diagnostics: {
      ...bundle.diagnostics,
      warnings: [
        ...bundle.diagnostics.warnings,
        `AI enrichment fell back to deterministic static tour (${llmConfig.provider}): ${reason}`,
      ],
    },
  };
}
