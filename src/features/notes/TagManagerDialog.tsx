import { useMemo, useState, type FormEvent } from "react";
import { Check, Pencil, Plus, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  generateUuid,
  useWorkspace,
  type TagColorKey,
  type TagDefinition,
} from "@/core/storage";
import { cn } from "@/lib/utils";
import { DeleteConfirmDialog } from "./DeleteConfirmDialog";
import { TAG_COLOR_KEYS, TAG_COLOR_META, getTagDotColor } from "./tagColors";
import { TagPill } from "./TagPill";
import { compareTurkish, getTagUsageCounts, normalizeTr } from "./treeUtils";

interface TagManagerDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function TagManagerDialog({
  open,
  onOpenChange,
}: TagManagerDialogProps) {
  const { metadata, storage } = useWorkspace();
  const [newName, setNewName] = useState("");
  const [newColor, setNewColor] = useState<TagColorKey>("blue");
  const [createError, setCreateError] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editColor, setEditColor] = useState<TagColorKey>("default");
  const [editError, setEditError] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<TagDefinition | null>(null);

  const tags = useMemo(() => {
    const list = Object.values(metadata?.tags ?? {});
    return list.sort((a, b) => compareTurkish(a.name, b.name));
  }, [metadata?.tags]);

  const usageCounts = useMemo(() => {
    const folders = metadata?.folders ?? {};
    const notes = Object.values(metadata?.index ?? {}).filter(
      (entry) => entry.type === "note",
    );
    return getTagUsageCounts(folders, notes);
  }, [metadata?.folders, metadata?.index]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) {
      setCreateError("Etiket adı boş bırakılamaz.");
      return;
    }

    const normalized = normalizeTr(trimmed);
    const duplicate = tags.some((t) => normalizeTr(t.name) === normalized);
    if (duplicate) {
      setCreateError("Bu isimde bir etiket zaten var.");
      return;
    }

    setIsCreating(true);
    setCreateError(null);
    try {
      const now = new Date().toISOString();
      await storage.saveTag({
        id: generateUuid(),
        name: trimmed,
        color: newColor,
        createdAt: now,
        updatedAt: now,
      });
      setNewName("");
    } catch (err) {
      setCreateError(
        err instanceof Error ? err.message : "Etiket oluşturulamadı.",
      );
    } finally {
      setIsCreating(false);
    }
  };

  const startEdit = (tag: TagDefinition) => {
    setEditingId(tag.id);
    setEditName(tag.name);
    setEditColor(tag.color);
    setEditError(null);
  };

  const handleSaveEdit = async (tag: TagDefinition) => {
    const trimmed = editName.trim();
    if (!trimmed) {
      setEditError("Etiket adı boş bırakılamaz.");
      return;
    }

    const normalized = normalizeTr(trimmed);
    const duplicate = tags.some(
      (t) => t.id !== tag.id && normalizeTr(t.name) === normalized,
    );
    if (duplicate) {
      setEditError("Bu isimde bir etiket zaten var.");
      return;
    }

    setEditError(null);
    await storage.saveTag({
      ...tag,
      name: trimmed,
      color: editColor,
      updatedAt: new Date().toISOString(),
    });
    setEditingId(null);
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-md p-5">
          <DialogHeader className="space-y-1 text-left">
            <DialogTitle className="text-sm font-medium text-foreground">
              Etiketleri Yönet
            </DialogTitle>
            <DialogDescription className="text-[13px] text-muted-foreground">
              Klasör ve notlarınıza doğrudan atanabilecek renkli etiketler
              oluşturun.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreate} className="space-y-2.5">
            <p className="text-[11px] font-medium tracking-wide text-muted-foreground">
              Yeni Etiket
            </p>
            <div className="flex items-center gap-2">
              <Input
                value={newName}
                onChange={(e) => {
                  setNewName(e.target.value);
                  if (createError) setCreateError(null);
                }}
                placeholder="Etiket adı..."
                disabled={isCreating}
                className="min-h-[40px] flex-1 md:min-h-0 md:h-8"
              />
              <Button
                type="submit"
                size="sm"
                disabled={isCreating}
                className="min-h-[40px] gap-1.5 md:min-h-0 md:h-8"
              >
                <Plus className="h-3.5 w-3.5" strokeWidth={1.5} />
                <span>Oluştur</span>
              </Button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-xs text-muted-foreground">
                Renk:
              </span>
              {TAG_COLOR_KEYS.map((colorKey) => {
                const selected = newColor === colorKey;
                return (
                  <button
                    key={colorKey}
                    type="button"
                    onClick={() => setNewColor(colorKey)}
                    title={TAG_COLOR_META[colorKey].label}
                    aria-label={`Renk: ${TAG_COLOR_META[colorKey].label}`}
                    aria-pressed={selected}
                    className={cn(
                      "flex h-6 w-6 items-center justify-center rounded-full border transition-transform",
                      selected
                        ? "border-foreground ring-1 ring-ring"
                        : "border-border hover:scale-105",
                    )}
                    style={{ backgroundColor: getTagDotColor(colorKey) }}
                  >
                    {selected && (
                      <Check
                        className="h-3 w-3 text-background"
                        strokeWidth={2}
                      />
                    )}
                  </button>
                );
              })}
            </div>

            {createError && (
              <p className="text-xs text-destructive">{createError}</p>
            )}
          </form>

          <div className="space-y-2 border-t border-border/50 pt-4">
            <p className="text-[11px] font-medium tracking-wide text-muted-foreground">
              Mevcut Etiketler
            </p>
            <div className="max-h-64 space-y-1 overflow-y-auto pr-1">
              {tags.length === 0 ? (
                <p className="py-6 text-center text-[13px] text-muted-foreground">
                  Henüz etiket oluşturulmadı.
                </p>
              ) : (
                tags.map((tag) => {
                  const isEditing = editingId === tag.id;
                  const counts = usageCounts[tag.id] ?? {
                    folderCount: 0,
                    noteCount: 0,
                  };

                  if (isEditing) {
                    return (
                      <div
                        key={tag.id}
                        className="space-y-2 rounded-md bg-drawer p-2.5"
                      >
                        <div className="flex items-center gap-1.5">
                          <Input
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                void handleSaveEdit(tag);
                              } else if (e.key === "Escape") {
                                setEditingId(null);
                              }
                            }}
                            autoFocus
                            className="h-8 flex-1 text-[13px]"
                          />
                          <Button
                            type="button"
                            size="xs"
                            onClick={() => void handleSaveEdit(tag)}
                          >
                            Kaydet
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            onClick={() => setEditingId(null)}
                            aria-label="Düzenlemeyi iptal et"
                          >
                            <X className="h-3.5 w-3.5" strokeWidth={1.5} />
                          </Button>
                        </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {TAG_COLOR_KEYS.map((colorKey) => {
                          const selected = editColor === colorKey;
                          return (
                            <button
                              key={colorKey}
                              type="button"
                              onClick={() => setEditColor(colorKey)}
                              title={TAG_COLOR_META[colorKey].label}
                              aria-label={`Renk: ${TAG_COLOR_META[colorKey].label}`}
                              aria-pressed={selected}
                              className={cn(
                                "flex h-5 w-5 items-center justify-center rounded-full border",
                                selected
                                  ? "border-foreground ring-1 ring-ring"
                                  : "border-border",
                              )}
                              style={{
                                backgroundColor: getTagDotColor(colorKey),
                              }}
                            >
                              {selected && (
                                <Check
                                  className="h-2.5 w-2.5 text-background"
                                  strokeWidth={2}
                                />
                              )}
                            </button>
                          );
                        })}
                      </div>

                      {editError && (
                        <p className="text-xs text-destructive">{editError}</p>
                      )}
                    </div>
                  );
                }

                return (
                  <div
                    key={tag.id}
                    className="flex items-center justify-between gap-2 rounded-md px-2 py-1.5 transition-colors hover:bg-drawer/80"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <TagPill tag={tag} />
                      <span className="truncate font-mono text-[11px] text-subtle-foreground">
                        {counts.noteCount} not · {counts.folderCount} klasör
                      </span>
                    </div>

                    <div className="flex shrink-0 items-center gap-0.5">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => startEdit(tag)}
                        aria-label={`${tag.name} etiketini düzenle`}
                        className="text-muted-foreground hover:text-foreground"
                      >
                        <Pencil className="h-3.5 w-3.5" strokeWidth={1.5} />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => setDeleteTarget(tag)}
                        aria-label={`${tag.name} etiketini sil`}
                        className="text-muted-foreground hover:text-destructive"
                      >
                        <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                      </Button>
                    </div>
                  </div>
                );
              })
            )}
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <DeleteConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) setDeleteTarget(null);
        }}
        title="Etiketi Sil"
        description={
          deleteTarget
            ? `"${deleteTarget.name}" etiketini silmek istediğinize emin misiniz? Atandığı tüm klasör ve notlardan kalıcı olarak kaldırılacaktır.`
            : ""
        }
        onConfirm={async () => {
          if (deleteTarget) {
            await storage.deleteTag(deleteTarget.id);
            if (editingId === deleteTarget.id) {
              setEditingId(null);
            }
          }
        }}
      />
    </>
  );
}
