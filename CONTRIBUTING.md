# Contributing to CodeAtlas

Thank you for your interest in contributing to **CodeAtlas**!

## Development Setup

```bash
git clone https://github.com/ayslks/codeatlas.git
cd codeatlas
npm install
npm run build
npm test
```

## Monorepo Layout

- `packages/core`: Static multi-language analyzers, graph engine (PageRank centrality, Tarjan SCC cycle detection), multi-LLM providers, progressive tour orchestration, and Mermaid/Markdown/HTML exporters.
- `packages/viewer`: React Flow interactive architecture canvas, synced progressive code tour sidebar, syntax-highlighted code inspector, and Web Studio UI (bundled to a single HTML template via `vite-plugin-singlefile`).
- `packages/cli`: Commander CLI (`analyze`, `serve`, `init`) and Hono SSE local Studio server.

## Adding a New Language Analyzer

1. Create a new class implementing `LanguageAnalyzer` in `packages/core/src/analyzers/<lang>.ts`.
2. Register it in `createDefaultAnalyzerRegistry()` inside `packages/core/src/analyzers/registry.ts`.
3. Add unit tests covering import resolution, comment stripping, and exported symbol extraction in `packages/core/test/analyzers.test.ts`.
4. Run `npm run typecheck && npm test && npm run build`.
