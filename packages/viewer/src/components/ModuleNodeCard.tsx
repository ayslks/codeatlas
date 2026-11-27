import { Handle, Position, type NodeProps } from "@xyflow/react";
import { AlertTriangle, ArrowDownRight, ArrowUpRight, FolderTree, Layers } from "lucide-react";
import type { ModuleRole } from "../types";
import { LANGUAGE_COLORS } from "../utils/highlight";
import type { ModuleCardData } from "../utils/layout";

const ROLE_STYLES: Record<ModuleRole, { label: string; badge: string; border: string }> = {
  entrypoint: {
    label: "ENTRY",
    badge: "bg-sky-500/20 text-sky-300 border-sky-500/40",
    border: "border-sky-500/45",
  },
  cli: {
    label: "CLI",
    badge: "bg-cyan-500/20 text-cyan-300 border-cyan-500/40",
    border: "border-cyan-500/45",
  },
  ui: {
    label: "UI",
    badge: "bg-fuchsia-500/20 text-fuchsia-300 border-fuchsia-500/40",
    border: "border-fuchsia-500/45",
  },
  core: {
    label: "CORE",
    badge: "bg-indigo-500/20 text-indigo-300 border-indigo-500/40",
    border: "border-indigo-500/50",
  },
  infrastructure: {
    label: "INFRA",
    badge: "bg-amber-500/20 text-amber-300 border-amber-500/40",
    border: "border-amber-500/40",
  },
  shared: {
    label: "SHARED",
    badge: "bg-emerald-500/20 text-emerald-300 border-emerald-500/40",
    border: "border-emerald-500/40",
  },
  feature: {
    label: "FEATURE",
    badge: "bg-violet-500/20 text-violet-300 border-violet-500/40",
    border: "border-violet-500/40",
  },
  test: {
    label: "TEST",
    badge: "bg-teal-500/20 text-teal-300 border-teal-500/40",
    border: "border-teal-500/35",
  },
  config: {
    label: "CONFIG",
    badge: "bg-slate-500/20 text-slate-300 border-slate-500/40",
    border: "border-slate-500/35",
  },
};

export function ModuleNodeCard({ data }: NodeProps) {
  const { module: mod, isSelected, isHighlighted, isDimmed, onDrillDown } =
    data as ModuleCardData;
  const roleMeta = ROLE_STYLES[mod.role] ?? ROLE_STYLES.feature;
  const primaryLang = mod.languages[0] ?? "other";
  const langColor = LANGUAGE_COLORS[primaryLang] ?? "#64748b";

  return (
    <div
      className={[
        "group relative w-[268px] rounded-xl border px-3.5 py-3 shadow-lg transition-all duration-200",
        "bg-white/95 dark:bg-slate-900/95 backdrop-blur-md",
        mod.inCycle ? "border-rose-500/75" : roleMeta.border,
        isSelected ? "ring-2 ring-indigo-400 shadow-indigo-500/25" : "",
        isHighlighted
          ? "ring-2 ring-sky-400 shadow-sky-500/30 scale-[1.02]"
          : "",
        isDimmed ? "opacity-45 grayscale-[25%]" : "opacity-100 hover:shadow-xl",
      ].join(" ")}
    >
      <Handle
        type="target"
        position={Position.Top}
        className="!h-2 !w-2 !border-0 !bg-slate-400 dark:!bg-slate-500"
      />
      <Handle
        type="source"
        position={Position.Bottom}
        className="!h-2 !w-2 !border-0 !bg-indigo-400"
      />

      {/* Top row: Role badge + Drill down button */}
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <span
            className="h-2 w-2 rounded-full shrink-0"
            style={{ backgroundColor: langColor }}
            title={primaryLang}
          />
          <span
            className={`rounded-md border px-1.5 py-0.5 text-[10px] font-bold tracking-wider ${roleMeta.badge}`}
          >
            {roleMeta.label}
          </span>
          {mod.inCycle && (
            <span className="inline-flex items-center gap-0.5 rounded-md border border-rose-500/50 bg-rose-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-rose-400">
              <AlertTriangle className="h-2.5 w-2.5" />
              CYCLE
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onDrillDown(mod.id);
          }}
          title="Inspect files inside this module"
          className="rounded-md p-1 text-slate-400 opacity-75 transition hover:bg-slate-200/70 hover:text-indigo-500 hover:opacity-100 dark:hover:bg-slate-800 dark:hover:text-sky-300"
        >
          <FolderTree className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Module title & path */}
      <div className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
        {mod.displayName}
      </div>
      <div className="mt-0.5 truncate font-mono text-[11px] text-slate-500 dark:text-slate-400">
        {mod.path}
      </div>

      {/* Metrics footer */}
      <div className="mt-2.5 flex items-center justify-between border-t border-slate-200/80 pt-2 text-[11px] text-slate-500 dark:border-slate-800 dark:text-slate-400">
        <span className="inline-flex items-center gap-1">
          <Layers className="h-3 w-3 text-slate-400" />
          {mod.fileCount}f · {mod.loc.toLocaleString()} LOC
        </span>
        <div className="flex items-center gap-2 font-mono text-[10px]">
          <span className="inline-flex items-center gap-0.5 text-emerald-500" title="Incoming dependents">
            <ArrowDownRight className="h-3 w-3" />
            {mod.inDegree}
          </span>
          <span className="inline-flex items-center gap-0.5 text-sky-400" title="Outgoing dependencies">
            <ArrowUpRight className="h-3 w-3" />
            {mod.outDegree}
          </span>
        </div>
      </div>

      {/* Centrality subtle bar */}
      <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
        <div
          className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-sky-400 transition-all"
          style={{ width: `${Math.max(8, Math.round(mod.centrality * 100))}%` }}
        />
      </div>
    </div>
  );
}
