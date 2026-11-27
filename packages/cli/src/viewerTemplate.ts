import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export async function loadViewerTemplateHtml(): Promise<string> {
  const candidates = [
    path.resolve(__dirname, "../assets/viewer.html"),
    path.resolve(__dirname, "../../viewer/dist/index.html"),
  ];

  for (const candidate of candidates) {
    try {
      return await fs.readFile(candidate, "utf8");
    } catch {
      // try next candidate
    }
  }

  throw new Error(
    `Standalone viewer template not found. Run "npm run build" first (searched: ${candidates.join(", ")}).`,
  );
}
