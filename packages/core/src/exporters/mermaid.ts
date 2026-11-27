import type { AtlasBundle, ModuleNode } from "../schema.js";

function sanitizeMermaidLabel(text: string): string {
  return text
    .replace(/"/g, "'")
    .replace(/[<>]/g, "")
    .replace(/\r?\n/g, " ")
    .trim();
}

export function generateMermaidArchitecture(bundle: AtlasBundle): string {
  const lines: string[] = ["flowchart TD"];
  const idMap = new Map<string, string>();
  bundle.modules.forEach((m, idx) => {
    idMap.set(m.id, `M${idx}`);
  });

  // Group modules by layer (if AI annotated) or role group
  const groups = new Map<string, ModuleNode[]>();
  for (const mod of bundle.modules) {
    const groupKey = mod.layer || defaultGroupForRole(mod.role);
    if (!groups.has(groupKey)) groups.set(groupKey, []);
    groups.get(groupKey)!.push(mod);
  }

  if (groups.size > 1 && bundle.modules.length >= 4) {
    let gIdx = 0;
    for (const [groupName, mods] of groups.entries()) {
      lines.push(`  subgraph G${gIdx++}["${sanitizeMermaidLabel(groupName)}"]`);
      for (const mod of mods) {
        const nodeId = idMap.get(mod.id)!;
        const fileWord = mod.fileCount === 1 ? "file" : "files";
        const label = sanitizeMermaidLabel(
          `${mod.displayName} (${mod.fileCount} ${fileWord}, ${mod.loc} LOC)`,
        );
        lines.push(`    ${nodeId}["${label}"]`);
      }
      lines.push("  end");
    }
  } else {
    for (const mod of bundle.modules) {
      const nodeId = idMap.get(mod.id)!;
      const fileWord = mod.fileCount === 1 ? "file" : "files";
      const label = sanitizeMermaidLabel(
        `${mod.displayName} (${mod.fileCount} ${fileWord}, ${mod.loc} LOC)`,
      );
      lines.push(`  ${nodeId}["${label}"]`);
    }
  }

  const modEdges = bundle.edges.filter((e) => e.level === "module");
  const cycleEdgeIndices: number[] = [];

  modEdges.forEach((edge, idx) => {
    const src = idMap.get(edge.source);
    const tgt = idMap.get(edge.target);
    if (!src || !tgt) return;
    const label = edge.weight > 1 ? `|${edge.weight} imports|` : "";
    const arrow = edge.isCycle ? "-.->" : "-->";
    lines.push(`  ${src} ${arrow}${label} ${tgt}`);
    if (edge.isCycle) cycleEdgeIndices.push(idx);
  });

  // Semantic styling
  lines.push("  classDef entry fill:#1e3a8a,stroke:#60a5fa,color:#f8fafc,stroke-width:2px;");
  lines.push("  classDef core fill:#312e81,stroke:#818cf8,color:#f8fafc,stroke-width:2px;");
  lines.push("  classDef cycle fill:#7f1d1d,stroke:#f87171,color:#fef2f2,stroke-width:2px;");

  const entryIds = bundle.modules
    .filter((m) => m.isEntryPoint || m.role === "entrypoint" || m.role === "cli")
    .map((m) => idMap.get(m.id)!);
  const coreIds = bundle.modules
    .filter((m) => !entryIds.includes(idMap.get(m.id)!) && (m.role === "core" || m.centrality >= 0.7))
    .map((m) => idMap.get(m.id)!);
  const cycleIds = bundle.modules.filter((m) => m.inCycle).map((m) => idMap.get(m.id)!);

  if (entryIds.length > 0) lines.push(`  class ${entryIds.join(",")} entry;`);
  if (coreIds.length > 0) lines.push(`  class ${coreIds.join(",")} core;`);
  if (cycleIds.length > 0) lines.push(`  class ${cycleIds.join(",")} cycle;`);

  for (const edgeIdx of cycleEdgeIndices) {
    lines.push(`  linkStyle ${edgeIdx} stroke:#f87171,stroke-width:2px;`);
  }

  return lines.join("\n");
}

function defaultGroupForRole(role: ModuleNode["role"]): string {
  switch (role) {
    case "entrypoint":
    case "cli":
    case "ui":
      return "Entry & Interfaces";
    case "core":
      return "Core Engine";
    case "feature":
      return "Feature Modules";
    case "infrastructure":
      return "Infrastructure";
    case "shared":
      return "Shared Foundations";
    case "test":
      return "Tests";
    case "config":
      return "Config & Docs";
  }
}
