import { describe, expect, it } from "vitest";
import {
  GoAnalyzer,
  PythonAnalyzer,
  RustAnalyzer,
  TypeScriptAnalyzer,
  buildRepoAnalysisContext,
  detectLanguageFromPath,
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

describe("Multi-language static analyzers", () => {
  it("resolves TypeScript ESM .js imports, tsconfig aliases, workspace packages, and symbols", () => {
    const files: ScannedFile[] = [
      makeFile(
        "tsconfig.json",
        `{
          // JSONC comment should be stripped cleanly
          "compilerOptions": { "baseUrl": ".", "paths": { "@/*": ["src/*"] } }
        }`,
      ),
      makeFile("packages/shared/package.json", `{ "name": "@demo/shared" }`),
      makeFile("packages/shared/src/index.ts", `export interface Config { debug: boolean; }\nexport const VERSION = "1.0";`),
      makeFile("src/utils/math.ts", `export function add(a: number, b: number) { return a + b; }`),
      makeFile(
        "src/app.ts",
        `import { add } from "./utils/math.js";
import type { Config } from "@demo/shared";
import { helper } from "@/utils/math";
import express from "express";

export class AppServer {
  run(c: Config) { return add(1, 2) + Number(c.debug) + Number(Boolean(express)) + Number(Boolean(helper)); }
}
`,
      ),
    ];

    const ctx = buildRepoAnalysisContext("/repo", files);
    const analyzer = new TypeScriptAnalyzer();
    const res = analyzer.analyze(files[4]!, ctx);

    const resolvedPaths = res.imports.filter((i) => !i.isExternal).map((i) => i.resolvedPath);
    expect(resolvedPaths).toContain("src/utils/math.ts");
    expect(resolvedPaths).toContain("packages/shared/src/index.ts");

    const external = res.imports.filter((i) => i.isExternal).map((i) => i.specifier);
    expect(external).toContain("express");
    expect(res.symbols).toEqual(
      expect.arrayContaining([expect.objectContaining({ name: "AppServer", kind: "class", line: 6 })]),
    );
  });

  it("resolves Python relative/absolute imports and ignores docstring false positives", () => {
    const files: ScannedFile[] = [
      makeFile("pkg/__init__.py", ""),
      makeFile("pkg/db.py", `class Database:\n    pass\n`),
      makeFile(
        "pkg/service/worker.py",
        `"""
Example docstring:
import fake_not_real
from ..db import ignored_inside_docstring
"""
import os
from ..db import Database
from pkg import db

async def run_worker():
    return Database()

def _private_helper():
    pass
`,
      ),
    ];

    const ctx = buildRepoAnalysisContext("/repo", files);
    const analyzer = new PythonAnalyzer();
    const res = analyzer.analyze(files[2]!, ctx);

    expect(res.imports.some((i) => i.specifier === "fake_not_real")).toBe(false);
    expect(res.imports.filter((i) => i.resolvedPath === "pkg/db.py").length).toBeGreaterThanOrEqual(1);
    expect(res.imports.some((i) => i.specifier === "os" && i.isExternal)).toBe(true);
    expect(res.symbols).toEqual([
      expect.objectContaining({ name: "run_worker", kind: "function" }),
    ]);
  });

  it("resolves Go module internal package imports and exported symbols", () => {
    const files: ScannedFile[] = [
      makeFile("go.mod", "module github.com/acme/demo\n\ngo 1.22\n"),
      makeFile("internal/store/store.go", "package store\ntype Store struct{}\nfunc NewStore() *Store { return nil }\n"),
      makeFile(
        "cmd/server/main.go",
        `package main
import (
  "fmt"
  // commented out: "github.com/acme/demo/ghost"
  "github.com/acme/demo/internal/store"
)
func StartServer() {
  fmt.Println(store.NewStore())
}
`,
      ),
    ];

    const ctx = buildRepoAnalysisContext("/repo", files);
    const analyzer = new GoAnalyzer();
    const res = analyzer.analyze(files[2]!, ctx);

    expect(res.imports.some((i) => i.resolvedPath === "internal/store/store.go")).toBe(true);
    expect(res.imports.some((i) => i.specifier === "fmt" && i.isExternal)).toBe(true);
    expect(res.imports.some((i) => i.specifier.includes("ghost"))).toBe(false);
    expect(res.symbols).toEqual([
      expect.objectContaining({ name: "StartServer", kind: "function" }),
    ]);
  });

  it("resolves Rust mod declarations, crate:: imports, and pub symbols", () => {
    const files: ScannedFile[] = [
      makeFile("Cargo.toml", `[package]\nname = "atlas-rs"\nversion = "0.1.0"\n`),
      makeFile("src/engine.rs", `pub struct Engine;\npub fn boot() -> Engine { Engine }\n`),
      makeFile(
        "src/lib.rs",
        `mod engine;
use crate::engine::boot;
use serde::Serialize;

pub trait Runner {
    fn execute(&self);
}
`,
      ),
    ];

    const ctx = buildRepoAnalysisContext("/repo", files);
    const analyzer = new RustAnalyzer();
    const res = analyzer.analyze(files[2]!, ctx);

    expect(res.imports.some((i) => i.resolvedPath === "src/engine.rs")).toBe(true);
    expect(res.imports.some((i) => i.specifier === "serde" && i.isExternal)).toBe(true);
    expect(res.symbols).toEqual([
      expect.objectContaining({ name: "Runner", kind: "trait" }),
    ]);
  });
});
