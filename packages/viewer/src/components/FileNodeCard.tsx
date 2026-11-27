import { Handle, Position, type NodeProps } from "@xyflow/react";
import { Code2, Sparkles } from "lucide-react";
import { LANGUAGE_COLORS } from "../utils/highlight";
import type { FileCardData } from "../utils/layout";

export function FileNodeCard({ data }: NodeProps) {
  const { file, isSelected, isHighlighted, isDimmed } = data as FileCardData;
  const langColor = LANGUAGE_COLORS[file.language] ?? "#64748b";

  return (
    <div
      className={[
        "w-[236px] rounded-xl border px-3 py-2.5 shadow-md transition-all duration-200",
        "bg-white/95 dark:bg-slate-900/95 backdrop-blur-md",
        file.isEntryPoint
          ? "border-sky-500/55"
          : "border-slate-300/80 dark:border-slate-700/80",
        isSelected ? "ring-2 ring-indigo-400" : "",
        isHighlighted ? "ring-2 ring-sky-400 shadow-sky-500/25 scale-[1.02]" : "",
        isDimmed ? "opacity-45" : "opacity-100 hover:border-indigo-400/70",
      ].join(" ")}
    >
      <Handle
        type="target"
        position={Position.Top}
        className="!h-2 !w-2 !border-0 !bg-slate-400"
      />
      <Handle
        type="source"
        position={Position.Bottom}
        className="!h-2 !w-2 !border-0 !bg-indigo-400"
      />

      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5">
          <span
            className="h-2 w-2 shrink-0 rounded-full"
            style={{ backgroundColor: langColor }}
          />
          <span className="truncate font-mono text-xs font-semibold text-slate-900 dark:text-slate-100">
            {file.name}
          </span>
        </div>
        {file.isEntryPoint && (
          <span className="inline-flex shrink-0 items-center gap-0.5 rounded bg-sky-500/20 px-1.5 py-0.5 text-[9px] font-bold text-sky-400">
            <Sparkles className="h-2.5 w-2.5" />
            ENTRY
          </span>
        )}
      </div>

      <div className="mt-0.5 truncate font-mono text-[10px] text-slate-500 dark:text-slate-400">
        {file.path}
      </div>

      <div className="mt-2 flex items-center justify-between text-[10px] text-slate-500 dark:text-slate-400">
        <span className="inline-flex items-center gap-1">
          <Code2 className="h-3 w-3" />
          {file.symbols.length} sym · {file.loc} LOC
        </span>
        <span className="font-mono">
          in:{file.inDegree} out:{file.outDegree}
        </span>
      </div>
    </div>
  );
}
