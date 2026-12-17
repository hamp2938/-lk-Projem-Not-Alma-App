import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import { Check, Plus, Settings2, Tag } from "lucide-react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { generateUuid, useWorkspace } from "@/core/storage";
import { cn } from "@/lib/utils";
import { getTagDotColor } from "./tagColors";
import { compareTurkish, normalizeTr } from "./treeUtils";

interface TagPickerPopoverProps {
  selectedTagIds: string[];
  onToggleTag: (tagId: string) => Promise<void> | void;
  onOpenTagManager: () => void;
  dropdownSide?: "top" | "bottom";
  align?: "start" | "center" | "end";
}

export function TagPickerPopover({
  selectedTagIds,
  onToggleTag,
  onOpenTagManager,
  dropdownSide = "top",
  align = "end",
}: TagPickerPopoverProps) {
  const { metadata, storage } = useWorkspace();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const [isCreating, setIsCreating] = useState(false);

  const inputRef = useRef<HTMLInputElement | null>(null);

  const allTags = useMemo(() => {
    const list = Object.values(metadata?.tags ?? {});
    return list.sort((a, b) => compareTurkish(a.name, b.name));
  }, [metadata?.tags]);

  const normalizedQuery = normalizeTr(query);
  const filteredTags = useMemo(() => {
    if (!normalizedQuery) {
      return allTags;
    }
    return allTags.filter((tag) =>
      normalizeTr(tag.name).includes(normalizedQuery),
    );
  }, [allTags, normalizedQuery]);

  const exactMatch = useMemo(() => {
    if (!normalizedQuery) return null;
    return (
      allTags.find((tag) => normalizeTr(tag.name) === normalizedQuery) ?? null
    );
  }, [allTags, normalizedQuery]);

  const canCreate = Boolean(normalizedQuery && !exactMatch);
  const totalOptions = filteredTags.length + (canCreate ? 1 : 0);

  useEffect(() => {
    setActiveIndex(0);
  }, [query, open]);

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (!nextOpen) {
      setQuery("");
    }
  };

  const handleQuickCreate = async (rawName: string) => {
    const trimmed = rawName.trim().replace(/^#+/, "").trim();
    if (!trimmed || isCreating) {
      return;
    }
    setIsCreating(true);
    try {
      const now = new Date().toISOString();
      const tagId = generateUuid();
      await storage.saveTag({
        id: tagId,
        name: trimmed,
        color: "blue",
        createdAt: now,
        updatedAt: now,
      });
      await onToggleTag(tagId);
      setQuery("");
      inputRef.current?.focus();
    } finally {
      setIsCreating(false);
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Escape") {
      e.preventDefault();
      handleOpenChange(false);
      return;
    }

    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (totalOptions > 0) {
        setActiveIndex((prev) => (prev + 1) % totalOptions);
      }
      return;
    }

    if (e.key === "ArrowUp") {
      e.preventDefault();
      if (totalOptions > 0) {
        setActiveIndex((prev) => (prev - 1 + totalOptions) % totalOptions);
      }
      return;
    }

    if (e.key === "Enter") {
      e.preventDefault();
      if (exactMatch && activeIndex === 0) {
        void onToggleTag(exactMatch.id);
        setQuery("");
        return;
      }
      if (activeIndex < filteredTags.length) {
        const chosen = filteredTags[activeIndex];
        if (chosen) {
          void onToggleTag(chosen.id);
          setQuery("");
          return;
        }
      }
      if (canCreate) {
        void handleQuickCreate(query);
      }
    }
  };

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <button
          type="button"
          data-active={open ? "true" : "false"}
          aria-expanded={open}
          className={cn(
            "workspace-glow-pill inline-flex h-[24px] shrink-0 items-center gap-1 rounded-full border border-dashed px-2 text-[11.5px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring",
            open
              ? "border-transparent bg-accent-soft text-primary"
              : "border-bento-border text-muted-foreground hover:border-accent-border hover:bg-accent-soft hover:text-foreground",
          )}
        >
          <Plus className="h-3 w-3 shrink-0" strokeWidth={1.5} />
          <span>Etiket</span>
        </button>
      </PopoverTrigger>

      <PopoverContent
        side={dropdownSide}
        align={align}
        sideOffset={8}
        collisionPadding={12}
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          inputRef.current?.focus();
        }}
        className="z-50 w-60 rounded-2xl border border-bento-border bg-popover p-2 text-popover-foreground shadow-sm"
      >
        <div className="mb-1.5 flex h-8 items-center rounded-xl border border-bento-border bg-background/60 px-2.5 transition-colors focus-within:border-accent-border">
          <span
            aria-hidden="true"
            className="text-[12px] font-medium text-subtle-foreground"
          >
            #
          </span>
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            disabled={isCreating}
            placeholder="Etiket ara veya oluştur..."
            aria-label="Etiket ara veya oluştur"
            className="h-full min-w-0 flex-1 bg-transparent pl-1 text-[12.5px] text-foreground placeholder:text-subtle-foreground outline-none"
          />
        </div>

        <div
          role="listbox"
          aria-label="Etiket önerileri"
          className="max-h-48 space-y-0.5 overflow-y-auto"
        >
          {filteredTags.length === 0 && !canCreate && (
            <p className="px-2.5 py-2.5 text-center text-[12px] text-muted-foreground">
              Etiket adı yazıp Enter&apos;a basın.
            </p>
          )}

          {filteredTags.map((tag, index) => {
            const isSelected = selectedTagIds.includes(tag.id);
            const isHighlighted = activeIndex === index;
            return (
              <button
                key={tag.id}
                type="button"
                role="option"
                aria-selected={isSelected}
                onMouseEnter={() => setActiveIndex(index)}
                onClick={() => {
                  void onToggleTag(tag.id);
                  setQuery("");
                  inputRef.current?.focus();
                }}
                className={cn(
                  "flex min-h-[34px] w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1 text-left text-[13px] transition-colors duration-150 md:min-h-0 md:h-[30px]",
                  isHighlighted
                    ? "bg-accent-soft text-foreground"
                    : "text-muted-foreground hover:bg-accent hover:text-foreground",
                )}
              >
                <span className="flex min-w-0 items-center gap-2">
                  <span
                    className="h-1.5 w-1.5 shrink-0 rounded-full opacity-80"
                    style={{ backgroundColor: getTagDotColor(tag.color) }}
                    aria-hidden="true"
                  />
                  <span className="truncate">
                    <span className="text-subtle-foreground">#</span>
                    {tag.name}
                  </span>
                </span>
                {isSelected && (
                  <Check
                    className="h-3.5 w-3.5 shrink-0 text-primary"
                    strokeWidth={1.5}
                  />
                )}
              </button>
            );
          })}

          {canCreate && (
            <button
              type="button"
              role="option"
              aria-selected={activeIndex === filteredTags.length}
              disabled={isCreating}
              onMouseEnter={() => setActiveIndex(filteredTags.length)}
              onClick={() => void handleQuickCreate(query)}
              className={cn(
                "flex min-h-[34px] w-full items-center gap-2 rounded-lg px-2.5 py-1 text-left text-[12px] text-primary transition-colors duration-150 md:min-h-0 md:h-[30px]",
                activeIndex === filteredTags.length
                  ? "bg-accent-soft"
                  : "hover:bg-accent",
              )}
            >
              <Tag className="h-3.5 w-3.5 shrink-0" strokeWidth={1.5} />
              <span className="truncate">
                #{query.trim().replace(/^#+/, "")} oluştur
              </span>
            </button>
          )}
        </div>

        <div className="mt-1.5 border-t border-bento-border pt-1.5">
          <button
            type="button"
            onClick={() => {
              handleOpenChange(false);
              onOpenTagManager();
            }}
            className="flex min-h-[34px] w-full items-center gap-2 rounded-lg px-2.5 py-1 text-left text-[12px] text-muted-foreground transition-colors duration-150 hover:bg-accent hover:text-foreground md:min-h-0 md:h-[28px]"
          >
            <Settings2 className="h-3.5 w-3.5 shrink-0" strokeWidth={1.5} />
            <span>Etiketleri Yönet</span>
          </button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
