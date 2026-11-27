<div align="center">

# CodeAtlas

**Local-first interactive codebase architecture canvas & 15-minute progressive source code tour — backed by real static dependency analysis, zero hallucinations, and zero API key required.**

<p>
  <a href="./README.md"><strong>English</strong></a> ·
  <a href="./README.zh-CN.md">简体中文</a>
</p>

<p>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/License-MIT-blue.svg" alt="MIT License" /></a>
  <img src="https://img.shields.io/badge/Node-%3E%3D20.0.0-brightgreen.svg" alt="Node >= 20" />
  <img src="https://img.shields.io/badge/Offline-Zero%20API%20Key-10b981.svg" alt="Zero API Key Offline" />
  <img src="https://img.shields.io/badge/Languages-TS%20%7C%20JS%20%7C%20Python%20%7C%20Go%20%7C%20Rust-6366f1.svg" alt="Supported Languages" />
  <img src="https://img.shields.io/badge/LLM-OpenAI%20%7C%20Claude%20%7C%20Gemini%20%7C%20Ollama-0ea5e9.svg" alt="Multi-LLM" />
</p>

<br />

<img src="./docs/demo.gif" alt="CodeAtlas 15-second interactive demo" width="100%" />

<p><em>Zero-Key Static Analysis → Interactive React Flow Architecture Canvas → Synced Progressive Code Tour → Syntax-Highlighted Code Inspector → File-Level Graph</em></p>

</div>

---

## Why CodeAtlas?

Most "repo-to-diagram" tools feed a file tree and README to an LLM and ask it to *guess* how modules connect — producing hallucinated arrows, broken Mermaid syntax, and requiring cloud tokens that can't touch private repositories.

**CodeAtlas flips the pipeline:**

- **Static Analysis First (Zero Hallucinations)** — Parses real imports, `tsconfig.json` aliases, monorepo workspaces, `go.mod`, `Cargo.toml`, Python relative imports, exported symbols, PageRank centrality hubs, and Tarjan SCC circular dependencies. Every arrow on the graph is 100% ground truth.
- **Works Out of the Box with Zero API Key** — Run locally on any folder or GitHub repository with `--no-ai` to immediately get an interactive architecture graph, cycle diagnostics, and a deterministic progressive code tour.
- **Synced Canvas + 15-Minute Code Tour** — Press `→` / `←` (or click **Next**) to smoothly spotlight active modules and animated call paths on the architecture canvas while reading the exact highlighted lines of real source code.
- **Multi-LLM Semantic Layer with Ground-Truth Guardrails** — Optionally connect **OpenAI** (or any OpenAI-compatible API like DeepSeek, OpenRouter, Groq, vLLM), **Anthropic Claude**, **Google Gemini**, or **local Ollama**. All AI outputs are Zod-validated against real module IDs and file paths — invalid references are automatically pruned, and failures gracefully fall back to static mode.
- **Three Delivery Modes in One Tool**:
  1. **Self-Contained Single-File HTML (`codeatlas.html`)** — Open offline anywhere or publish directly to GitHub Pages.
  2. **Verified `ARCHITECTURE.md`** — Drop-in README documentation with syntax-safe Mermaid diagrams.
  3. **Local Web Studio (`codeatlas serve`)** — Interactive browser studio with live SSE progress streaming and automatic local Ollama model discovery.

---

## Comparison

| Capability | **CodeAtlas** | Cloud Wiki / Tree-to-Mermaid Tools |
| :--- | :---: | :---: |
| 100% real static import graph (no guessed arrows) | ✅ | ❌ |
| Works completely offline with **zero API key** | ✅ | ❌ |
| Safe for private & local repositories (local-first) | ✅ | ⚠️ Cloud token required |
| Circular dependency detection (Tarjan SCC) | ✅ | ❌ |
| Synced interactive graph + step-by-step code tour | ✅ | ❌ |
| Multi-LLM (OpenAI, Claude, Gemini, Local Ollama) | ✅ | ⚠️ Single provider lock-in |
| Single-file HTML + Verified `ARCHITECTURE.md` export | ✅ | ⚠️ Partial |

---

## Quick Start

### 1. Analyze any local directory or GitHub repo (Zero API Key)

```bash
# Analyze the current directory -> .codeatlas-out/codeatlas.html + ARCHITECTURE.md
npx codeatlas analyze . --no-ai --open

# Analyze any GitHub repository (full URL or owner/repo shorthand)
npx codeatlas analyze owner/repo --no-ai --open

# Generate Chinese walkthrough & docs + JSON IR
npx codeatlas analyze . --no-ai --lang zh --format html,md,json
```

### 2. Launch Local Web Studio

```bash
npx codeatlas serve --open
# Opens http://127.0.0.1:4173 — paste any local path or GitHub URL and explore live!
```

### 3. Enable AI-Enhanced Walkthroughs (Optional)

```bash
# 100% local & free via Ollama
npx codeatlas analyze . --provider ollama --model qwen2.5-coder:7b

# OpenAI or any OpenAI-compatible provider (DeepSeek, OpenRouter, Groq, vLLM)
OPENAI_API_KEY=sk-... npx codeatlas analyze . --provider openai --model gpt-4o-mini

# Anthropic Claude
ANTHROPIC_API_KEY=sk-ant-... npx codeatlas analyze . --provider anthropic

# Google Gemini
GEMINI_API_KEY=... npx codeatlas analyze . --provider gemini
```

---

## Supported Languages (v0.1)

| Language | Static Analysis Capabilities |
| :--- | :--- |
| **TypeScript / JavaScript** | TypeScript Compiler API AST (`import`, `export ... from`, `require`, dynamic `import()`), `tsconfig.json` path aliases, monorepo workspace packages, exported symbols |
| **Python** | Relative (`from ..pkg import`) & absolute imports, `__init__.py` & `src/` layouts, docstring/comment stripping, top-level classes & functions |
| **Go** | `go.mod` module resolution, single & grouped `import (...)` blocks, exported `func` / `struct` / `interface` symbols |
| **Rust** | `Cargo.toml` crate resolution, `mod`, `use crate::` / `super::` / `self::`, `pub` structs / enums / traits / functions |
| **Other Languages** | Graceful fallback grouping by directory, LOC metrics, and interactive exploration |

---

## Self-Generated Architecture (Dogfooding)

Generated by running `npm run dogfood` (`codeatlas analyze . --no-ai`) on CodeAtlas itself in **~110ms** — 17 modules, 24 verified cross-module edges, **0 circular dependencies**:

```mermaid
flowchart TD
  subgraph G1["Entry & Interfaces"]
    M1["cli (7 files)"]
    M12["viewer (3 files)"]
    M13["viewer/components (8 files)"]
    M14["viewer/types (1 file)"]
    M15["viewer/utils (2 files)"]
  end
  subgraph G2["Core Engine"]
    M3["core (3 files)"]
    M4["core/analyzers (7 files)"]
    M6["core/graph (1 file)"]
    M9["core/tour (1 file)"]
  end
  subgraph G3["Infrastructure"]
    M5["core/exporters (3 files)"]
    M7["core/ingest (1 file)"]
    M8["core/llm (3 files)"]
  end
  subgraph G4["Shared Foundations"]
    M10["core/types (1 file)"]
  end
  M1 -->|2 imports| M3
  M12 --> M3
  M12 -->|5 imports| M13
  M13 -->|7 imports| M15
  M13 -->|7 imports| M14
  M15 -->|2 imports| M14
  M14 --> M3
  M3 -->|8 imports| M4
  M3 -->|2 imports| M6
  M3 -->|2 imports| M9
  M3 -->|5 imports| M5
  M3 -->|6 imports| M8
  M3 -->|2 imports| M7
  M4 -->|7 imports| M7
  M6 --> M4
  M6 --> M7
  M4 -->|6 imports| M10
  M5 -->|3 imports| M10
  M6 --> M10
  M7 --> M10
  M8 -->|3 imports| M10
  M9 --> M10
```

---

## CLI Reference

```bash
codeatlas analyze <target> [options]   # Default command (or `codeatlas <target>`)
  -o, --out <dir>          Output directory (default: .codeatlas-out)
  -f, --format <list>      Comma-separated: html,md,json (default: html,md)
  --no-ai                  Deterministic offline mode without calling any LLM
  --provider <name>        openai | anthropic | gemini | ollama
  --model <name>           Model name override
  --base-url <url>         Custom OpenAI-compatible or Ollama endpoint
  -b, --branch <name>      Git branch for remote repositories
  --max-files <number>     File cap for very large repos (default: 600)
  --include-tests          Include test files in the architecture graph
  --lang <en|zh>           Tour & documentation language (default: en)
  --open                   Open generated codeatlas.html automatically

codeatlas serve [options]  # Alias: `codeatlas ui`
  -p, --port <number>      Port (default: 4173)
  -H, --host <host>        Host (default: 127.0.0.1)
  --open                   Open Studio in your browser

codeatlas init             # Create a starter .codeatlasrc.json
```

---

## Local Development

```bash
git clone https://github.com/ayslks/codeatlas.git
cd codeatlas
npm install
npm run typecheck
npm run build
npm test
npm run dogfood   # Runs CodeAtlas on itself -> .codeatlas-demo/
```

See [CONTRIBUTING.md](./CONTRIBUTING.md) for adding new language analyzers or contributing improvements.

---

## License

[MIT](./LICENSE)
