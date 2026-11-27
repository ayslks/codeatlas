import { describe, expect, it } from "vitest";
import {
  buildArchitectureGraph,
  buildRepoAnalysisContext,
  computeCentrality,
  createDefaultAnalyzerRegistry,
  detectLanguageFromPath,
  findCycles,
  type ScannedFile,
} from "@codeatlas/core";

function makeFile(filePath: string, content: string): ScannedFile {
  const lines = content.split("\n");
  return {
    path: filePath,
    absPath: `/repo/${filePath}`,
    name: filePath.split("/").pop() ?? filePath,
    language: detectLanguageFromPath(filePath),
    content,
    loc: lines.filter((l) => l.trim().length > 0).length,
    lineCount: lines.length,
    sizeBytes: Buffer.byteLength(content, "utf8"),
  };
}

describe("Graph metrics and architecture clustering", () => {
  it("detects clean DAG vs multi-node circular dependencies using Tarjan SCC", () => {
    expect(
      findCycles(
        ["a", "b", "c"],
        [
          { source: "a", target: "b" },
          { source: "b", target: "c" },
        ],
      ),
    ).toEqual([]);

    const cycles = findCycles(
      ["a", "b", "c", "d"],
      [
        { source: "a", target: "b" },
        { source: "b", target: "c" },
        { source: "c", target: "a" },
        { source: "c", target: "d" },
      ],
    );
    expect(cycles).toEqual([["a", "b", "c"]]);
  });

  it("assigns highest centrality to hub nodes with many incoming dependencies", () => {
    const scores = computeCentrality(
      ["cli", "web", "worker", "core"],
      [
        { source: "cli", target: "core" },
        { source: "web", target: "core" },
        { source: "worker", target: "core" },
      ],
    );
    expect(scores.get("core")).toBe(1);
    expect(scores.get("core")!).toBeGreaterThan(scores.get("cli")!);
  });

  it("clusters modules, computes module edges, and flags circular module dependencies", () => {
    const files: ScannedFile[] = [
      makeFile("src/cli/main.ts", `import { runEngine } from "../engine/core.js";\nexport function main() { runEngine(); }`),
      makeFile("src/engine/core.ts", `import { format } from "../formatter/render.js";\nexport function runEngine() { return format("ok"); }`),
      makeFile("src/formatter/render.ts", `import { runEngine } from "../engine/core.js";\nexport function format(s: string) { return s + typeof runEngine; }`),
    ];

    const ctx = buildRepoAnalysisContext("/repo", files);
    const analysis = createDefaultAnalyzerRegistry().analyzeAll(files, ctx);
    const graph = buildArchitectureGraph(files, analysis);

    expect(graph.modules.map((m) => m.id).sort()).toEqual([
      "src/cli",
      "src/engine",
      "src/formatter",
    ]);
    expect(graph.cycles).toEqual([["src/engine", "src/formatter"]]);

    const engineMod = graph.modules.find((m) => m.id === "src/engine")!;
    expect(engineMod.inCycle).toBe(true);
    const cliMod = graph.modules.find((m) => m.id === "src/cli")!;
    expect(cliMod.isEntryPoint).toBe(true);
    expect(cliMod.inCycle).toBe(false);
  });
});
