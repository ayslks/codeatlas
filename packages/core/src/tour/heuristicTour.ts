import type {
  DependencyEdge,
  FileNode,
  LanguageStat,
  ModuleNode,
  TourStep,
} from "../schema.js";

export interface HeuristicTourOutput {
  overview: {
    summary: string;
    architectureStyle: string;
    keyInsights: string[];
    quickStartFiles: string[];
  };
  tour: TourStep[];
}

function pickLineRange(file: FileNode): { start: number; end: number } {
  const firstSym = file.symbols[0];
  const start = firstSym ? Math.max(1, firstSym.line - 2) : 1;
  const end = Math.min(Math.max(1, file.lineCount), start + 35);
  return { start, end };
}

function inferArchitectureStyle(modules: ModuleNode[], lang: "en" | "zh"): string {
  const roles = new Set(modules.map((m) => m.role));
  const hasPackages = modules.some((m) => m.id.startsWith("packages/") || m.id.startsWith("apps/"));
  if (hasPackages) {
    return lang === "zh"
      ? "模块化 Monorepo 分层架构"
      : "Modular Monorepo Architecture";
  }
  if (roles.has("ui") && (roles.has("cli") || roles.has("infrastructure"))) {
    return lang === "zh"
      ? "前后端/多层解耦架构"
      : "Layered Multi-Surface Architecture";
  }
  if (modules.length >= 4) {
    return lang === "zh"
      ? "基于领域职责划分的模块化架构"
      : "Feature-Modular Architecture";
  }
  return lang === "zh" ? "轻量紧凑型单体结构" : "Compact Single-Package Architecture";
}

export function buildHeuristicTour(params: {
  repoName: string;
  modules: ModuleNode[];
  files: FileNode[];
  edges: DependencyEdge[];
  cycles: string[][];
  languages: LanguageStat[];
  lang: "en" | "zh";
}): HeuristicTourOutput {
  const { repoName, modules, files, edges, cycles, languages, lang } = params;
  const isZh = lang === "zh";
  const fileById = new Map(files.map((f) => [f.id, f]));
  const modEdges = edges.filter((e) => e.level === "module");

  const codeModules = modules.filter((m) => m.role !== "config" && m.role !== "test");
  const activeModules = codeModules.length > 0 ? codeModules : modules;

  const entryModules = activeModules
    .filter((m) => m.isEntryPoint || m.role === "entrypoint" || m.role === "cli")
    .sort((a, b) => b.outDegree - a.outDegree || b.loc - a.loc);

  const coreModules = activeModules
    .filter((m) => !entryModules.includes(m))
    .sort((a, b) => b.centrality - a.centrality || b.inDegree - a.inDegree || b.loc - a.loc);

  const orderedForTour: ModuleNode[] = [
    ...entryModules.slice(0, 2),
    ...coreModules.slice(0, 4),
  ].slice(0, 6);

  const tour: TourStep[] = [];
  let order = 1;

  const findModuleEdges = (modId: string): string[] =>
    modEdges
      .filter((e) => e.source === modId || e.target === modId)
      .slice(0, 6)
      .map((e) => e.id);

  // Step 1: High-level Architecture Overview
  const topLangs = languages
    .filter((l) => l.loc > 0)
    .slice(0, 3)
    .map((l) => `${l.language} (${Math.round(l.share * 100)}%)`)
    .join(", ");

  const firstEntryFile =
    entryModules[0]?.keyFiles[0] ?? orderedForTour[0]?.keyFiles[0] ?? files[0]?.path;
  const firstFileObj = firstEntryFile ? fileById.get(firstEntryFile) : undefined;

  tour.push({
    id: `step-${order}`,
    order: order++,
    title: isZh ? `全局鸟瞰：${repoName} 架构总览` : `Big Picture: ${repoName} Architecture`,
    summary: isZh
      ? `快速把握 ${modules.length} 个模块与 ${modEdges.length} 条真实依赖连线。`
      : `Orient yourself across ${modules.length} modules and ${modEdges.length} verified dependency edges.`,
    explanation: isZh
      ? `${repoName} 共包含 ${files.length} 个分析文件，主要技术栈为 ${topLangs || "通用文本"}。静态依赖分析已识别出 ${entryModules.length} 个入口模块与 ${coreModules.length} 个核心/支撑模块。建议先从入口层沿箭头向下追踪调用链。`
      : `${repoName} comprises ${files.length} analyzed files primarily written in ${topLangs || "mixed languages"}. Static analysis identified ${entryModules.length} entry module(s) and ${coreModules.length} core/supporting modules. Follow dependency arrows downward from entry points to foundational layers.`,
    moduleIds: orderedForTour.slice(0, 3).map((m) => m.id),
    focusFile: firstFileObj?.path,
    lineRange: firstFileObj ? pickLineRange(firstFileObj) : undefined,
    highlightedEdgeIds: modEdges.slice(0, 8).map((e) => e.id),
    keyTakeaways: [
      isZh
        ? `核心语言占比：${topLangs || "N/A"}`
        : `Primary stack: ${topLangs || "N/A"}`,
      isZh
        ? `真实模块依赖边：${modEdges.length} 条；循环依赖：${cycles.length} 处`
        : `Verified module dependencies: ${modEdges.length}; cycles detected: ${cycles.length}`,
    ],
  });

  // Steps 2..N: Walk through Entry -> Core -> Supporting modules
  for (const mod of orderedForTour) {
    const focusPath = mod.keyFiles[0];
    const focusFile = focusPath ? fileById.get(focusPath) : undefined;
    const outgoingTargets = modEdges
      .filter((e) => e.source === mod.id)
      .map((e) => e.target);
    const incomingSources = modEdges
      .filter((e) => e.target === mod.id)
      .map((e) => e.source);
    const topSymbols = focusFile?.symbols.slice(0, 5).map((s) => s.name) ?? [];

    const roleLabelZh: Record<ModuleNode["role"], string> = {
      entrypoint: "入口层",
      cli: "命令行交互层",
      ui: "可视化界面层",
      core: "核心引擎层",
      infrastructure: "基础设施层",
      shared: "公共基础层",
      feature: "业务功能模块",
      test: "测试套件",
      config: "配置与文档",
    };

    tour.push({
      id: `step-${order}`,
      order: order++,
      title: isZh
        ? `深入 ${mod.displayName}（${roleLabelZh[mod.role]}）`
        : `Explore ${mod.displayName} (${mod.role})`,
      summary: isZh
        ? `包含 ${mod.fileCount} 个文件 / ${mod.loc} 行代码，入度 ${mod.inDegree}、出度 ${mod.outDegree}。`
        : `${mod.fileCount} ${mod.fileCount === 1 ? "file" : "files"} (${mod.loc} LOC) with ${mod.inDegree} ${mod.inDegree === 1 ? "caller" : "callers"} and ${mod.outDegree} ${mod.outDegree === 1 ? "dependency" : "dependencies"}.`,
      explanation: isZh
        ? `模块 \`${mod.path}\` 扮演「${roleLabelZh[mod.role]}」角色。${
            incomingSources.length > 0
              ? `它被 ${incomingSources.slice(0, 3).join("、")} 等上游模块直接依赖；`
              : "它位于依赖链顶部，适合作为阅读起点；"
          }${
            outgoingTargets.length > 0
              ? `向下调用了 ${outgoingTargets.slice(0, 3).join("、")}。`
              : "它处于底层叶子位置，对外依赖极少。"
          }${focusFile ? ` 建议先阅读关键文件 \`${focusFile.path}\`。` : ""}`
        : `Module \`${mod.path}\` acts as a ${mod.role} component. ${
            incomingSources.length > 0
              ? `It is depended upon by ${incomingSources.slice(0, 3).join(", ")}. `
              : "It sits near the top of the dependency graph, making it an ideal starting point. "
          }${
            outgoingTargets.length > 0
              ? `It delegates to ${outgoingTargets.slice(0, 3).join(", ")}.`
              : "It is a self-contained leaf layer with minimal internal dependencies."
          }${focusFile ? ` Start by inspecting \`${focusFile.path}\`.` : ""}`,
      moduleIds: [mod.id],
      focusFile: focusFile?.path,
      lineRange: focusFile ? pickLineRange(focusFile) : undefined,
      highlightedEdgeIds: findModuleEdges(mod.id),
      keyTakeaways: [
        ...(topSymbols.length > 0
          ? [
              isZh
                ? `核心导出符号：${topSymbols.join(", ")}`
                : `Key exported symbols: ${topSymbols.join(", ")}`,
            ]
          : []),
        isZh
          ? `中心度得分：${Math.round(mod.centrality * 100)}%（${mod.keyFiles.slice(0, 2).join(", ")}）`
          : `Centrality score: ${Math.round(mod.centrality * 100)}% (key files: ${mod.keyFiles.slice(0, 2).join(", ")})`,
      ],
    });
  }

  // Optional final step: Circular dependency diagnostic
  if (cycles.length > 0) {
    const firstCycle = cycles[0] ?? [];
    const cycleModIds = firstCycle.filter((id) => modules.some((m) => m.id === id));
    const cycleEdges = modEdges.filter((e) => e.isCycle).map((e) => e.id);
    tour.push({
      id: `step-${order}`,
      order: order++,
      title: isZh ? "架构体检：循环依赖警示" : "Architecture Health: Circular Dependencies",
      summary: isZh
        ? `静态图谱检测到 ${cycles.length} 处循环依赖环路，建议重点审视解耦边界。`
        : `Detected ${cycles.length} circular dependency group(s) worth reviewing for decoupling.`,
      explanation: isZh
        ? `Tarjan 强连通分量算法发现循环依赖：${firstCycle.join(" → ")}。模块间相互耦合会增加编译与重构风险，可考虑抽离共享接口层打破环路。`
        : `Tarjan SCC analysis flagged a circular dependency involving: ${firstCycle.join(" -> ")}. Extracting shared types or interfaces into a lower-level module can break this cycle.`,
      moduleIds: cycleModIds.length > 0 ? cycleModIds : orderedForTour.slice(0, 1).map((m) => m.id),
      highlightedEdgeIds: cycleEdges,
      keyTakeaways: [
        isZh ? `涉及环路节点：${firstCycle.join(" ↔ ")}` : `Cycle members: ${firstCycle.join(" <-> ")}`,
      ],
    });
  }

  const topHub = [...activeModules].sort((a, b) => b.centrality - a.centrality)[0];
  const quickStartFiles = Array.from(
    new Set(
      orderedForTour
        .map((m) => m.keyFiles[0])
        .filter((p): p is string => Boolean(p)),
    ),
  ).slice(0, 5);

  const keyInsights: string[] = [
    isZh
      ? `共解析 ${files.length} 个文件，聚合为 ${modules.length} 个架构模块，发现 ${modEdges.length} 条真实跨模块依赖。`
      : `Analyzed ${files.length} files across ${modules.length} architecture modules with ${modEdges.length} verified cross-module dependencies.`,
    ...(topHub
      ? [
          isZh
            ? `最核心枢纽模块为「${topHub.displayName}」（被 ${topHub.inDegree} 个模块依赖，中心度 ${Math.round(topHub.centrality * 100)}%）。`
            : `Highest-centrality hub is "${topHub.displayName}" (${topHub.inDegree} incoming module deps, ${Math.round(topHub.centrality * 100)}% centrality).`,
        ]
      : []),
    cycles.length > 0
      ? isZh
        ? `检测到 ${cycles.length} 处循环依赖，已在架构图谱中高亮标红。`
        : `Detected ${cycles.length} circular dependency cycle(s), highlighted in the graph.`
      : isZh
        ? "模块依赖图谱为纯净 DAG（无循环依赖），边界清晰。"
        : "Module dependency graph is a clean DAG with zero circular dependencies.",
  ];

  const architectureStyle = inferArchitectureStyle(modules, lang);
  const summary = isZh
    ? `${repoName} 采用「${architectureStyle}」，由 ${modules.length} 个核心模块组成，主要使用 ${topLangs || "多语言"} 构建。通过静态依赖解析，本图谱展示了 100% 真实的模块调用拓扑与推荐阅读顺序。`
    : `${repoName} follows a ${architectureStyle} across ${modules.length} modules, primarily written in ${topLangs || "mixed languages"}. All dependency edges are statically verified from source imports.`;

  return {
    overview: {
      summary,
      architectureStyle,
      keyInsights,
      quickStartFiles,
    },
    tour,
  };
}
