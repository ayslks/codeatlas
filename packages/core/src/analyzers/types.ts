import type { ScannedFile } from "../ingest/ingest.js";
import type { ExportedSymbol, LanguageId } from "../schema.js";

export interface ParsedImport {
  specifier: string;
  resolvedPath?: string; // POSIX relative path inside repo if internal
  isExternal: boolean;
}

export interface FileAnalysisResult {
  filePath: string;
  language: LanguageId;
  imports: ParsedImport[];
  symbols: ExportedSymbol[];
}

export interface RepoAnalysisContext {
  rootDir: string;
  fileSet: Set<string>;
  filesByPath: Map<string, ScannedFile>;
  /** Map of workspace package names (e.g. "@codeatlas/core") -> entry relative path */
  workspacePackages: Map<string, string>;
  /** Parsed tsconfig path aliases */
  tsPathAliases: Array<{ prefix: string; targetDir: string; tsconfigDir: string }>;
  /** Go module roots: dir -> module path from go.mod */
  goModules: Array<{ dir: string; modulePath: string }>;
  /** Rust crate roots: crateName -> srcDir relative POSIX path */
  rustCrates: Map<string, string>;
}

export interface LanguageAnalyzer {
  readonly id: string;
  readonly languages: readonly LanguageId[];
  analyze(file: ScannedFile, ctx: RepoAnalysisContext): FileAnalysisResult;
}
