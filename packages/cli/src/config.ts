import fs from "node:fs/promises";
import path from "node:path";
import { z } from "zod";

export const CodeAtlasRcSchema = z.object({
  provider: z.enum(["openai", "anthropic", "gemini", "ollama"]).optional(),
  model: z.string().optional(),
  baseUrl: z.string().optional(),
  lang: z.enum(["en", "zh"]).optional(),
  maxFiles: z.number().int().positive().optional(),
  includeTests: z.boolean().optional(),
  outDir: z.string().optional(),
  formats: z.array(z.enum(["html", "md", "json"])).optional(),
});

export type CodeAtlasRc = z.infer<typeof CodeAtlasRcSchema>;

export async function loadRcConfig(cwd: string): Promise<CodeAtlasRc> {
  const rcPath = path.join(cwd, ".codeatlasrc.json");
  try {
    const raw = await fs.readFile(rcPath, "utf8");
    return CodeAtlasRcSchema.parse(JSON.parse(raw));
  } catch {
    return {};
  }
}

export async function writeStarterRcConfig(cwd: string): Promise<string> {
  const rcPath = path.join(cwd, ".codeatlasrc.json");
  const starter: CodeAtlasRc = {
    provider: "ollama",
    model: "qwen2.5-coder:7b",
    lang: "en",
    maxFiles: 600,
    includeTests: false,
    outDir: ".codeatlas-out",
    formats: ["html", "md"],
  };
  await fs.writeFile(rcPath, JSON.stringify(starter, null, 2) + "\n", "utf8");
  return rcPath;
}
