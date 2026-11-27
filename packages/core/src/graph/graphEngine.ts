import path from "node:path";
import type { FileAnalysisResult } from "../analyzers/types.js";
import { isSourceCodeLanguage, isTestFilePath, type ScannedFile } from "../ingest/ingest.js";
import type {
  DependencyEdge,
  FileNode,
  LanguageId,
  LanguageStat,
  ModuleNode,
  ModuleRole,
} from "../schema.js";

export interface BuiltGraph {
  modules: ModuleNode[];
  files: FileNode[];
  edges: DependencyEdge[];
  cycles: string[][];
  languages: LanguageStat[];
}

/**
 * Tarjan's Strongly Connected Components algorithm.
 * Returns cycles (SCCs with >= 2 nodes, or self-looping single nodes).
 */
export function findCycles(
  nodeIds: string[],
  edges: Array<{ source: string; target: string }>,
): string[][] {
  const adj = new Map<string, string[]>();
  const selfLoops = new Set<string>();
  for (const id of nodeIds) adj.set(id, []);
  for (const e of edges) {
    if (e.source === e.target) {
      selfLoops.add(e.source);
      continue;
    }
    adj.get(e.source)?.push(e.target);
  }

  let index = 0;
  const indices = new Map<string, number>();
  const lowlink = new Map<string, number>();
  const onStack = new Set<string>();
  const stack: string[] = [];
  const cycles: string[][] = [];

  function strongConnect(v: string): void {
    indices.set(v, index);
    lowlink.set(v, index);
    index++;
    stack.push(v);
    onStack.add(v);

    for (const w of adj.get(v) ?? []) {
      if (!indices.has(w)) {
        strongConnect(w);
        lowlink.set(v, Math.min(lowlink.get(v)!, lowlink.get(w)!));
      } else if (onStack.has(w)) {
        lowlink.set(v, Math.min(lowlink.get(v)!, indices.get(w)!));
      }
    }

    if (lowlink.get(v) === indices.get(v)) {
      const scc: string[] = [];
      let w: string;
      do {
        w = stack.pop()!;
        onStack.delete(w);
        scc.push(w);
      } while (w !== v);

      if (scc.length > 1) {
        cycles.push(scc.sort());
      } else if (scc.length === 1 && selfLoops.has(v)) {
        cycles.push([v]);
      }
    }
  }

  for (const id of nodeIds) {
    if (!indices.has(id)) strongConnect(id);
  }

  return cycles;
}

/**
 * Damped PageRank over dependency edges (nodes depended upon by many others score higher).
 * Returns normalized 0..1 scores.
 */
export function computeCentrality(
  nodeIds: string[],
  edges: Array<{ source: string; target: string; weight?: number }>,
): Map<string, number> {
  const n = nodeIds.length;
  const scores = new Map<string, number>();
  if (n === 0) return scores;

  const outWeights = new Map<string, number>();
  const incoming = new Map<string, Array<{ from: string; weight: number }>>();
  for (const id of nodeIds) {
    scores.set(id, 1 / n);
    outWeights.set(id, 0);
    incoming.set(id, []);
  }

  for (const e of edges) {
    if (e.source === e.target) continue;
    const w = e.weight ?? 1;
    outWeights.set(e.source, (outWeights.get(e.source) ?? 0) + w);
    incoming.get(e.target)?.push({ from: e.source, weight: w });
  }

  const d = 0.85;
  for (let iter = 0; iter < 20; iter++) {
    const next = new Map<string, number>();
    for (const id of nodeIds) {
      let sum = 0;
      for (const inc of incoming.get(id) ?? []) {
        const denom = outWeights.get(inc.from) ?? 1;
        sum += ((scores.get(inc.from) ?? 0) * inc.weight) / denom;
      }
      next.set(id, (1 - d) / n + d * sum);
    }
    for (const [k, v] of next) scores.set(k, v);
  }

  let maxVal = 0;
  for (const v of scores.values()) {
    if (v > maxVal) maxVal = v;
  }
  if (maxVal > 0) {
    for (const [k, v] of scores) {
      scores.set(k, Number((v / maxVal).toFixed(4)));
    }
  }
  return scores;
}

const SOURCE_ROOT_DIRS = new Set(["src", "lib", "app", "pkg", "internal", "cmd", "source"]);
const WORKSPACE_CONTAINERS = new Set(["packages", "apps", "crates", "services", "modules", "libs"]);
const SHARED_TYPES_FILE_RE = /^(schema|types|models|interfaces|constants)\.(ts|tsx|js|jsx|py|go|rs)$/i;

function detectPackageRoots(files: ScannedFile[]): Set<string> {
  const roots = new Set<string>();
  for (const f of files) {
    const base = path.posix.basename(f.path);
    if (
      base === "package.json" ||
      base === "Cargo.toml" ||
      base === "go.mod" ||
      base === "pyproject.toml"
    ) {
      const dir = path.posix.dirname(f.path);
      if (dir !== ".") roots.add(dir);
    }
  }
  return roots;
}

function assignModuleKey(
  filePath: string,
  pkgRoots: Set<string>,
  subdirsUnderSrc: Map<string, Set<string>>,
): string {
  const parts = filePath.split("/");
  if (parts.length === 1) return "root";

  // Check if file belongs to a detected sub-package (e.g. packages/core/...)
  let matchedPkgRoot = "";
  for (const root of pkgRoots) {
    if (filePath.startsWith(`${root}/`) && root.length > matchedPkgRoot.length) {
      matchedPkgRoot = root;
    }
  }

  if (matchedPkgRoot) {
    const rel = filePath.slice(matchedPkgRoot.length + 1);
    const relParts = rel.split("/");
    const first = relParts[0] ?? "";
    const srcRootKey = `${matchedPkgRoot}/${first}`;
    const hasSrcSubdirs = (subdirsUnderSrc.get(srcRootKey)?.size ?? 0) >= 2;

    if (SOURCE_ROOT_DIRS.has(first) && relParts.length >= 3 && hasSrcSubdirs) {
      return `${matchedPkgRoot}/${first}/${relParts[1]}`;
    }
    if (SOURCE_ROOT_DIRS.has(first) && hasSrcSubdirs) {
      const base = relParts[relParts.length - 1] ?? "";
      if (SHARED_TYPES_FILE_RE.test(base)) {
        return `${matchedPkgRoot}/${first}/types`;
      }
      return `${matchedPkgRoot}/${first}`;
    }
    if (!SOURCE_ROOT_DIRS.has(first)) {
      const hasAnySrcSubdirs = Array.from(subdirsUnderSrc.keys()).some(
        (k) => k.startsWith(`${matchedPkgRoot}/`) && (subdirsUnderSrc.get(k)?.size ?? 0) >= 2,
      );
      if (hasAnySrcSubdirs) {
        return `${matchedPkgRoot}/__config__`;
      }
    }
    return matchedPkgRoot;
  }

  const top = parts[0] ?? "root";
  // Workspace container without manifest yet
  if (WORKSPACE_CONTAINERS.has(top) && parts.length >= 2) {
    return `${top}/${parts[1]}`;
  }

  // Standard single-package src/<subdir>
  if (SOURCE_ROOT_DIRS.has(top)) {
    if (parts.length >= 3 && (subdirsUnderSrc.get(top)?.size ?? 0) >= 2) {
      return `${top}/${parts[1]}`;
    }
    if ((subdirsUnderSrc.get(top)?.size ?? 0) >= 2) {
      const base = parts[parts.length - 1] ?? "";
      if (SHARED_TYPES_FILE_RE.test(base)) {
        return `${top}/types`;
      }
    }
    return top;
  }

  return top;
}

function humanizeModuleName(moduleKey: string): string {
  if (moduleKey === "root") return "Root & Config";
  if (moduleKey.endsWith("/__config__")) {
    const stem = moduleKey
      .replace(/\/__config__$/, "")
      .replace(/^(packages|apps|crates|services)\//, "");
    return `${stem} (config)`;
  }
  const cleaned = moduleKey
    .replace(/^(packages|apps|crates|services)\//, "")
    .replace(/\/src(\/|$)/, "/");
  return cleaned.replace(/\/$/, "") || moduleKey;
}

function inferModuleRole(
  moduleKey: string,
  moduleFiles: FileNode[],
  isEntryPoint: boolean,
  inDegree: number,
  outDegree: number,
): ModuleRole {
  const lower = moduleKey.toLowerCase();
  if (moduleFiles.every((f) => isTestFilePath(f.path)) || /(^|\/)(test|tests|__tests__)$/.test(lower)) {
    return "test";
  }
  if (lower === "root" || moduleFiles.every((f) => !isSourceCodeLanguage(f.language))) {
    return "config";
  }
  if (/(^|\/)(cli|cmd|bin)(\/|$)/.test(lower)) return "cli";
  if (/(^|\/)(ui|viewer|web|frontend|components|pages|views)(\/|$)/.test(lower)) return "ui";
  if (isEntryPoint && inDegree === 0 && outDegree > 0) return "entrypoint";
  if (/(^|\/)(shared|common|utils|helpers|types|schema)(\/|$)/.test(lower)) return "shared";
  if (/(^|\/)(infra|db|database|storage|llm|api|network|exporters|ingest)(\/|$)/.test(lower)) {
    return "infrastructure";
  }
  if (/(^|\/)(core|engine|graph|analyzers|domain|kernel)(\/|$)/.test(lower) || inDegree >= 2) {
    return "core";
  }
  return "feature";
}

function detectEntryPointFiles(files: ScannedFile[], inDegrees: Map<string, number>, outDegrees: Map<string, number>): Set<string> {
  const entries = new Set<string>();
  const fileSet = new Set(files.map((f) => f.path));

  // 1. Check package.json bin/main hints
  for (const f of files) {
    if (path.posix.basename(f.path) === "package.json") {
      try {
        const pkg = JSON.parse(f.content) as { bin?: string | Record<string, string>; main?: string };
        const dir = path.posix.dirname(f.path);
        const normDir = dir === "." ? "" : dir;
        const binPaths: string[] = [];
        if (typeof pkg.bin === "string") binPaths.push(pkg.bin);
        else if (pkg.bin && typeof pkg.bin === "object") binPaths.push(...Object.values(pkg.bin));
        if (pkg.main) binPaths.push(pkg.main);

        for (const raw of binPaths) {
          const cleaned = raw.replace(/^\.\//, "").replace(/^dist\//, "src/").replace(/\.js$/, ".ts");
          const candidate = normDir ? `${normDir}/${cleaned}` : cleaned;
          if (fileSet.has(candidate)) entries.add(candidate);
        }
      } catch {
        // ignore
      }
    }
  }

  // 2. Filename & graph degree heuristics
  for (const f of files) {
    if (!isSourceCodeLanguage(f.language)) continue;
    const base = path.posix.basename(f.path).toLowerCase();
    const inDeg = inDegrees.get(f.path) ?? 0;
    const outDeg = outDegrees.get(f.path) ?? 0;
    if (
      /^(main|cli|server|app|__main__)\.(ts|tsx|js|jsx|py|go|rs)$/.test(base) ||
      (/^index\.(ts|tsx|js|jsx)$/.test(base) && inDeg === 0 && outDeg > 0) ||
      (/^lib\.rs$/.test(base) && outDeg > 0)
    ) {
      entries.add(f.path);
    }
  }

  return entries;
}

function buildExcerpt(content: string, maxLines: number): string {
  const lines = content.split(/\r?\n/);
  if (lines.length <= maxLines) return content;
  return `${lines.slice(0, maxLines).join("\n")}\n// ... (${lines.length - maxLines} more lines)`;
}

function buildStaticModuleDescription(
  displayName: string,
  role: ModuleRole,
  files: FileNode[],
  inDeg: number,
  outDeg: number,
): string {
  const topSymbols = files
    .flatMap((f) => f.symbols.map((s) => s.name))
    .slice(0, 5);
  const symbolHint = topSymbols.length > 0 ? ` Key symbols: ${topSymbols.join(", ")}.` : "";
  return `${displayName} (${role}) contains ${files.length} file${files.length === 1 ? "" : "s"} with ${inDeg} incoming and ${outDeg} outgoing module dependencies.${symbolHint}`;
}

export function buildArchitectureGraph(
  files: ScannedFile[],
  analysisResults: FileAnalysisResult[],
  options?: { maxExcerptLines?: number },
): BuiltGraph {
  const maxExcerptLines = options?.maxExcerptLines ?? 240;
  const analysisByPath = new Map<string, FileAnalysisResult>();
  for (const r of analysisResults) analysisByPath.set(r.filePath, r);

  // Precompute subdirs under src-like roots to decide grouping granularity
  const pkgRoots = detectPackageRoots(files);
  const subdirsUnderSrc = new Map<string, Set<string>>();
  for (const f of files) {
    if (!isSourceCodeLanguage(f.language)) continue;
    const parts = f.path.split("/");
    let matchedPkg = "";
    for (const root of pkgRoots) {
      if (f.path.startsWith(`${root}/`) && root.length > matchedPkg.length) {
        matchedPkg = root;
      }
    }
    if (matchedPkg) {
      const relParts = f.path.slice(matchedPkg.length + 1).split("/");
      if (relParts.length >= 3 && SOURCE_ROOT_DIRS.has(relParts[0] ?? "")) {
        const key = `${matchedPkg}/${relParts[0]}`;
        if (!subdirsUnderSrc.has(key)) subdirsUnderSrc.set(key, new Set());
        subdirsUnderSrc.get(key)!.add(relParts[1]!);
      }
    } else if (parts.length >= 3 && SOURCE_ROOT_DIRS.has(parts[0] ?? "")) {
      const key = parts[0]!;
      if (!subdirsUnderSrc.has(key)) subdirsUnderSrc.set(key, new Set());
      subdirsUnderSrc.get(key)!.add(parts[1]!);
    }
  }

  // Assign each file to a module key
  const fileModuleMap = new Map<string, string>();
  for (const f of files) {
    fileModuleMap.set(f.path, assignModuleKey(f.path, pkgRoots, subdirsUnderSrc));
  }

  // Build deduplicated file-level edges
  const fileEdgeMap = new Map<string, { source: string; target: string; specifiers: Set<string> }>();
  const fileInDeg = new Map<string, number>();
  const fileOutDeg = new Map<string, number>();

  for (const f of files) {
    fileInDeg.set(f.path, 0);
    fileOutDeg.set(f.path, 0);
  }

  for (const res of analysisResults) {
    for (const imp of res.imports) {
      if (!imp.resolvedPath || imp.resolvedPath === res.filePath) continue;
      if (!fileModuleMap.has(imp.resolvedPath)) continue;
      const edgeKey = `${res.filePath}->${imp.resolvedPath}`;
      if (!fileEdgeMap.has(edgeKey)) {
        fileEdgeMap.set(edgeKey, {
          source: res.filePath,
          target: imp.resolvedPath,
          specifiers: new Set(),
        });
        fileOutDeg.set(res.filePath, (fileOutDeg.get(res.filePath) ?? 0) + 1);
        fileInDeg.set(imp.resolvedPath, (fileInDeg.get(imp.resolvedPath) ?? 0) + 1);
      }
      fileEdgeMap.get(edgeKey)!.specifiers.add(imp.specifier);
    }
  }

  const fileIds = files.map((f) => f.path);
  const rawFileEdges = Array.from(fileEdgeMap.values());
  const fileCentrality = computeCentrality(fileIds, rawFileEdges);
  const fileCycles = findCycles(fileIds, rawFileEdges);
  const fileCycleSet = new Set<string>();
  for (const cyc of fileCycles) {
    const members = new Set(cyc);
    for (const e of rawFileEdges) {
      if (members.has(e.source) && members.has(e.target)) {
        fileCycleSet.add(`${e.source}->${e.target}`);
      }
    }
  }

  const entryPointFiles = detectEntryPointFiles(files, fileInDeg, fileOutDeg);

  // Build FileNode[]
  const fileNodes: FileNode[] = files.map((f) => {
    const analysis = analysisByPath.get(f.path);
    const externalDeps = Array.from(
      new Set(
        (analysis?.imports ?? [])
          .filter((i) => i.isExternal)
          .map((i) => i.specifier)
          .slice(0, 30),
      ),
    );
    return {
      id: f.path,
      path: f.path,
      name: f.name,
      moduleId: fileModuleMap.get(f.path) ?? "root",
      language: f.language,
      loc: f.loc,
      sizeBytes: f.sizeBytes,
      isEntryPoint: entryPointFiles.has(f.path),
      inDegree: fileInDeg.get(f.path) ?? 0,
      outDegree: fileOutDeg.get(f.path) ?? 0,
      centrality: fileCentrality.get(f.path) ?? 0,
      symbols: analysis?.symbols ?? [],
      externalDeps,
      excerpt: buildExcerpt(f.content, maxExcerptLines),
      lineCount: f.lineCount,
    };
  });

  // Group into ModuleNode[]
  const filesByModule = new Map<string, FileNode[]>();
  for (const fn of fileNodes) {
    if (!filesByModule.has(fn.moduleId)) filesByModule.set(fn.moduleId, []);
    filesByModule.get(fn.moduleId)!.push(fn);
  }

  // Aggregate module-level edges
  const moduleEdgeMap = new Map<
    string,
    { source: string; target: string; weight: number; specifiers: Set<string> }
  >();
  for (const fe of rawFileEdges) {
    const srcMod = fileModuleMap.get(fe.source);
    const tgtMod = fileModuleMap.get(fe.target);
    if (!srcMod || !tgtMod || srcMod === tgtMod) continue;
    const key = `${srcMod}->${tgtMod}`;
    if (!moduleEdgeMap.has(key)) {
      moduleEdgeMap.set(key, {
        source: srcMod,
        target: tgtMod,
        weight: 0,
        specifiers: new Set(),
      });
    }
    const entry = moduleEdgeMap.get(key)!;
    entry.weight += 1;
    for (const sp of fe.specifiers) {
      if (entry.specifiers.size < 8) entry.specifiers.add(sp);
    }
  }

  const moduleIds = Array.from(filesByModule.keys()).sort();
  const rawModuleEdges = Array.from(moduleEdgeMap.values());
  const moduleCentrality = computeCentrality(moduleIds, rawModuleEdges);
  const moduleCycles = findCycles(moduleIds, rawModuleEdges);
  const modulesInCycle = new Set<string>();
  const moduleCycleEdgeSet = new Set<string>();
  for (const cyc of moduleCycles) {
    const members = new Set(cyc);
    for (const m of cyc) modulesInCycle.add(m);
    for (const e of rawModuleEdges) {
      if (members.has(e.source) && members.has(e.target)) {
        moduleCycleEdgeSet.add(`${e.source}->${e.target}`);
      }
    }
  }

  const modInDeg = new Map<string, number>();
  const modOutDeg = new Map<string, number>();
  for (const id of moduleIds) {
    modInDeg.set(id, 0);
    modOutDeg.set(id, 0);
  }
  for (const e of rawModuleEdges) {
    modOutDeg.set(e.source, (modOutDeg.get(e.source) ?? 0) + 1);
    modInDeg.set(e.target, (modInDeg.get(e.target) ?? 0) + 1);
  }

  const modules: ModuleNode[] = moduleIds.map((modId) => {
    const modFiles = filesByModule.get(modId) ?? [];
    const sortedByImportance = [...modFiles].sort(
      (a, b) =>
        Number(b.isEntryPoint) - Number(a.isEntryPoint) ||
        b.centrality - a.centrality ||
        b.loc - a.loc,
    );
    const langs = Array.from(new Set(modFiles.map((f) => f.language)));
    const isEntry = modFiles.some((f) => f.isEntryPoint);
    const inDeg = modInDeg.get(modId) ?? 0;
    const outDeg = modOutDeg.get(modId) ?? 0;
    const role = inferModuleRole(modId, modFiles, isEntry, inDeg, outDeg);
    const displayName = humanizeModuleName(modId);

    return {
      id: modId,
      name: modId,
      displayName,
      path: modId === "root" ? "." : modId.replace(/\/__config__$/, ""),
      description: buildStaticModuleDescription(displayName, role, modFiles, inDeg, outDeg),
      role,
      languages: langs,
      fileIds: modFiles.map((f) => f.id),
      fileCount: modFiles.length,
      loc: modFiles.reduce((acc, f) => acc + f.loc, 0),
      inDegree: inDeg,
      outDegree: outDeg,
      centrality: moduleCentrality.get(modId) ?? 0,
      isEntryPoint: isEntry,
      inCycle: modulesInCycle.has(modId),
      keyFiles: sortedByImportance.slice(0, 4).map((f) => f.path),
    };
  });

  // Combine module and file edges
  const edges: DependencyEdge[] = [
    ...rawModuleEdges.map((e, idx) => ({
      id: `m-edge-${idx}`,
      source: e.source,
      target: e.target,
      level: "module" as const,
      weight: e.weight,
      isCycle: moduleCycleEdgeSet.has(`${e.source}->${e.target}`),
      specifiers: Array.from(e.specifiers),
    })),
    ...rawFileEdges.map((e, idx) => ({
      id: `f-edge-${idx}`,
      source: e.source,
      target: e.target,
      level: "file" as const,
      weight: 1,
      isCycle: fileCycleSet.has(`${e.source}->${e.target}`),
      specifiers: Array.from(e.specifiers),
    })),
  ];

  // Language distribution stats
  const langTotals = new Map<LanguageId, { fileCount: number; loc: number }>();
  let totalLoc = 0;
  for (const f of fileNodes) {
    totalLoc += f.loc;
    const cur = langTotals.get(f.language) ?? { fileCount: 0, loc: 0 };
    cur.fileCount += 1;
    cur.loc += f.loc;
    langTotals.set(f.language, cur);
  }

  const languages: LanguageStat[] = Array.from(langTotals.entries())
    .map(([language, stats]) => ({
      language,
      fileCount: stats.fileCount,
      loc: stats.loc,
      share: totalLoc > 0 ? Number((stats.loc / totalLoc).toFixed(4)) : 0,
    }))
    .sort((a, b) => b.loc - a.loc);

  return {
    modules,
    files: fileNodes,
    edges,
    cycles: moduleCycles.length > 0 ? moduleCycles : fileCycles.slice(0, 5),
    languages,
  };
}
