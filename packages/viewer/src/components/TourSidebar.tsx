import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Compass,
  Eye,
  EyeOff,
  FileCode2,
  Sparkles,
} from "lucide-react";
import type { AtlasBundle, TourStep } from "../types";
import { LANGUAGE_COLORS } from "../utils/highlight";
import { CodeBlock } from "./CodeBlock";

interface TourSidebarProps {
  bundle: AtlasBundle;
  activeStepIndex: number;
  tourFocusEnabled: boolean;
  onStepChange: (index: number) => void;
  onToggleTourFocus: () => void;
  onOpenFile: (filePath: string) => void;
  onSelectModule: (moduleId: string) => void;
}

export function TourSidebar({
  bundle,
  activeStepIndex,
  tourFocusEnabled,
  onStepChange,
  onToggleTourFocus,
  onOpenFile,
  onSelectModule,
}: TourSidebarProps) {
  const [tab, setTab] = useState<"tour" | "overview">("tour");
  const bodyScrollRef = useRef<HTMLDivElement>(null);
  const steps = bundle.tour;
  const activeStep: TourStep | undefined = steps[activeStepIndex];
  const focusFile = activeStep?.focusFile
    ? bundle.files.find((f) => f.path === activeStep.focusFile)
    : undefined;

  useEffect(() => {
    if (bodyScrollRef.current) {
      bodyScrollRef.current.scrollTo({ top: 0, behavior: "smooth" });
    }
  }, [activeStepIndex, tab]);

  return (
    <aside className="flex h-full w-full flex-col border-l border-slate-200 bg-white/95 dark:border-slate-800 dark:bg-slate-900/95">
      {/* Tabs header */}
      <div className="flex items-center justify-between border-b border-slate-200 px-3 py-2.5 dark:border-slate-800">
        <div className="flex rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800/80">
          <button
            type="button"
            onClick={() => setTab("tour")}
            className={[
              "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition",
              tab === "tour"
                ? "bg-white text-indigo-600 shadow-sm dark:bg-slate-900 dark:text-sky-300"
                : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200",
            ].join(" ")}
          >
            <Compass className="h-3.5 w-3.5" />
            Code Tour ({steps.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("overview")}
            className={[
              "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition",
              tab === "overview"
                ? "bg-white text-indigo-600 shadow-sm dark:bg-slate-900 dark:text-sky-300"
                : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200",
            ].join(" ")}
          >
            <BookOpen className="h-3.5 w-3.5" />
            Overview
          </button>
        </div>

        {tab === "tour" && (
          <button
            type="button"
            onClick={onToggleTourFocus}
            title="Toggle canvas focus spotlight for the active step"
            className={[
              "inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition",
              tourFocusEnabled
                ? "border-sky-500/40 bg-sky-500/15 text-sky-600 dark:text-sky-300"
                : "border-slate-300 text-slate-500 dark:border-slate-700 dark:text-slate-400",
            ].join(" ")}
          >
            {tourFocusEnabled ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
            Spotlight
          </button>
        )}
      </div>

      {/* Body */}
      {tab === "tour" && activeStep ? (
        <div className="flex flex-1 flex-col overflow-hidden">
          {/* Step dots */}
          <div className="flex items-center gap-1 border-b border-slate-200/80 px-4 py-2 dark:border-slate-800/80">
            {steps.map((s, idx) => (
              <button
                key={s.id}
                type="button"
                onClick={() => onStepChange(idx)}
                title={`${s.order}. ${s.title}`}
                className={[
                  "h-1.5 flex-1 rounded-full transition-all",
                  idx === activeStepIndex
                    ? "bg-sky-400"
                    : idx < activeStepIndex
                      ? "bg-indigo-500/60"
                      : "bg-slate-200 dark:bg-slate-800",
                ].join(" ")}
              />
            ))}
          </div>

          <div ref={bodyScrollRef} className="flex-1 space-y-4 overflow-y-auto p-4">
            <div>
              <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-sky-500">
                <span>
                  Step {activeStep.order} of {steps.length}
                </span>
                {bundle.mode === "ai" && (
                  <span className="inline-flex items-center gap-1 text-indigo-400">
                    <Sparkles className="h-3 w-3" />
                    AI Guided
                  </span>
                )}
              </div>
              <h2 className="mt-1 text-base font-bold text-slate-900 dark:text-slate-100">
                {activeStep.title}
              </h2>
              <p className="mt-1 text-xs font-medium text-slate-600 dark:text-slate-300">
                {activeStep.summary}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200/80 bg-slate-50/80 p-3 text-xs leading-relaxed text-slate-700 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-300">
              {activeStep.explanation}
            </div>

            {/* Linked modules */}
            {activeStep.moduleIds.length > 0 && (
              <div>
                <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Highlighted Modules
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {activeStep.moduleIds.map((modId) => {
                    const mod = bundle.modules.find((m) => m.id === modId);
                    return (
                      <button
                        key={modId}
                        type="button"
                        onClick={() => onSelectModule(modId)}
                        className="rounded-lg border border-indigo-500/30 bg-indigo-500/10 px-2 py-1 font-mono text-[11px] text-indigo-600 transition hover:bg-indigo-500/20 dark:text-indigo-300"
                      >
                        {mod?.displayName ?? modId}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Takeaways */}
            {activeStep.keyTakeaways.length > 0 && (
              <div>
                <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Key Takeaways
                </div>
                <ul className="space-y-1.5">
                  {activeStep.keyTakeaways.map((tk, i) => (
                    <li
                      key={i}
                      className="flex items-start gap-2 text-xs text-slate-600 dark:text-slate-300"
                    >
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-sky-400" />
                      <span>{tk}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Embedded source preview */}
            {focusFile && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Focus Source
                  </span>
                  <button
                    type="button"
                    onClick={() => onOpenFile(focusFile.path)}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-sky-500 hover:underline"
                  >
                    <FileCode2 className="h-3 w-3" />
                    Inspect full file
                  </button>
                </div>
                <CodeBlock
                  code={focusFile.excerpt}
                  language={focusFile.language}
                  filePath={focusFile.path}
                  highlightRange={activeStep.lineRange}
                  maxHeightClass="max-h-[260px]"
                />
              </div>
            )}
          </div>

          {/* Stepper Footer */}
          <div className="flex items-center justify-between border-t border-slate-200 px-4 py-2.5 dark:border-slate-800">
            <button
              type="button"
              disabled={activeStepIndex === 0}
              onClick={() => onStepChange(Math.max(0, activeStepIndex - 1))}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Prev
            </button>
            <span className="text-[11px] text-slate-400">Keys: ← / →</span>
            <button
              type="button"
              disabled={activeStepIndex >= steps.length - 1}
              onClick={() => onStepChange(Math.min(steps.length - 1, activeStepIndex + 1))}
              className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white shadow-sm transition hover:bg-indigo-500 disabled:opacity-40"
            >
              Next
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      ) : (
        <div className="flex-1 space-y-4 overflow-y-auto p-4">
          <div>
            {bundle.overview.architectureStyle && (
              <span className="inline-block rounded-full border border-indigo-500/40 bg-indigo-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-500 dark:text-indigo-300">
                {bundle.overview.architectureStyle}
              </span>
            )}
            <p className="mt-2 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
              {bundle.overview.summary}
            </p>
          </div>

          {/* Language bar */}
          <div>
            <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Languages
            </div>
            <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
              {bundle.repo.languages
                .filter((l) => l.share > 0.01)
                .map((l) => (
                  <div
                    key={l.language}
                    style={{
                      width: `${Math.max(2, l.share * 100)}%`,
                      backgroundColor: LANGUAGE_COLORS[l.language] ?? "#64748b",
                    }}
                    title={`${l.language}: ${Math.round(l.share * 100)}%`}
                  />
                ))}
            </div>
            <div className="mt-2 flex flex-wrap gap-2">
              {bundle.repo.languages.slice(0, 6).map((l) => (
                <span
                  key={l.language}
                  className="inline-flex items-center gap-1 text-[11px] text-slate-600 dark:text-slate-300"
                >
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: LANGUAGE_COLORS[l.language] ?? "#64748b" }}
                  />
                  {l.language} {Math.round(l.share * 100)}%
                </span>
              ))}
            </div>
          </div>

          {/* Key Insights */}
          <div>
            <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Key Insights
            </div>
            <ul className="space-y-1.5">
              {bundle.overview.keyInsights.map((ins, idx) => (
                <li
                  key={idx}
                  className="rounded-lg border border-slate-200/80 bg-slate-50 px-3 py-2 text-xs text-slate-700 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-300"
                >
                  {ins}
                </li>
              ))}
            </ul>
          </div>

          {/* Quick-Start Files */}
          {bundle.overview.quickStartFiles.length > 0 && (
            <div>
              <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Recommended First Reads
              </div>
              <div className="space-y-1">
                {bundle.overview.quickStartFiles.map((filePath) => (
                  <button
                    key={filePath}
                    type="button"
                    onClick={() => onOpenFile(filePath)}
                    className="flex w-full items-center gap-2 rounded-lg border border-slate-200/80 px-2.5 py-1.5 text-left font-mono text-[11px] text-slate-700 transition hover:border-sky-500/50 hover:bg-sky-500/5 dark:border-slate-800 dark:text-slate-300"
                  >
                    <FileCode2 className="h-3.5 w-3.5 shrink-0 text-sky-400" />
                    <span className="truncate">{filePath}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Cycles & Diagnostics */}
          {bundle.cycles.length > 0 && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-rose-400">
                <AlertTriangle className="h-3.5 w-3.5" />
                Circular Dependencies ({bundle.cycles.length})
              </div>
              <ul className="mt-1.5 space-y-1 font-mono text-[11px] text-rose-300">
                {bundle.cycles.map((cyc, idx) => (
                  <li key={idx}>{cyc.join(" → ")}</li>
                ))}
              </ul>
            </div>
          )}

          {bundle.diagnostics.warnings.length > 0 && (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3">
              <div className="text-xs font-semibold text-amber-400">Diagnostics</div>
              <ul className="mt-1 space-y-1 text-[11px] text-amber-300/90">
                {bundle.diagnostics.warnings.map((w, idx) => (
                  <li key={idx}>• {w}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </aside>
  );
}
