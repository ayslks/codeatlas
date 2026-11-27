import path from "node:path";
import type { ScannedFile } from "../ingest/ingest.js";
import type { ExportedSymbol } from "../schema.js";
import type {
  FileAnalysisResult,
  LanguageAnalyzer,
  ParsedImport,
  RepoAnalysisContext,
} from "./types.js";

function stripRustComments(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " "))
    .replace(/\/\/[^\n]*/g, "");
}

function findRustCrateSrcDir(filePath: string, ctx: RepoAnalysisContext): string {
  let best = "";
  for (const srcDir of ctx.rustCrates.values()) {
    if (filePath.startsWith(`${srcDir}/`) && srcDir.length > best.length) {
      best = srcDir;
    }
  }
  if (best) return best;
  const idx = filePath.indexOf("/src/");
  if (idx !== -1) return filePath.slice(0, idx + 4);
  if (filePath.startsWith("src/")) return "src";
  return path.posix.dirname(filePath) === "." ? "" : path.posix.dirname(filePath);
}

function tryResolveRustSegments(
  baseDir: string,
  segments: string[],
  fileSet: Set<string>,
): string | undefined {
  for (let len = segments.length; len >= 1; len--) {
    const rel = segments.slice(0, len).join("/");
    const candidateFile = baseDir ? `${baseDir}/${rel}.rs` : `${rel}.rs`;
    if (fileSet.has(candidateFile)) return candidateFile;
    const candidateMod = baseDir ? `${baseDir}/${rel}/mod.rs` : `${rel}/mod.rs`;
    if (fileSet.has(candidateMod)) return candidateMod;
  }
  return undefined;
}

export class RustAnalyzer implements LanguageAnalyzer {
  readonly id = "rust";
  readonly languages = ["rust"] as const;

  analyze(file: ScannedFile, ctx: RepoAnalysisContext): FileAnalysisResult {
    const cleaned = stripRustComments(file.content);
    const imports: ParsedImport[] = [];
    const seen = new Set<string>();
    const symbols: ExportedSymbol[] = [];

    const fileDir = path.posix.dirname(file.path);
    const normalizedDir = fileDir === "." ? "" : fileDir;
    const fileStem = path.posix.basename(file.path, ".rs");
    const crateSrcDir = findRustCrateSrcDir(file.path, ctx);

    const addImport = (specifier: string, resolvedPath?: string) => {
      if (resolvedPath === file.path) return;
      const key = `${specifier}=>${resolvedPath ?? ""}`;
      if (seen.has(key)) return;
      seen.add(key);
      imports.push({ specifier, resolvedPath, isExternal: !resolvedPath });
    };

    const lines = cleaned.split("\n");
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i] ?? "";
      const lineNo = i + 1;
      const trimmed = line.trim();

      // Exported symbols
      const pubMatch = trimmed.match(
        /^pub(?:\([^)]*\))?\s+(?:async\s+)?(fn|struct|enum|trait|type)\s+([A-Za-z_][A-Za-z0-9_]*)/,
      );
      if (pubMatch?.[1] && pubMatch[2]) {
        const kindMap: Record<string, ExportedSymbol["kind"]> = {
          fn: "function",
          struct: "struct",
          enum: "enum",
          trait: "trait",
          type: "type",
        };
        symbols.push({
          name: pubMatch[2],
          kind: kindMap[pubMatch[1]] ?? "other",
          line: lineNo,
        });
      }

      // `mod foo;` declaration
      const modMatch = trimmed.match(/^(?:pub(?:\([^)]*\))?\s+)?mod\s+([A-Za-z_][A-Za-z0-9_]*)\s*;/);
      if (modMatch?.[1]) {
        const modName = modMatch[1];
        const searchBases =
          fileStem === "mod" || fileStem === "lib" || fileStem === "main"
            ? [normalizedDir]
            : [normalizedDir ? `${normalizedDir}/${fileStem}` : fileStem, normalizedDir];

        let resolved: string | undefined;
        for (const base of searchBases) {
          resolved = tryResolveRustSegments(base, [modName], ctx.fileSet);
          if (resolved) break;
        }
        addImport(`mod ${modName}`, resolved);
        continue;
      }

      // `use ...;`
      const useMatch = trimmed.match(/^(?:pub(?:\([^)]*\))?\s+)?use\s+([^;]+);/);
      if (useMatch?.[1]) {
        const rawPath = useMatch[1].replace(/\s+as\s+[A-Za-z0-9_]+/, "").trim();
        const rootPrefix = rawPath.split("{")[0]?.replace(/::$/, "") ?? rawPath;
        const segments = rootPrefix.split("::").filter(Boolean);
        const head = segments[0];
        if (!head) continue;

        if (head === "crate") {
          const resolved = tryResolveRustSegments(crateSrcDir, segments.slice(1), ctx.fileSet);
          addImport(rawPath, resolved);
        } else if (head === "self") {
          const resolved = tryResolveRustSegments(normalizedDir, segments.slice(1), ctx.fileSet);
          addImport(rawPath, resolved);
        } else if (head === "super") {
          const parentDir = normalizedDir.includes("/")
            ? path.posix.dirname(normalizedDir)
            : "";
          const resolved = tryResolveRustSegments(parentDir, segments.slice(1), ctx.fileSet);
          addImport(rawPath, resolved);
        } else {
          // Check workspace crates (Cargo normalizes hyphens to underscores)
          const workspaceSrc = ctx.rustCrates.get(head) ?? ctx.rustCrates.get(head.replace(/_/g, "-"));
          if (workspaceSrc) {
            const resolved =
              tryResolveRustSegments(workspaceSrc, segments.slice(1), ctx.fileSet) ??
              (ctx.fileSet.has(`${workspaceSrc}/lib.rs`) ? `${workspaceSrc}/lib.rs` : undefined);
            addImport(rawPath, resolved);
          } else {
            addImport(head, undefined);
          }
        }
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
