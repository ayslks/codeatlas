import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import ignore from "ignore";
import type { LanguageId } from "../schema.js";

const execFileAsync = promisify(execFile);

export interface PreparedRepo {
  rootDir: string;
  repoName: string;
  source: string;
  isRemote: boolean;
  commitHash?: string;
  defaultBranch?: string;
  cleanup: () => Promise<void>;
}

export interface ScannedFile {
  path: string; // POSIX relative path e.g. "packages/core/src/index.ts"
  absPath: string;
  name: string;
  language: LanguageId;
  content: string;
  loc: number;
  lineCount: number;
  sizeBytes: number;
}

export interface ScanResult {
  files: ScannedFile[];
  warnings: string[];
  readmeContent?: string;
}

const ALWAYS_IGNORED_DIRS = new Set([
  ".git",
  ".hg",
  ".svn",
  "node_modules",
  "dist",
  "build",
  "out",
  ".next",
  ".nuxt",
  ".svelte-kit",
  ".turbo",
  ".cache",
  ".parcel-cache",
  "coverage",
  ".venv",
  "venv",
  "env",
  "__pycache__",
  ".mypy_cache",
  ".pytest_cache",
  ".ruff_cache",
  "target",
  "vendor",
  ".idea",
  ".vscode",
  ".codeatlas-demo",
  ".codeatlas-out",
]);

const ALWAYS_IGNORED_FILES = new Set([
  "package-lock.json",
  "yarn.lock",
  "pnpm-lock.yaml",
  "bun.lockb",
  "bun.lock",
  "Cargo.lock",
  "poetry.lock",
  "uv.lock",
  "go.sum",
  "composer.lock",
  "Gemfile.lock",
  ".DS_Store",
  "Thumbs.db",
]);

const BINARY_EXTENSIONS = new Set([
  ".png", ".jpg", ".jpeg", ".gif", ".webp", ".ico", ".bmp", ".svg", ".avif",
  ".mp4", ".mp3", ".wav", ".mov", ".avi", ".webm", ".ogg",
  ".pdf", ".zip", ".tar", ".gz", ".7z", ".rar", ".jar", ".war",
  ".woff", ".woff2", ".ttf", ".eot", ".otf",
  ".exe", ".dll", ".so", ".dylib", ".bin", ".wasm", ".pyc", ".pyo",
  ".db", ".sqlite", ".sqlite3", ".parquet",
]);

export function detectLanguageFromPath(filePath: string): LanguageId {
  const ext = path.extname(filePath).toLowerCase();
  switch (ext) {
    case ".ts":
    case ".tsx":
    case ".mts":
    case ".cts":
      return "typescript";
    case ".js":
    case ".jsx":
    case ".mjs":
    case ".cjs":
      return "javascript";
    case ".py":
    case ".pyi":
      return "python";
    case ".go":
      return "go";
    case ".rs":
      return "rust";
    case ".json":
    case ".jsonc":
      return "json";
    case ".yml":
    case ".yaml":
      return "yaml";
    case ".md":
    case ".mdx":
      return "markdown";
    case ".css":
    case ".scss":
    case ".less":
      return "css";
    case ".html":
    case ".htm":
      return "html";
    default:
      return "other";
  }
}

export function isSourceCodeLanguage(lang: LanguageId): boolean {
  return (
    lang === "typescript" ||
    lang === "javascript" ||
    lang === "python" ||
    lang === "go" ||
    lang === "rust"
  );
}

export function isTestFilePath(posixPath: string): boolean {
  const lower = posixPath.toLowerCase();
  const base = path.posix.basename(lower);
  return (
    lower.includes("/__tests__/") ||
    lower.startsWith("test/") ||
    lower.startsWith("tests/") ||
    lower.includes("/test/") ||
    lower.includes("/tests/") ||
    base.includes(".test.") ||
    base.includes(".spec.") ||
    base.endsWith("_test.go") ||
    base.startsWith("test_") && base.endsWith(".py") ||
    base.endsWith("_test.py")
  );
}

export function parseRemoteTarget(target: string): { cloneUrl: string; repoName: string; displaySource: string } | null {
  const trimmed = target.trim();

  // Full HTTPS / SSH git URL
  if (/^https?:\/\/(www\.)?github\.com\/[^/\s]+\/[^/\s]+/i.test(trimmed)) {
    const cleaned = trimmed.replace(/\/+$/, "").replace(/\.git$/i, "");
    const parts = cleaned.split("/");
    const owner = parts[parts.length - 2] ?? "repo";
    const repo = parts[parts.length - 1] ?? "project";
    return {
      cloneUrl: `${cleaned}.git`,
      repoName: `${owner}/${repo}`,
      displaySource: cleaned,
    };
  }

  if (/^https?:\/\/.+\.git$/i.test(trimmed) || /^git@.+:.+\.git$/i.test(trimmed)) {
    const repo = trimmed.split("/").pop()?.replace(/\.git$/i, "") ?? "repository";
    return {
      cloneUrl: trimmed,
      repoName: repo,
      displaySource: trimmed,
    };
  }

  // Shorthand owner/repo (avoid matching Windows drive paths or relative paths)
  if (/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(trimmed) && !trimmed.startsWith(".")) {
    return {
      cloneUrl: `https://github.com/${trimmed}.git`,
      repoName: trimmed,
      displaySource: `https://github.com/${trimmed}`,
    };
  }

  return null;
}

async function readGitMeta(dir: string): Promise<{ commitHash?: string; defaultBranch?: string }> {
  try {
    const [hashRes, branchRes] = await Promise.all([
      execFileAsync("git", ["-C", dir, "rev-parse", "--short", "HEAD"], { timeout: 5_000 }),
      execFileAsync("git", ["-C", dir, "rev-parse", "--abbrev-ref", "HEAD"], { timeout: 5_000 }),
    ]);
    return {
      commitHash: hashRes.stdout.trim() || undefined,
      defaultBranch: branchRes.stdout.trim() || undefined,
    };
  } catch {
    return {};
  }
}

export async function prepareRepository(
  target: string,
  options?: { branch?: string },
): Promise<PreparedRepo> {
  // Check local filesystem first if path exists
  const resolvedLocal = path.resolve(target);
  let existsLocally = false;
  try {
    const stat = await fs.stat(resolvedLocal);
    existsLocally = stat.isDirectory();
  } catch {
    existsLocally = false;
  }

  if (existsLocally) {
    const gitMeta = await readGitMeta(resolvedLocal);
    return {
      rootDir: resolvedLocal,
      repoName: path.basename(resolvedLocal),
      source: resolvedLocal,
      isRemote: false,
      ...gitMeta,
      cleanup: async () => {},
    };
  }

  const remote = parseRemoteTarget(target);
  if (!remote) {
    throw new Error(
      `Target "${target}" is neither an existing local directory nor a valid GitHub repository URL/shorthand (owner/repo).`,
    );
  }

  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "codeatlas-"));
  const cloneArgs = ["clone", "--depth", "1", "--single-branch"];
  if (options?.branch) {
    cloneArgs.push("--branch", options.branch);
  }
  cloneArgs.push(remote.cloneUrl, tempDir);

  try {
    await execFileAsync("git", cloneArgs, {
      timeout: 120_000,
      env: { ...process.env, GIT_TERMINAL_PROMPT: "0" },
    });
  } catch (err) {
    await fs.rm(tempDir, { recursive: true, force: true }).catch(() => {});
    const message = err instanceof Error ? err.message : String(err);
    throw new Error(`Failed to clone ${remote.cloneUrl}: ${message}`);
  }

  const gitMeta = await readGitMeta(tempDir);
  return {
    rootDir: tempDir,
    repoName: remote.repoName,
    source: remote.displaySource,
    isRemote: true,
    ...gitMeta,
    cleanup: async () => {
      await fs.rm(tempDir, { recursive: true, force: true }).catch(() => {});
    },
  };
}

function countLoc(content: string): { loc: number; lineCount: number } {
  const lines = content.split(/\r?\n/);
  let loc = 0;
  for (const line of lines) {
    if (line.trim().length > 0) loc++;
  }
  return { loc, lineCount: lines.length };
}

function isProbablyBinary(buf: Buffer): boolean {
  const sampleLen = Math.min(buf.length, 4096);
  for (let i = 0; i < sampleLen; i++) {
    if (buf[i] === 0) return true;
  }
  return false;
}

export async function scanRepositoryFiles(
  rootDir: string,
  options?: {
    maxFiles?: number;
    maxFileSizeBytes?: number;
    includeTests?: boolean;
  },
): Promise<ScanResult> {
  const maxFiles = options?.maxFiles ?? 600;
  const maxFileSizeBytes = options?.maxFileSizeBytes ?? 512 * 1024;
  const includeTests = options?.includeTests ?? false;
  const warnings: string[] = [];

  const ig = ignore();
  try {
    const gitignoreRaw = await fs.readFile(path.join(rootDir, ".gitignore"), "utf8");
    ig.add(gitignoreRaw);
  } catch {
    // No root .gitignore
  }

  interface Candidate {
    relPosix: string;
    absPath: string;
    name: string;
    language: LanguageId;
    sizeBytes: number;
    priority: number;
  }

  const candidates: Candidate[] = [];
  let readmePath: string | undefined;

  async function walk(currentDir: string, relPrefix: string): Promise<void> {
    let entries;
    try {
      entries = await fs.readdir(currentDir, { withFileTypes: true });
    } catch {
      return;
    }

    for (const entry of entries) {
      const name = entry.name;
      const relPosix = relPrefix ? `${relPrefix}/${name}` : name;
      const absPath = path.join(currentDir, name);

      if (entry.isDirectory()) {
        if (ALWAYS_IGNORED_DIRS.has(name)) continue;
        if (ig.ignores(`${relPosix}/`)) continue;
        await walk(absPath, relPosix);
        continue;
      }

      if (!entry.isFile()) continue;
      if (ALWAYS_IGNORED_FILES.has(name)) continue;
      if (ig.ignores(relPosix)) continue;

      const ext = path.extname(name).toLowerCase();
      if (BINARY_EXTENSIONS.has(ext)) continue;

      if (!readmePath && /^readme(\.(md|txt|rst))?$/i.test(name) && !relPrefix) {
        readmePath = absPath;
      }

      if (!includeTests && isTestFilePath(relPosix)) continue;

      let stat;
      try {
        stat = await fs.stat(absPath);
      } catch {
        continue;
      }

      if (stat.size > maxFileSizeBytes) {
        warnings.push(`Skipped large file (${Math.round(stat.size / 1024)}KB): ${relPosix}`);
        continue;
      }

      const language = detectLanguageFromPath(relPosix);
      // Prioritize primary source code files over docs/config files
      const priority = isSourceCodeLanguage(language)
        ? 0
        : language === "json" || language === "yaml"
          ? 1
          : 2;

      candidates.push({
        relPosix,
        absPath,
        name,
        language,
        sizeBytes: stat.size,
        priority,
      });
    }
  }

  await walk(rootDir, "");

  candidates.sort((a, b) => {
    if (a.priority !== b.priority) return a.priority - b.priority;
    return a.relPosix.localeCompare(b.relPosix);
  });

  let selected = candidates;
  if (candidates.length > maxFiles) {
    warnings.push(
      `Repository contains ${candidates.length} scannable files; capped at ${maxFiles} (prioritizing source files). Use --max-files to adjust.`,
    );
    selected = candidates.slice(0, maxFiles);
  }

  const files: ScannedFile[] = [];
  for (const c of selected) {
    try {
      const buf = await fs.readFile(c.absPath);
      if (isProbablyBinary(buf)) continue;
      const content = buf.toString("utf8");
      const { loc, lineCount } = countLoc(content);
      files.push({
        path: c.relPosix,
        absPath: c.absPath,
        name: c.name,
        language: c.language,
        content,
        loc,
        lineCount,
        sizeBytes: c.sizeBytes,
      });
    } catch {
      // Ignore unreadable files
    }
  }

  let readmeContent: string | undefined;
  if (readmePath) {
    try {
      readmeContent = (await fs.readFile(readmePath, "utf8")).slice(0, 12_000);
    } catch {
      // ignore
    }
  }

  return { files, warnings, readmeContent };
}
