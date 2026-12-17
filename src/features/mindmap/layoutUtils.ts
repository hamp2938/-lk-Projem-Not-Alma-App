import * as dagreNamespace from "dagre";
import {
  MINDMAP_NODE_WIDTH,
  type WorkspaceFlowEdge,
  type WorkspaceFlowNode,
} from "./mindmapUtils";

type DagreModule = typeof dagreNamespace;

function resolveDagre(): DagreModule {
  const candidate = dagreNamespace as DagreModule & { default?: DagreModule };
  return candidate.default ?? candidate;
}

function estimateNodeHeight(node: WorkspaceFlowNode): number {
  const textLength = node.data.text?.length ?? 0;
  const lineCount = Math.max(1, Math.ceil(textLength / 28));
  const textHeight = Math.max(44, lineCount * 20 + 24);
  const linkCount = node.data.links?.length ?? 0;
  const linksHeight = linkCount > 0 ? Math.ceil(linkCount / 2) * 28 + 10 : 0;
  return textHeight + linksHeight;
}

export function applyDagreLayout(
  nodes: WorkspaceFlowNode[],
  edges: WorkspaceFlowEdge[],
  direction: "LR" | "TB",
): { nodes: WorkspaceFlowNode[]; edges: WorkspaceFlowEdge[] } {
  if (nodes.length === 0) {
    return { nodes, edges };
  }

  const dagre = resolveDagre();
  const graph = new dagre.graphlib.Graph();
  graph.setDefaultEdgeLabel(() => ({}));
  graph.setGraph({
    rankdir: direction,
    nodesep: direction === "LR" ? 44 : 52,
    ranksep: direction === "LR" ? 96 : 76,
    marginx: 24,
    marginy: 24,
  });

  const dimensions = new Map<string, { width: number; height: number }>();

  for (const node of nodes) {
    const width = node.measured?.width ?? MINDMAP_NODE_WIDTH;
    const height = node.measured?.height ?? estimateNodeHeight(node);
    dimensions.set(node.id, { width, height });
    graph.setNode(node.id, { width, height });
  }

  for (const edge of edges) {
    if (dimensions.has(edge.source) && dimensions.has(edge.target)) {
      graph.setEdge(edge.source, edge.target);
    }
  }

  dagre.layout(graph);

  const nextNodes: WorkspaceFlowNode[] = nodes.map((node) => {
    const pos = graph.node(node.id);
    const size = dimensions.get(node.id) ?? {
      width: MINDMAP_NODE_WIDTH,
      height: 76,
    };
    if (!pos || !Number.isFinite(pos.x) || !Number.isFinite(pos.y)) {
      return node;
    }
    return {
      ...node,
      position: {
        x: Math.round(pos.x - size.width / 2),
        y: Math.round(pos.y - size.height / 2),
      },
    };
  });

  const sourceHandle = direction === "LR" ? "right" : "bottom";
  const targetHandle = direction === "LR" ? "left" : "top";

  const nextEdges: WorkspaceFlowEdge[] = edges.map((edge) => ({
    ...edge,
    sourceHandle,
    targetHandle,
  }));

  return { nodes: nextNodes, edges: nextEdges };
}
