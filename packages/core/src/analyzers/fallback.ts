import type { ScannedFile } from "../ingest/ingest.js";
import type { FileAnalysisResult, LanguageAnalyzer, RepoAnalysisContext } from "./types.js";

export class FallbackAnalyzer implements LanguageAnalyzer {
  readonly id = "fallback";
  readonly languages = ["json", "yaml", "markdown", "css", "html", "other"] as const;

  analyze(file: ScannedFile, _ctx: RepoAnalysisContext): FileAnalysisResult {
    return {
      filePath: file.path,
      language: file.language,
      imports: [],
      symbols: [],
    };
  }
}
