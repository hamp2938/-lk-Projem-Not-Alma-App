import type { Editor } from "@tiptap/react";
import { isValidDateKey } from "@/core/navigation";
import type {
  CrossLinkTargetType,
  WorkspaceMetadataFile,
} from "@/core/storage";
import { formatTurkishFullDate } from "@/features/agenda/dateUtils";

export interface WorkspaceLinkAttrs {
  targetType: CrossLinkTargetType;
  targetId: string;
  label: string;
}

export interface LinkTargetOption {
  targetType: CrossLinkTargetType;
  targetId: string;
  title: string;
  subtitle?: string;
}

export interface ResolvedWorkspaceLink {
  exists: boolean;
  liveTitle: string;
  displayLabel: string;
  isRenamed: boolean;
  typeLabel: string;
  tooltipTitle: string;
  tooltipDetail: string | null;
}

const TYPE_LABELS: Record<CrossLinkTargetType, string> = {
  note: "Not",
  folder: "Klasör",
  mindmap: "Zihin Haritası",
  agenda: "Ajanda",
};

export function resolveWorkspaceLink(
  attrs: WorkspaceLinkAttrs,
  metadata: WorkspaceMetadataFile | null,
): ResolvedWorkspaceLink {
  const typeLabel = TYPE_LABELS[attrs.targetType] ?? "Bağlantı";
  const rawLabel = attrs.label.trim();

  if (attrs.targetType === "agenda") {
    if (!isValidDateKey(attrs.targetId)) {
      return {
        exists: false,
        liveTitle: "Silinmiş öğe",
        displayLabel: rawLabel || "Silinmiş öğe",
        isRenamed: false,
        typeLabel,
        tooltipTitle: "Silinmiş öğe — Hedef artık mevcut değil",
        tooltipDetail: null,
      };
    }

    const fullDate = formatTurkishFullDate(attrs.targetId);
    return {
      exists: true,
      liveTitle: fullDate,
      displayLabel: rawLabel || attrs.targetId,
      isRenamed: false,
      typeLabel,
      tooltipTitle: `Ajanda · ${fullDate} (${attrs.targetId})`,
      tooltipDetail: null,
    };
  }

  let liveTitle: string | null = null;

  if (attrs.targetType === "note") {
    const entry = metadata?.index[attrs.targetId];
    if (entry && entry.type === "note") {
      liveTitle = entry.title;
    }
  } else if (attrs.targetType === "folder") {
    const folder = metadata?.folders[attrs.targetId];
    if (folder) {
      liveTitle = folder.title;
    }
  } else if (attrs.targetType === "mindmap") {
    const entry = metadata?.index[attrs.targetId];
    if (entry && entry.type === "mindmap") {
      liveTitle = entry.title;
    }
  }

  if (liveTitle === null) {
    return {
      exists: false,
      liveTitle: "Silinmiş öğe",
      displayLabel: rawLabel || "Silinmiş öğe",
      isRenamed: false,
      typeLabel,
      tooltipTitle: "Silinmiş öğe — Hedef artık mevcut değil",
      tooltipDetail: null,
    };
  }

  const displayLabel = rawLabel || liveTitle;
  const isRenamed = rawLabel.length > 0 && rawLabel !== liveTitle;

  return {
    exists: true,
    liveTitle,
    displayLabel,
    isRenamed,
    typeLabel,
    tooltipTitle: `${typeLabel} · ${liveTitle}`,
    tooltipDetail: isRenamed ? `Güncel ad: ${liveTitle}` : null,
  };
}

export function insertWorkspaceLinkAtRange(
  editor: Editor,
  range: { from: number; to: number },
  target: LinkTargetOption,
  fallbackSelectedText = "",
): void {
  const docSize = editor.state.doc.content.size;
  const from = Math.max(0, Math.min(range.from, docSize));
  const to = Math.max(from, Math.min(range.to, docSize));

  const selectedText = fallbackSelectedText.trim();
  const label =
    selectedText ||
    (target.targetType === "agenda" ? target.targetId : target.title);

  const nextChar =
    to < docSize ? editor.state.doc.textBetween(to, to + 1, "") : "";
  const needsTrailingSpace = !/^\s$/.test(nextChar);

  const content: Array<Record<string, unknown>> = [
    {
      type: "workspaceLink",
      attrs: {
        targetType: target.targetType,
        targetId: target.targetId,
        label,
      },
    },
  ];

  if (needsTrailingSpace) {
    content.push({ type: "text", text: " " });
  }

  editor.chain().focus().insertContentAt({ from, to }, content).run();
}
