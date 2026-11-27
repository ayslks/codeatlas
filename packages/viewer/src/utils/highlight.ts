import hljs from "highlight.js/lib/core";
import css from "highlight.js/lib/languages/css";
import go from "highlight.js/lib/languages/go";
import javascript from "highlight.js/lib/languages/javascript";
import json from "highlight.js/lib/languages/json";
import markdown from "highlight.js/lib/languages/markdown";
import python from "highlight.js/lib/languages/python";
import rust from "highlight.js/lib/languages/rust";
import typescript from "highlight.js/lib/languages/typescript";
import xml from "highlight.js/lib/languages/xml";
import yaml from "highlight.js/lib/languages/yaml";
import type { LanguageId } from "../types";

hljs.registerLanguage("typescript", typescript);
hljs.registerLanguage("javascript", javascript);
hljs.registerLanguage("python", python);
hljs.registerLanguage("go", go);
hljs.registerLanguage("rust", rust);
hljs.registerLanguage("json", json);
hljs.registerLanguage("yaml", yaml);
hljs.registerLanguage("markdown", markdown);
hljs.registerLanguage("css", css);
hljs.registerLanguage("html", xml);

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

export function highlightLines(code: string, language: LanguageId): string[] {
  const lines = code.split(/\r?\n/);
  const lang = language === "other" ? undefined : language;

  return lines.map((line) => {
    if (!line) return " ";
    try {
      if (lang && hljs.getLanguage(lang)) {
        return hljs.highlight(line, { language: lang, ignoreIllegals: true }).value;
      }
      return escapeHtml(line);
    } catch {
      return escapeHtml(line);
    }
  });
}

export const LANGUAGE_COLORS: Record<LanguageId, string> = {
  typescript: "#3178c6",
  javascript: "#f7df1e",
  python: "#3776ab",
  go: "#00add8",
  rust: "#dea584",
  json: "#94a3b8",
  yaml: "#cb171e",
  markdown: "#64748b",
  css: "#38bdf8",
  html: "#f97316",
  other: "#6b7280",
};
