import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  AlertCircle,
  Check,
  ChevronRight,
  FilePlus2,
  FileText,
  Folder,
  FolderInput,
  FolderPlus,
  Trash2,
} from "lucide-react";
import {
  BentoRightBottomExtra,
  BentoTopBarAfterRefresh,
  BentoTopBarBeforeRefresh,
} from "@/components/layout/AppShell";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  ExternalModificationError,
  getStoredNoteBodyFont,
  persistNoteBodyFont,
  registerBeforeCloseFlusher,
  useWorkspace,
  type FolderRecord,
  type NoteBodyFont,
  type NoteDocument,
  type TagDefinition,
  type TipTapDocument,
} from "@/core/storage";
import { formatTurkishDateTime } from "@/features/agenda/dateUtils";
import {
  editorHistoryStore,
  getNoteHistoryKey,
  registerBeforeLinkNavigateFlusher,
  useWindowEditorHistoryShortcuts,
} from "@/features/links";
import {
  EditorToolbar,
  NoteEditorSurface,
  useNoteEditor,
} from "./editor";
import { TagPickerPopover } from "./TagPickerPopover";
import { TagPill } from "./TagPill";
import { getFlattenedFolderOptions, getFolderBreadcrumb } from "./treeUtils";

interface NoteDetailViewProps {
  noteId: string | null;
  focusedFolderId?: string | null;
  onBackToList: () => void;
  onCreateNote: () => void;
  onCreateNoteInFolder?: (folderId: string) => void;
  onCreateFolder: () => void;
  onDeleteNote: (note: { id: string; title: string }) => void;
  onOpenTagManager: () => void;
}

interface NoteDocumentEditorProps {
  note: NoteDocument;
  breadcrumbs: FolderRecord[];
  titleDraft: string;
  noteBodyFont: NoteBodyFont;
  conflictBanner?: ReactNode;
  onTitleChange: (nextTitle: string) => void;
  onTitleFocus: () => void;
  onTitleBlur: () => void;
  onContentChange: (nextContent: TipTapDocument) => void;
  onToggleNoteBodyFont: () => void;
}

function NoteDocumentEditor({
  note,
  breadcrumbs,
  titleDraft,
  noteBodyFont,
  conflictBanner,
  onTitleChange,
  onTitleFocus,
  onTitleBlur,
  onContentChange,
  onToggleNoteBodyFont,
}: NoteDocumentEditorProps) {
  const historyKey = getNoteHistoryKey(note.id);
  const editor = useNoteEditor({
    historyKey,
    initialContent: note.content,
    onContentChange,
  });

  useWindowEditorHistoryShortcuts(editor);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2.5 sm:flex-row sm:gap-3">
      {/* Left Vertical Floating Editor Strip */}
      <EditorToolbar
        editor={editor}
        historyKey={historyKey}
        noteBodyFont={noteBodyFont}
        onToggleNoteBodyFont={onToggleNoteBodyFont}
      />

      {/* Center Editorial Note Bento Card */}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-2xl border border-bento-border bg-bento-canvas">
        {conflictBanner}

        <div className="min-h-0 flex-1 overflow-y-auto">
          <div className="mx-auto flex min-h-full w-full max-w-3xl flex-1 flex-col px-5 py-6 sm:px-10 sm:py-8">
            {/* Subtle Folder Location Label */}
            <nav
              aria-label="Not konumu"
              className="mb-2 flex min-w-0 items-center gap-1.5 text-[12px] text-muted-foreground"
            >
              <Folder
                className="h-3.5 w-3.5 shrink-0 text-subtle-foreground"
                strokeWidth={1.5}
              />
              {breadcrumbs.length === 0 ? (
                <span className="truncate">Kök Dizin</span>
              ) : (
                breadcrumbs.map((folder, index) => (
                  <span
                    key={folder.id}
                    className="flex min-w-0 items-center gap-1"
                  >
                    {index > 0 && (
                      <ChevronRight
                        className="h-3 w-3 shrink-0 text-subtle-foreground"
                        strokeWidth={1.5}
                      />
                    )}
                    <span className="truncate">{folder.title}</span>
                  </span>
                ))
              )}
            </nav>

            {/* Inline Editable Newsreader Title */}
            <input
              type="text"
              value={titleDraft}
              onChange={(e) => onTitleChange(e.target.value)}
              onFocus={onTitleFocus}
              onBlur={onTitleBlur}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  if (editor) {
                    editor.commands.focus("start");
                  } else {
                    e.currentTarget.blur();
                  }
                }
              }}
              placeholder="Adsız Not"
              aria-label="Not başlığı"
              className="font-editorial w-full border-0 bg-transparent text-[30px] leading-tight font-medium tracking-tight text-foreground outline-none placeholder:text-subtle-foreground"
            />

            {/* Quiet Timestamp (no raw .json path, flows directly into body) */}
            <div className="mt-2 mb-6 font-mono text-[11px] text-subtle-foreground">
              Son güncelleme: {formatTurkishDateTime(note.updatedAt)}
            </div>

            {/* TipTap Rich Text Editor */}
            <NoteEditorSurface editor={editor} noteBodyFont={noteBodyFont} />
          </div>
        </div>
      </div>
    </div>
  );
}

export function NoteDetailView({
  noteId,
  focusedFolderId = null,
  onBackToList,
  onCreateNote,
  onCreateNoteInFolder,
  onCreateFolder,
  onDeleteNote,
  onOpenTagManager,
}: NoteDetailViewProps) {
  const { metadata, storage, focusCheckVersion, reportExternalFileRefresh } =
    useWorkspace();

  const [note, setNote] = useState<NoteDocument | null>(null);
  const [titleDraft, setTitleDraft] = useState("");
  const [noteBodyFont, setNoteBodyFont] = useState<NoteBodyFont>(() =>
    getStoredNoteBodyFont(),
  );
  const [editorRevision, setEditorRevision] = useState(0);

  const handleToggleNoteBodyFont = useCallback(() => {
    setNoteBodyFont((prev) => {
      const next: NoteBodyFont = prev === "modern" ? "editorial" : "modern";
      persistNoteBodyFont(next);
      return next;
    });
  }, []);
  const [externalConflict, setExternalConflict] = useState<{
    doc: NoteDocument | null;
    deleted: boolean;
    mtimeMs: number | null;
  } | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [saveState, setSaveState] = useState<
    "idle" | "saving" | "saved" | "error"
  >("idle");
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  const debounceRef = useRef<number | null>(null);
  const contentDebounceRef = useRef<number | null>(null);
  const activeNoteIdRef = useRef<string | null>(null);
  const loadedMtimeRef = useRef<number | null>(null);
  const loadedUpdatedAtRef = useRef<string | null>(null);
  const externalConflictRef = useRef(externalConflict);
  externalConflictRef.current = externalConflict;
  const lastHandledSyncVersionRef = useRef(focusCheckVersion);
  const pendingTitleRef = useRef<{ id: string; title: string } | null>(null);
  const pendingContentRef = useRef<{
    id: string;
    content: TipTapDocument;
  } | null>(null);
  const isTitleFocusedRef = useRef(false);
  const titleEditVersionRef = useRef(0);
  const contentSaveSeqRef = useRef(0);
  const inflightSaveRef = useRef<Promise<unknown> | null>(null);

  // A save was rejected because the file changed on disk after it was loaded:
  // load the disk version and surface the conflict banner instead of overwriting.
  const enterExternalConflict = useCallback(
    async (targetId: string) => {
      if (debounceRef.current !== null) {
        window.clearTimeout(debounceRef.current);
        debounceRef.current = null;
      }
      if (contentDebounceRef.current !== null) {
        window.clearTimeout(contentDebounceRef.current);
        contentDebounceRef.current = null;
      }
      let conflict: {
        doc: NoteDocument | null;
        deleted: boolean;
        mtimeMs: number | null;
      };
      try {
        const { doc, mtimeMs } = await storage.readNoteWithMeta(targetId);
        conflict = { doc, deleted: doc === null, mtimeMs };
      } catch {
        conflict = { doc: null, deleted: false, mtimeMs: null };
      }
      if (activeNoteIdRef.current !== targetId) {
        return;
      }
      setSaveState("idle");
      setExternalConflict(conflict);
    },
    [storage],
  );

  const flushTitleSave = useCallback(
    async (
      targetId: string,
      rawTitle: string,
      syncInputAfterSave = false,
    ) => {
      if (debounceRef.current !== null) {
        window.clearTimeout(debounceRef.current);
        debounceRef.current = null;
      }
      pendingTitleRef.current = null;
      const requestVersion = titleEditVersionRef.current;
      const trimmed = rawTitle.trim() || "Adsız Not";

      setSaveState("saving");
      setSaveError(null);
      try {
        const promise = storage.updateNoteMetadata(
          targetId,
          { title: trimmed },
          loadedMtimeRef.current,
        );
        inflightSaveRef.current = promise;
        const updated = await promise;
        const notePath = await storage.getNotePath(targetId);
        if (activeNoteIdRef.current === targetId) {
          loadedUpdatedAtRef.current = updated.updatedAt;
          loadedMtimeRef.current = storage.getLastKnownFileMtime(notePath);
          setNote((prev) =>
            prev && prev.id === targetId
              ? {
                  ...prev,
                  title: updated.title,
                  updatedAt: updated.updatedAt,
                }
              : updated,
          );
          if (titleEditVersionRef.current === requestVersion) {
            if (pendingContentRef.current === null) {
              setSaveState("saved");
            }
            if (syncInputAfterSave || !isTitleFocusedRef.current) {
              setTitleDraft(updated.title);
            }
          }
        }
      } catch (err) {
        if (err instanceof ExternalModificationError) {
          pendingTitleRef.current = { id: targetId, title: rawTitle };
          if (activeNoteIdRef.current === targetId) {
            await enterExternalConflict(targetId);
          }
          return;
        }
        pendingTitleRef.current = { id: targetId, title: rawTitle };
        if (activeNoteIdRef.current === targetId) {
          setSaveState("error");
          setSaveError(
            err instanceof Error ? err.message : "Not başlığı kaydedilemedi.",
          );
        }
      }
    },
    [enterExternalConflict, storage],
  );

  const flushContentSave = useCallback(
    async (targetId: string, content: TipTapDocument) => {
      if (contentDebounceRef.current !== null) {
        window.clearTimeout(contentDebounceRef.current);
        contentDebounceRef.current = null;
      }
      pendingContentRef.current = null;
      const seq = ++contentSaveSeqRef.current;

      setSaveState("saving");
      setSaveError(null);
      try {
        const promise = storage.updateNoteContent(
          targetId,
          content,
          loadedMtimeRef.current,
        );
        inflightSaveRef.current = promise;
        const updated = await promise;
        if (!updated) {
          if (activeNoteIdRef.current === targetId) {
            setSaveState("idle");
          }
          return;
        }
        const notePath = await storage.getNotePath(targetId);
        if (activeNoteIdRef.current === targetId) {
          loadedUpdatedAtRef.current = updated.updatedAt;
          loadedMtimeRef.current = storage.getLastKnownFileMtime(notePath);
          setNote((prev) =>
            prev && prev.id === targetId
              ? {
                  ...prev,
                  content: updated.content,
                  updatedAt: updated.updatedAt,
                }
              : prev,
          );
          if (
            contentSaveSeqRef.current === seq &&
            pendingContentRef.current === null &&
            pendingTitleRef.current === null
          ) {
            setSaveState("saved");
          }
        }
      } catch (err) {
        if (err instanceof ExternalModificationError) {
          pendingContentRef.current = { id: targetId, content };
          if (activeNoteIdRef.current === targetId) {
            await enterExternalConflict(targetId);
          }
          return;
        }
        pendingContentRef.current = { id: targetId, content };
        if (activeNoteIdRef.current === targetId) {
          setSaveState("error");
          setSaveError(
            err instanceof Error ? err.message : "Not içeriği kaydedilemedi.",
          );
        }
      }
    },
    [enterExternalConflict, storage],
  );

  // Load note whenever noteId changes, and flush any pending title/content edit first
  useEffect(() => {
    const canFlushPrevious = externalConflictRef.current === null;
    const previousPendingTitle = pendingTitleRef.current;
    if (previousPendingTitle && previousPendingTitle.id !== noteId) {
      if (canFlushPrevious) {
        void flushTitleSave(previousPendingTitle.id, previousPendingTitle.title);
      } else {
        if (debounceRef.current !== null) {
          window.clearTimeout(debounceRef.current);
          debounceRef.current = null;
        }
        pendingTitleRef.current = null;
      }
    }

    const previousPendingContent = pendingContentRef.current;
    if (previousPendingContent && previousPendingContent.id !== noteId) {
      if (canFlushPrevious) {
        void flushContentSave(
          previousPendingContent.id,
          previousPendingContent.content,
        );
      } else {
        if (contentDebounceRef.current !== null) {
          window.clearTimeout(contentDebounceRef.current);
          contentDebounceRef.current = null;
        }
        pendingContentRef.current = null;
      }
    }

    activeNoteIdRef.current = noteId;
    isTitleFocusedRef.current = false;
    titleEditVersionRef.current += 1;
    loadedMtimeRef.current = null;
    loadedUpdatedAtRef.current = null;
    setExternalConflict(null);
    setSaveError(null);
    setEditorRevision(0);

    if (!noteId) {
      setNote(null);
      setTitleDraft("");
      setLoadError(null);
      setSaveState("idle");
      return;
    }

    let cancelled = false;
    setIsLoading(true);
    setLoadError(null);
    setSaveError(null);
    setSaveState("idle");

    void (async () => {
      try {
        const { doc: loaded, mtimeMs } = await storage.readNoteWithMeta(noteId);
        if (cancelled) return;

        if (loaded) {
          loadedMtimeRef.current = mtimeMs;
          loadedUpdatedAtRef.current = loaded.updatedAt;
          setNote(loaded);
          setTitleDraft(loaded.title);
        } else {
          const idx = metadata?.index[noteId];
          if (idx && idx.type === "note") {
            const reconstructed: NoteDocument = {
              schemaVersion: 1,
              id: idx.id,
              title: idx.title,
              parentId: idx.parentId,
              tagIds: idx.tagIds,
              content: { type: "doc", content: [{ type: "paragraph" }] },
              createdAt: idx.updatedAt,
              updatedAt: idx.updatedAt,
            };
            setNote(reconstructed);
            setTitleDraft(reconstructed.title);
          } else {
            setNote(null);
            setLoadError("Not dosyası bulunamadı.");
          }
        }
      } catch (err) {
        if (!cancelled) {
          setLoadError(
            err instanceof Error ? err.message : "Not yüklenirken hata oluştu.",
          );
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [noteId, storage, flushTitleSave, flushContentSave]);

  // Keep title/parent/tags synced when modified externally (e.g., sidebar rename, move, tag dialog, tag deletion)
  const indexEntry = noteId ? metadata?.index[noteId] : undefined;
  useEffect(() => {
    if (!noteId || !indexEntry || indexEntry.type !== "note") {
      return;
    }

    setNote((prev) => {
      if (!prev || prev.id !== noteId) return prev;
      const sameTitle = prev.title === indexEntry.title;
      const sameParent = prev.parentId === indexEntry.parentId;
      const sameTags =
        prev.tagIds.length === indexEntry.tagIds.length &&
        prev.tagIds.every((id, i) => id === indexEntry.tagIds[i]);

      if (sameTitle && sameParent && sameTags) {
        return prev;
      }

      return {
        ...prev,
        title: indexEntry.title,
        parentId: indexEntry.parentId,
        tagIds: indexEntry.tagIds,
        updatedAt: indexEntry.updatedAt,
      };
    });

    if (!pendingTitleRef.current && !isTitleFocusedRef.current) {
      setTitleDraft(indexEntry.title);
    }
  }, [
    noteId,
    indexEntry?.title,
    indexEntry?.parentId,
    indexEntry?.tagIds,
    indexEntry?.updatedAt,
  ]);

  // External sync guard: check active note on focus / manual refresh
  useEffect(() => {
    if (
      focusCheckVersion === 0 ||
      focusCheckVersion === lastHandledSyncVersionRef.current
    ) {
      return;
    }
    lastHandledSyncVersionRef.current = focusCheckVersion;
    if (!noteId) {
      return;
    }

    let cancelled = false;
    void (async () => {
      try {
        const res = await storage.checkNoteExternalUpdate(
          noteId,
          loadedMtimeRef.current,
          loadedUpdatedAtRef.current,
        );
        if (cancelled || activeNoteIdRef.current !== noteId || !res.changed) {
          return;
        }

        const hasLocalUnsaved =
          pendingTitleRef.current !== null ||
          pendingContentRef.current !== null;

        if (!hasLocalUnsaved) {
          if (res.deleted) {
            setNote(null);
            setLoadError("Bu not diskte harici olarak silindi.");
            reportExternalFileRefresh("Harici değişiklik algılandı");
            return;
          }
          if (res.doc) {
            titleEditVersionRef.current += 1;
            isTitleFocusedRef.current = false;
            loadedMtimeRef.current = res.mtimeMs;
            loadedUpdatedAtRef.current = res.doc.updatedAt;
            editorHistoryStore.deleteKey(getNoteHistoryKey(res.doc.id));
            setNote(res.doc);
            setTitleDraft(res.doc.title);
            setEditorRevision((r) => r + 1);
            setSaveState("idle");
            setExternalConflict(null);
            reportExternalFileRefresh("Not diskten yenilendi");
          }
          return;
        }

        if (debounceRef.current !== null) {
          window.clearTimeout(debounceRef.current);
          debounceRef.current = null;
        }
        if (contentDebounceRef.current !== null) {
          window.clearTimeout(contentDebounceRef.current);
          contentDebounceRef.current = null;
        }
        setSaveState("idle");
        setExternalConflict({
          doc: res.doc,
          deleted: res.deleted,
          mtimeMs: res.mtimeMs,
        });
      } catch {
        // Ignore transient sync check errors
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [focusCheckVersion, noteId, reportExternalFileRefresh, storage]);

  // Flush pending title and content saves immediately before link navigation, window close, or unmount
  const flushPendingNow = useCallback(async () => {
    if (debounceRef.current !== null) {
      window.clearTimeout(debounceRef.current);
      debounceRef.current = null;
    }
    if (contentDebounceRef.current !== null) {
      window.clearTimeout(contentDebounceRef.current);
      contentDebounceRef.current = null;
    }
    if (externalConflictRef.current !== null) {
      return;
    }
    const pendingTitle = pendingTitleRef.current;
    if (pendingTitle) {
      await flushTitleSave(pendingTitle.id, pendingTitle.title, false);
    }
    const pendingContent = pendingContentRef.current;
    if (pendingContent) {
      await flushContentSave(pendingContent.id, pendingContent.content);
    }
    if (inflightSaveRef.current) {
      await inflightSaveRef.current.catch(() => undefined);
    }
  }, [flushContentSave, flushTitleSave]);

  useEffect(() => {
    const unregisterLink = registerBeforeLinkNavigateFlusher(() => {
      void flushPendingNow();
    });
    const unregisterClose = registerBeforeCloseFlusher(flushPendingNow);
    return () => {
      unregisterLink();
      unregisterClose();
      void flushPendingNow();
    };
  }, [flushPendingNow]);

  const handleTitleChange = (nextTitle: string) => {
    titleEditVersionRef.current += 1;
    setTitleDraft(nextTitle);
    if (!note) return;

    const targetId = note.id;
    pendingTitleRef.current = { id: targetId, title: nextTitle };
    if (externalConflictRef.current !== null) {
      // Conflict banner is active: keep the edit pending but never auto-save.
      return;
    }
    setSaveState("saving");

    if (debounceRef.current !== null) {
      window.clearTimeout(debounceRef.current);
    }
    debounceRef.current = window.setTimeout(() => {
      void flushTitleSave(targetId, nextTitle, false);
    }, 300);
  };

  const handleContentChange = useCallback(
    (nextContent: TipTapDocument) => {
      const targetId = activeNoteIdRef.current;
      if (!targetId) return;

      pendingContentRef.current = { id: targetId, content: nextContent };
      if (externalConflictRef.current !== null) {
        // Conflict banner is active: keep the edit pending but never auto-save.
        return;
      }
      setSaveState("saving");

      if (contentDebounceRef.current !== null) {
        window.clearTimeout(contentDebounceRef.current);
      }
      contentDebounceRef.current = window.setTimeout(() => {
        void flushContentSave(targetId, nextContent);
      }, 400);
    },
    [flushContentSave],
  );

  const handleMoveNote = async (targetParentId: string | null) => {
    if (!note || externalConflictRef.current !== null) return;
    setSaveState("saving");
    setSaveError(null);
    try {
      const updated = await storage.updateNoteMetadata(note.id, {
        parentId: targetParentId,
      });
      const notePath = await storage.getNotePath(note.id);
      if (activeNoteIdRef.current === note.id) {
        loadedUpdatedAtRef.current = updated.updatedAt;
        loadedMtimeRef.current = storage.getLastKnownFileMtime(notePath);
        setNote((prev) =>
          prev && prev.id === note.id
            ? {
                ...prev,
                parentId: updated.parentId,
                updatedAt: updated.updatedAt,
              }
            : updated,
        );
        setSaveState("saved");
      }
    } catch (err) {
      if (activeNoteIdRef.current === note.id) {
        setSaveState("error");
        setSaveError(
          err instanceof Error ? err.message : "Not klasöre taşınamadı.",
        );
      }
    }
  };

  const handleToggleTag = async (tagId: string) => {
    if (!note || externalConflictRef.current !== null) return;
    const exists = note.tagIds.includes(tagId);
    const nextTagIds = exists
      ? note.tagIds.filter((id) => id !== tagId)
      : [...note.tagIds, tagId];

    setSaveState("saving");
    setSaveError(null);
    try {
      const updated = await storage.updateNoteMetadata(note.id, {
        tagIds: nextTagIds,
      });
      const notePath = await storage.getNotePath(note.id);
      if (activeNoteIdRef.current === note.id) {
        loadedUpdatedAtRef.current = updated.updatedAt;
        loadedMtimeRef.current = storage.getLastKnownFileMtime(notePath);
        setNote((prev) =>
          prev && prev.id === note.id
            ? {
                ...prev,
                tagIds: updated.tagIds,
                updatedAt: updated.updatedAt,
              }
            : updated,
        );
        setSaveState("saved");
      }
    } catch (err) {
      if (activeNoteIdRef.current === note.id) {
        setSaveState("error");
        setSaveError(
          err instanceof Error ? err.message : "Etiket güncellenemedi.",
        );
      }
    }
  };

  const foldersMap: Record<string, FolderRecord> = metadata?.folders ?? {};
  const tagsMap: Record<string, TagDefinition> = metadata?.tags ?? {};

  const breadcrumbs = useMemo(() => {
    if (!note) return [];
    return getFolderBreadcrumb(note.parentId, foldersMap);
  }, [note, foldersMap]);

  const folderOptions = useMemo(
    () => getFlattenedFolderOptions(foldersMap),
    [foldersMap],
  );

  // STRICT NO-INHERITANCE: resolve ONLY note.tagIds
  const resolvedNoteTags = useMemo(() => {
    if (!note) return [];
    return note.tagIds
      .map((id) => tagsMap[id])
      .filter((tag): tag is TagDefinition => Boolean(tag));
  }, [note, tagsMap]);

  if (!noteId) {
    const focusedFolder = focusedFolderId
      ? foldersMap[focusedFolderId]
      : undefined;

    if (focusedFolder) {
      const childFolderCount = Object.values(foldersMap).filter(
        (f) => f.parentId === focusedFolder.id,
      ).length;
      const childNoteCount = Object.values(metadata?.index ?? {}).filter(
        (entry) => entry.type === "note" && entry.parentId === focusedFolder.id,
      ).length;
      const folderTags = focusedFolder.tagIds
        .map((id) => tagsMap[id])
        .filter((tag): tag is TagDefinition => Boolean(tag));

      return (
        <section
          aria-label="Klasör özeti"
          className="flex h-full flex-1 flex-col items-center justify-center rounded-2xl border border-bento-border bg-bento-canvas px-6 py-12 text-center"
        >
          <div className="flex max-w-sm flex-col items-center">
            <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl border border-accent-border bg-accent-soft">
              <Folder
                className="h-5 w-5 text-primary"
                strokeWidth={1.5}
                aria-hidden="true"
              />
            </div>
            <h2 className="font-editorial text-xl font-medium tracking-tight text-foreground">
              {focusedFolder.title}
            </h2>
            <p className="mt-1.5 font-mono text-xs text-muted-foreground">
              {childFolderCount} alt klasör · {childNoteCount} not
            </p>
            {folderTags.length > 0 && (
              <div className="mt-3 flex flex-wrap justify-center gap-1.5">
                {folderTags.map((tag) => (
                  <TagPill key={tag.id} tag={tag} />
                ))}
              </div>
            )}
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              <Button
                type="button"
                size="sm"
                onClick={() =>
                  onCreateNoteInFolder
                    ? onCreateNoteInFolder(focusedFolder.id)
                    : onCreateNote()
                }
                className="gap-1.5 rounded-xl"
              >
                <FilePlus2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                <span>Bu klasöre yeni not ekle</span>
              </Button>
            </div>
          </div>
        </section>
      );
    }

    return (
      <section
        aria-label="Not önizleme"
        className="flex h-full flex-1 flex-col items-center justify-center rounded-2xl border border-bento-border bg-bento-canvas px-6 py-12 text-center"
      >
        <div className="flex max-w-sm flex-col items-center">
          <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl border border-bento-border bg-bento-panel">
            <FileText
              className="h-5 w-5 text-muted-foreground"
              strokeWidth={1.5}
              aria-hidden="true"
            />
          </div>
          <h2 className="font-editorial text-xl font-medium tracking-tight text-foreground">
            Bir not seçin veya yeni not oluşturun
          </h2>
          <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
            Sağ panelden klasörlerinizi düzenleyebilir, etiketlerle
            filtreleyebilir veya yeni bir not başlatabilirsiniz.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <Button
              type="button"
              size="sm"
              onClick={onCreateNote}
              className="gap-1.5 rounded-xl"
            >
              <FilePlus2 className="h-3.5 w-3.5" strokeWidth={1.5} />
              <span>Yeni Not Oluştur</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onCreateFolder}
              className="gap-1.5 rounded-xl"
            >
              <FolderPlus className="h-3.5 w-3.5" strokeWidth={1.5} />
              <span>Yeni Klasör</span>
            </Button>
          </div>
        </div>
      </section>
    );
  }

  if (loadError && (!note || note.id !== noteId)) {
    return (
      <div className="flex h-full flex-1 flex-col items-center justify-center gap-3 rounded-2xl border border-bento-border bg-bento-canvas p-6 text-center">
        <p className="text-sm text-destructive">{loadError}</p>
        <Button type="button" variant="outline" size="sm" onClick={onBackToList}>
          Notlara Dön
        </Button>
      </div>
    );
  }

  if (!note || note.id !== noteId || isLoading) {
    return (
      <div className="flex h-full flex-1 items-center justify-center rounded-2xl border border-bento-border bg-bento-canvas p-6 text-xs text-muted-foreground">
        Not yükleniyor...
      </div>
    );
  }

  const conflictBannerNode = externalConflict ? (
    <div
      role="status"
      className="flex flex-wrap items-center justify-between gap-2 border-b border-bento-border bg-bento-panel px-4 py-2.5 text-xs sm:px-6"
    >
      <div className="flex min-w-0 items-center gap-2 text-foreground">
        <AlertCircle
          className="h-4 w-4 shrink-0 text-[var(--editor-text-amber)]"
          strokeWidth={1.5}
          aria-hidden="true"
        />
        <span>
          {externalConflict.deleted
            ? "Bu not diskte harici olarak silindi. Yerel değişiklikler henüz yazılmadı."
            : "Bu not diskte harici olarak güncellendi. Yeni verinin üzerine yazılmadı."}
        </span>
      </div>
      <div className="flex shrink-0 items-center gap-1.5">
        {!externalConflict.deleted && externalConflict.doc && (
          <Button
            type="button"
            variant="outline"
            size="xs"
            onClick={() => {
              const externalDoc = externalConflict.doc;
              if (!externalDoc) return;
              if (debounceRef.current !== null) {
                window.clearTimeout(debounceRef.current);
                debounceRef.current = null;
              }
              if (contentDebounceRef.current !== null) {
                window.clearTimeout(contentDebounceRef.current);
                contentDebounceRef.current = null;
              }
              pendingTitleRef.current = null;
              pendingContentRef.current = null;
              titleEditVersionRef.current += 1;
              isTitleFocusedRef.current = false;
              loadedMtimeRef.current = externalConflict.mtimeMs;
              loadedUpdatedAtRef.current = externalDoc.updatedAt;
              editorHistoryStore.deleteKey(getNoteHistoryKey(externalDoc.id));
              setNote(externalDoc);
              setTitleDraft(externalDoc.title);
              setEditorRevision((r) => r + 1);
              setSaveState("idle");
              setExternalConflict(null);
              reportExternalFileRefresh("Not diskten yenilendi");
            }}
          >
            Diskteki Sürümü Yükle
          </Button>
        )}
        <Button
          type="button"
          size="xs"
          onClick={() => {
            const pendingTitle = pendingTitleRef.current;
            const pendingContent = pendingContentRef.current;
            // Explicit user choice: acknowledge the disk version and overwrite it.
            loadedMtimeRef.current = externalConflict.mtimeMs;
            setExternalConflict(null);
            if (pendingTitle && pendingTitle.id === note.id) {
              void flushTitleSave(note.id, pendingTitle.title);
            }
            if (pendingContent && pendingContent.id === note.id) {
              void flushContentSave(note.id, pendingContent.content);
            }
          }}
        >
          Yerel Değişikliği Kaydet
        </Button>
      </div>
    </div>
  ) : saveError ? (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-2 border-b border-bento-border bg-bento-panel px-4 py-2 text-xs sm:px-6"
    >
      <div className="flex min-w-0 items-center gap-2 text-destructive">
        <AlertCircle
          className="h-4 w-4 shrink-0"
          strokeWidth={1.5}
          aria-hidden="true"
        />
        <span className="truncate">{saveError}</span>
      </div>
      <div className="flex shrink-0 items-center gap-1.5">
        <Button
          type="button"
          variant="outline"
          size="xs"
          onClick={() => void flushPendingNow()}
        >
          Tekrar Dene
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="xs"
          onClick={() => setSaveError(null)}
        >
          Kapat
        </Button>
      </div>
    </div>
  ) : null;

  return (
    <section
      aria-label="Not ayrıntısı"
      className="flex h-full min-h-0 flex-1 flex-col overflow-hidden"
    >
      {/* Top-Right Floating Capsule Contextual Status & Move Action */}
      <BentoTopBarBeforeRefresh>
        <span
          aria-live="polite"
          className="hidden items-center gap-1 px-1.5 font-mono text-[12px] sm:inline-flex"
        >
          {externalConflict !== null ? (
            <>
              <AlertCircle
                className="h-3.5 w-3.5 text-[var(--editor-text-amber)]"
                strokeWidth={2}
              />
              <span className="text-[var(--editor-text-amber)]">Çakışma</span>
            </>
          ) : saveState === "error" ? (
            <>
              <AlertCircle
                className="h-3.5 w-3.5 text-destructive"
                strokeWidth={2}
              />
              <span className="text-destructive">Kaydedilemedi</span>
            </>
          ) : saveState === "saving" ? (
            <span className="text-muted-foreground">Kaydediliyor...</span>
          ) : (
            <>
              <Check
                className="h-3.5 w-3.5 text-emerald-500 dark:text-emerald-400"
                strokeWidth={2}
              />
              <span className="text-emerald-600 dark:text-emerald-400">
                Kaydedildi
              </span>
            </>
          )}
        </span>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-xl border border-bento-border bg-background/55 px-2.5 text-[12px] font-medium text-muted-foreground transition-colors duration-150 hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            >
              <FolderInput className="h-3.5 w-3.5" strokeWidth={1.5} />
              <span className="hidden md:inline">Klasöre Taşı</span>
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="end"
            className="max-h-64 w-56 overflow-y-auto"
          >
            <DropdownMenuLabel>Hedef Klasör</DropdownMenuLabel>
            <DropdownMenuItem onClick={() => void handleMoveNote(null)}>
              <span className="flex flex-1 items-center gap-2">
                <Folder className="h-3.5 w-3.5" strokeWidth={1.5} />
                <span>Kök Dizin</span>
              </span>
              {note.parentId === null && (
                <Check
                  className="h-3.5 w-3.5 text-primary"
                  strokeWidth={1.5}
                />
              )}
            </DropdownMenuItem>

            {folderOptions.length > 0 && <DropdownMenuSeparator />}

            {folderOptions.map((option) => (
              <DropdownMenuItem
                key={option.id}
                onClick={() => void handleMoveNote(option.id)}
                style={{ paddingLeft: `${8 + option.depth * 12}px` }}
              >
                <span className="flex min-w-0 flex-1 items-center gap-2">
                  <Folder
                    className="h-3.5 w-3.5 shrink-0"
                    strokeWidth={1.5}
                  />
                  <span className="truncate">{option.title}</span>
                </span>
                {note.parentId === option.id && (
                  <Check
                    className="h-3.5 w-3.5 shrink-0 text-primary"
                    strokeWidth={1.5}
                  />
                )}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </BentoTopBarBeforeRefresh>

      {/* Top-Right Floating Capsule Delete Action */}
      <BentoTopBarAfterRefresh>
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              onClick={() => onDeleteNote({ id: note.id, title: note.title })}
              aria-label="Notu sil"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-muted-foreground transition-colors duration-150 hover:bg-destructive/10 hover:text-destructive focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            >
              <Trash2 className="h-4 w-4" strokeWidth={1.5} />
            </button>
          </TooltipTrigger>
          <TooltipContent side="bottom">Notu sil</TooltipContent>
        </Tooltip>
      </BentoTopBarAfterRefresh>

      {/* Bottom-Right Card Contextual Quick Tags & Tools */}
      <BentoRightBottomExtra>
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-[12px] font-semibold tracking-tight text-foreground">
              Etiketler &amp; Araçlar
            </span>
            <TagPickerPopover
              selectedTagIds={note.tagIds}
              onToggleTag={handleToggleTag}
              onOpenTagManager={onOpenTagManager}
              dropdownSide="top"
              align="end"
            />
          </div>

          {resolvedNoteTags.length > 0 ? (
            <div className="grid max-h-[96px] grid-cols-2 gap-1.5 overflow-y-auto pr-0.5 [scrollbar-width:thin]">
              {resolvedNoteTags.map((tag) => (
                <TagPill
                  key={tag.id}
                  tag={tag}
                  onRemove={() => void handleToggleTag(tag.id)}
                  className="w-full min-w-0 justify-between"
                />
              ))}
            </div>
          ) : (
            <p className="text-[11.5px] text-subtle-foreground">
              Bu nota henüz etiket eklenmedi.
            </p>
          )}
        </div>
      </BentoRightBottomExtra>

      <NoteDocumentEditor
        key={`${note.id}:${editorRevision}`}
        note={note}
        breadcrumbs={breadcrumbs}
        titleDraft={titleDraft}
        noteBodyFont={noteBodyFont}
        conflictBanner={conflictBannerNode}
        onTitleChange={handleTitleChange}
        onTitleFocus={() => {
          isTitleFocusedRef.current = true;
        }}
        onTitleBlur={() => {
          isTitleFocusedRef.current = false;
          if (
            externalConflictRef.current === null &&
            pendingTitleRef.current?.id === note.id
          ) {
            void flushTitleSave(note.id, titleDraft, true);
          } else if (externalConflictRef.current === null) {
            const normalized = titleDraft.trim() || "Adsız Not";
            if (normalized !== titleDraft) {
              setTitleDraft(normalized);
            }
          }
        }}
        onContentChange={handleContentChange}
        onToggleNoteBodyFont={handleToggleNoteBodyFont}
      />
    </section>
  );
}
