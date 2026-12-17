import type { CSSProperties } from "react";
import type { TagColorKey } from "@/core/storage";

export const TAG_COLOR_KEYS: readonly TagColorKey[] = [
  "default",
  "red",
  "amber",
  "green",
  "blue",
  "purple",
  "muted",
];

export interface TagColorMeta {
  label: string;
  bgVar: string;
  borderVar: string;
  textVar: string;
  dotVar: string;
}

export const TAG_COLOR_META: Record<TagColorKey, TagColorMeta> = {
  default: {
    label: "Varsayılan",
    bgVar: "var(--tag-default-bg)",
    borderVar: "var(--tag-default-border)",
    textVar: "var(--tag-default-text)",
    dotVar: "var(--tag-default-dot)",
  },
  red: {
    label: "Kırmızı",
    bgVar: "var(--tag-red-bg)",
    borderVar: "var(--tag-red-border)",
    textVar: "var(--tag-red-text)",
    dotVar: "var(--tag-red-dot)",
  },
  amber: {
    label: "Kehribar",
    bgVar: "var(--tag-amber-bg)",
    borderVar: "var(--tag-amber-border)",
    textVar: "var(--tag-amber-text)",
    dotVar: "var(--tag-amber-dot)",
  },
  green: {
    label: "Yeşil",
    bgVar: "var(--tag-green-bg)",
    borderVar: "var(--tag-green-border)",
    textVar: "var(--tag-green-text)",
    dotVar: "var(--tag-green-dot)",
  },
  blue: {
    label: "Mavi",
    bgVar: "var(--tag-blue-bg)",
    borderVar: "var(--tag-blue-border)",
    textVar: "var(--tag-blue-text)",
    dotVar: "var(--tag-blue-dot)",
  },
  purple: {
    label: "Mor",
    bgVar: "var(--tag-purple-bg)",
    borderVar: "var(--tag-purple-border)",
    textVar: "var(--tag-purple-text)",
    dotVar: "var(--tag-purple-dot)",
  },
  muted: {
    label: "Gri",
    bgVar: "var(--tag-muted-bg)",
    borderVar: "var(--tag-muted-border)",
    textVar: "var(--tag-muted-text)",
    dotVar: "var(--tag-muted-dot)",
  },
};

export function getTagStyle(color: TagColorKey): CSSProperties {
  const meta = TAG_COLOR_META[color] ?? TAG_COLOR_META.default;
  return {
    backgroundColor: meta.bgVar,
    color: meta.textVar,
  };
}

export function getTagDotColor(color: TagColorKey): string {
  return (TAG_COLOR_META[color] ?? TAG_COLOR_META.default).dotVar;
}
