import { describe, expect, it } from "vitest";
import {
  AtlasBundleSchema,
  buildHeuristicTour,
  createLLMProvider,
  enrichBundleWithLLM,
  generateArchitectureMarkdown,
  generateMermaidArchitecture,
  injectBundleIntoHtml,
  type AtlasBundle,
} from "@codeatlas/core";

function createSampleBundle(): AtlasBundle {
  const modules: AtlasBundle["modules"] = [
    {
      id: "src/cli",
      name: "src/cli",
      displayName: "cli",
      path: "src/cli",
      description: "CLI entry",
      role: "cli",
      languages: ["typescript"],
      fileIds: ["src/cli/index.ts"],
      fileCount: 1,
      loc: 25,
      inDegree: 0,
      outDegree: 1,
      centrality: 0.3,
      isEntryPoint: true,
      inCycle: false,
      keyFiles: ["src/cli/index.ts"],
    },
    {
      id: "src/core",
      name: "src/core",
      displayName: "core",
      path: "src/core",
      description: "Core engine",
      role: "core",
      languages: ["typescript"],
      fileIds: ["src/core/engine.ts"],
      fileCount: 1,
      loc: 80,
      inDegree: 1,
      outDegree: 0,
      centrality: 1,
      isEntryPoint: false,
      inCycle: false,
      keyFiles: ["src/core/engine.ts"],
    },
  ];
  const files: AtlasBundle["files"] = [
    {
      id: "src/cli/index.ts",
      path: "src/cli/index.ts",
      name: "index.ts",
      moduleId: "src/cli",
      language: "typescript",
      loc: 25,
      sizeBytes: 512,
      isEntryPoint: true,
      inDegree: 0,
      outDegree: 1,
      centrality: 0.3,
      symbols: [{ name: "runCli", kind: "function", line: 3 }],
      externalDeps: ["commander"],
      excerpt: `const x = "</script><script>alert(1)</script>";\nexport function runCli() {}`,
      lineCount: 12,
    },
    {
      id: "src/core/engine.ts",
      path: "src/core/engine.ts",
      name: "engine.ts",
      moduleId: "src/core",
      language: "typescript",
      loc: 80,
      sizeBytes: 2048,
      isEntryPoint: false,
      inDegree: 1,
      outDegree: 0,
      centrality: 1,
      symbols: [{ name: "analyze", kind: "function", line: 1 }],
      externalDeps: [],
      excerpt: `export function analyze() { return true; }`,
      lineCount: 40,
    },
  ];
  const edges: AtlasBundle["edges"] = [
    {
      id: "m-edge-0",
      source: "src/cli",
      target: "src/core",
      level: "module",
      weight: 1,
      isCycle: false,
    },
  ];
  const languages: AtlasBundle["repo"]["languages"] = [
    { language: "typescript", fileCount: 2, loc: 105, share: 1 },
  ];
  const heuristic = buildHeuristicTour({
    repoName: "sample-repo",
    modules,
    files,
    edges,
    cycles: [],
    languages,
    lang: "en",
  });

  return AtlasBundleSchema.parse({
    schemaVersion: "1.0.0",
    generatedAt: new Date().toISOString(),
    mode: "static",
    language: "en",
    repo: {
      name: "sample-repo",
      source: "/repo/sample",
      languages,
      totalFiles: 2,
      totalLoc: 105,
    },
    modules,
    files,
    edges,
    cycles: [],
    tour: heuristic.tour,
    overview: heuristic.overview,
    diagnostics: { warnings: [], durationMs: 12 },
  });
}

describe("Multi-LLM adapters, hallucination guardrails, and exporters", () => {
  it("supports OpenAI, Anthropic, Gemini, and Ollama providers via native fetch", async () => {
    const payload = JSON.stringify({ ok: true });

    const cases = [
      {
        provider: "openai" as const,
        apiKey: "test-key",
        response: { choices: [{ message: { content: payload } }], usage: { prompt_tokens: 10, completion_tokens: 5 } },
      },
      {
        provider: "anthropic" as const,
        apiKey: "test-key",
        response: { content: [{ type: "text", text: payload }], usage: { input_tokens: 12, output_tokens: 6 } },
      },
      {
        provider: "gemini" as const,
        apiKey: "test-key",
        response: { candidates: [{ content: { parts: [{ text: payload }] } }], usageMetadata: { promptTokenCount: 8, candidatesTokenCount: 4 } },
      },
      {
        provider: "ollama" as const,
        apiKey: undefined,
        response: { message: { content: payload }, prompt_eval_count: 15, eval_count: 7 },
      },
    ];

    for (const c of cases) {
      const mockFetch = (async () =>
        new Response(JSON.stringify(c.response), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        })) as unknown as typeof fetch;

      const llm = createLLMProvider({ provider: c.provider, apiKey: c.apiKey }, mockFetch);
      const res = await llm.completeJson([{ role: "user", content: "hello" }]);
      expect(res.parsed).toEqual({ ok: true });
      expect(res.provider).toBe(c.provider);
    }
  });

  it("prunes hallucinated module/file references from LLM output while preserving verified steps", async () => {
    const bundle = createSampleBundle();
    const llmPayload = {
      overview: {
        summary: "Clean two-layer CLI + Core engine architecture.",
        architectureStyle: "Layered CLI",
        keyInsights: ["Strict one-way dependency from CLI to Core."],
      },
      modules: [
        { id: "src/cli", displayName: "CLI Entry", description: "Parses flags and delegates.", layer: "Entry" },
        { id: "src/hallucinated", displayName: "Ghost", description: "Does not exist" },
      ],
      tour: [
        {
          title: "Start at CLI",
          summary: "Entry point walkthrough",
          explanation: "CLI calls core engine.",
          moduleIds: ["src/cli", "src/hallucinated"],
          focusFile: "src/cli/index.ts",
          lineStart: 1,
          lineEnd: 999, // should be clamped to lineCount (12)
          keyTakeaways: ["Delegates to src/core"],
        },
        {
          title: "Hallucinated Step",
          summary: "Should be dropped",
          explanation: "Only references nonexistent module.",
          moduleIds: ["src/does-not-exist"],
          focusFile: "src/nope.ts",
          keyTakeaways: [],
        },
      ],
    };

    const mockFetch = (async () =>
      new Response(
        JSON.stringify({ message: { content: JSON.stringify(llmPayload) } }),
        { status: 200 },
      )) as unknown as typeof fetch;

    const enriched = await enrichBundleWithLLM({
      bundle,
      llmConfig: { provider: "ollama", model: "qwen2.5-coder:7b" },
      lang: "en",
      fetchImpl: mockFetch,
    });

    expect(enriched.mode).toBe("ai");
    expect(enriched.tour).toHaveLength(1);
    expect(enriched.tour[0]!.moduleIds).toEqual(["src/cli"]);
    expect(enriched.tour[0]!.lineRange).toEqual({ start: 1, end: 12 });
    expect(enriched.diagnostics.warnings.some((w) => w.includes("pruned"))).toBe(true);
  });

  it("gracefully falls back to deterministic static tour when LLM fails", async () => {
    const bundle = createSampleBundle();
    const failingFetch = (async () =>
      new Response("Service Unavailable", { status: 503 })) as unknown as typeof fetch;

    const result = await enrichBundleWithLLM({
      bundle,
      llmConfig: { provider: "ollama" },
      lang: "en",
      fetchImpl: failingFetch,
    });

    expect(result.mode).toBe("static");
    expect(result.tour.length).toBeGreaterThan(0);
    expect(result.diagnostics.warnings.some((w) => w.includes("fell back"))).toBe(true);
  });

  it("generates syntax-safe Mermaid, Markdown, and XSS-escaped standalone HTML", () => {
    const bundle = createSampleBundle();
    const mermaid = generateMermaidArchitecture(bundle);
    expect(mermaid).toContain("flowchart TD");
    expect(mermaid).toContain("M0 --> M1");

    const md = generateArchitectureMarkdown(bundle);
    expect(md).toContain("# sample-repo");
    expect(md).toContain("```mermaid");

    const html = injectBundleIntoHtml(
      "<html><head><title>Old</title><!-- CODEATLAS_DATA_PLACEHOLDER --></head><body></body></html>",
      bundle,
    );
    expect(html).toContain("<title>CodeAtlas — sample-repo</title>");
    expect(html).toContain("window.__CODEATLAS_DATA__ =");
    // Raw </script> inside analyzed code must be escaped as \u003c/script\u003e
    expect(html).not.toContain("</script><script>alert(1)</script>");
    expect(html).toContain("\\u003c/script\\u003e");
  });
});
