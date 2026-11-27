import dagre from "@dagrejs/dagre";
import { MarkerType, type Edge, type Node } from "@xyflow/react";
import type {
  AtlasBundle,
  FileNode,
  LayoutDirection,
  ModuleNode,
  TourStep,
  ViewMode,
} from "../types";

export interface ModuleCardData extends Record<string, unknown> {
  module: ModuleNode;
  isSelected: boolean;
  isHighlighted: boolean;
  isDimmed: boolean;
  onDrillDown: (moduleId: string) => void;
}

export interface FileCardData extends Record<string, unknown> {
  file: FileNode;
  isSelected: boolean;
  isHighlighted: boolean;
  isDimmed: boolean;
}

export interface LayoutBuildInput {
  bundle: AtlasBundle;
  viewMode: ViewMode;
  direction: LayoutDirection;
  moduleFilter: string | null;
  searchQuery: string;
  selectedId: string | null;
  activeTourStep: TourStep | null;
  tourFocusEnabled: boolean;
  highlightCyclesOnly: boolean;
  isDark: boolean;
  onDrillDown: (moduleId: string) => void;
}

export function buildFlowGraph(input: LayoutBuildInput): {
  nodes: Node[];
  edges: Edge[];
} {
  const {
    bundle,
    viewMode,
    direction,
    moduleFilter,
    searchQuery,
    selectedId,
    activeTourStep,
    tourFocusEnabled,
    highlightCyclesOnly,
    isDark,
    onDrillDown,
  } = input;

  const query = searchQuery.trim().toLowerCase();
  const tourModuleSet = new Set(tourFocusEnabled && activeTourStep ? activeTourStep.moduleIds : []);
  const tourEdgeSet = new Set(
    tourFocusEnabled && activeTourStep ? activeTourStep.highlightedEdgeIds : [],
  );
  const tourFocusFile = tourFocusEnabled && activeTourStep ? activeTourStep.focusFile : undefined;
  const hasTourFocus = tourFocusEnabled && Boolean(activeTourStep) && tourModuleSet.size > 0;

  const g = new dagre.graphlib.Graph();
  g.setDefaultEdgeLabel(() => ({}));
  g.setGraph({
    rankdir: direction,
    nodesep: viewMode === "module" ? 56 : 36,
    ranksep: viewMode === "module" ? 90 : 72,
    marginx: 32,
    marginy: 32,
  });

  if (viewMode === "module") {
    const visibleModules = bundle.modules.filter((m) => {
      if (!query) return true;
      return (
        m.displayName.toLowerCase().includes(query) ||
        m.path.toLowerCase().includes(query) ||
        m.description.toLowerCase().includes(query) ||
        m.role.toLowerCase().includes(query)
      );
    });
    const visibleIds = new Set(visibleModules.map((m) => m.id));

    for (const mod of visibleModules) {
      g.setNode(mod.id, { width: 268, height: 118 });
    }

    const modEdges = bundle.edges.filter(
      (e) => e.level === "module" && visibleIds.has(e.source) && visibleIds.has(e.target),
    );
    for (const e of modEdges) {
      g.setEdge(e.source, e.target);
    }

    dagre.layout(g);

    const nodes: Node<ModuleCardData>[] = visibleModules.map((mod) => {
      const pos = g.node(mod.id);
      const isHighlighted = hasTourFocus && tourModuleSet.has(mod.id);
      const isDimmed =
        (hasTourFocus && !isHighlighted) || (highlightCyclesOnly && !mod.inCycle);

      return {
        id: mod.id,
        type: "moduleCard",
        position: { x: (pos?.x ?? 0) - 134, y: (pos?.y ?? 0) - 59 },
        data: {
          module: mod,
          isSelected: selectedId === mod.id,
          isHighlighted,
          isDimmed,
          onDrillDown,
        },
      };
    });

    const edges: Edge[] = modEdges.map((e) => {
      const isTourEdge =
        hasTourFocus &&
        (tourEdgeSet.has(e.id) ||
          (tourModuleSet.has(e.source) && tourModuleSet.has(e.target)));
      const isCycle = e.isCycle;
      const dimmed =
        (hasTourFocus && !isTourEdge && !tourModuleSet.has(e.source) && !tourModuleSet.has(e.target)) ||
        (highlightCyclesOnly && !isCycle);

      const strokeColor = isCycle
        ? "#f87171"
        : isTourEdge
          ? "#38bdf8"
          : isDark
            ? "#475569"
            : "#94a3b8";

      return {
        id: e.id,
        source: e.source,
        target: e.target,
        animated: isTourEdge || isCycle,
        label: e.weight > 1 ? `${e.weight}` : undefined,
        labelStyle: {
          fill: isDark ? "#cbd5e1" : "#334155",
          fontSize: 10,
          fontWeight: 600,
        },
        labelBgStyle: {
          fill: isDark ? "#0f172a" : "#f8fafc",
          fillOpacity: 0.9,
        },
        style: {
          stroke: strokeColor,
          strokeWidth: isTourEdge || isCycle ? 2.5 : Math.min(3, 1.25 + e.weight * 0.25),
          strokeDasharray: isCycle ? "6 4" : undefined,
          opacity: dimmed ? 0.16 : 0.95,
        },
        markerEnd: {
          type: MarkerType.ArrowClosed,
          color: strokeColor,
          width: 16,
          height: 16,
        },
      };
    });

    return { nodes, edges };
  }

  // File-level view (optionally scoped to a moduleFilter or capped at top 80 files for smooth FPS)
  let candidateFiles = bundle.files.filter((f) => {
    if (moduleFilter && f.moduleId !== moduleFilter) return false;
    if (!query) return true;
    return (
      f.path.toLowerCase().includes(query) ||
      f.name.toLowerCase().includes(query) ||
      f.symbols.some((s) => s.name.toLowerCase().includes(query))
    );
  });

  if (candidateFiles.length > 80) {
    candidateFiles = [...candidateFiles]
      .sort(
        (a, b) =>
          Number(b.isEntryPoint) - Number(a.isEntryPoint) ||
          b.centrality - a.centrality ||
          b.inDegree + b.outDegree - (a.inDegree + a.outDegree),
      )
      .slice(0, 80);
  }

  const visibleFileIds = new Set(candidateFiles.map((f) => f.id));
  for (const f of candidateFiles) {
    g.setNode(f.id, { width: 236, height: 84 });
  }

  const fileEdges = bundle.edges.filter(
    (e) => e.level === "file" && visibleFileIds.has(e.source) && visibleFileIds.has(e.target),
  );
  for (const e of fileEdges) {
    g.setEdge(e.source, e.target);
  }

  dagre.layout(g);

  const nodes: Node<FileCardData>[] = candidateFiles.map((file) => {
    const pos = g.node(file.id);
    const isHighlighted =
      hasTourFocus && (file.path === tourFocusFile || tourModuleSet.has(file.moduleId));
    const isDimmed = hasTourFocus && !isHighlighted;
    return {
      id: file.id,
      type: "fileCard",
      position: { x: (pos?.x ?? 0) - 118, y: (pos?.y ?? 0) - 42 },
      data: {
        file,
        isSelected: selectedId === file.id,
        isHighlighted,
        isDimmed,
      },
    };
  });

  const edges: Edge[] = fileEdges.map((e) => {
    const isFocusEdge =
      hasTourFocus && (e.source === tourFocusFile || e.target === tourFocusFile);
    const strokeColor = e.isCycle
      ? "#f87171"
      : isFocusEdge
        ? "#38bdf8"
        : isDark
          ? "#334155"
          : "#94a3b8";

    return {
      id: e.id,
      source: e.source,
      target: e.target,
      animated: isFocusEdge || e.isCycle,
      style: {
        stroke: strokeColor,
        strokeWidth: isFocusEdge || e.isCycle ? 2.2 : 1.25,
        strokeDasharray: e.isCycle ? "5 4" : undefined,
        opacity: hasTourFocus && !isFocusEdge ? 0.2 : 0.9,
      },
      markerEnd: {
        type: MarkerType.ArrowClosed,
        color: strokeColor,
        width: 14,
        height: 14,
      },
    };
  });

  return { nodes, edges };
}
