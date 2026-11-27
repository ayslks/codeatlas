import { useState } from "react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Code2,
  FileCode2,
  FolderTree,
  Package,
  X,
} from "lucide-react";
import type { AtlasBundle, FileNode, ModuleNode } from "../types";
import { CodeBlock } from "./CodeBlock";

interface NodeInspectorProps {
  bundle: AtlasBundle;
  selectedModule: ModuleNode | null;
  selectedFile: FileNode | null;
  onClose: () => void;
  onSelectModule: (id: string) => void;
  onSelectFile: (id: string) => void;
  onDrillDown: (moduleId: string) => void;
}

export function NodeInspector({
  bundle,
  selectedModule,
  selectedFile,
  onClose,
  onSelectModule,
  onSelectFile,
  onDrillDown,
}: NodeInspectorProps) {
  const [scrollToLine, setScrollToLine] = useState<number | undefined>(undefined);

  if (!selectedModule && !selectedFile) return null;

  if (selectedFile) {
    const callers = bundle.edges
      .filter((e) => e.level === "file" && e.target === selectedFile.id)
      .map((e) => e.source);
    const callees = bundle.edges
      .filter((e) => e.level === "file" && e.source === selectedFile.id)
      .map((e) => e.target);

    return (
      <div className="absolute bottom-4 left-4 top-16 z-30 flex w-[500px] max-w-[calc(100%-2rem)] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white/95 shadow-2xl backdrop-blur-xl dark:border-slate-700/80 dark:bg-slate-900/95">
        <div className="flex items-start justify-between gap-2 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <FileCode2 className="h-4 w-4 shrink-0 text-sky-400" />
              <h3 className="truncate font-mono text-sm font-bold text-slate-900 dark:text-slate-100">
                {selectedFile.name}
              </h3>
            </div>
            <p className="mt-0.5 truncate font-mono text-[11px] text-slate-500 dark:text-slate-400">
              {selectedFile.path} · {selectedFile.loc} LOC
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-900 dark:hover:bg-slate-800 dark:hover:text-slate-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-4">
          {/* Exported Symbols */}
          {selectedFile.symbols.length > 0 && (
            <div>
              <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                <Code2 className="h-3.5 w-3.5" />
                Exported Symbols ({selectedFile.symbols.length})
              </div>
              <div className="flex flex-wrap gap-1.5">
                {selectedFile.symbols.map((sym) => (
                  <button
                    key={`${sym.name}-${sym.line}`}
                    type="button"
                    onClick={() => setScrollToLine(sym.line)}
                    className="rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 font-mono text-[11px] text-slate-700 transition hover:border-sky-400 hover:text-sky-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    <span className="mr-1 text-indigo-400">{sym.kind}</span>
                    {sym.name}
                    <span className="ml-1 text-slate-400">:{sym.line}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Callers & Callees */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <div className="mb-1 flex items-center gap-1 text-[11px] font-semibold text-emerald-500">
                <ArrowDownLeft className="h-3.5 w-3.5" />
                Used By ({callers.length})
              </div>
              <div className="max-h-28 space-y-1 overflow-y-auto">
                {callers.length === 0 ? (
                  <span className="text-[11px] text-slate-500">None</span>
                ) : (
                  callers.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => onSelectFile(c)}
                      className="block w-full truncate rounded px-1.5 py-0.5 text-left font-mono text-[11px] text-slate-600 hover:bg-slate-100 hover:text-sky-500 dark:text-slate-300 dark:hover:bg-slate-800"
                    >
                      {c}
                    </button>
                  ))
                )}
              </div>
            </div>
            <div>
              <div className="mb-1 flex items-center gap-1 text-[11px] font-semibold text-sky-400">
                <ArrowUpRight className="h-3.5 w-3.5" />
                Imports ({callees.length})
              </div>
              <div className="max-h-28 space-y-1 overflow-y-auto">
                {callees.length === 0 ? (
                  <span className="text-[11px] text-slate-500">None</span>
                ) : (
                  callees.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => onSelectFile(c)}
                      className="block w-full truncate rounded px-1.5 py-0.5 text-left font-mono text-[11px] text-slate-600 hover:bg-slate-100 hover:text-sky-500 dark:text-slate-300 dark:hover:bg-slate-800"
                    >
                      {c}
                    </button>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* External Deps */}
          {selectedFile.externalDeps.length > 0 && (
            <div>
              <div className="mb-1.5 flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                <Package className="h-3.5 w-3.5" />
                External Dependencies
              </div>
              <div className="flex flex-wrap gap-1">
                {selectedFile.externalDeps.slice(0, 14).map((dep) => (
                  <span
                    key={dep}
                    className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-600 dark:bg-slate-800 dark:text-slate-400"
                  >
                    {dep}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Source Code */}
          <CodeBlock
            code={selectedFile.excerpt}
            language={selectedFile.language}
            filePath={selectedFile.path}
            scrollToLine={scrollToLine}
            maxHeightClass="max-h-[340px]"
          />
        </div>
      </div>
    );
  }

  // Module Inspector
  const mod = selectedModule!;
  const modFiles = bundle.files
    .filter((f) => f.moduleId === mod.id)
    .sort((a, b) => b.centrality - a.centrality || b.loc - a.loc);
  const callers = bundle.edges
    .filter((e) => e.level === "module" && e.target === mod.id)
    .map((e) => ({ id: e.source, weight: e.weight }));
  const callees = bundle.edges
    .filter((e) => e.level === "module" && e.source === mod.id)
    .map((e) => ({ id: e.target, weight: e.weight }));

  return (
    <div className="absolute bottom-4 left-4 top-16 z-30 flex w-[420px] max-w-[calc(100%-2rem)] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white/95 shadow-2xl backdrop-blur-xl dark:border-slate-700/80 dark:bg-slate-900/95">
      <div className="flex items-start justify-between gap-2 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
        <div className="min-w-0">
          <h3 className="truncate text-sm font-bold text-slate-900 dark:text-slate-100">
            {mod.displayName}
          </h3>
          <p className="mt-0.5 truncate font-mono text-[11px] text-slate-500 dark:text-slate-400">
            {mod.path} · {mod.fileCount} files · {mod.loc.toLocaleString()} LOC
          </p>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onDrillDown(mod.id)}
            className="inline-flex items-center gap-1 rounded-lg bg-indigo-600/15 px-2 py-1 text-[11px] font-semibold text-indigo-500 hover:bg-indigo-600/25 dark:text-indigo-300"
          >
            <FolderTree className="h-3.5 w-3.5" />
            Drill Down
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-900 dark:hover:bg-slate-800 dark:hover:text-slate-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto p-4">
        <p className="rounded-xl border border-slate-200/80 bg-slate-50 p-3 text-xs leading-relaxed text-slate-700 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-300">
          {mod.description}
        </p>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <div className="mb-1 text-[11px] font-semibold text-emerald-500">
              Depended On By ({callers.length})
            </div>
            <div className="space-y-1">
              {callers.length === 0 ? (
                <span className="text-[11px] text-slate-500">Top-level entry</span>
              ) : (
                callers.map((c) => {
                  const targetMod = bundle.modules.find((m) => m.id === c.id);
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => onSelectModule(c.id)}
                      className="flex w-full items-center justify-between rounded-md bg-slate-100 px-2 py-1 text-left text-[11px] text-slate-700 hover:bg-indigo-500/15 dark:bg-slate-800/80 dark:text-slate-200"
                    >
                      <span className="truncate">{targetMod?.displayName ?? c.id}</span>
                      <span className="ml-1 font-mono text-[10px] text-slate-400">×{c.weight}</span>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          <div>
            <div className="mb-1 text-[11px] font-semibold text-sky-400">
              Depends On ({callees.length})
            </div>
            <div className="space-y-1">
              {callees.length === 0 ? (
                <span className="text-[11px] text-slate-500">Leaf module</span>
              ) : (
                callees.map((c) => {
                  const targetMod = bundle.modules.find((m) => m.id === c.id);
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => onSelectModule(c.id)}
                      className="flex w-full items-center justify-between rounded-md bg-slate-100 px-2 py-1 text-left text-[11px] text-slate-700 hover:bg-indigo-500/15 dark:bg-slate-800/80 dark:text-slate-200"
                    >
                      <span className="truncate">{targetMod?.displayName ?? c.id}</span>
                      <span className="ml-1 font-mono text-[10px] text-slate-400">×{c.weight}</span>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>

        <div>
          <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Files in Module ({modFiles.length})
          </div>
          <div className="space-y-1">
            {modFiles.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => onSelectFile(f.id)}
                className="flex w-full items-center justify-between rounded-lg border border-slate-200/70 px-2.5 py-1.5 text-left transition hover:border-sky-500/50 hover:bg-sky-500/5 dark:border-slate-800"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <FileCode2 className="h-3.5 w-3.5 shrink-0 text-sky-400" />
                  <span className="truncate font-mono text-xs text-slate-800 dark:text-slate-200">
                    {f.name}
                  </span>
                </div>
                <span className="ml-2 shrink-0 font-mono text-[10px] text-slate-400">
                  {f.loc} LOC
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
