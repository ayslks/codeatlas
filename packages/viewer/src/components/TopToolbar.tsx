import { useState } from "react";
import {
  AlertTriangle,
  ArrowDownUp,
  ArrowLeftRight,
  Compass,
  Download,
  FileCode2,
  FolderPlus,
  Layers,
  Map as MapIcon,
  Moon,
  PanelRight,
  Search,
  Sparkles,
  Sun,
  X,
} from "lucide-react";
import type { AtlasBundle, LayoutDirection, ThemeMode, ViewMode } from "../types";

interface TopToolbarProps {
  bundle: AtlasBundle;
  isStudioMode: boolean;
  viewMode: ViewMode;
  direction: LayoutDirection;
  moduleFilter: string | null;
  searchQuery: string;
  showTourSidebar: boolean;
  highlightCyclesOnly: boolean;
  theme: ThemeMode;
  onViewModeChange: (mode: ViewMode) => void;
  onClearModuleFilter: () => void;
  onDirectionToggle: () => void;
  onSearchChange: (q: string) => void;
  onToggleTourSidebar: () => void;
  onToggleCyclesOnly: () => void;
  onToggleTheme: () => void;
  onCopyMermaid: () => void;
  onDownloadMarkdown: () => void;
  onDownloadJson: () => void;
  onDownloadHtml?: () => void;
  onNewRepo?: () => void;
}

export function TopToolbar(props: TopToolbarProps) {
  const [exportOpen, setExportOpen] = useState(false);

  return (
    <header className="relative z-40 flex h-13 shrink-0 items-center justify-between gap-2 border-b border-slate-200 bg-white/95 px-3 backdrop-blur-md dark:border-slate-800 dark:bg-slate-950/95">
      {/* Left: Brand & Repo metadata */}
      <div className="flex min-w-0 items-center gap-2.5">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-500 to-sky-400 text-white shadow-md shadow-indigo-500/25">
          <MapIcon className="h-4 w-4" />
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="truncate text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100">
              {props.bundle.repo.name}
            </span>
            <span
              className={[
                "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold",
                props.bundle.mode === "ai"
                  ? "bg-indigo-500/15 text-indigo-500 dark:text-indigo-300"
                  : "bg-emerald-500/15 text-emerald-600 dark:text-emerald-300",
              ].join(" ")}
            >
              {props.bundle.mode === "ai" ? (
                <>
                  <Sparkles className="h-2.5 w-2.5" />
                  AI Enhanced
                </>
              ) : (
                "Static Verified"
              )}
            </span>
          </div>
          <div className="hidden text-[10px] text-slate-500 sm:block dark:text-slate-400">
            {props.bundle.modules.length} modules · {props.bundle.repo.totalFiles} files ·{" "}
            {props.bundle.repo.totalLoc.toLocaleString()} LOC
            {props.bundle.repo.commitHash ? ` · ${props.bundle.repo.commitHash}` : ""}
          </div>
        </div>
      </div>

      {/* Center: View switcher + Filter + Search */}
      <div className="flex items-center gap-2">
        <div className="flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-800 dark:bg-slate-900">
          <button
            type="button"
            onClick={() => props.onViewModeChange("module")}
            className={[
              "inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition",
              props.viewMode === "module"
                ? "bg-white text-indigo-600 shadow-sm dark:bg-slate-800 dark:text-sky-300"
                : "text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200",
            ].join(" ")}
          >
            <Layers className="h-3.5 w-3.5" />
            Modules
          </button>
          <button
            type="button"
            onClick={() => props.onViewModeChange("file")}
            className={[
              "inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition",
              props.viewMode === "file"
                ? "bg-white text-indigo-600 shadow-sm dark:bg-slate-800 dark:text-sky-300"
                : "text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200",
            ].join(" ")}
          >
            <FileCode2 className="h-3.5 w-3.5" />
            Files
          </button>
        </div>

        {props.moduleFilter && (
          <span className="inline-flex items-center gap-1 rounded-lg border border-sky-500/40 bg-sky-500/10 px-2 py-1 font-mono text-[11px] text-sky-500 dark:text-sky-300">
            {props.moduleFilter}
            <button type="button" onClick={props.onClearModuleFilter}>
              <X className="h-3 w-3" />
            </button>
          </span>
        )}

        <div className="relative hidden md:block">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={props.searchQuery}
            onChange={(e) => props.onSearchChange(e.target.value)}
            placeholder="Filter nodes or symbols..."
            className="w-48 rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-2.5 text-xs text-slate-800 outline-none transition focus:w-60 focus:border-indigo-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
          />
        </div>
      </div>

      {/* Right: Actions */}
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={props.onDirectionToggle}
          title={`Switch layout direction (currently ${props.direction})`}
          className="rounded-lg border border-slate-200 p-1.5 text-slate-600 transition hover:bg-slate-100 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-800"
        >
          {props.direction === "TB" ? (
            <ArrowDownUp className="h-3.5 w-3.5" />
          ) : (
            <ArrowLeftRight className="h-3.5 w-3.5" />
          )}
        </button>

        {props.bundle.cycles.length > 0 && (
          <button
            type="button"
            onClick={props.onToggleCyclesOnly}
            title="Highlight circular dependencies"
            className={[
              "inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-xs font-medium transition",
              props.highlightCyclesOnly
                ? "border-rose-500 bg-rose-500/20 text-rose-400"
                : "border-rose-500/35 text-rose-400 hover:bg-rose-500/10",
            ].join(" ")}
          >
            <AlertTriangle className="h-3.5 w-3.5" />
            {props.bundle.cycles.length}
          </button>
        )}

        {/* Export Menu */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setExportOpen((o) => !o)}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100 dark:border-slate-800 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Download className="h-3.5 w-3.5" />
            Export
          </button>
          {exportOpen && (
            <div
              onMouseLeave={() => setExportOpen(false)}
              className="absolute right-0 mt-1.5 w-52 overflow-hidden rounded-xl border border-slate-200 bg-white p-1 shadow-xl dark:border-slate-700 dark:bg-slate-900"
            >
              <button
                type="button"
                onClick={() => {
                  setExportOpen(false);
                  props.onCopyMermaid();
                }}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <Compass className="h-3.5 w-3.5 text-sky-400" />
                Copy Verified Mermaid
              </button>
              <button
                type="button"
                onClick={() => {
                  setExportOpen(false);
                  props.onDownloadMarkdown();
                }}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <FileCode2 className="h-3.5 w-3.5 text-emerald-400" />
                Download ARCHITECTURE.md
              </button>
              <button
                type="button"
                onClick={() => {
                  setExportOpen(false);
                  props.onDownloadJson();
                }}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <Download className="h-3.5 w-3.5 text-amber-400" />
                Download atlas.json
              </button>
              {props.onDownloadHtml && (
                <button
                  type="button"
                  onClick={() => {
                    setExportOpen(false);
                    props.onDownloadHtml?.();
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <MapIcon className="h-3.5 w-3.5 text-indigo-400" />
                  Download Standalone HTML
                </button>
              )}
            </div>
          )}
        </div>

        {props.isStudioMode && props.onNewRepo && (
          <button
            type="button"
            onClick={props.onNewRepo}
            className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1.5 text-xs font-medium text-white shadow-sm hover:bg-indigo-500"
          >
            <FolderPlus className="h-3.5 w-3.5" />
            New Repo
          </button>
        )}

        <button
          type="button"
          onClick={props.onToggleTheme}
          title="Toggle light/dark theme"
          className="rounded-lg border border-slate-200 p-1.5 text-slate-600 transition hover:bg-slate-100 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-800"
        >
          {props.theme === "dark" ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
        </button>

        <button
          type="button"
          onClick={props.onToggleTourSidebar}
          title="Toggle Tour Sidebar"
          className={[
            "rounded-lg border p-1.5 transition",
            props.showTourSidebar
              ? "border-indigo-500/40 bg-indigo-500/15 text-indigo-500 dark:text-sky-300"
              : "border-slate-200 text-slate-600 dark:border-slate-800 dark:text-slate-300",
          ].join(" ")}
        >
          <PanelRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </header>
  );
}
