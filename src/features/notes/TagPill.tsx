import { X } from "lucide-react";
import type { TagDefinition } from "@/core/storage";
import { cn } from "@/lib/utils";
import { getTagStyle } from "./tagColors";

interface TagPillProps {
  tag: TagDefinition;
  active?: boolean;
  onClick?: () => void;
  onRemove?: () => void;
  className?: string;
}

export function TagPill({
  tag,
  active = false,
  onClick,
  onRemove,
  className,
}: TagPillProps) {
  const tagStyle = getTagStyle(tag.color);

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-pressed={active}
        title={`#${tag.name}`}
        style={tagStyle}
        className={cn(
          "inline-flex h-[28px] min-w-0 items-center gap-1 rounded-full px-2.5 text-[12px] font-medium transition-opacity duration-150 select-none hover:opacity-90",
          active && "ring-1 ring-accent-border",
          className,
        )}
      >
        <span className="min-w-0 truncate">
          <span className="opacity-75">#</span>
          {tag.name}
        </span>
      </button>
    );
  }

  return (
    <span
      title={`#${tag.name}`}
      style={tagStyle}
      className={cn(
        "group/tag inline-flex h-[28px] min-w-0 items-center gap-1 rounded-full px-2.5 text-[12px] font-medium transition-opacity duration-150 select-none",
        className,
      )}
    >
      <span className="min-w-0 truncate">
        <span className="opacity-75">#</span>
        {tag.name}
      </span>
      {onRemove && (
        <button
          type="button"
          onClick={onRemove}
          aria-label={`${tag.name} etiketini kaldır`}
          className="-mr-1 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full opacity-0 transition-opacity duration-150 hover:bg-black/15 focus-visible:opacity-100 group-hover/tag:opacity-80 hover:!opacity-100 dark:hover:bg-white/15"
        >
          <X className="h-2.5 w-2.5" strokeWidth={1.75} />
        </button>
      )}
    </span>
  );
}
