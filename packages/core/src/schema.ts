import { z } from "zod";

export const LanguageIdSchema = z.enum([
  "typescript",
  "javascript",
  "python",
  "go",
  "rust",
  "json",
  "yaml",
  "markdown",
  "css",
  "html",
  "other",
]);
export type LanguageId = z.infer<typeof LanguageIdSchema>;

export const ModuleRoleSchema = z.enum([
  "entrypoint",
  "core",
  "feature",
  "infrastructure",
  "ui",
  "cli",
  "shared",
  "test",
  "config",
]);
export type ModuleRole = z.infer<typeof ModuleRoleSchema>;

export const ExportedSymbolSchema = z.object({
  name: z.string(),
  kind: z.enum([
    "function",
    "class",
    "interface",
    "type",
    "const",
    "struct",
    "enum",
    "trait",
    "module",
    "other",
  ]),
  line: z.number().int().positive(),
});
export type ExportedSymbol = z.infer<typeof ExportedSymbolSchema>;

export const FileNodeSchema = z.object({
  id: z.string(),
  path: z.string(),
  name: z.string(),
  moduleId: z.string(),
  language: LanguageIdSchema,
  loc: z.number().int().nonnegative(),
  sizeBytes: z.number().int().nonnegative(),
  isEntryPoint: z.boolean(),
  inDegree: z.number().int().nonnegative(),
  outDegree: z.number().int().nonnegative(),
  centrality: z.number().min(0).max(1),
  symbols: z.array(ExportedSymbolSchema),
  externalDeps: z.array(z.string()),
  excerpt: z.string(),
  lineCount: z.number().int().nonnegative(),
  summary: z.string().optional(),
});
export type FileNode = z.infer<typeof FileNodeSchema>;

export const ModuleNodeSchema = z.object({
  id: z.string(),
  name: z.string(),
  displayName: z.string(),
  path: z.string(),
  description: z.string(),
  role: ModuleRoleSchema,
  layer: z.string().optional(),
  languages: z.array(LanguageIdSchema),
  fileIds: z.array(z.string()),
  fileCount: z.number().int().nonnegative(),
  loc: z.number().int().nonnegative(),
  inDegree: z.number().int().nonnegative(),
  outDegree: z.number().int().nonnegative(),
  centrality: z.number().min(0).max(1),
  isEntryPoint: z.boolean(),
  inCycle: z.boolean(),
  keyFiles: z.array(z.string()),
});
export type ModuleNode = z.infer<typeof ModuleNodeSchema>;

export const DependencyEdgeSchema = z.object({
  id: z.string(),
  source: z.string(),
  target: z.string(),
  level: z.enum(["module", "file"]),
  weight: z.number().int().positive(),
  isCycle: z.boolean(),
  specifiers: z.array(z.string()).optional(),
});
export type DependencyEdge = z.infer<typeof DependencyEdgeSchema>;

export const TourStepSchema = z.object({
  id: z.string(),
  order: z.number().int().positive(),
  title: z.string(),
  summary: z.string(),
  explanation: z.string(),
  moduleIds: z.array(z.string()),
  focusFile: z.string().optional(),
  lineRange: z
    .object({
      start: z.number().int().positive(),
      end: z.number().int().positive(),
    })
    .optional(),
  highlightedEdgeIds: z.array(z.string()).default([]),
  keyTakeaways: z.array(z.string()).default([]),
});
export type TourStep = z.infer<typeof TourStepSchema>;

export const LanguageStatSchema = z.object({
  language: LanguageIdSchema,
  fileCount: z.number().int().nonnegative(),
  loc: z.number().int().nonnegative(),
  share: z.number().min(0).max(1),
});
export type LanguageStat = z.infer<typeof LanguageStatSchema>;

export const LLMUsageSchema = z.object({
  provider: z.string(),
  model: z.string(),
  inputTokens: z.number().int().nonnegative().optional(),
  outputTokens: z.number().int().nonnegative().optional(),
  durationMs: z.number().nonnegative(),
});
export type LLMUsage = z.infer<typeof LLMUsageSchema>;

export const AtlasBundleSchema = z.object({
  schemaVersion: z.literal("1.0.0"),
  generatedAt: z.string(),
  mode: z.enum(["static", "ai"]),
  language: z.enum(["en", "zh"]).default("en"),
  repo: z.object({
    name: z.string(),
    source: z.string(),
    commitHash: z.string().optional(),
    defaultBranch: z.string().optional(),
    languages: z.array(LanguageStatSchema),
    totalFiles: z.number().int().nonnegative(),
    totalLoc: z.number().int().nonnegative(),
  }),
  modules: z.array(ModuleNodeSchema),
  files: z.array(FileNodeSchema),
  edges: z.array(DependencyEdgeSchema),
  cycles: z.array(z.array(z.string())),
  tour: z.array(TourStepSchema),
  overview: z.object({
    summary: z.string(),
    architectureStyle: z.string().optional(),
    keyInsights: z.array(z.string()),
    quickStartFiles: z.array(z.string()),
  }),
  diagnostics: z.object({
    warnings: z.array(z.string()),
    llmUsage: LLMUsageSchema.optional(),
    durationMs: z.number().nonnegative(),
  }),
});
export type AtlasBundle = z.infer<typeof AtlasBundleSchema>;

export type LLMProviderId = "openai" | "anthropic" | "gemini" | "ollama";

export interface LLMConfig {
  provider: LLMProviderId;
  model?: string;
  apiKey?: string;
  baseUrl?: string;
  timeoutMs?: number;
}

export type AnalysisStage =
  | "ingest"
  | "scan"
  | "analyze"
  | "graph"
  | "llm"
  | "tour"
  | "done";

export interface ProgressEvent {
  stage: AnalysisStage;
  message: string;
  progress: number; // 0..100
}

export type ProgressCallback = (event: ProgressEvent) => void;

export interface AnalyzeRepoOptions {
  target: string;
  branch?: string;
  maxFiles?: number;
  maxFileSizeBytes?: number;
  maxExcerptLines?: number;
  includeTests?: boolean;
  noAi?: boolean;
  llm?: LLMConfig;
  lang?: "en" | "zh";
  onProgress?: ProgressCallback;
  fetchImpl?: typeof fetch;
}
