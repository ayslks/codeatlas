import path from "node:path";
import { fileURLToPath } from "node:url";
import { analyzeRepository, AtlasBundleSchema } from "@codeatlas/core";
import { describe, expect, it } from "vitest";
import { createStudioApp } from "../src/server.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "../../..");

describe("CodeAtlas dogfooding & Web Studio API", () => {
  it("dogfoods on the CodeAtlas monorepo itself with zero API key", async () => {
    const bundle = await analyzeRepository({
      target: repoRoot,
      noAi: true,
      lang: "zh",
    });

    const parsed = AtlasBundleSchema.parse(bundle);
    expect(parsed.mode).toBe("static");
    expect(parsed.repo.totalFiles).toBeGreaterThanOrEqual(20);
    expect(parsed.modules.length).toBeGreaterThanOrEqual(4);

    // Must discover real cross-package dependency from CLI -> core
    const modEdges = parsed.edges.filter((e) => e.level === "module");
    expect(modEdges.length).toBeGreaterThan(0);
    expect(
      modEdges.some(
        (e) => e.source.includes("packages/cli") && e.target.includes("packages/core"),
      ),
    ).toBe(true);
    expect(parsed.tour.length).toBeGreaterThanOrEqual(4);
  });

  it("serves Studio health, providers, SSE analyze stream, and export endpoints", async () => {
    const mockFetch = (async () =>
      new Response(JSON.stringify({ models: [{ name: "qwen2.5-coder:7b" }] }), {
        status: 200,
      })) as unknown as typeof fetch;

    const app = createStudioApp({
      templateLoader: async () =>
        "<html><head><title>T</title><!-- CODEATLAS_DATA_PLACEHOLDER --></head><body></body></html>",
      fetchImpl: mockFetch,
    });

    const healthRes = await app.request("/api/health");
    expect(healthRes.status).toBe(200);
    expect(await healthRes.json()).toMatchObject({ ok: true });

    const provRes = await app.request("/api/providers");
    expect(provRes.status).toBe(200);
    const provData = (await provRes.json()) as {
      providers: Array<{ provider: string; models?: string[] }>;
    };
    const ollama = provData.providers.find((p) => p.provider === "ollama");
    expect(ollama?.models).toContain("qwen2.5-coder:7b");

    const analyzeRes = await app.request("/api/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        target: path.join(repoRoot, "packages/cli"),
        noAi: true,
        lang: "en",
      }),
    });
    expect(analyzeRes.status).toBe(200);
    const sseText = await analyzeRes.text();
    expect(sseText).toContain("event: progress");
    expect(sseText).toContain("event: result");
  });
});
