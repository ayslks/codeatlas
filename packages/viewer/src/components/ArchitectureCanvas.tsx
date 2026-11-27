import { useEffect, useMemo } from "react";
import {
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type NodeMouseHandler,
} from "@xyflow/react";
import type {
  AtlasBundle,
  LayoutDirection,
  TourStep,
  ViewMode,
} from "../types";
import { buildFlowGraph } from "../utils/layout";
import { FileNodeCard } from "./FileNodeCard";
import { ModuleNodeCard } from "./ModuleNodeCard";

const nodeTypes = {
  moduleCard: ModuleNodeCard,
  fileCard: FileNodeCard,
};

interface CanvasInnerProps {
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
  onSelectNode: (id: string, kind: ViewMode) => void;
  onDrillDown: (moduleId: string) => void;
}

function CanvasInner(props: CanvasInnerProps) {
  const { fitView } = useReactFlow();

  const { nodes, edges } = useMemo(
    () =>
      buildFlowGraph({
        bundle: props.bundle,
        viewMode: props.viewMode,
        direction: props.direction,
        moduleFilter: props.moduleFilter,
        searchQuery: props.searchQuery,
        selectedId: props.selectedId,
        activeTourStep: props.activeTourStep,
        tourFocusEnabled: props.tourFocusEnabled,
        highlightCyclesOnly: props.highlightCyclesOnly,
        isDark: props.isDark,
        onDrillDown: props.onDrillDown,
      }),
    [
      props.bundle,
      props.viewMode,
      props.direction,
      props.moduleFilter,
      props.searchQuery,
      props.selectedId,
      props.activeTourStep,
      props.tourFocusEnabled,
      props.highlightCyclesOnly,
      props.isDark,
      props.onDrillDown,
    ],
  );

  // Smoothly focus camera on active tour nodes or full graph on layout change
  useEffect(() => {
    const timer = setTimeout(() => {
      if (props.tourFocusEnabled && props.activeTourStep && props.viewMode === "module") {
        const focusNodes = props.activeTourStep.moduleIds
          .filter((id) => nodes.some((n) => n.id === id))
          .map((id) => ({ id }));
        if (focusNodes.length > 0) {
          void fitView({ nodes: focusNodes, duration: 480, padding: 0.42, maxZoom: 1.18 });
          return;
        }
      }
      void fitView({ duration: 420, padding: 0.22 });
    }, 60);
    return () => clearTimeout(timer);
  }, [
    fitView,
    props.viewMode,
    props.direction,
    props.moduleFilter,
    props.activeTourStep?.id,
    props.tourFocusEnabled,
    nodes.length,
  ]);

  const handleNodeClick: NodeMouseHandler = (_event, node) => {
    props.onSelectNode(node.id, props.viewMode);
  };

  const handleNodeDoubleClick: NodeMouseHandler = (_event, node) => {
    if (props.viewMode === "module") {
      props.onDrillDown(node.id);
    }
  };

  return (
    <div className="relative h-full w-full">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        onNodeClick={handleNodeClick}
        onNodeDoubleClick={handleNodeDoubleClick}
        fitView
        minZoom={0.15}
        maxZoom={2}
        proOptions={{ hideAttribution: true }}
      >
        <Background
          variant={BackgroundVariant.Dots}
          gap={22}
          size={1.2}
          color={props.isDark ? "#1e293b" : "#cbd5e1"}
        />
        <Controls position="bottom-left" />
        <MiniMap
          position="bottom-right"
          pannable
          zoomable
          bgColor={props.isDark ? "#0f172a" : "#ffffff"}
          maskColor={props.isDark ? "rgba(2, 6, 23, 0.72)" : "rgba(241, 245, 249, 0.72)"}
          nodeColor={(n) => {
            if (props.viewMode === "module") {
              const mod = props.bundle.modules.find((m) => m.id === n.id);
              if (mod?.inCycle) return "#f87171";
              if (mod?.isEntryPoint) return "#38bdf8";
              if (mod?.role === "core") return "#818cf8";
            }
            return props.isDark ? "#475569" : "#94a3b8";
          }}
        />
      </ReactFlow>

      {/* Compact Legend */}
      <div className="pointer-events-none absolute left-4 top-4 flex flex-wrap items-center gap-3 rounded-xl border border-slate-200/80 bg-white/85 px-3 py-1.5 text-[11px] text-slate-600 shadow-sm backdrop-blur-md dark:border-slate-800/90 dark:bg-slate-900/80 dark:text-slate-300">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-sky-400" />
          Entry
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-indigo-400" />
          Core Hub
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-rose-400" />
          Cycle
        </span>
        <span className="text-slate-400 dark:text-slate-500">
          {props.viewMode === "module"
            ? "Double-click a module to drill into files"
            : "Click any file to inspect source"}
        </span>
      </div>
    </div>
  );
}

export function ArchitectureCanvas(props: CanvasInnerProps) {
  return (
    <ReactFlowProvider>
      <CanvasInner {...props} />
    </ReactFlowProvider>
  );
}
