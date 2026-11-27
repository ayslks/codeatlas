import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Copy } from "lucide-react";
import type { LanguageId } from "../types";
import { highlightLines } from "../utils/highlight";

interface CodeBlockProps {
  code: string;
  language: LanguageId;
  filePath?: string;
  highlightRange?: { start: number; end: number };
  scrollToLine?: number;
  maxHeightClass?: string;
}

export function CodeBlock({
  code,
  language,
  filePath,
  highlightRange,
  scrollToLine,
  maxHeightClass = "max-h-[420px]",
}: CodeBlockProps) {
  const [copied, setCopied] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const renderedLines = useMemo(() => highlightLines(code, language), [code, language]);

  const targetLine = scrollToLine ?? highlightRange?.start;
  useEffect(() => {
    const container = containerRef.current;
    if (!targetLine || !container) return;
    const el = container.querySelector<HTMLElement>(`[data-line="${targetLine}"]`);
    if (el) {
      const targetTop = Math.max(0, el.offsetTop - container.clientHeight / 3);
      container.scrollTo({ top: targetTop, behavior: "smooth" });
    }
  }, [targetLine, code]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // ignore clipboard restrictions
    }
  };

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-950">
      {filePath && (
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-100/80 px-3 py-1.5 dark:border-slate-800 dark:bg-slate-900/90">
          <span className="truncate font-mono text-[11px] text-slate-600 dark:text-slate-300">
            {filePath}
            {highlightRange ? ` (L${highlightRange.start}-L${highlightRange.end})` : ""}
          </span>
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-slate-500 transition hover:bg-slate-200 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
          >
            {copied ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
            {copied ? "Copied" : "Copy"}
          </button>
        </div>
      )}
      <div ref={containerRef} className={`overflow-auto font-mono text-[12px] leading-5 ${maxHeightClass}`}>
        <table className="w-full border-collapse">
          <tbody>
            {renderedLines.map((htmlLine, idx) => {
              const lineNo = idx + 1;
              const isHighlighted =
                Boolean(highlightRange) &&
                lineNo >= highlightRange!.start &&
                lineNo <= highlightRange!.end;
              return (
                <tr
                  key={lineNo}
                  data-line={lineNo}
                  className={
                    isHighlighted
                      ? "bg-sky-500/15 dark:bg-sky-500/20"
                      : "hover:bg-slate-200/40 dark:hover:bg-slate-900/60"
                  }
                >
                  <td
                    className={[
                      "w-10 select-none border-r px-2.5 text-right text-[11px]",
                      isHighlighted
                        ? "border-sky-400/50 text-sky-600 dark:text-sky-300 font-semibold"
                        : "border-slate-200/70 text-slate-400 dark:border-slate-800/80 dark:text-slate-600",
                    ].join(" ")}
                  >
                    {lineNo}
                  </td>
                  <td
                    className="whitespace-pre px-3 text-slate-800 dark:text-slate-200"
                    dangerouslySetInnerHTML={{ __html: htmlLine }}
                  />
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
