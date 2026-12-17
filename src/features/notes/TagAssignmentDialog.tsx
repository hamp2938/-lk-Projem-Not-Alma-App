import { useMemo, useState } from "react";
import { Check, Settings2, Tag } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { generateUuid, useWorkspace } from "@/core/storage";
import { getTagDotColor } from "./tagColors";
import { compareTurkish, normalizeTr } from "./treeUtils";

export interface TagAssignmentTarget {
  type: "folder" | "note";
  id: string;
  title: string;
}

interface TagAssignmentDialogProps {
  target: TagAssignmentTarget | null;
  onOpenChange: (open: boolean) => void;
  onOpenTagManager: () => void;
}

export function TagAssignmentDialog({
  target,
  onOpenChange,
  onOpenTagManager,
}: TagAssignmentDialogProps) {
  const { metadata, storage } = useWorkspace();
  const [query, setQuery] = useState("");
  const [isUpdating, setIsUpdating] = useState(false);

  const currentTagIds = useMemo(() => {
    if (!target || !metadata) {
      return [];
    }
    if (target.type === "folder") {
      return metadata.folders[target.id]?.tagIds ?? [];
    }
    return metadata.index[target.id]?.tagIds ?? [];
  }, [target, metadata]);

  const allTags = useMemo(() => {
    const list = Object.values(metadata?.tags ?? {});
    return list.sort((a, b) => compareTurkish(a.name, b.name));
  }, [metadata?.tags]);

  const normalizedQuery = normalizeTr(query);
  const filteredTags = useMemo(() => {
    if (!normalizedQuery) return allTags;
    return allTags.filter((tag) =>
      normalizeTr(tag.name).includes(normalizedQuery),
    );
  }, [allTags, normalizedQuery]);

  const exactExists = useMemo(() => {
    if (!normalizedQuery) return true;
    return allTags.some((tag) => normalizeTr(tag.name) === normalizedQuery);
  }, [allTags, normalizedQuery]);

  const applyTagIds = async (nextTagIds: string[]) => {
    if (!target) return;
    if (target.type === "folder") {
      await storage.updateFolder(target.id, { tagIds: nextTagIds });
    } else {
      await storage.updateNoteMetadata(target.id, { tagIds: nextTagIds });
    }
  };

  const handleToggle = async (tagId: string) => {
    if (!target || isUpdating) return;
    setIsUpdating(true);
    try {
      const exists = currentTagIds.includes(tagId);
      const next = exists
        ? currentTagIds.filter((id) => id !== tagId)
        : [...currentTagIds, tagId];
      await applyTagIds(next);
    } finally {
      setIsUpdating(false);
    }
  };

  const handleQuickCreate = async () => {
    const trimmed = query.trim();
    if (!trimmed || !target || isUpdating) return;
    setIsUpdating(true);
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
      await applyTagIds([...currentTagIds, tagId]);
      setQuery("");
    } finally {
      setIsUpdating(false);
    }
  };

  return (
    <Dialog
      open={Boolean(target)}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) {
          setQuery("");
        }
        onOpenChange(nextOpen);
      }}
    >
      <DialogContent className="max-w-sm p-5">
        <DialogHeader className="space-y-1 text-left">
          <DialogTitle className="truncate text-sm font-medium text-foreground">
            {target?.type === "folder"
              ? `Klasör Etiketleri: ${target.title}`
              : `Not Etiketleri: ${target?.title ?? ""}`}
          </DialogTitle>
          <DialogDescription className="text-[13px] text-muted-foreground">
            {target?.type === "folder"
              ? "Bu etiketler yalnızca klasöre atanır; içindeki notlara aktarılmaz."
              : "Etiket değişiklikleri anında kaydedilir."}
          </DialogDescription>
        </DialogHeader>

        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Etiket ara veya oluştur..."
          autoFocus
          className="h-8 text-[13px]"
        />

        <div className="max-h-56 space-y-0.5 overflow-y-auto">
          {filteredTags.length === 0 && !normalizedQuery && (
            <p className="py-4 text-center text-[13px] text-muted-foreground">
              Henüz etiket yok.
            </p>
          )}

          {filteredTags.map((tag) => {
            const isSelected = currentTagIds.includes(tag.id);
            return (
              <button
                key={tag.id}
                type="button"
                disabled={isUpdating}
                onClick={() => void handleToggle(tag.id)}
                className="flex min-h-[36px] w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-[13px] transition-colors hover:bg-accent md:min-h-0 md:h-[30px]"
              >
                <span className="flex min-w-0 items-center gap-2">
                  <span
                    className="h-2 w-2 shrink-0 rounded-full"
                    style={{ backgroundColor: getTagDotColor(tag.color) }}
                    aria-hidden="true"
                  />
                  <span className="truncate">{tag.name}</span>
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

          {normalizedQuery && !exactExists && (
            <button
              type="button"
              disabled={isUpdating}
              onClick={() => void handleQuickCreate()}
              className="flex min-h-[36px] w-full items-center gap-1.5 rounded-sm px-2 py-1.5 text-left text-xs text-primary transition-colors hover:bg-accent md:min-h-0"
            >
              <Tag className="h-3.5 w-3.5 shrink-0" strokeWidth={1.5} />
              <span className="truncate">
                &ldquo;{query.trim()}&rdquo; etiketini oluştur
              </span>
            </button>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-border/50 pt-2.5">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="gap-1.5 px-2 text-[13px] text-muted-foreground hover:text-foreground"
            onClick={() => {
              onOpenChange(false);
              onOpenTagManager();
            }}
          >
            <Settings2 className="h-3.5 w-3.5" strokeWidth={1.5} />
            <span>Etiketleri Yönet</span>
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => onOpenChange(false)}
          >
            Tamam
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
