import { useCallback, useEffect, useState } from "react";
import {
  generateArchitectureMarkdown,
  generateMermaidArchitecture,
} from "@codeatlas/core/browser";
import { ArchitectureCanvas } from "./components/ArchitectureCanvas";
import { NodeInspector } from "./components/NodeInspector";
import { StudioLauncher } from "./components/StudioLauncher";
import { TopToolbar } from "./components/TopToolbar";
import { TourSidebar } from "./components/TourSidebar";
import type { AtlasBundle, LayoutDirection, ThemeMode, ViewMode } from "./types";

function downloadTextFile(filename: string, content: string, mime = "text/plain;charset=utf-8") {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function App() {
  const isEmbedded = Boolean(window.__CODEATLAS_DATA__);
  const [bundle, setBundle] = useState<AtlasBundle | null>(
    () => window.__CODEATLAS_DATA__ ?? null,
  );
  const [viewMode, setViewMode] = useState<ViewMode>("module");
  const [direction, setDirection] = useState<LayoutDirection>("TB");
  const [moduleFilter, setModuleFilter] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedModuleId, setSelectedModuleId] = useState<string | null>(null);
  const [selectedFileId, setSelectedFileId] = useState<string | null>(null);
  const [activeStepIndex, setActiveStepIndex] = useState(0);
  const [tourFocusEnabled, setTourFocusEnabled] = useState(true);
  const [showTourSidebar, setShowTourSidebar] = useState(true);
  const [highlightCyclesOnly, setHighlightCyclesOnly] = useState(false);
  const [theme, setTheme] = useState<ThemeMode>("dark");
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === "dark") root.classList.add("dark");
    else root.classList.remove("dark");
  }, [theme]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2400);
  }, []);

  // Keyboard navigation for progressive tour
  useEffect(() => {
    if (!bundle) return;
    const handler = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.key === "ArrowRight") {
        setActiveStepIndex((i) => Math.min(bundle.tour.length - 1, i + 1));
      } else if (e.key === "ArrowLeft") {
        setActiveStepIndex((i) => Math.max(0, i - 1));
      } else if (e.key === "Escape") {
        setSelectedFileId(null);
        setSelectedModuleId(null);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [bundle]);

  const handleDrillDown = useCallback((modId: string) => {
    setModuleFilter(modId);
    setViewMode("file");
    setSelectedModuleId(null);
  }, []);

  const handleSelectNode = useCallback((id: string, kind: ViewMode) => {
    if (kind === "module") {
      setSelectedFileId(null);
      setSelectedModuleId(id);
    } else {
      setSelectedModuleId(null);
      setSelectedFileId(id);
    }
  }, []);

  const handleOpenFile = useCallback((filePath: string) => {
    setSelectedModuleId(null);
    setSelectedFileId(filePath);
  }, []);

  const handleSelectModule = useCallback((modId: string) => {
    setViewMode("module");
    setModuleFilter(null);
    setSelectedFileId(null);
    setSelectedModuleId(modId);
  }, []);

  if (!bundle) {
    return (
      <StudioLauncher
        onBundleLoaded={(loaded) => {
          setBundle(loaded);
          setActiveStepIndex(0);
          setViewMode("module");
          setModuleFilter(null);
          setSelectedFileId(null);
          setSelectedModuleId(null);
        }}
      />
    );
  }

  const activeTourStep = bundle.tour[activeStepIndex] ?? null;
  const selectedModule = selectedModuleId
    ? (bundle.modules.find((m) => m.id === selectedModuleId) ?? null)
    : null;
  const selectedFile = selectedFileId
    ? (bundle.files.find((f) => f.id === selectedFileId) ?? null)
    : null;

  const handleCopyMermaid = async () => {
    const mermaid = generateMermaidArchitecture(bundle);
    try {
      await navigator.clipboard.writeText(mermaid);
      showToast("Copied verified Mermaid diagram to clipboard!");
    } catch {
      downloadTextFile("architecture.mmd", mermaid);
      showToast("Downloaded architecture.mmd");
    }
  };

  const handleDownloadMarkdown = () => {
    const md = generateArchitectureMarkdown(bundle);
    downloadTextFile("ARCHITECTURE.md", md, "text/markdown;charset=utf-8");
    showToast("Downloaded ARCHITECTURE.md");
  };

  const handleDownloadJson = () => {
    downloadTextFile("atlas.json", JSON.stringify(bundle, null, 2), "application/json");
    showToast("Downloaded atlas.json");
  };

  const handleDownloadHtml = !isEmbedded
    ? async () => {
        try {
          const res = await fetch("/api/export/html", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(bundle),
          });
          if (!res.ok) throw new Error("Failed to export HTML");
          const html = await res.text();
          downloadTextFile(
            `${bundle.repo.name.replace(/[^A-Za-z0-9_-]+/g, "-")}-codeatlas.html`,
            html,
            "text/html;charset=utf-8",
          );
          showToast("Downloaded standalone interactive HTML!");
        } catch {
          showToast("HTML export requires local CodeAtlas Studio server.");
        }
      }
    : undefined;

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <TopToolbar
        bundle={bundle}
        isStudioMode={!isEmbedded}
        viewMode={viewMode}
        direction={direction}
        moduleFilter={moduleFilter}
        searchQuery={searchQuery}
        showTourSidebar={showTourSidebar}
        highlightCyclesOnly={highlightCyclesOnly}
        theme={theme}
        onViewModeChange={(mode) => {
          setViewMode(mode);
          if (mode === "module") setModuleFilter(null);
        }}
        onClearModuleFilter={() => setModuleFilter(null)}
        onDirectionToggle={() => setDirection((d) => (d === "TB" ? "LR" : "TB"))}
        onSearchChange={setSearchQuery}
        onToggleTourSidebar={() => setShowTourSidebar((s) => !s)}
        onToggleCyclesOnly={() => setHighlightCyclesOnly((c) => !c)}
        onToggleTheme={() => setTheme((t) => (t === "dark" ? "light" : "dark"))}
        onCopyMermaid={handleCopyMermaid}
        onDownloadMarkdown={handleDownloadMarkdown}
        onDownloadJson={handleDownloadJson}
        onDownloadHtml={handleDownloadHtml}
        onNewRepo={!isEmbedded ? () => setBundle(null) : undefined}
      />

      <main className="relative flex flex-1 overflow-hidden">
        <div className="relative flex-1">
          <ArchitectureCanvas
            bundle={bundle}
            viewMode={viewMode}
            direction={direction}
            moduleFilter={moduleFilter}
            searchQuery={searchQuery}
            selectedId={viewMode === "module" ? selectedModuleId : selectedFileId}
            activeTourStep={activeTourStep}
            tourFocusEnabled={tourFocusEnabled && showTourSidebar}
            highlightCyclesOnly={highlightCyclesOnly}
            isDark={theme === "dark"}
            onSelectNode={handleSelectNode}
            onDrillDown={handleDrillDown}
          />

          <NodeInspector
            bundle={bundle}
            selectedModule={selectedModule}
            selectedFile={selectedFile}
            onClose={() => {
              setSelectedModuleId(null);
              setSelectedFileId(null);
            }}
            onSelectModule={handleSelectModule}
            onSelectFile={handleOpenFile}
            onDrillDown={handleDrillDown}
          />
        </div>

        {showTourSidebar && (
          <div className="w-[390px] max-w-[44vw] shrink-0">
            <TourSidebar
              bundle={bundle}
              activeStepIndex={activeStepIndex}
              tourFocusEnabled={tourFocusEnabled}
              onStepChange={setActiveStepIndex}
              onToggleTourFocus={() => setTourFocusEnabled((f) => !f)}
              onOpenFile={handleOpenFile}
              onSelectModule={handleSelectModule}
            />
          </div>
        )}
      </main>

      {toast && (
        <div className="fixed bottom-5 left-1/2 z-50 -translate-x-1/2 rounded-xl border border-indigo-500/40 bg-slate-900/95 px-4 py-2 text-xs font-medium text-sky-300 shadow-xl backdrop-blur-md">
          {toast}
        </div>
      )}
    </div>
  );
}
