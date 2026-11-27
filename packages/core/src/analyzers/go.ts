import path from "node:path";
import type { ScannedFile } from "../ingest/ingest.js";
import type { ExportedSymbol } from "../schema.js";
import type {
  FileAnalysisResult,
  LanguageAnalyzer,
  ParsedImport,
  RepoAnalysisContext,
} from "./types.js";

function stripGoComments(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " "))
    .replace(/\/\/[^\n]*/g, "");
}

function findRepresentativeGoFile(pkgDir: string, fileSet: Set<string>): string | undefined {
  const normalized = pkgDir.replace(/^\/+|\/+$/g, "");
  const prefix = normalized ? `${normalized}/` : "";
  const candidates: string[] = [];
  for (const f of fileSet) {
    if (!f.endsWith(".go") || f.endsWith("_test.go")) continue;
    if (prefix) {
      if (f.startsWith(prefix) && !f.slice(prefix.length).includes("/")) {
        candidates.push(f);
      }
    } else if (!f.includes("/")) {
      candidates.push(f);
    }
  }
  candidates.sort((a, b) => {
    const aBase = path.posix.basename(a);
    const bBase = path.posix.basename(b);
    if (aBase === "main.go") return -1;
    if (bBase === "main.go") return 1;
    const dirName = path.posix.basename(normalized);
    if (aBase === `${dirName}.go`) return -1;
    if (bBase === `${dirName}.go`) return 1;
    return a.localeCompare(b);
  });
  return candidates[0];
}

export class GoAnalyzer implements LanguageAnalyzer {
  readonly id = "go";
  readonly languages = ["go"] as const;

  analyze(file: ScannedFile, ctx: RepoAnalysisContext): FileAnalysisResult {
    const cleaned = stripGoComments(file.content);
    const imports: ParsedImport[] = [];
    const seen = new Set<string>();
    const symbols: ExportedSymbol[] = [];

    const addSpecifier = (spec: string) => {
      if (seen.has(spec)) return;
      seen.add(spec);

      let resolvedPath: string | undefined;
      for (const mod of ctx.goModules) {
        if (spec === mod.modulePath || spec.startsWith(`${mod.modulePath}/`)) {
          const sub = spec === mod.modulePath ? "" : spec.slice(mod.modulePath.length + 1);
          const targetDir = mod.dir ? (sub ? `${mod.dir}/${sub}` : mod.dir) : sub;
          resolvedPath = findRepresentativeGoFile(targetDir, ctx.fileSet);
          if (resolvedPath) break;
        }
      }

      imports.push({
        specifier: spec,
        resolvedPath,
        isExternal: !resolvedPath,
      });
    };

    // Grouped import blocks: import ( ... )
    const blockRegex = /import\s*\(([\s\S]*?)\)/g;
    let blockMatch: RegExpExecArray | null;
    while ((blockMatch = blockRegex.exec(cleaned)) !== null) {
      const body = blockMatch[1] ?? "";
      const pathRegex = /"([^"]+)"/g;
      let pathMatch: RegExpExecArray | null;
      while ((pathMatch = pathRegex.exec(body)) !== null) {
        if (pathMatch[1]) addSpecifier(pathMatch[1]);
      }
    }

    // Single-line imports: import [alias] "pkg"
    const singleRegex = /^\s*import\s+(?:[A-Za-z0-9_.]+\s+)?"([^"]+)"/gm;
    let singleMatch: RegExpExecArray | null;
    while ((singleMatch = singleRegex.exec(cleaned)) !== null) {
      if (singleMatch[1]) addSpecifier(singleMatch[1]);
    }

    // Exported symbols (capitalized Go identifiers)
    const lines = cleaned.split("\n");
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i] ?? "";
      const lineNo = i + 1;

      const funcMatch = line.match(/^func\s+(?:\([^)]*\)\s+)?([A-Z][A-Za-z0-9_]*)\s*[([[]/);
      if (funcMatch?.[1]) {
        symbols.push({ name: funcMatch[1], kind: "function", line: lineNo });
        continue;
      }

      const typeMatch = line.match(/^type\s+([A-Z][A-Za-z0-9_]*)\s+(struct|interface|\S+)/);
      if (typeMatch?.[1]) {
        const kind =
          typeMatch[2] === "struct"
            ? "struct"
            : typeMatch[2] === "interface"
              ? "interface"
              : "type";
        symbols.push({ name: typeMatch[1], kind, line: lineNo });
      }
    }

    return {
      filePath: file.path,
      language: file.language,
      imports,
      symbols: symbols.slice(0, 40),
    };
  }
}
