import type { TipTapDocument, TipTapNode } from "@/core/storage";

export const FONT_SIZE_STEPS = [12, 14, 16, 18, 20, 24, 28, 32, 36] as const;

export type FontSizeStep = (typeof FONT_SIZE_STEPS)[number];

export const DEFAULT_FONT_SIZE: FontSizeStep = 16;

export function parseFontSizePx(raw: unknown): FontSizeStep {
  if (raw === null || raw === undefined) {
    return DEFAULT_FONT_SIZE;
  }

  const numeric =
    typeof raw === "number"
      ? raw
      : typeof raw === "string"
        ? Number.parseFloat(raw.replace(/px$/i, "").trim())
        : Number.NaN;

  if (!Number.isFinite(numeric) || numeric <= 0) {
    return DEFAULT_FONT_SIZE;
  }

  let closest: FontSizeStep = FONT_SIZE_STEPS[0];
  let smallestDiff = Math.abs(numeric - closest);

  for (const step of FONT_SIZE_STEPS) {
    const diff = Math.abs(numeric - step);
    if (diff < smallestDiff) {
      smallestDiff = diff;
      closest = step;
    }
  }

  return closest;
}

export function stepFontSize(
  current: FontSizeStep,
  delta: -1 | 1,
): FontSizeStep {
  const index = FONT_SIZE_STEPS.indexOf(current);
  const safeIndex = index === -1 ? FONT_SIZE_STEPS.indexOf(DEFAULT_FONT_SIZE) : index;
  const nextIndex = Math.max(
    0,
    Math.min(FONT_SIZE_STEPS.length - 1, safeIndex + delta),
  );
  return FONT_SIZE_STEPS[nextIndex];
}

export type EditorTextColorKey =
  | "default"
  | "red"
  | "amber"
  | "green"
  | "blue"
  | "purple"
  | "muted";

export interface EditorTextColorPreset {
  key: EditorTextColorKey;
  label: string;
  value: string | null;
  cssVar: string;
}

export const EDITOR_TEXT_COLORS: readonly EditorTextColorPreset[] = [
  {
    key: "default",
    label: "Varsayılan",
    value: null,
    cssVar: "var(--editor-text-default)",
  },
  {
    key: "red",
    label: "Kırmızı",
    value: "var(--editor-text-red)",
    cssVar: "var(--editor-text-red)",
  },
  {
    key: "amber",
    label: "Kehribar",
    value: "var(--editor-text-amber)",
    cssVar: "var(--editor-text-amber)",
  },
  {
    key: "green",
    label: "Yeşil",
    value: "var(--editor-text-green)",
    cssVar: "var(--editor-text-green)",
  },
  {
    key: "blue",
    label: "Mavi",
    value: "var(--editor-text-blue)",
    cssVar: "var(--editor-text-blue)",
  },
  {
    key: "purple",
    label: "Mor",
    value: "var(--editor-text-purple)",
    cssVar: "var(--editor-text-purple)",
  },
  {
    key: "muted",
    label: "Soluk Gri",
    value: "var(--editor-text-muted)",
    cssVar: "var(--editor-text-muted)",
  },
] as const;

export function findEditorTextColor(raw: unknown): EditorTextColorPreset {
  if (typeof raw === "string") {
    const normalized = raw.trim();
    const match = EDITOR_TEXT_COLORS.find(
      (preset) => preset.value !== null && preset.value === normalized,
    );
    if (match) {
      return match;
    }
  }
  return EDITOR_TEXT_COLORS[0];
}

export function normalizeTipTapContent(content: unknown): TipTapDocument {
  if (
    content &&
    typeof content === "object" &&
    (content as { type?: unknown }).type === "doc" &&
    Array.isArray((content as { content?: unknown }).content)
  ) {
    const nodes = (content as { content: TipTapNode[] }).content;
    if (nodes.length > 0) {
      return content as TipTapDocument;
    }
  }

  return {
    type: "doc",
    content: [{ type: "paragraph" }],
  };
}
