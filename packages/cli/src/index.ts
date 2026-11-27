#!/usr/bin/env node
import fs from "node:fs/promises";
import path from "node:path";
import {
  analyzeRepository,
  generateArchitectureMarkdown,
  injectBundleIntoHtml,
  type LLMConfig,
  type LLMProviderId,
} from "@codeatlas/core";
import { Command } from "commander";
import pc from "picocolors";
import { loadRcConfig, writeStarterRcConfig } from "./config.js";
import { openInBrowser, startStudioServer } from "./server.js";
import { loadViewerTemplateHtml } from "./viewerTemplate.js";

interface AnalyzeCliFlags {
  out?: string;
  format?: string;
  open?: boolean;
  ai?: boolean; // Commander converts --no-ai into flags.ai === false
  provider?: string;
  model?: string;
  apiKey?: string;
  baseUrl?: string;
  branch?: string;
  maxFiles?: string;
  includeTests?: boolean;
  lang?: string;
}

const VALID_PROVIDERS = new Set<LLMProviderId>(["openai", "anthropic", "gemini", "ollama"]);
const VALID_FORMATS = new Set(["html", "md", "json"]);

async function runAnalyzeCommand(target: string, flags: AnalyzeCliFlags): Promise<void> {
  const rc = await loadRcConfig(process.cwd());
  const outDir = path.resolve(flags.out ?? rc.outDir ?? ".codeatlas-out");

  const rawFormats = flags.format
    ? flags.format.split(",").map((s) => s.trim().toLowerCase())
    : (rc.formats ?? ["html", "md"]);
  const formats = rawFormats.filter((f) => VALID_FORMATS.has(f));
  if (formats.length === 0) {
    throw new Error(`Invalid --format "${flags.format}". Expected comma-separated list of html, md, json.`);
  }

  const lang = (flags.lang ?? rc.lang ?? "en") === "zh" ? "zh" : "en";
  const maxFiles = flags.maxFiles ? Number.parseInt(flags.maxFiles, 10) : rc.maxFiles;
  const includeTests = flags.includeTests ?? rc.includeTests ?? false;
  const noAi = flags.ai === false;

  let llm: LLMConfig | undefined;
  const requestedProvider = (flags.provider ?? rc.provider) as LLMProviderId | undefined;
  if (!noAi && requestedProvider) {
    if (!VALID_PROVIDERS.has(requestedProvider)) {
      throw new Error(
        `Unsupported provider "${requestedProvider}". Choose from: openai, anthropic, gemini, ollama.`,
      );
    }
    llm = {
      provider: requestedProvider,
      model: flags.model ?? rc.model,
      apiKey: flags.apiKey,
      baseUrl: flags.baseUrl ?? rc.baseUrl,
    };
  }

  console.log("");
  console.log(pc.bold(pc.cyan("CodeAtlas")) + pc.dim(" — Interactive Architecture & Progressive Code Tour"));
  console.log(pc.dim(`Target: ${target}`));
  console.log("");

  const bundle = await analyzeRepository({
    target,
    branch: flags.branch,
    lang,
    noAi,
    llm,
    maxFiles: Number.isFinite(maxFiles) ? maxFiles : undefined,
    includeTests,
    onProgress: (ev) => {
      const pct = String(ev.progress).padStart(3, " ");
      console.log(`  ${pc.cyan(`[${pct}%]`)} ${ev.message}`);
    },
  });

  await fs.mkdir(outDir, { recursive: true });
  const writtenFiles: string[] = [];
  let htmlPath: string | undefined;

  if (formats.includes("html")) {
    const template = await loadViewerTemplateHtml();
    const html = injectBundleIntoHtml(template, bundle);
    htmlPath = path.join(outDir, "codeatlas.html");
    await fs.writeFile(htmlPath, html, "utf8");
    writtenFiles.push(htmlPath);
  }

  if (formats.includes("md")) {
    const md = generateArchitectureMarkdown(bundle);
    const mdPath = path.join(outDir, "ARCHITECTURE.md");
    await fs.writeFile(mdPath, md, "utf8");
    writtenFiles.push(mdPath);
  }

  if (formats.includes("json")) {
    const jsonPath = path.join(outDir, "atlas.json");
    await fs.writeFile(jsonPath, JSON.stringify(bundle, null, 2), "utf8");
    writtenFiles.push(jsonPath);
  }

  const modEdges = bundle.edges.filter((e) => e.level === "module").length;
  console.log("");
  console.log(pc.bold(pc.green("✓ Analysis complete!")));
  console.log(
    `  ${pc.dim("Mode:")}     ${bundle.mode === "ai" ? pc.magenta("AI-Enhanced") : pc.green("Static Verified (Zero-Key)")}`,
  );
  console.log(
    `  ${pc.dim("Graph:")}    ${bundle.modules.length} modules · ${bundle.repo.totalFiles} files · ${bundle.repo.totalLoc.toLocaleString()} LOC · ${modEdges} verified edges`,
  );
  console.log(
    `  ${pc.dim("Cycles:")}   ${bundle.cycles.length === 0 ? pc.green("0 (Clean DAG)") : pc.red(`${bundle.cycles.length} detected`)}`,
  );
  console.log(`  ${pc.dim("Tour:")}     ${bundle.tour.length} progressive walkthrough steps`);
  console.log(`  ${pc.dim("Time:")}     ${bundle.diagnostics.durationMs}ms`);
  console.log("");
  console.log(pc.bold("Generated artifacts:"));
  for (const file of writtenFiles) {
    console.log(`  ${pc.cyan("→")} ${file}`);
  }
  if (bundle.diagnostics.warnings.length > 0) {
    console.log("");
    console.log(pc.yellow("Warnings:"));
    for (const w of bundle.diagnostics.warnings) {
      console.log(`  ${pc.yellow("!")} ${w}`);
    }
  }
  console.log("");

  if (flags.open && htmlPath) {
    openInBrowser(htmlPath);
  }
}

const program = new Command();

program
  .name("codeatlas")
  .description(
    "Local-first interactive codebase architecture atlas and progressive source code tour generator",
  )
  .version("0.1.0");

program
  .command("analyze", { isDefault: true })
  .argument("<target>", "Local directory path, GitHub URL, or owner/repo shorthand")
  .option("-o, --out <dir>", "Output directory for generated files", ".codeatlas-out")
  .option("-f, --format <list>", "Comma-separated formats: html,md,json", "html,md")
  .option("--no-ai", "Force deterministic offline static analysis without calling any LLM")
  .option("--provider <name>", "LLM provider: openai | anthropic | gemini | ollama")
  .option("--model <name>", "Model name override")
  .option("--api-key <key>", "API key override (prefer env vars)")
  .option("--base-url <url>", "Custom API base URL (e.g., DeepSeek, OpenRouter, vLLM, Ollama)")
  .option("-b, --branch <name>", "Git branch for remote repositories")
  .option("--max-files <number>", "Maximum files to scan (default: 600)")
  .option("--include-tests", "Include test files in graph analysis")
  .option("--lang <en|zh>", "Tour & documentation language (en or zh)", "en")
  .option("--open", "Open generated HTML atlas in your default browser")
  .action(async (target: string, flags: AnalyzeCliFlags) => {
    try {
      await runAnalyzeCommand(target, flags);
    } catch (err) {
      console.error(pc.red(`\n✖ ${err instanceof Error ? err.message : String(err)}\n`));
      process.exitCode = 1;
    }
  });

program
  .command("serve")
  .alias("ui")
  .description("Launch the local CodeAtlas Web Studio for interactive repository exploration")
  .option("-p, --port <number>", "Port to bind", "4173")
  .option("-H, --host <host>", "Host interface to bind", "127.0.0.1")
  .option("--open", "Automatically open Studio in your default browser")
  .action(async (opts: { port: string; host: string; open?: boolean }) => {
    const port = Number.parseInt(opts.port, 10) || 4173;
    await startStudioServer({ port, host: opts.host, open: opts.open });
  });

program
  .command("init")
  .description("Create a starter .codeatlasrc.json config in the current directory")
  .action(async () => {
    const created = await writeStarterRcConfig(process.cwd());
    console.log(pc.green(`✓ Created ${created}`));
  });

program.parseAsync(process.argv);
