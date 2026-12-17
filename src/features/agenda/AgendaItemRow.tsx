import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Calendar,
  CalendarCheck2,
  CalendarOff,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  FileText,
  Trash2,
  X,
} from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  registerBeforeCloseFlusher,
  type AgendaDayDocument,
  type AgendaItem,
  type AgendaItemType,
  type TipTapDocument,
} from "@/core/storage";
import {
  editorHistoryStore,
  getAgendaHistoryKey,
  registerBeforeLinkNavigateFlusher,
} from "@/features/links";
import { cn } from "@/lib/utils";
import { AgendaRichEditor } from "./AgendaRichEditor";
import {
  AGENDA_TYPE_META,
  AGENDA_TYPE_ORDER,
  extractTipTapPlainText,
} from "./agendaUtils";
import { normalizeTimeInput } from "./dateUtils";
import type { UpdateAgendaItemPatch } from "./useAgendaData";

interface AgendaItemRowProps {
  item: AgendaItem;
  externalSyncVersion?: number;
  isExpanded: boolean;
  onToggleExpand: () => void;
  onToggleCompleted: (item: AgendaItem) => Promise<void>;
  onToggleShowInCalendar: (item: AgendaItem) => Promise<void>;
  onUpdateItem: (
    date: string,
    itemId: string,
    patch: UpdateAgendaItemPatch,
  ) => Promise<AgendaDayDocument | null>;
  onDeleteItem: (date: string, itemId: string) => Promise<void>;
}

export function AgendaItemRow({
  item,
  externalSyncVersion = 0,
  isExpanded,
  onToggleExpand,
  onToggleCompleted,
  onToggleShowInCalendar,
  onUpdateItem,
  onDeleteItem,
}: AgendaItemRowProps) {
  const [titleDraft, setTitleDraft] = useState(item.title);
  const [timeDraft, setTimeDraft] = useState(item.time ?? "");
  const [editorRevision, setEditorRevision] = useState(0);
  const [saveStatus, setSaveStatus] = useState<
    "idle" | "saving" | "saved" | "error"
  >("idle");
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [typeMenuOpen, setTypeMenuOpen] = useState(false);
  const [timePopoverOpen, setTimePopoverOpen] = useState(false);

  const titleDebounceRef = useRef<number | null>(null);
  const contentDebounceRef = useRef<number | null>(null);
  const pendingTitleRef = useRef<string | null>(null);
  const pendingContentRef = useRef<TipTapDocument | null>(null);
  const lastUpdatedAtRef = useRef(item.updatedAt);
  const lastExternalSyncRef = useRef(externalSyncVersion);
  const isDeletingRef = useRef(false);
  const saveSeqRef = useRef(0);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (pendingTitleRef.current === null) {
      setTitleDraft(item.title);
    }
  }, [item.id, item.title]);

  useEffect(() => {
    setTimeDraft(item.time ?? "");
  }, [item.id, item.time]);

  useEffect(() => {
    if (externalSyncVersion === lastExternalSyncRef.current) {
      return;
    }
    lastExternalSyncRef.current = externalSyncVersion;
    if (
      pendingContentRef.current === null &&
      item.updatedAt !== lastUpdatedAtRef.current
    ) {
      lastUpdatedAtRef.current = item.updatedAt;
      editorHistoryStore.deleteKey(getAgendaHistoryKey(item.date, item.id));
      setEditorRevision((r) => r + 1);
    }
  }, [externalSyncVersion, item.date, item.id, item.updatedAt]);

  const commitItemPatch = useCallback(
    async (patch: UpdateAgendaItemPatch): Promise<boolean> => {
      if (isDeletingRef.current) {
        return false;
      }
      const seq = ++saveSeqRef.current;
      if (isMountedRef.current) {
        setSaveStatus("saving");
      }
      const updated = await onUpdateItem(item.date, item.id, patch);
      if (!updated) {
        if (patch.title !== undefined && pendingTitleRef.current === null) {
          pendingTitleRef.current = patch.title;
        }
        if (
          patch.contentJson !== undefined &&
          pendingContentRef.current === null
        ) {
          pendingContentRef.current = patch.contentJson;
        }
        if (isMountedRef.current) {
          setSaveStatus("error");
        }
        return false;
      }

      const savedItem = updated.items.find((entry) => entry.id === item.id);
      if (savedItem) {
        lastUpdatedAtRef.current = savedItem.updatedAt;
      }
      if (
        isMountedRef.current &&
        saveSeqRef.current === seq &&
        pendingTitleRef.current === null &&
        pendingContentRef.current === null
      ) {
        setSaveStatus("saved");
      }
      return true;
    },
    [item.date, item.id, onUpdateItem],
  );

  const flushPendingEdits = useCallback(async () => {
    if (isDeletingRef.current) {
      return;
    }

    if (titleDebounceRef.current !== null) {
      window.clearTimeout(titleDebounceRef.current);
      titleDebounceRef.current = null;
    }
    if (contentDebounceRef.current !== null) {
      window.clearTimeout(contentDebounceRef.current);
      contentDebounceRef.current = null;
    }

    const patch: UpdateAgendaItemPatch = {};
    let hasPatch = false;

    if (pendingTitleRef.current !== null) {
      patch.title = pendingTitleRef.current;
      pendingTitleRef.current = null;
      hasPatch = true;
    }
    if (pendingContentRef.current !== null) {
      patch.contentJson = pendingContentRef.current;
      pendingContentRef.current = null;
      hasPatch = true;
    }

    if (hasPatch) {
      await commitItemPatch(patch);
    }
  }, [commitItemPatch]);

  useEffect(() => {
    if (!isExpanded) {
      void flushPendingEdits();
    }
  }, [flushPendingEdits, isExpanded]);

  useEffect(() => {
    const unregisterLink = registerBeforeLinkNavigateFlusher(() => {
      void flushPendingEdits();
    });
    const unregisterClose = registerBeforeCloseFlusher(flushPendingEdits);
    return () => {
      unregisterLink();
      unregisterClose();
      void flushPendingEdits();
    };
  }, [flushPendingEdits]);

  const handleTitleChange = (nextValue: string) => {
    setTitleDraft(nextValue);
    pendingTitleRef.current = nextValue;
    setSaveStatus("saving");

    if (titleDebounceRef.current !== null) {
      window.clearTimeout(titleDebounceRef.current);
    }
    titleDebounceRef.current = window.setTimeout(() => {
      titleDebounceRef.current = null;
      const toSave = pendingTitleRef.current;
      pendingTitleRef.current = null;
      if (toSave !== null && !isDeletingRef.current) {
        void commitItemPatch({ title: toSave });
      }
    }, 350);
  };

  const handleContentChange = useCallback(
    (doc: TipTapDocument) => {
      pendingContentRef.current = doc;
      setSaveStatus("saving");

      if (contentDebounceRef.current !== null) {
        window.clearTimeout(contentDebounceRef.current);
      }
      contentDebounceRef.current = window.setTimeout(() => {
        contentDebounceRef.current = null;
        const toSave = pendingContentRef.current;
        pendingContentRef.current = null;
        if (toSave !== null && !isDeletingRef.current) {
          void commitItemPatch({ contentJson: toSave });
        }
      }, 350);
    },
    [commitItemPatch],
  );

  const handleTimeChange = (raw: string) => {
    setTimeDraft(raw);
    const normalized = normalizeTimeInput(raw);
    if (raw === "" || normalized !== null) {
      void commitItemPatch({ time: normalized });
    }
  };

  const handleTypeChange = (nextType: AgendaItemType) => {
    setTypeMenuOpen(false);
    if (nextType === item.type) {
      return;
    }
    void commitItemPatch({ type: nextType });
  };

  const handleConfirmDelete = () => {
    isDeletingRef.current = true;
    if (titleDebounceRef.current !== null) {
      window.clearTimeout(titleDebounceRef.current);
      titleDebounceRef.current = null;
    }
    if (contentDebounceRef.current !== null) {
      window.clearTimeout(contentDebounceRef.current);
      contentDebounceRef.current = null;
    }
    pendingTitleRef.current = null;
    pendingContentRef.current = null;
    setDeleteDialogOpen(false);
    void onDeleteItem(item.date, item.id);
  };

  const meta = AGENDA_TYPE_META[item.type];
  const plainExcerpt = useMemo(
    () => extractTipTapPlainText(item.contentJson),
    [item.contentJson],
  );
  const isCompletedTask = item.type === "task" && item.completed;
  const normalizedTime = normalizeTimeInput(timeDraft);

  return (
    <article className="py-1 transition-colors">
      {/* Header Row — title becomes directly editable inline when expanded */}
      <div
        className={cn(
          "group flex min-h-[44px] items-center gap-2 rounded-lg px-2 py-1.5 transition-colors duration-150",
          !isExpanded && "hover:bg-drawer/65",
        )}
      >
        {/* Left Type / Checkbox Indicator */}
        {item.type === "task" ? (
          <button
            type="button"
            onClick={() => void onToggleCompleted(item)}
            aria-label={
              item.completed
                ? "Görevi tamamlanmadı olarak işaretle"
                : "Görevi tamamlandı olarak işaretle"
            }
            aria-pressed={item.completed}
            className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center md:min-h-[28px] md:min-w-[28px]"
          >
            <span
              className={cn(
                "flex h-[18px] w-[18px] items-center justify-center rounded-md border transition-colors",
                item.completed
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-bento-border bg-bento-card/60 hover:border-accent-border",
              )}
            >
              {item.completed && <Check className="h-3 w-3" strokeWidth={2} />}
            </span>
          </button>
        ) : (
          <div className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center md:min-h-[28px] md:min-w-[28px]">
            {item.type === "event" ? (
              <Calendar
                className="h-4 w-4"
                style={{ color: meta.dotVar }}
                strokeWidth={1.5}
              />
            ) : (
              <FileText
                className="h-4 w-4"
                style={{ color: meta.dotVar }}
                strokeWidth={1.5}
              />
            )}
          </div>
        )}

        {/* Center Title (directly editable inline when expanded) */}
        {isExpanded ? (
          <div className="flex min-w-0 flex-1 items-center gap-2">
            {normalizedTime && (
              <span className="inline-flex shrink-0 items-center gap-1 font-mono text-xs text-muted-foreground">
                <Clock className="h-3 w-3" strokeWidth={1.5} />
                {normalizedTime}
              </span>
            )}
            <input
              type="text"
              value={titleDraft}
              onChange={(e) => handleTitleChange(e.target.value)}
              onBlur={flushPendingEdits}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  flushPendingEdits();
                  e.currentTarget.blur();
                } else if (e.key === "Escape") {
                  e.preventDefault();
                  flushPendingEdits();
                  onToggleExpand();
                }
              }}
              placeholder="Kayıt başlığı..."
              aria-label="Kayıt başlığı"
              className={cn(
                "h-7 w-full min-w-0 bg-transparent text-[14px] font-medium text-foreground placeholder:text-subtle-foreground outline-none",
                isCompletedTask && "text-muted-foreground line-through",
              )}
            />
          </div>
        ) : (
          <button
            type="button"
            onClick={onToggleExpand}
            className="flex min-w-0 flex-1 flex-col items-start text-left"
          >
            <div className="flex w-full flex-wrap items-center gap-2">
              {item.time && (
                <span className="inline-flex items-center gap-1 font-mono text-xs text-muted-foreground">
                  <Clock className="h-3 w-3" strokeWidth={1.5} />
                  {item.time}
                </span>
              )}

              <span
                className={cn(
                  "truncate text-[13px] font-medium text-foreground",
                  isCompletedTask && "text-muted-foreground line-through",
                )}
              >
                {item.title}
              </span>
            </div>

            {plainExcerpt && (
              <p className="mt-0.5 line-clamp-1 w-full text-xs text-muted-foreground">
                {plainExcerpt}
              </p>
            )}
          </button>
        )}

        {/* Right Actions */}
        <div className="flex shrink-0 items-center gap-0.5">
          {!isExpanded && (
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={() => void onToggleShowInCalendar(item)}
                  aria-pressed={item.showInCalendar}
                  aria-label={
                    item.showInCalendar
                      ? "Takvimde gösteriliyor (gizlemek için tıklayın)"
                      : "Takvimde gizli (göstermek için tıklayın)"
                  }
                  className={cn(
                    "inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg transition-colors md:min-h-0 md:min-w-0 md:h-[30px] md:w-[30px]",
                    item.showInCalendar
                      ? "text-muted-foreground hover:bg-accent-soft hover:text-primary"
                      : "text-subtle-foreground opacity-65 hover:bg-accent hover:text-foreground hover:opacity-100",
                  )}
                >
                  {item.showInCalendar ? (
                    <CalendarCheck2 className="h-4 w-4" strokeWidth={1.5} />
                  ) : (
                    <CalendarOff className="h-4 w-4" strokeWidth={1.5} />
                  )}
                </button>
              </TooltipTrigger>
              <TooltipContent side="top">
                {item.showInCalendar
                  ? "Takvimde görünür — gizle"
                  : "Takvimde gizli — göster"}
              </TooltipContent>
            </Tooltip>
          )}

          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={onToggleExpand}
                aria-expanded={isExpanded}
                aria-label={isExpanded ? "Daralt" : "Düzenle"}
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground md:min-h-0 md:min-w-0 md:h-[30px] md:w-[30px]"
              >
                {isExpanded ? (
                  <ChevronUp className="h-4 w-4" strokeWidth={1.5} />
                ) : (
                  <ChevronDown className="h-4 w-4" strokeWidth={1.5} />
                )}
              </button>
            </TooltipTrigger>
            <TooltipContent side="top">
              {isExpanded ? "Daralt" : "Düzenle"}
            </TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={() => setDeleteDialogOpen(true)}
                aria-label="Kaydı sil"
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive md:min-h-0 md:min-w-0 md:h-[30px] md:w-[30px]"
              >
                <Trash2 className="h-4 w-4" strokeWidth={1.5} />
              </button>
            </TooltipTrigger>
            <TooltipContent side="top">Kaydı sil</TooltipContent>
          </Tooltip>
        </div>
      </div>

      {/* Expanded Borderless Writing Surface & Quiet Bottom Ghost Actions */}
      {isExpanded && (
        <div className="pr-2 pb-2 pl-[54px] md:pl-[44px]">
          <AgendaRichEditor
            key={`${item.id}:${editorRevision}`}
            historyKey={getAgendaHistoryKey(item.date, item.id)}
            initialContent={item.contentJson}
            onChange={handleContentChange}
            saveStatus={saveStatus}
          />

          {/* Quiet Inline Ghost Actions along bottom edge */}
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1">
              {/* Type Dropdown */}
              <Popover open={typeMenuOpen} onOpenChange={setTypeMenuOpen}>
                <PopoverTrigger asChild>
                  <button
                    type="button"
                    aria-label={`Kayıt türü: ${meta.label}`}
                    className="inline-flex h-7 items-center gap-1.5 rounded-lg px-2 text-[12px] text-muted-foreground transition-colors duration-150 hover:bg-accent/70 hover:text-foreground"
                  >
                    <span
                      aria-hidden="true"
                      className="h-1.5 w-1.5 rounded-full"
                      style={{ backgroundColor: meta.dotVar }}
                    />
                    <span>{meta.label}</span>
                    <ChevronDown
                      className="h-3 w-3 opacity-60"
                      strokeWidth={1.5}
                    />
                  </button>
                </PopoverTrigger>
                <PopoverContent align="start" sideOffset={6} className="w-40 p-1.5">
                  <div
                    role="menu"
                    aria-label="Kayıt türü değiştir"
                    className="space-y-0.5"
                  >
                    {AGENDA_TYPE_ORDER.map((itemType) => {
                      const typeMeta = AGENDA_TYPE_META[itemType];
                      const active = item.type === itemType;
                      return (
                        <button
                          key={itemType}
                          type="button"
                          role="menuitemradio"
                          aria-checked={active}
                          onClick={() => handleTypeChange(itemType)}
                          className={cn(
                            "flex h-8 w-full items-center gap-2 rounded-lg px-2.5 text-left text-[13px] transition-colors duration-150",
                            active
                              ? "bg-accent font-medium text-foreground"
                              : "text-muted-foreground hover:bg-accent/60 hover:text-foreground",
                          )}
                        >
                          <span
                            aria-hidden="true"
                            className="h-1.5 w-1.5 shrink-0 rounded-full"
                            style={{ backgroundColor: typeMeta.dotVar }}
                          />
                          <span className="flex-1 truncate">{typeMeta.label}</span>
                          {active ? (
                            <Check
                              className="h-3.5 w-3.5 shrink-0 text-primary"
                              strokeWidth={1.5}
                            />
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                </PopoverContent>
              </Popover>

              {/* Time Ghost Action */}
              <Popover open={timePopoverOpen} onOpenChange={setTimePopoverOpen}>
                <PopoverTrigger asChild>
                  <button
                    type="button"
                    aria-label={
                      normalizedTime ? `Saat: ${normalizedTime}` : "Saat ekle"
                    }
                    className={cn(
                      "inline-flex h-7 items-center gap-1.5 rounded-lg px-2 text-[12px] transition-colors duration-150 hover:bg-accent/70 hover:text-foreground",
                      normalizedTime
                        ? "font-mono text-foreground"
                        : "text-muted-foreground",
                    )}
                  >
                    <Clock className="h-3.5 w-3.5" strokeWidth={1.5} />
                    <span>{normalizedTime ?? "Saat ekle"}</span>
                  </button>
                </PopoverTrigger>
                <PopoverContent align="start" sideOffset={6} className="w-48 p-3">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[12px] font-medium text-muted-foreground">
                        Saat
                      </span>
                      {timeDraft ? (
                        <button
                          type="button"
                          onClick={() => {
                            handleTimeChange("");
                            setTimePopoverOpen(false);
                          }}
                          className="inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[11px] text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                        >
                          <X className="h-3 w-3" strokeWidth={1.5} />
                          <span>Temizle</span>
                        </button>
                      ) : null}
                    </div>
                    <input
                      type="time"
                      value={timeDraft}
                      onChange={(e) => handleTimeChange(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          setTimePopoverOpen(false);
                        }
                      }}
                      aria-label="Saat"
                      autoFocus
                      className="h-8 w-full rounded-xl bg-drawer px-2.5 font-mono text-[13px] text-foreground outline-none transition-colors focus-visible:ring-1 focus-visible:ring-ring"
                    />
                  </div>
                </PopoverContent>
              </Popover>

              {/* Calendar Visibility Ghost Action */}
              <button
                type="button"
                onClick={() => void onToggleShowInCalendar(item)}
                aria-pressed={item.showInCalendar}
                className={cn(
                  "inline-flex h-7 items-center gap-1.5 rounded-lg px-2 text-[12px] transition-colors duration-150",
                  item.showInCalendar
                    ? "text-primary hover:bg-primary/12"
                    : "text-muted-foreground hover:bg-accent/70 hover:text-foreground",
                )}
              >
                {item.showInCalendar ? (
                  <CalendarCheck2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                ) : (
                  <CalendarOff className="h-3.5 w-3.5" strokeWidth={1.5} />
                )}
                <span>{item.showInCalendar ? "Takvimde" : "Takvimde gizli"}</span>
              </button>
            </div>

            {saveStatus !== "idle" && (
              <span
                className={cn(
                  "font-mono text-[11px]",
                  saveStatus === "error"
                    ? "text-destructive"
                    : "text-subtle-foreground",
                )}
              >
                {saveStatus === "error"
                  ? "Kaydedilemedi"
                  : saveStatus === "saving"
                    ? "Kaydediliyor..."
                    : "Kaydedildi"}
              </span>
            )}
          </div>
        </div>
      )}

      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Kaydı sil</AlertDialogTitle>
            <AlertDialogDescription>
              &ldquo;{item.title}&rdquo; kaydını silmek istediğinize emin
              misiniz? Bu işlem geri alınamaz.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>İptal</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={handleConfirmDelete}
            >
              Sil
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </article>
  );
}
