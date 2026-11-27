import path from "node:path";
import ts from "typescript";
import type { ScannedFile } from "../ingest/ingest.js";
import type { ExportedSymbol } from "../schema.js";
import type {
  FileAnalysisResult,
  LanguageAnalyzer,
  ParsedImport,
  RepoAnalysisContext,
} from "./types.js";

const TS_EXTENSIONS = [".ts", ".tsx", ".mts", ".cts", ".js", ".jsx", ".mjs", ".cjs"];

function tryResolveTsFile(basePosix: string, fileSet: Set<string>): string | undefined {
  const normalized = path.posix.normalize(basePosix).replace(/^\.\//, "");

  if (fileSet.has(normalized)) return normalized;

  // Handle ESM .js -> .ts / .tsx mapping (NodeNext convention)
  const extMatch = normalized.match(/\.(m|c)?jsx?$/i);
  if (extMatch) {
    const stem = normalized.slice(0, -extMatch[0].length);
    for (const candidateExt of TS_EXTENSIONS) {
      const candidate = `${stem}${candidateExt}`;
      if (fileSet.has(candidate)) return candidate;
    }
  }

  for (const ext of TS_EXTENSIONS) {
    const direct = `${normalized}${ext}`;
    if (fileSet.has(direct)) return direct;
  }

  for (const ext of TS_EXTENSIONS) {
    const indexCandidate = `${normalized}/index${ext}`;
    if (fileSet.has(indexCandidate)) return indexCandidate;
  }

  return undefined;
}

function resolveTsSpecifier(
  specifier: string,
  fromFile: string,
  ctx: RepoAnalysisContext,
): ParsedImport {
  // 1. Relative import
  if (specifier.startsWith(".")) {
    const fromDir = path.posix.dirname(fromFile);
    const joined = fromDir === "." ? specifier : path.posix.join(fromDir, specifier);
    const resolved = tryResolveTsFile(joined, ctx.fileSet);
    return {
      specifier,
      resolvedPath: resolved,
      isExternal: !resolved,
    };
  }

  // 2. Monorepo workspace package import (e.g. "@codeatlas/core" or "@codeatlas/core/utils")
  for (const [pkgName, entryPath] of ctx.workspacePackages.entries()) {
    if (specifier === pkgName) {
      return { specifier, resolvedPath: entryPath, isExternal: false };
    }
    if (specifier.startsWith(`${pkgName}/`)) {
      const subPath = specifier.slice(pkgName.length + 1);
      const pkgDir = path.posix.dirname(entryPath);
      const resolved =
        tryResolveTsFile(path.posix.join(pkgDir, subPath), ctx.fileSet) ??
        tryResolveTsFile(path.posix.join(path.posix.dirname(pkgDir), subPath), ctx.fileSet);
      if (resolved) {
        return { specifier, resolvedPath: resolved, isExternal: false };
      }
      return { specifier, resolvedPath: entryPath, isExternal: false };
    }
  }

  // 3. tsconfig paths alias (e.g. "@/components/Button")
  for (const alias of ctx.tsPathAliases) {
    if (specifier.startsWith(alias.prefix)) {
      const rest = specifier.slice(alias.prefix.length);
      const base = path.posix.join(alias.tsconfigDir, alias.targetDir, rest);
      const resolved = tryResolveTsFile(base, ctx.fileSet);
      if (resolved) {
        return { specifier, resolvedPath: resolved, isExternal: false };
      }
    }
  }

  return { specifier, isExternal: true };
}

function hasExportModifier(node: ts.Node): boolean {
  if (!ts.canHaveModifiers(node)) return false;
  const mods = ts.getModifiers(node);
  return Boolean(mods?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword));
}

function getScriptKind(filePath: string): ts.ScriptKind {
  const ext = path.posix.extname(filePath).toLowerCase();
  if (ext === ".tsx") return ts.ScriptKind.TSX;
  if (ext === ".jsx") return ts.ScriptKind.JSX;
  if (ext === ".js" || ext === ".mjs" || ext === ".cjs") return ts.ScriptKind.JS;
  return ts.ScriptKind.TS;
}

export class TypeScriptAnalyzer implements LanguageAnalyzer {
  readonly id = "typescript";
  readonly languages = ["typescript", "javascript"] as const;

  analyze(file: ScannedFile, ctx: RepoAnalysisContext): FileAnalysisResult {
    const sourceFile = ts.createSourceFile(
      file.path,
      file.content,
      ts.ScriptTarget.Latest,
      true,
      getScriptKind(file.path),
    );

    const specifiers = new Set<string>();
    const symbols: ExportedSymbol[] = [];

    const getLine = (pos: number): number =>
      sourceFile.getLineAndCharacterOfPosition(pos).line + 1;

    const visit = (node: ts.Node): void => {
      if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
        specifiers.add(node.moduleSpecifier.text);
      } else if (
        ts.isExportDeclaration(node) &&
        node.moduleSpecifier &&
        ts.isStringLiteral(node.moduleSpecifier)
      ) {
        specifiers.add(node.moduleSpecifier.text);
      } else if (ts.isCallExpression(node)) {
        // require("...") or dynamic import("...")
        const arg0 = node.arguments[0];
        if (arg0 && ts.isStringLiteral(arg0)) {
          if (
            (ts.isIdentifier(node.expression) && node.expression.text === "require") ||
            node.expression.kind === ts.SyntaxKind.ImportKeyword
          ) {
            specifiers.add(arg0.text);
          }
        }
      }

      // Top-level exported symbols
      if (node.parent === sourceFile && hasExportModifier(node)) {
        if (ts.isFunctionDeclaration(node) && node.name) {
          symbols.push({ name: node.name.text, kind: "function", line: getLine(node.getStart(sourceFile)) });
        } else if (ts.isClassDeclaration(node) && node.name) {
          symbols.push({ name: node.name.text, kind: "class", line: getLine(node.getStart(sourceFile)) });
        } else if (ts.isInterfaceDeclaration(node)) {
          symbols.push({ name: node.name.text, kind: "interface", line: getLine(node.getStart(sourceFile)) });
        } else if (ts.isTypeAliasDeclaration(node)) {
          symbols.push({ name: node.name.text, kind: "type", line: getLine(node.getStart(sourceFile)) });
        } else if (ts.isEnumDeclaration(node)) {
          symbols.push({ name: node.name.text, kind: "enum", line: getLine(node.getStart(sourceFile)) });
        } else if (ts.isVariableStatement(node)) {
          for (const decl of node.declarationList.declarations) {
            if (ts.isIdentifier(decl.name)) {
              const kind =
                decl.initializer &&
                (ts.isArrowFunction(decl.initializer) || ts.isFunctionExpression(decl.initializer))
                  ? "function"
                  : "const";
              symbols.push({
                name: decl.name.text,
                kind,
                line: getLine(decl.getStart(sourceFile)),
              });
            }
          }
        }
      }

      ts.forEachChild(node, visit);
    };

    visit(sourceFile);

    const imports: ParsedImport[] = [];
    for (const spec of specifiers) {
      imports.push(resolveTsSpecifier(spec, file.path, ctx));
    }

    return {
      filePath: file.path,
      language: file.language,
      imports,
      symbols: symbols.slice(0, 40),
    };
  }
}
