import path from "node:path";
import type { ScannedFile } from "../ingest/ingest.js";
import type { LanguageId } from "../schema.js";
import { FallbackAnalyzer } from "./fallback.js";
import { GoAnalyzer } from "./go.js";
import { PythonAnalyzer } from "./python.js";
import { RustAnalyzer } from "./rust.js";
import type {
  FileAnalysisResult,
  LanguageAnalyzer,
  RepoAnalysisContext,
} from "./types.js";
import { TypeScriptAnalyzer } from "./typescript.js";

export class AnalyzerRegistry {
  private readonly byLanguage = new Map<LanguageId, LanguageAnalyzer>();
  private readonly fallback: LanguageAnalyzer;

  constructor(fallback: LanguageAnalyzer = new FallbackAnalyzer()) {
    this.fallback = fallback;
  }

  register(analyzer: LanguageAnalyzer): this {
    for (const lang of analyzer.languages) {
      this.byLanguage.set(lang, analyzer);
    }
    return this;
  }

  get(language: LanguageId): LanguageAnalyzer {
    return this.byLanguage.get(language) ?? this.fallback;
  }

  analyzeAll(files: ScannedFile[], ctx: RepoAnalysisContext): FileAnalysisResult[] {
    return files.map((file) => this.get(file.language).analyze(file, ctx));
  }
}

export function createDefaultAnalyzerRegistry(): AnalyzerRegistry {
  return new AnalyzerRegistry()
    .register(new TypeScriptAnalyzer())
    .register(new PythonAnalyzer())
    .register(new GoAnalyzer())
    .register(new RustAnalyzer());
}

function stripJsonComments(raw: string): string {
  return raw
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "")
    .replace(/,\s*([}\]])/g, "$1");
}

export function buildRepoAnalysisContext(
  rootDir: string,
  files: ScannedFile[],
): RepoAnalysisContext {
  const fileSet = new Set<string>();
  const filesByPath = new Map<string, ScannedFile>();
  const workspacePackages = new Map<string, string>();
  const tsPathAliases: Array<{ prefix: string; targetDir: string; tsconfigDir: string }> = [];
  const goModules: Array<{ dir: string; modulePath: string }> = [];
  const rustCrates = new Map<string, string>();

  for (const f of files) {
    fileSet.add(f.path);
    filesByPath.set(f.path, f);
  }

  for (const f of files) {
    const base = path.posix.basename(f.path);
    const dir = path.posix.dirname(f.path);
    const normDir = dir === "." ? "" : dir;

    if (base === "package.json") {
      try {
        const pkg = JSON.parse(f.content) as { name?: string; main?: string; module?: string };
        if (pkg.name) {
          const candidates = [
            normDir ? `${normDir}/src/index.ts` : "src/index.ts",
            normDir ? `${normDir}/src/index.tsx` : "src/index.tsx",
            normDir ? `${normDir}/src/index.js` : "src/index.js",
            normDir ? `${normDir}/index.ts` : "index.ts",
            normDir ? `${normDir}/index.js` : "index.js",
          ];
          const entry = candidates.find((c) => fileSet.has(c));
          if (entry) {
            workspacePackages.set(pkg.name, entry);
          }
        }
      } catch {
        // ignore invalid json
      }
    } else if (base === "tsconfig.json" || base === "jsconfig.json") {
      try {
        const parsed = JSON.parse(stripJsonComments(f.content)) as {
          compilerOptions?: { baseUrl?: string; paths?: Record<string, string[]> };
        };
        const baseUrl = parsed.compilerOptions?.baseUrl ?? ".";
        const pathsMap = parsed.compilerOptions?.paths ?? {};
        for (const [pattern, targets] of Object.entries(pathsMap)) {
          const firstTarget = targets[0];
          if (!firstTarget) continue;
          const prefix = pattern.endsWith("*") ? pattern.slice(0, -1) : pattern;
          const targetDir = firstTarget.endsWith("*")
            ? path.posix.join(baseUrl, firstTarget.slice(0, -1))
            : path.posix.join(baseUrl, firstTarget);
          tsPathAliases.push({ prefix, targetDir, tsconfigDir: normDir });
        }
      } catch {
        // ignore invalid tsconfig
      }
    } else if (base === "go.mod") {
      const m = f.content.match(/^\s*module\s+([^\s]+)/m);
      if (m?.[1]) {
        goModules.push({ dir: normDir, modulePath: m[1] });
      }
    } else if (base === "Cargo.toml") {
      const nameMatch = f.content.match(/\[package\][\s\S]*?^\s*name\s*=\s*"([^"]+)"/m);
      if (nameMatch?.[1]) {
        const srcDir = normDir ? `${normDir}/src` : "src";
        rustCrates.set(nameMatch[1], srcDir);
        rustCrates.set(nameMatch[1].replace(/-/g, "_"), srcDir);
      }
    }
  }

  return {
    rootDir,
    fileSet,
    filesByPath,
    workspacePackages,
    tsPathAliases,
    goModules,
    rustCrates,
  };
}
