import type { AtlasBundle } from "../schema.js";

const DATA_PLACEHOLDER = "<!-- CODEATLAS_DATA_PLACEHOLDER -->";

function escapeJsonForScriptTag(json: string): string {
  return json
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

function escapeHtmlTitle(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function injectBundleIntoHtml(templateHtml: string, bundle: AtlasBundle): string {
  const serialized = escapeJsonForScriptTag(JSON.stringify(bundle));
  const scriptBlock = `<script>window.__CODEATLAS_DATA__ = ${serialized};</script>`;

  let html = templateHtml.includes(DATA_PLACEHOLDER)
    ? templateHtml.replace(DATA_PLACEHOLDER, scriptBlock)
    : templateHtml.replace("</head>", `${scriptBlock}\n</head>`);

  const title = `CodeAtlas — ${escapeHtmlTitle(bundle.repo.name)}`;
  html = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${title}</title>`);

  return html;
}
