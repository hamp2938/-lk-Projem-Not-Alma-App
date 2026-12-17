import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertCircle, Plus } from "lucide-react";
import {
  BentoRightBottomExtra,
  BentoRightTopCard,
  useBentoMobileDrawer,
} from "@/components/layout/AppShell";
import { useNavigation } from "@/core/navigation";
import {
  useWorkspace,
  type FolderRecord,
  type UuidIndexEntry,
} from "@/core/storage";
import { DeleteConfirmDialog } from "./DeleteConfirmDialog";
import { NamePromptDialog } from "./NamePromptDialog";
import { NoteDetailView } from "./NoteDetailView";
import { NotesSidebar } from "./NotesSidebar";
import {
  TagAssignmentDialog,
  type TagAssignmentTarget,
} from "./TagAssignmentDialog";
import { TagManagerDialog } from "./TagManagerDialog";
import { TagPill } from "./TagPill";
import { compareTurkish, getFolderAncestorIds } from "./treeUtils";

const EXPANDED_FOLDERS_KEY = "calisma-alani:expanded-folders";

function loadExpandedFolders(): Set<string> {
  try {
    const raw = localStorage.getItem(EXPANDED_FOLDERS_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return new Set(parsed.filter((item) => typeof item === "string"));
    }
  } catch {
    // ignore invalid localStorage data
  }
  return new Set();
}

function saveExpandedFolders(ids: Set<string>): void {
  try {
    localStorage.setItem(EXPANDED_FOLDERS_KEY, JSON.stringify(Array.from(ids)));
  } catch {
    // ignore storage quota errors
  }
}

type NamePromptState =
  | { kind: "create-folder"; parentId: string | null }
  | { kind: "rename-folder"; folder: FolderRecord }
  | { kind: "rename-note"; note: UuidIndexEntry }
  | null;

type DeleteTargetState =
  | { kind: "folder"; folder: FolderRecord }
  | { kind: "note"; id: string; title: string }
  | null;

export function NotesView() {
  const { metadata, storage } = useWorkspace();
  const { currentLocation, navigateTo, replaceLocation } = useNavigation();
  const { closeMobileDrawer, openMobileDrawer } = useBentoMobileDrawer();

  const selectedNoteId =
    currentLocation.section === "notes" ? currentLocation.noteId : null;
  const highlightedFolderId =
    currentLocation.section === "notes" ? currentLocation.folderId : null;

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedTagIds, setSelectedTagIds] = useState<string[]>([]);
  const [expandedFolderIds, setExpandedFolderIds] = useState<Set<string>>(() =>
    loadExpandedFolders(),
  );

  const [namePrompt, setNamePrompt] = useState<NamePromptState>(null);
  const [tagManagerOpen, setTagManagerOpen] = useState(false);
  const [tagAssignmentTarget, setTagAssignmentTarget] =
    useState<TagAssignmentTarget | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DeleteTargetState>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const folders = metadata?.folders ?? {};
  const tags = metadata?.tags ?? {};

  const notes = useMemo(() => {
    const index = metadata?.index ?? {};
    return Object.values(index).filter((entry) => entry.type === "note");
  }, [metadata?.index]);

  // Clear selectedNoteId if the note no longer exists in index
  useEffect(() => {
    if (selectedNoteId && !metadata?.index[selectedNoteId]) {
      replaceLocation({ section: "notes", noteId: null, folderId: null });
    }
  }, [selectedNoteId, metadata?.index, replaceLocation]);

  // Expand ancestor folders when navigating to a note or folder
  useEffect(() => {
    if (selectedNoteId) {
      const entry = metadata?.index[selectedNoteId];
      if (entry?.parentId) {
        const ancestors = getFolderAncestorIds(entry.parentId, folders);
        if (ancestors.length > 0) {
          setExpandedFolderIds((prev) => {
            const next = new Set(prev);
            let changed = false;
            for (const id of ancestors) {
              if (!next.has(id)) {
                next.add(id);
                changed = true;
              }
            }
            if (!changed) return prev;
            saveExpandedFolders(next);
            return next;
          });
        }
      }
      return;
    }

    if (highlightedFolderId && folders[highlightedFolderId]) {
      const ancestors = getFolderAncestorIds(highlightedFolderId, folders);
      if (ancestors.length > 0) {
        setExpandedFolderIds((prev) => {
          const next = new Set(prev);
          let changed = false;
          for (const id of ancestors) {
            if (!next.has(id)) {
              next.add(id);
              changed = true;
            }
          }
          if (!changed) return prev;
          saveExpandedFolders(next);
          return next;
        });
      }
      setSearchQuery("");
      setSelectedTagIds([]);
    }
  }, [selectedNoteId, highlightedFolderId, metadata?.index, folders]);

  // Remove deleted tags from active filter selection
  useEffect(() => {
    setSelectedTagIds((prev) => {
      const next = prev.filter((id) => Boolean(tags[id]));
      return next.length === prev.length ? prev : next;
    });
  }, [tags]);

  const handleToggleFolderExpand = useCallback((folderId: string) => {
    setExpandedFolderIds((prev) => {
      const next = new Set(prev);
      if (next.has(folderId)) {
        next.delete(folderId);
      } else {
        next.add(folderId);
      }
      saveExpandedFolders(next);
      return next;
    });
  }, []);

  const ensureFolderExpanded = useCallback((folderId: string | null) => {
    if (!folderId) return;
    setExpandedFolderIds((prev) => {
      if (prev.has(folderId)) return prev;
      const next = new Set(prev);
      next.add(folderId);
      saveExpandedFolders(next);
      return next;
    });
  }, []);

  const handleCreateNote = useCallback(
    async (parentId: string | null) => {
      setActionError(null);
      try {
        const created = await storage.createNote(parentId);
        ensureFolderExpanded(parentId);
        navigateTo({ section: "notes", noteId: created.id, folderId: null });
        closeMobileDrawer();
      } catch (err) {
        setActionError(
          err instanceof Error ? err.message : "Not oluşturulamadı.",
        );
      }
    },
    [closeMobileDrawer, ensureFolderExpanded, navigateTo, storage],
  );

  const handleSelectNote = useCallback(
    (noteId: string) => {
      navigateTo({ section: "notes", noteId, folderId: null });
      closeMobileDrawer();
    },
    [closeMobileDrawer, navigateTo],
  );

  const handleMoveNote = useCallback(
    async (noteId: string, targetParentId: string | null) => {
      setActionError(null);
      try {
        await storage.updateNoteMetadata(noteId, { parentId: targetParentId });
        ensureFolderExpanded(targetParentId);
      } catch (err) {
        setActionError(
          err instanceof Error ? err.message : "Not taşınamadı.",
        );
      }
    },
    [ensureFolderExpanded, storage],
  );

  const handleToggleFilterTag = useCallback((tagId: string) => {
    setSelectedTagIds((prev) =>
      prev.includes(tagId)
        ? prev.filter((id) => id !== tagId)
        : [...prev, tagId],
    );
  }, []);

  const handleClearFilters = useCallback(() => {
    setSearchQuery("");
    setSelectedTagIds([]);
  }, []);

  const folderDeleteImpact = useMemo(() => {
    if (deleteTarget?.kind !== "folder") return null;
    return storage.getFolderDeleteImpact(deleteTarget.folder.id);
  }, [deleteTarget, storage]);

  const deleteDescription = useMemo(() => {
    if (!deleteTarget) return "";
    if (deleteTarget.kind === "note") {
      return `"${deleteTarget.title}" notu ve yerel dosyası kalıcı olarak silinecektir.`;
    }
    const subFolders = Math.max(
      0,
      (folderDeleteImpact?.folderIds.length ?? 1) - 1,
    );
    const noteCount = folderDeleteImpact?.noteIds.length ?? 0;
    if (subFolders === 0 && noteCount === 0) {
      return `"${deleteTarget.folder.title}" klasörü kalıcı olarak silinecektir.`;
    }
    return `"${deleteTarget.folder.title}" klasörü silinecektir. Bu işlem içindeki ${subFolders} alt klasör ve ${noteCount} notu da kalıcı olarak silecektir.`;
  }, [deleteTarget, folderDeleteImpact]);

  const sortedTags = useMemo(() => {
    return Object.values(tags).sort((a, b) => compareTurkish(a.name, b.name));
  }, [tags]);

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col overflow-hidden">
      {actionError && (
        <div className="mb-2 flex shrink-0 items-center justify-between gap-2 rounded-2xl border border-destructive/40 bg-destructive/10 px-3.5 py-2 text-xs text-destructive">
          <span className="flex items-center gap-1.5">
            <AlertCircle className="h-3.5 w-3.5 shrink-0" strokeWidth={1.5} />
            <span>{actionError}</span>
          </span>
          <button
            type="button"
            onClick={() => setActionError(null)}
            className="text-[11px] underline"
          >
            Kapat
          </button>
        </div>
      )}

      {/* Top-Right Bento Card: Folders & Notes Tree */}
      <BentoRightTopCard>
        <NotesSidebar
          folders={folders}
          notes={notes}
          tags={tags}
          selectedNoteId={selectedNoteId}
          highlightedFolderId={highlightedFolderId}
          searchQuery={searchQuery}
          selectedTagIds={selectedTagIds}
          expandedFolderIds={expandedFolderIds}
          onSearchQueryChange={setSearchQuery}
          onToggleFilterTag={handleToggleFilterTag}
          onClearFilters={handleClearFilters}
          onToggleFolderExpand={handleToggleFolderExpand}
          onSelectNote={handleSelectNote}
          onCreateNote={(parentId) => void handleCreateNote(parentId)}
          onCreateFolder={(parentId) =>
            setNamePrompt({ kind: "create-folder", parentId })
          }
          onRenameFolder={(folder) =>
            setNamePrompt({ kind: "rename-folder", folder })
          }
          onDeleteFolder={(folder) =>
            setDeleteTarget({ kind: "folder", folder })
          }
          onOpenFolderTags={(folder) =>
            setTagAssignmentTarget({
              type: "folder",
              id: folder.id,
              title: folder.title,
            })
          }
          onRenameNote={(note) =>
            setNamePrompt({ kind: "rename-note", note })
          }
          onMoveNote={(noteId, targetParentId) =>
            void handleMoveNote(noteId, targetParentId)
          }
          onDeleteNote={(note) =>
            setDeleteTarget({ kind: "note", id: note.id, title: note.title })
          }
          onOpenNoteTags={(note) =>
            setTagAssignmentTarget({
              type: "note",
              id: note.id,
              title: note.title,
            })
          }
          onOpenTagManager={() => setTagManagerOpen(true)}
        />
      </BentoRightTopCard>

      {/* Bottom-Right Extra Fallback when no note is currently open */}
      {!selectedNoteId && (
        <BentoRightBottomExtra>
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="truncate text-[12px] font-semibold tracking-tight text-foreground">
                Etiketler &amp; Araçlar
              </span>
              <button
                type="button"
                onClick={() => setTagManagerOpen(true)}
                className="inline-flex h-[24px] shrink-0 items-center gap-1 rounded-full border border-dashed border-bento-border px-2 text-[11.5px] font-medium text-muted-foreground transition-colors duration-150 hover:border-accent-border hover:bg-accent-soft hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              >
                <Plus className="h-3 w-3 shrink-0" strokeWidth={1.5} />
                <span>Etiket</span>
              </button>
            </div>
            {sortedTags.length > 0 ? (
              <div className="grid max-h-[96px] grid-cols-2 gap-1.5 overflow-y-auto pr-0.5 [scrollbar-width:thin]">
                {sortedTags.map((tag) => (
                  <TagPill
                    key={tag.id}
                    tag={tag}
                    active={selectedTagIds.includes(tag.id)}
                    onClick={() => handleToggleFilterTag(tag.id)}
                    className="w-full min-w-0"
                  />
                ))}
              </div>
            ) : (
              <p className="text-[11.5px] text-subtle-foreground">
                Henüz etiket oluşturulmadı.
              </p>
            )}
          </div>
        </BentoRightBottomExtra>
      )}

      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        <NoteDetailView
          noteId={selectedNoteId}
          focusedFolderId={highlightedFolderId}
          onBackToList={openMobileDrawer}
          onCreateNote={() => void handleCreateNote(null)}
          onCreateNoteInFolder={(folderId) => void handleCreateNote(folderId)}
          onCreateFolder={() =>
            setNamePrompt({ kind: "create-folder", parentId: null })
          }
          onDeleteNote={(note) =>
            setDeleteTarget({ kind: "note", id: note.id, title: note.title })
          }
          onOpenTagManager={() => setTagManagerOpen(true)}
        />
      </div>

      {/* Create / Rename Folder & Rename Note Dialog */}
      <NamePromptDialog
        open={Boolean(namePrompt)}
        onOpenChange={(open) => {
          if (!open) setNamePrompt(null);
        }}
        title={
          namePrompt?.kind === "create-folder"
            ? namePrompt.parentId
              ? "Alt Klasör Oluştur"
              : "Yeni Klasör"
            : namePrompt?.kind === "rename-folder"
              ? "Klasörü Yeniden Adlandır"
              : "Notu Yeniden Adlandır"
        }
        label={
          namePrompt?.kind === "rename-note" ? "Not Başlığı" : "Klasör Adı"
        }
        placeholder={
          namePrompt?.kind === "rename-note"
            ? "Not başlığı girin..."
            : "Klasör adı girin..."
        }
        initialValue={
          namePrompt?.kind === "rename-folder"
            ? namePrompt.folder.title
            : namePrompt?.kind === "rename-note"
              ? namePrompt.note.title
              : ""
        }
        submitLabel={
          namePrompt?.kind === "create-folder" ? "Oluştur" : "Kaydet"
        }
        onSubmit={async (value) => {
          if (!namePrompt) return;
          if (namePrompt.kind === "create-folder") {
            await storage.createFolder(value, namePrompt.parentId);
            ensureFolderExpanded(namePrompt.parentId);
          } else if (namePrompt.kind === "rename-folder") {
            await storage.updateFolder(namePrompt.folder.id, { title: value });
          } else if (namePrompt.kind === "rename-note") {
            await storage.updateNoteMetadata(namePrompt.note.id, {
              title: value,
            });
          }
        }}
      />

      {/* Tag Manager Dialog */}
      <TagManagerDialog
        open={tagManagerOpen}
        onOpenChange={setTagManagerOpen}
      />

      {/* Tag Assignment Dialog (Folder / Note) */}
      <TagAssignmentDialog
        target={tagAssignmentTarget}
        onOpenChange={(open) => {
          if (!open) setTagAssignmentTarget(null);
        }}
        onOpenTagManager={() => setTagManagerOpen(true)}
      />

      {/* Delete Confirmation Dialog */}
      <DeleteConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title={
          deleteTarget?.kind === "folder" ? "Klasörü Sil" : "Notu Sil"
        }
        description={deleteDescription}
        onConfirm={async () => {
          if (!deleteTarget) return;
          try {
            if (deleteTarget.kind === "folder") {
              const { deletedNoteIds } = await storage.deleteFolderRecursive(
                deleteTarget.folder.id,
              );
              if (selectedNoteId && deletedNoteIds.includes(selectedNoteId)) {
                replaceLocation({
                  section: "notes",
                  noteId: null,
                  folderId: null,
                });
              }
            } else {
              await storage.deleteNote(deleteTarget.id);
              if (selectedNoteId === deleteTarget.id) {
                replaceLocation({
                  section: "notes",
                  noteId: null,
                  folderId: null,
                });
              }
            }
          } catch (err) {
            setActionError(
              err instanceof Error ? err.message : "Silme işlemi başarısız oldu.",
            );
          }
        }}
      />
    </div>
  );
}
