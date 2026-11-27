import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const srcHtml = path.resolve(__dirname, "../../viewer/dist/index.html");
const destDir = path.resolve(__dirname, "../assets");
const destHtml = path.join(destDir, "viewer.html");

if (!fs.existsSync(srcHtml)) {
  console.error(`[codeatlas] Viewer bundle not found at ${srcHtml}. Build @codeatlas/viewer first.`);
  process.exit(1);
}

fs.mkdirSync(destDir, { recursive: true });
fs.copyFileSync(srcHtml, destHtml);
const sizeKb = (fs.statSync(destHtml).size / 1024).toFixed(1);
console.log(`[codeatlas] Bundled standalone viewer template (${sizeKb} KB) -> assets/viewer.html`);
