import type { Edge, Node } from "@xyflow/react";
import {
  generateUuid,
  type CrossLinkRef,
  type CrossLinkTargetType,
  type MindMapEdgeData,
  type MindMapEdgeLineStyle,
  type MindMapEdgeRecord,
  type MindMapEdgeVariant,
  type MindMapNodeRecord,
  type WorkspaceMindNodeData,
} from "@/core/storage";

export const MINDMAP_NODE_MAX_CHARS = 280;
export const MINDMAP_COUNTER_THRESHOLD = 220;
export const MINDMAP_EDGE_LABEL_MAX_CHARS = 60;
export const MINDMAP_NODE_WIDTH = 240;

export type WorkspaceFlowNode = Node<WorkspaceMindNodeData, "workspaceMindNode">;
export type WorkspaceFlowEdge = Edge<MindMapEdgeData>;

const VALID_LINK_TYPES = new Set<CrossLinkTargetType>([
  "note",
  "folder",
  "mindmap",
  "agenda",
]);

const VALID_EDGE_VARIANTS = new Set<MindMapEdgeVariant>([
  "default",
  "smoothstep",
  "straight",
]);

export function clampNodeText(text: string): string {
  return text.slice(0, MINDMAP_NODE_MAX_CHARS);
}

export function normalizeEdgeVariant(raw: unknown): MindMapEdgeVariant {
  if (
    typeof raw === "string" &&
    VALID_EDGE_VARIANTS.has(raw as MindMapEdgeVariant)
  ) {
    return raw as MindMapEdgeVariant;
  }
  return "default";
}

export function normalizeEdgeLineStyle(raw: unknown): MindMapEdgeLineStyle {
  return raw === "dashed" ? "dashed" : "solid";
}

export function getEdgeStyleProps(lineStyle: MindMapEdgeLineStyle) {
  return {
    style: {
      strokeWidth: 1.5,
      ...(lineStyle === "dashed" ? { strokeDasharray: "6 4" } : {}),
    },
    interactionWidth: 24,
    labelStyle: {
      fill: "var(--foreground)",
      fontSize: 11,
      fontWeight: 500,
    },
    labelBgStyle: {
      fill: "var(--popover)",
      stroke: "var(--border)",
      strokeWidth: 1,
    },
    labelBgPadding: [6, 3] as [number, number],
    labelBgBorderRadius: 4,
  };
}

function normalizeNodeLinks(raw: unknown): CrossLinkRef[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const seen = new Set<string>();
  const links: CrossLinkRef[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") {
      continue;
    }
    const candidate = item as Record<string, unknown>;
    const targetType = candidate.targetType;
    const targetId =
      typeof candidate.targetId === "string" ? candidate.targetId.trim() : "";
    if (
      typeof targetType !== "string" ||
      !VALID_LINK_TYPES.has(targetType as CrossLinkTargetType) ||
      !targetId
    ) {
      continue;
    }
    const key = `${targetType}:${targetId}`;
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    links.push({
      targetType: targetType as CrossLinkTargetType,
      targetId,
    });
  }
  return links;
}

export function toFlowNodes(records: MindMapNodeRecord[]): WorkspaceFlowNode[] {
  return records.map((record) => {
    const rawText =
      typeof record.data?.text === "string"
        ? record.data.text
        : typeof record.data?.label === "string"
          ? record.data.label
          : "";

    return {
      id: record.id,
      type: "workspaceMindNode",
      position: {
        x: Number.isFinite(record.position?.x) ? record.position.x : 0,
        y: Number.isFinite(record.position?.y) ? record.position.y : 0,
      },
      data: {
        text: clampNodeText(rawText),
        links: normalizeNodeLinks(record.data?.links),
      },
    };
  });
}

export function toFlowEdges(records: MindMapEdgeRecord[]): WorkspaceFlowEdge[] {
  return records.map((record) => {
    const type = normalizeEdgeVariant(record.type);
    const lineStyle = normalizeEdgeLineStyle(record.data?.lineStyle);
    const label =
      typeof record.label === "string" && record.label.trim().length > 0
        ? record.label.slice(0, MINDMAP_EDGE_LABEL_MAX_CHARS)
        : undefined;

    return {
      id: record.id,
      source: record.source,
      target: record.target,
      sourceHandle: record.sourceHandle ?? undefined,
      targetHandle: record.targetHandle ?? undefined,
      type,
      label,
      data: { lineStyle },
      ...getEdgeStyleProps(lineStyle),
    };
  });
}

export function toStoredNodes(nodes: WorkspaceFlowNode[]): MindMapNodeRecord[] {
  return nodes.map((node) => ({
    id: node.id,
    type: "workspaceMindNode",
    position: {
      x: Math.round(node.position.x * 100) / 100,
      y: Math.round(node.position.y * 100) / 100,
    },
    data: {
      text: clampNodeText(node.data.text ?? ""),
      links: normalizeNodeLinks(node.data.links),
    },
  }));
}

export function toStoredEdges(edges: WorkspaceFlowEdge[]): MindMapEdgeRecord[] {
  return edges.map((edge) => {
    const type = normalizeEdgeVariant(edge.type);
    const lineStyle = normalizeEdgeLineStyle(edge.data?.lineStyle);
    const label =
      typeof edge.label === "string" && edge.label.trim().length > 0
        ? edge.label.slice(0, MINDMAP_EDGE_LABEL_MAX_CHARS)
        : undefined;

    const record: MindMapEdgeRecord = {
      id: edge.id,
      source: edge.source,
      target: edge.target,
      type,
      data: { lineStyle },
    };

    if (edge.sourceHandle) {
      record.sourceHandle = edge.sourceHandle;
    }
    if (edge.targetHandle) {
      record.targetHandle = edge.targetHandle;
    }
    if (label) {
      record.label = label;
    }

    return record;
  });
}

export function createFlowNode(
  position: { x: number; y: number },
  text = "",
): WorkspaceFlowNode {
  return {
    id: generateUuid(),
    type: "workspaceMindNode",
    position,
    data: {
      text: clampNodeText(text),
      links: [],
    },
  };
}

export function createFlowEdge(params: {
  source: string;
  target: string;
  sourceHandle?: string | null;
  targetHandle?: string | null;
  type?: MindMapEdgeVariant;
  lineStyle?: MindMapEdgeLineStyle;
}): WorkspaceFlowEdge {
  const type = params.type ?? "default";
  const lineStyle = params.lineStyle ?? "solid";
  return {
    id: generateUuid(),
    source: params.source,
    target: params.target,
    sourceHandle: params.sourceHandle ?? undefined,
    targetHandle: params.targetHandle ?? undefined,
    type,
    data: { lineStyle },
    ...getEdgeStyleProps(lineStyle),
  };
}
