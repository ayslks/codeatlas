import { spawn } from "node:child_process";
import { serve } from "@hono/node-server";
import {
  AtlasBundleSchema,
  analyzeRepository,
  detectAvailableProviders,
  generateArchitectureMarkdown,
  injectBundleIntoHtml,
} from "@codeatlas/core";
import { Hono } from "hono";
import { streamSSE } from "hono/streaming";
import pc from "picocolors";
import { z } from "zod";
import { loadViewerTemplateHtml } from "./viewerTemplate.js";

const AnalyzeRequestSchema = z.object({
  target: z.string().min(1),
  branch: z.string().optional(),
  lang: z.enum(["en", "zh"]).optional(),
  noAi: z.boolean().optional(),
  maxFiles: z.number().int().positive().max(3000).optional(),
  includeTests: z.boolean().optional(),
  llm: z
    .object({
      provider: z.enum(["openai", "anthropic", "gemini", "ollama"]),
      model: z.string().optional(),
      apiKey: z.string().optional(),
      baseUrl: z.string().optional(),
    })
    .optional(),
});

export function createStudioApp(options?: {
  templateLoader?: () => Promise<string>;
  fetchImpl?: typeof fetch;
}): Hono {
  const app = new Hono();
  const loadTemplate = options?.templateLoader ?? loadViewerTemplateHtml;

  app.get("/api/health", (c) =>
    c.json({ ok: true, name: "CodeAtlas Studio", version: "0.1.0" }),
  );

  app.get("/api/providers", async (c) => {
    const providers = await detectAvailableProviders(options?.fetchImpl);
    return c.json({ providers });
  });

  app.post("/api/analyze", async (c) => {
    let body: z.infer<typeof AnalyzeRequestSchema>;
    try {
      body = AnalyzeRequestSchema.parse(await c.req.json());
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Invalid analyze request payload";
      return c.json({ error: msg }, 400);
    }

    return streamSSE(c, async (stream) => {
      try {
        const bundle = await analyzeRepository({
          target: body.target,
          branch: body.branch,
          lang: body.lang ?? "en",
          noAi: body.noAi,
          maxFiles: body.maxFiles,
          includeTests: body.includeTests,
          llm: body.llm,
          fetchImpl: options?.fetchImpl,
          onProgress: (event) => {
            void stream.writeSSE({
              event: "progress",
              data: JSON.stringify(event),
            });
          },
        });

        await stream.writeSSE({
          event: "result",
          data: JSON.stringify(bundle),
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        await stream.writeSSE({
          event: "error",
          data: JSON.stringify({ error: msg }),
        });
      }
    });
  });

  app.post("/api/export/html", async (c) => {
    try {
      const bundle = AtlasBundleSchema.parse(await c.req.json());
      const template = await loadTemplate();
      const html = injectBundleIntoHtml(template, bundle);
      return c.html(html);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      return c.json({ error: msg }, 400);
    }
  });

  app.post("/api/export/markdown", async (c) => {
    try {
      const bundle = AtlasBundleSchema.parse(await c.req.json());
      const md = generateArchitectureMarkdown(bundle);
      return c.text(md, 200, { "Content-Type": "text/markdown; charset=utf-8" });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      return c.json({ error: msg }, 400);
    }
  });

  app.get("/", async (c) => {
    try {
      const html = await loadTemplate();
      return c.html(html);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      return c.text(msg, 500);
    }
  });

  return app;
}

export function openInBrowser(target: string): void {
  const platform = process.platform;
  try {
    if (platform === "win32") {
      spawn("cmd", ["/c", "start", "", target], { detached: true, stdio: "ignore" }).unref();
    } else if (platform === "darwin") {
      spawn("open", [target], { detached: true, stdio: "ignore" }).unref();
    } else {
      spawn("xdg-open", [target], { detached: true, stdio: "ignore" }).unref();
    }
  } catch {
    // ignore if headless environment
  }
}

export async function startStudioServer(options: {
  port: number;
  host: string;
  open?: boolean;
}): Promise<void> {
  const app = createStudioApp();
  const url = `http://${options.host}:${options.port}`;

  serve({
    fetch: app.fetch,
    port: options.port,
    hostname: options.host,
  });

  console.log("");
  console.log(`  ${pc.bold(pc.cyan("CodeAtlas Studio"))} running at ${pc.underline(pc.green(url))}`);
  console.log(`  ${pc.dim("Paste any local directory path or GitHub URL to generate an interactive architecture tour.")}`);
  console.log(`  ${pc.dim("Press Ctrl+C to stop.")}`);
  console.log("");

  if (options.open) {
    openInBrowser(url);
  }
}
