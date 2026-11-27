import path from "node:path";
import type { ScannedFile } from "../ingest/ingest.js";
import type { ExportedSymbol } from "../schema.js";
import type {
  FileAnalysisResult,
  LanguageAnalyzer,
  ParsedImport,
  RepoAnalysisContext,
} from "./types.js";

function stripPythonCommentsAndTripleStrings(source: string): string {
  // Replace triple-quoted strings with newlines to preserve line count
  const withoutTriple = source.replace(/("""[\s\S]*?"""|'''[\s\S]*?''')/g, (m) =>
    m.replace(/[^\n]/g, " "),
  );
  // Strip # comments outside quotes (line-by-line)
  return withoutTriple
    .split(/\r?\n/)
    .map((line) => {
      let inSingle = false;
      let inDouble = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        const prev = i > 0 ? line[i - 1] : "";
        if (ch === "'" && !inDouble && prev !== "\\") inSingle = !inSingle;
        else if (ch === '"' && !inSingle && prev !== "\\") inDouble = !inDouble;
        else if (ch === "#" && !inSingle && !inDouble) {
          return line.slice(0, i);
        }
      }
      return line;
    })
    .join("\n");
}

function tryResolvePythonModule(
  moduleSegments: string[],
  baseDir: string,
  fileSet: Set<string>,
): string | undefined {
  if (moduleSegments.length === 0) {
    const initPath = baseDir ? `${baseDir}/__init__.py` : "__init__.py";
    return fileSet.has(initPath) ? initPath : undefined;
  }

  const rel = moduleSegments.join("/");
  const prefixes = baseDir ? [baseDir] : ["", "src"];

  for (const prefix of prefixes) {
    const full = prefix ? `${prefix}/${rel}` : rel;
    if (fileSet.has(`${full}.py`)) return `${full}.py`;
    if (fileSet.has(`${full}/__init__.py`)) return `${full}/__init__.py`;
  }

  // Fallback: try dropping last segment (e.g. `from pkg.mod import Symbol` where Symbol is a function, not a file)
  if (moduleSegments.length > 1) {
    return tryResolvePythonModule(moduleSegments.slice(0, -1), baseDir, fileSet);
  }

  return undefined;
}

export class PythonAnalyzer implements LanguageAnalyzer {
  readonly id = "python";
  readonly languages = ["python"] as const;

  analyze(file: ScannedFile, ctx: RepoAnalysisContext): FileAnalysisResult {
    const cleaned = stripPythonCommentsAndTripleStrings(file.content);
    const lines = cleaned.split("\n");
    const imports: ParsedImport[] = [];
    const seen = new Set<string>();
    const symbols: ExportedSymbol[] = [];
    const currentDir = path.posix.dirname(file.path);
    const normalizedCurrentDir = currentDir === "." ? "" : currentDir;

    const addImport = (specifier: string, resolvedPath?: string) => {
      const key = `${specifier}=>${resolvedPath ?? ""}`;
      if (seen.has(key)) return;
      seen.add(key);
      imports.push({
        specifier,
        resolvedPath,
        isExternal: !resolvedPath,
      });
    };

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i] ?? "";
      const lineNo = i + 1;

      // Top-level symbols (no leading indentation)
      const classMatch = line.match(/^class\s+([A-Za-z_][A-Za-z0-9_]*)/);
      if (classMatch?.[1] && !classMatch[1].startsWith("_")) {
        symbols.push({ name: classMatch[1], kind: "class", line: lineNo });
      }
      const defMatch = line.match(/^(?:async\s+)?def\s+([A-Za-z_][A-Za-z0-9_]*)/);
      if (defMatch?.[1] && !defMatch[1].startsWith("_")) {
        symbols.push({ name: defMatch[1], kind: "function", line: lineNo });
      }

      const trimmed = line.trim();

      // `from ... import ...`
      const fromMatch = trimmed.match(/^from\s+(\.*)([A-Za-z0-9_.]*)\s+import\s+(.+)$/);
      if (fromMatch) {
        const dots = fromMatch[1] ?? "";
        const modName = fromMatch[2] ?? "";
        const importedNames = (fromMatch[3] ?? "")
          .replace(/[()]/g, "")
          .split(",")
          .map((s) => s.trim().split(/\s+as\s+/)[0]?.trim() ?? "")
          .filter((s) => s && s !== "*");

        if (dots.length > 0) {
          let base = normalizedCurrentDir;
          for (let up = 1; up < dots.length; up++) {
            base = base.includes("/") ? path.posix.dirname(base) : "";
          }
          const segments = modName ? modName.split(".").filter(Boolean) : [];
          if (segments.length > 0) {
            const resolved = tryResolvePythonModule(segments, base, ctx.fileSet);
            addImport(`${dots}${modName}`, resolved);
          } else {
            for (const item of importedNames) {
              const resolved = tryResolvePythonModule([item], base, ctx.fileSet);
              addImport(`${dots}${item}`, resolved);
            }
          }
        } else if (modName) {
          const segments = modName.split(".").filter(Boolean);
          const resolved =
            tryResolvePythonModule(segments, "", ctx.fileSet) ??
            (importedNames[0]
              ? tryResolvePythonModule([...segments, importedNames[0]], "", ctx.fileSet)
              : undefined);
          addImport(modName, resolved);
        }
        continue;
      }

      // `import a, b.c as d`
      const importMatch = trimmed.match(/^import\s+(.+)$/);
      if (importMatch?.[1]) {
        const targets = importMatch[1]
          .split(",")
          .map((s) => s.trim().split(/\s+as\s+/)[0]?.trim() ?? "")
          .filter(Boolean);
        for (const target of targets) {
          const segments = target.split(".").filter(Boolean);
          const resolved = tryResolvePythonModule(segments, "", ctx.fileSet);
          addImport(target, resolved);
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
