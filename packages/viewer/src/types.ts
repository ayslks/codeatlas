import type { AtlasBundle } from "@codeatlas/core/browser";

export type {
  AtlasBundle,
  DependencyEdge,
  DetectedProviderStatus,
  ExportedSymbol,
  FileNode,
  LanguageId,
  LanguageStat,
  LLMProviderId,
  ModuleNode,
  ModuleRole,
  ProgressEvent,
  TourStep,
} from "@codeatlas/core/browser";

declare global {
  interface Window {
    __CODEATLAS_DATA__?: AtlasBundle;
  }
}

export type ViewMode = "module" | "file";
export type LayoutDirection = "TB" | "LR";
export type ThemeMode = "dark" | "light";
