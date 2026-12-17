import type {
  AgendaItem,
  AgendaItemType,
  AgendaViewMode,
  TipTapDocument,
  TipTapNode,
  WorkspaceMetadataFile,
} from "@/core/storage";

export type { AgendaViewMode };

export interface AgendaTypeMeta {
  type: AgendaItemType;
  label: string;
  shortLabel: string;
  dotVar: string;
  bgVar: string;
  textVar: string;
  borderVar: string;
}

export const AGENDA_TYPE_ORDER: readonly AgendaItemType[] = [
  "event",
  "task",
  "note",
] as const;

export const AGENDA_TYPE_META: Record<AgendaItemType, AgendaTypeMeta> = {
  event: {
    type: "event",
    label: "Etkinlik",
    shortLabel: "Etkinlik",
    dotVar: "var(--tag-blue-dot)",
    bgVar: "var(--tag-blue-bg)",
    textVar: "var(--tag-blue-text)",
    borderVar: "var(--tag-blue-border)",
  },
  task: {
    type: "task",
    label: "Görev",
    shortLabel: "Görev",
    dotVar: "var(--tag-amber-dot)",
    bgVar: "var(--tag-amber-bg)",
    textVar: "var(--tag-amber-text)",
    borderVar: "var(--tag-amber-border)",
  },
  note: {
    type: "note",
    label: "Günlük Not",
    shortLabel: "Not",
    dotVar: "var(--tag-muted-dot)",
    bgVar: "var(--tag-muted-bg)",
    textVar: "var(--tag-muted-text)",
    borderVar: "var(--tag-muted-border)",
  },
};

export function getDefaultShowInCalendar(type: AgendaItemType): boolean {
  return type !== "note";
}

export function sortAgendaItems(items: AgendaItem[]): AgendaItem[] {
  return [...items].sort((a, b) => {
    const aHasTime = Boolean(a.time);
    const bHasTime = Boolean(b.time);

    if (aHasTime && bHasTime && a.time !== b.time) {
      return (a.time ?? "").localeCompare(b.time ?? "");
    }
    if (aHasTime !== bHasTime) {
      return aHasTime ? -1 : 1;
    }
    return a.createdAt.localeCompare(b.createdAt);
  });
}

function resolveNodeLinkText(
  node: TipTapNode,
  metadata?: WorkspaceMetadataFile | null,
): string {
  const label =
    typeof node.attrs?.label === "string" ? node.attrs.label.trim() : "";
  if (label) {
    return label;
  }
  const targetType =
    typeof node.attrs?.targetType === "string" ? node.attrs.targetType : "";
  const targetId =
    typeof node.attrs?.targetId === "string" ? node.attrs.targetId.trim() : "";

  if (metadata && targetId) {
    if (targetType === "folder") {
      return metadata.folders[targetId]?.title || targetId;
    }
    if (targetType === "note" || targetType === "mindmap") {
      return metadata.index[targetId]?.title || targetId;
    }
  }
  return targetId;
}

function collectTextFromNode(
  node: TipTapNode,
  parts: string[],
  metadata?: WorkspaceMetadataFile | null,
): void {
  if (node.type === "workspaceLink") {
    const text = resolveNodeLinkText(node, metadata);
    if (text) {
      parts.push(text);
    }
  }
  if (typeof node.text === "string" && node.text.length > 0) {
    parts.push(node.text);
  }
  if (Array.isArray(node.content)) {
    for (const child of node.content) {
      collectTextFromNode(child, parts, metadata);
      if (child.type === "paragraph" || child.type === "listItem") {
        parts.push(" ");
      }
    }
  }
}

export function extractTipTapPlainText(
  doc: TipTapDocument | null | undefined,
  metadata?: WorkspaceMetadataFile | null,
): string {
  if (!doc || !Array.isArray(doc.content)) {
    return "";
  }
  const parts: string[] = [];
  for (const node of doc.content) {
    collectTextFromNode(node, parts, metadata);
    parts.push(" ");
  }
  return parts.join("").replace(/\s+/g, " ").trim();
}
