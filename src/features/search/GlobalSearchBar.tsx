import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { createPortal } from "react-dom";
import { Calendar, Clock, FileText, Network, Search, X } from "lucide-react";
import { useNavigation } from "@/core/navigation";
import { useWorkspace } from "@/core/storage";
import { flushBeforeLinkNavigate } from "@/features/links/editorHistoryStore";
import { cn } from "@/lib/utils";
import {
  findTurkishMatchRange,
  parseSearchQuery,
  workspaceSearchIndex,
  type SearchModuleGroup,
  type SearchResultItem,
  type SearchResultsBundle,
} from "./searchIndex";

interface GlobalSearchBarProps {
  isWorkspaceReady?: boolean;
}

interface RecentVisitEntry {
  kind: "note" | "mindmap";
  id: string;
  visitedAt: number;
}

interface DropdownCoords {
  top: number;
  left: number;
  width: number;
  maxHeight: number;
}

const SEARCH_DEBOUNCE_MS = 150;
const MAX_RECENT_VISITS = 5;
const RECENT_VISITS_STORAGE_KEY = "workspace-recent-visits-v1";
const VIEWPORT_MARGIN = 12;
const DROPDOWN_MAX_WIDTH = 420;
const DROPDOWN_MAX_HEIGHT = 460;

const GROUP_META: Record<
  SearchModuleGroup,
  { label: string; icon: typeof FileText }
> = {
  notes: { label: "Notlar", icon: FileText },
  agenda: { label: "Ajanda", icon: Calendar },
  mindmap: { label: "Zihin Haritaları", icon: Network },
};

const PREFIX_HINTS: ReadonlyArray<{ prefix: string; label: string }> = [
  { prefix: "#", label: "etiket" },
  { prefix: "@", label: "ajanda" },
  { prefix: "/", label: "zihin haritası" },
];

function loadRecentVisits(workspacePath: string | null): RecentVisitEntry[] {
  if (!workspacePath || typeof window === "undefined") {
    return [];
  }
  try {
    const raw = window.localStorage.getItem(RECENT_VISITS_STORAGE_KEY);
    if (!raw) {
      return [];
    }
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const list = parsed?.[workspacePath];
    if (!Array.isArray(list)) {
      return [];
    }
    const entries: RecentVisitEntry[] = [];
    for (const item of list) {
      if (!item || typeof item !== "object") continue;
      const rec = item as Record<string, unknown>;
      if (
        (rec.kind === "note" || rec.kind === "mindmap") &&
        typeof rec.id === "string" &&
        rec.id.trim().length > 0 &&
        typeof rec.visitedAt === "number"
      ) {
        entries.push({
          kind: rec.kind,
          id: rec.id,
          visitedAt: rec.visitedAt,
        });
      }
    }
    return entries.slice(0, MAX_RECENT_VISITS);
  } catch {
    return [];
  }
}

function saveRecentVisits(
  workspacePath: string | null,
  entries: RecentVisitEntry[],
): void {
  if (!workspacePath || typeof window === "undefined") {
    return;
  }
  try {
    const raw = window.localStorage.getItem(RECENT_VISITS_STORAGE_KEY);
    const parsed =
      raw && typeof raw === "string"
        ? (JSON.parse(raw) as Record<string, RecentVisitEntry[]>)
        : {};
    const next =
      parsed && typeof parsed === "object" ? { ...parsed } : {};
    next[workspacePath] = entries.slice(0, MAX_RECENT_VISITS);
    window.localStorage.setItem(RECENT_VISITS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota / private-mode errors
  }
}

function HighlightedText({
  text,
  term,
}: {
  text: string;
  term: string;
}) {
  if (!term) {
    return <>{text}</>;
  }
  const range = findTurkishMatchRange(text, term);
  if (!range) {
    return <>{text}</>;
  }

  const before = range.normalized.slice(0, range.start);
  const match = range.normalized.slice(range.start, range.end);
  const after = range.normalized.slice(range.end);

  return (
    <>
      {before}
      <mark className="workspace-search-highlight">{match}</mark>
      {after}
    </>
  );
}

export function GlobalSearchBar({
  isWorkspaceReady = false,
}: GlobalSearchBarProps) {
  const { storage, workspacePath, metadata, syncVersion } = useWorkspace();
  const { currentLocation, navigateTo } = useNavigation();

  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [isFocused, setIsFocused] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [cacheRevision, setCacheRevision] = useState(0);
  const [coords, setCoords] = useState<DropdownCoords | null>(null);
  const [recentVisits, setRecentVisits] = useState<RecentVisitEntry[]>(() =>
    loadRecentVisits(workspacePath),
  );

  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const dropdownRef = useRef<HTMLDivElement | null>(null);
  const rowRefs = useRef<Array<HTMLButtonElement | null>>([]);

  // Reload recent visits when workspace switches
  useEffect(() => {
    setRecentVisits(loadRecentVisits(workspacePath));
  }, [workspacePath]);

  // Track recently visited Notes and Mind Maps automatically
  useEffect(() => {
    if (!workspacePath) {
      return;
    }

    let nextEntry: RecentVisitEntry | null = null;
    if (currentLocation.section === "notes" && currentLocation.noteId) {
      nextEntry = {
        kind: "note",
        id: currentLocation.noteId,
        visitedAt: Date.now(),
      };
    } else if (
      currentLocation.section === "mindmap" &&
      currentLocation.mindMapId
    ) {
      nextEntry = {
        kind: "mindmap",
        id: currentLocation.mindMapId,
        visitedAt: Date.now(),
      };
    }

    if (!nextEntry) {
      return;
    }

    const recorded = nextEntry;
    setRecentVisits((prev) => {
      const filtered = prev.filter(
        (item) => !(item.kind === recorded.kind && item.id === recorded.id),
      );
      const next = [recorded, ...filtered].slice(0, MAX_RECENT_VISITS);
      saveRecentVisits(workspacePath, next);
      return next;
    });
  }, [currentLocation, workspacePath]);

  // Debounce live querying by 150ms (clear immediately on empty)
  useEffect(() => {
    if (query.trim().length === 0) {
      setDebouncedQuery("");
      return;
    }
    const timer = window.setTimeout(() => {
      setDebouncedQuery(query);
    }, SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [query]);

  // Warm the in-memory plain-text cache lazily whenever dropdown opens or workspace syncs
  useEffect(() => {
    if (!isOpen || !isWorkspaceReady || !workspacePath || !metadata) {
      return;
    }

    let cancelled = false;
    void workspaceSearchIndex
      .ensureWarm({
        storage,
        workspacePath,
        metadata,
        syncVersion,
      })
      .then((didChange) => {
        if (!cancelled && didChange) {
          setCacheRevision((prev) => prev + 1);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, isWorkspaceReady, metadata, storage, syncVersion, workspacePath]);

  // Global Ctrl+K / Cmd+K shortcut focuses & selects inline search input
  useEffect(() => {
    if (!isWorkspaceReady) {
      return;
    }

    const handleGlobalKeyDown = (event: KeyboardEvent) => {
      if (
        (event.ctrlKey || event.metaKey) &&
        !event.altKey &&
        !event.shiftKey &&
        (event.key.toLowerCase() === "k" || event.code === "KeyK")
      ) {
        if (document.querySelector('[role="dialog"], [role="alertdialog"]')) {
          return;
        }
        event.preventDefault();
        event.stopPropagation();
        setIsOpen(true);
        setIsFocused(true);
        window.requestAnimationFrame(() => {
          const input = inputRef.current;
          if (input) {
            input.focus();
            input.select();
          }
        });
      }
    };

    window.addEventListener("keydown", handleGlobalKeyDown, { capture: true });
    return () => {
      window.removeEventListener("keydown", handleGlobalKeyDown, {
        capture: true,
      });
    };
  }, [isWorkspaceReady]);

  // Close dropdown on outside click
  useEffect(() => {
    if (!isOpen) {
      return;
    }

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (
        containerRef.current?.contains(target) ||
        dropdownRef.current?.contains(target)
      ) {
        return;
      }
      setIsOpen(false);
      setIsFocused(false);
    };

    document.addEventListener("pointerdown", handlePointerDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
    };
  }, [isOpen]);

  // Compute viewport-clamped portal coordinates anchored directly below the search capsule
  const updateDropdownPosition = useCallback(() => {
    const anchor = containerRef.current;
    if (!anchor) {
      return;
    }
    const rect = anchor.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const width = Math.min(DROPDOWN_MAX_WIDTH, Math.max(260, vw - VIEWPORT_MARGIN * 2));
    const clampedLeft = Math.max(
      VIEWPORT_MARGIN,
      Math.min(rect.left, vw - width - VIEWPORT_MARGIN),
    );
    const top = Math.min(rect.bottom + 8, vh - 180);
    const maxHeight = Math.max(
      200,
      Math.min(DROPDOWN_MAX_HEIGHT, vh - top - VIEWPORT_MARGIN),
    );

    setCoords((prev) => {
      if (
        prev &&
        Math.abs(prev.top - top) < 0.5 &&
        Math.abs(prev.left - clampedLeft) < 0.5 &&
        Math.abs(prev.width - width) < 0.5 &&
        Math.abs(prev.maxHeight - maxHeight) < 0.5
      ) {
        return prev;
      }
      return { top, left: clampedLeft, width, maxHeight };
    });
  }, []);

  useLayoutEffect(() => {
    if (!isOpen) {
      return;
    }

    updateDropdownPosition();

    const anchor = containerRef.current;
    const resizeObserver =
      typeof ResizeObserver !== "undefined" && anchor
        ? new ResizeObserver(() => updateDropdownPosition())
        : null;
    if (resizeObserver && anchor) {
      resizeObserver.observe(anchor);
    }

    const handleReposition = () => updateDropdownPosition();
    window.addEventListener("resize", handleReposition);
    window.addEventListener("scroll", handleReposition, true);

    return () => {
      resizeObserver?.disconnect();
      window.removeEventListener("resize", handleReposition);
      window.removeEventListener("scroll", handleReposition, true);
    };
  }, [isOpen, updateDropdownPosition]);

  // Build recent items list for empty focused state (validated against live metadata.index)
  const { recentItems, usingFallbackRecent } = useMemo(() => {
    if (!metadata) {
      return { recentItems: [] as SearchResultItem[], usingFallbackRecent: false };
    }

    const items: SearchResultItem[] = [];
    const seen = new Set<string>();

    for (const visit of recentVisits) {
      const entry = metadata.index[visit.id];
      if (!entry || entry.type !== visit.kind) {
        continue;
      }
      const key = `${visit.kind}:${visit.id}`;
      if (seen.has(key)) continue;
      seen.add(key);

      if (visit.kind === "note") {
        const folderTitle = entry.parentId
          ? (metadata.folders[entry.parentId]?.title ?? null)
          : null;
        items.push({
          id: key,
          group: "notes",
          title: entry.title || "Adsız Not",
          subtitle: folderTitle,
          snippet: null,
          meta: "Not",
          highlightTerm: "",
          score: 0,
          recencyKey: String(visit.visitedAt),
          navigation: { section: "notes", noteId: entry.id, folderId: null },
        });
      } else {
        items.push({
          id: key,
          group: "mindmap",
          title: entry.title || "Adsız Harita",
          subtitle: null,
          snippet: null,
          meta: "Harita",
          highlightTerm: "",
          score: 0,
          recencyKey: String(visit.visitedAt),
          navigation: { section: "mindmap", mindMapId: entry.id },
        });
      }
    }

    if (items.length > 0) {
      return {
        recentItems: items.slice(0, MAX_RECENT_VISITS),
        usingFallbackRecent: false,
      };
    }

    // Fallback on first run before any visits: up to 5 most recently updated Notes / Mind Maps
    const recentUpdated = Object.values(metadata.index)
      .filter((entry) => entry.type === "note" || entry.type === "mindmap")
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .slice(0, MAX_RECENT_VISITS)
      .map<SearchResultItem>((entry) => {
        if (entry.type === "note") {
          const folderTitle = entry.parentId
            ? (metadata.folders[entry.parentId]?.title ?? null)
            : null;
          return {
            id: `note:${entry.id}`,
            group: "notes",
            title: entry.title || "Adsız Not",
            subtitle: folderTitle,
            snippet: null,
            meta: "Not",
            highlightTerm: "",
            score: 0,
            recencyKey: entry.updatedAt,
            navigation: { section: "notes", noteId: entry.id, folderId: null },
          };
        }
        return {
          id: `mindmap:${entry.id}`,
          group: "mindmap",
          title: entry.title || "Adsız Harita",
          subtitle: null,
          snippet: null,
          meta: "Harita",
          highlightTerm: "",
          score: 0,
          recencyKey: entry.updatedAt,
          navigation: { section: "mindmap", mindMapId: entry.id },
        };
      });

    return {
      recentItems: recentUpdated,
      usingFallbackRecent: true,
    };
  }, [metadata, recentVisits]);

  // Execute live search (cached plain text + live metadata) only when dropdown is open
  const searchBundle = useMemo<SearchResultsBundle>(() => {
    if (!isOpen) {
      return {
        parsed: parseSearchQuery(""),
        notes: [],
        agenda: [],
        mindmap: [],
        totalCount: 0,
      };
    }
    void cacheRevision; // Trigger recomputation when background cache warming completes
    return workspaceSearchIndex.search({
      query: debouncedQuery,
      metadata,
      workspacePath,
      syncVersion,
    });
  }, [cacheRevision, debouncedQuery, isOpen, metadata, syncVersion, workspacePath]);

  const isEmptyQueryState = debouncedQuery.trim().length === 0;

  const groupedSections = useMemo(() => {
    if (isEmptyQueryState) {
      return [] as Array<{ group: SearchModuleGroup; items: SearchResultItem[] }>;
    }
    const sections: Array<{ group: SearchModuleGroup; items: SearchResultItem[] }> = [];
    if (searchBundle.notes.length > 0) {
      sections.push({ group: "notes", items: searchBundle.notes });
    }
    if (searchBundle.agenda.length > 0) {
      sections.push({ group: "agenda", items: searchBundle.agenda });
    }
    if (searchBundle.mindmap.length > 0) {
      sections.push({ group: "mindmap", items: searchBundle.mindmap });
    }
    return sections;
  }, [isEmptyQueryState, searchBundle]);

  const flatItems = useMemo<SearchResultItem[]>(() => {
    if (isEmptyQueryState) {
      return recentItems;
    }
    return [
      ...searchBundle.notes,
      ...searchBundle.agenda,
      ...searchBundle.mindmap,
    ];
  }, [isEmptyQueryState, recentItems, searchBundle]);

  // Clamp/reset active row index whenever the result set changes
  useEffect(() => {
    setActiveIndex(0);
    rowRefs.current = [];
  }, [debouncedQuery, isOpen, flatItems.length]);

  // Keep active row scrolled into view during keyboard cycling
  useEffect(() => {
    if (!isOpen) return;
    const rowEl = rowRefs.current[activeIndex];
    if (rowEl) {
      rowEl.scrollIntoView({ block: "nearest" });
    }
  }, [activeIndex, isOpen]);

  const closeAndBlur = useCallback(() => {
    setIsOpen(false);
    setIsFocused(false);
    inputRef.current?.blur();
  }, []);

  const handleSelectResult = useCallback(
    (item: SearchResultItem) => {
      flushBeforeLinkNavigate();
      if (item.navigation.section === "notes") {
        navigateTo({
          section: "notes",
          noteId: item.navigation.noteId,
          folderId: null,
        });
      } else if (item.navigation.section === "agenda") {
        navigateTo({
          section: "agenda",
          date: item.navigation.date,
          viewMode: "day",
          itemId: item.navigation.itemId,
        });
      } else {
        navigateTo({
          section: "mindmap",
          mindMapId: item.navigation.mindMapId,
        });
      }
      setIsOpen(false);
      setIsFocused(false);
      inputRef.current?.blur();
    },
    [navigateTo],
  );

  const handleInputKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      closeAndBlur();
      return;
    }

    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (!isOpen) {
        setIsOpen(true);
        return;
      }
      if (flatItems.length > 0) {
        setActiveIndex((prev) => (prev + 1) % flatItems.length);
      }
      return;
    }

    if (event.key === "ArrowUp") {
      event.preventDefault();
      if (!isOpen) {
        setIsOpen(true);
        return;
      }
      if (flatItems.length > 0) {
        setActiveIndex((prev) =>
          prev <= 0 ? flatItems.length - 1 : prev - 1,
        );
      }
      return;
    }

    if (event.key === "Enter") {
      if (!isOpen || flatItems.length === 0) {
        return;
      }
      event.preventDefault();
      const selected = flatItems[activeIndex] ?? flatItems[0];
      if (selected) {
        handleSelectResult(selected);
      }
    }
  };

  const handleClearQuery = () => {
    setQuery("");
    setDebouncedQuery("");
    setActiveIndex(0);
    setIsOpen(true);
    inputRef.current?.focus();
  };

  const handleApplyPrefix = (prefix: string) => {
    setQuery(prefix);
    setDebouncedQuery(prefix);
    setActiveIndex(0);
    setIsOpen(true);
    window.requestAnimationFrame(() => {
      const input = inputRef.current;
      if (input) {
        input.focus();
        input.setSelectionRange(prefix.length, prefix.length);
      }
    });
  };

  const isExpanded = isFocused || query.length > 0;
  const showShortcutHint = !isFocused && query.length === 0;

  let runningIndex = 0;

  const renderResultRow = (item: SearchResultItem, index: number) => {
    const isActive = index === activeIndex;
    const Icon =
      item.group === "notes"
        ? FileText
        : item.group === "agenda"
          ? Calendar
          : Network;

    return (
      <button
        key={item.id}
        ref={(el) => {
          rowRefs.current[index] = el;
        }}
        type="button"
        role="option"
        aria-selected={isActive}
        data-active={isActive ? "true" : "false"}
        onMouseEnter={() => setActiveIndex(index)}
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => handleSelectResult(item)}
        className={cn(
          "workspace-glow-row flex w-full items-start gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors duration-150 focus-visible:outline-none",
          isActive
            ? "bg-accent-soft text-foreground"
            : "text-foreground/90 hover:bg-accent",
        )}
      >
        <Icon
          className={cn(
            "mt-0.5 h-3.5 w-3.5 shrink-0",
            isActive ? "text-primary" : "text-muted-foreground",
          )}
          strokeWidth={1.5}
          aria-hidden="true"
        />

        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-[13px] font-medium text-foreground">
              <HighlightedText text={item.title} term={item.highlightTerm} />
            </span>

            {item.meta && (
              <span className="shrink-0 font-mono text-[11px] text-subtle-foreground">
                {item.meta}
              </span>
            )}
          </div>

          {item.matchedTags && item.matchedTags.length > 0 && (
            <div className="mt-1 flex flex-wrap items-center gap-1">
              {item.matchedTags.map((tagName) => (
                <span
                  key={`${item.id}-tag-${tagName}`}
                  className="inline-flex items-center rounded-full bg-accent px-1.5 py-0.5 text-[10.5px] font-medium leading-none text-muted-foreground"
                >
                  #<HighlightedText text={tagName} term={item.highlightTerm} />
                </span>
              ))}
            </div>
          )}

          {item.snippet && (
            <p className="mt-0.5 line-clamp-2 text-[11.5px] leading-snug text-muted-foreground">
              <HighlightedText text={item.snippet} term={item.highlightTerm} />
            </p>
          )}

          {!item.snippet && item.subtitle && (
            <p className="mt-0.5 truncate text-[11.5px] leading-snug text-muted-foreground">
              <HighlightedText text={item.subtitle} term={item.highlightTerm} />
            </p>
          )}
        </div>
      </button>
    );
  };

  const dropdownPortal =
    isOpen && isWorkspaceReady && coords && typeof document !== "undefined"
      ? createPortal(
          <div
            ref={dropdownRef}
            role="listbox"
            aria-label="Genel arama sonuçları"
            style={{
              position: "fixed",
              top: coords.top,
              left: coords.left,
              width: coords.width,
              maxHeight: coords.maxHeight,
            }}
            className="workspace-search-dropdown z-50 flex flex-col overflow-hidden rounded-2xl border border-bento-border text-popover-foreground shadow-none ring-1 ring-black/[0.05] dark:ring-white/[0.04]"
          >
            {/* Empty Focused State */}
            {isEmptyQueryState ? (
              <>
                <div className="flex flex-wrap items-center gap-1.5 border-b border-bento-border px-3 py-2 text-[11px] text-muted-foreground">
                  {PREFIX_HINTS.map((hint, idx) => (
                    <span key={hint.prefix} className="inline-flex items-center gap-1.5">
                      {idx > 0 && (
                        <span aria-hidden="true" className="text-subtle-foreground">
                          •
                        </span>
                      )}
                      <button
                        type="button"
                        onMouseDown={(event) => event.preventDefault()}
                        onClick={() => handleApplyPrefix(hint.prefix)}
                        className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] text-muted-foreground transition-colors duration-150 hover:bg-accent hover:text-foreground"
                      >
                        <span className="font-mono font-semibold text-primary">
                          {hint.prefix}
                        </span>
                        <span>{hint.label}</span>
                      </button>
                    </span>
                  ))}
                </div>

                <div className="min-h-0 flex-1 overflow-y-auto p-1.5">
                  <div className="flex items-center gap-1.5 px-2 pb-1 pt-1 text-[10.5px] font-semibold uppercase tracking-wider text-subtle-foreground">
                    <Clock className="h-3 w-3" strokeWidth={1.5} aria-hidden="true" />
                    <span>
                      {usingFallbackRecent
                        ? "Son Güncellenenler"
                        : "Son Ziyaret Edilenler"}
                    </span>
                  </div>

                  {recentItems.length === 0 ? (
                    <p className="px-2.5 py-5 text-center text-[12px] text-muted-foreground">
                      Notlar, ajanda ve zihin haritalarında aramaya başlayın.
                    </p>
                  ) : (
                    <div className="flex flex-col gap-0.5">
                      {recentItems.map((item, idx) => renderResultRow(item, idx))}
                    </div>
                  )}
                </div>
              </>
            ) : (
              /* Query Results State */
              <div className="min-h-0 flex-1 overflow-y-auto p-1.5">
                {groupedSections.length === 0 ? (
                  <div className="px-3 py-7 text-center">
                    <p className="text-[12.5px] font-medium text-foreground/85">
                      Eşleşen sonuç bulunamadı
                    </p>
                    <p className="mt-1 text-[11.5px] text-muted-foreground">
                      Farklı bir anahtar kelime veya{" "}
                      <span className="font-mono text-primary">#</span>,{" "}
                      <span className="font-mono text-primary">@</span>,{" "}
                      <span className="font-mono text-primary">/</span> filtresi
                      deneyin.
                    </p>
                  </div>
                ) : (
                  <div className="flex flex-col gap-2">
                    {groupedSections.map((section) => {
                      const meta = GROUP_META[section.group];
                      const GroupIcon = meta.icon;
                      return (
                        <div key={section.group} className="flex flex-col gap-0.5">
                          <div className="flex items-center justify-between px-2 pb-0.5 pt-1">
                            <span className="inline-flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-wider text-subtle-foreground">
                              <GroupIcon
                                className="h-3 w-3"
                                strokeWidth={1.5}
                                aria-hidden="true"
                              />
                              <span>{meta.label}</span>
                            </span>
                            <span className="font-mono text-[10.5px] text-subtle-foreground">
                              {section.items.length}
                            </span>
                          </div>

                          {section.items.map((item) => {
                            const idx = runningIndex;
                            runningIndex += 1;
                            return renderResultRow(item, idx);
                          })}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Compact Keyboard Hint Footer */}
            <div className="flex items-center justify-between border-t border-bento-border px-3 py-1.5 font-mono text-[10.5px] text-subtle-foreground">
              <span>↑↓ Gezin · ↵ Aç · Esc Kapat</span>
              {!isEmptyQueryState && searchBundle.totalCount > 0 && (
                <span>{searchBundle.totalCount} sonuç</span>
              )}
            </div>
          </div>,
          document.body,
        )
      : null;

  return (
    <>
      <div
        ref={containerRef}
        className={cn(
          "ml-1 flex h-8 shrink-0 items-center gap-1.5 rounded-xl border px-2.5 transition-[width,border-color,background-color] duration-200 ease-out",
          isExpanded
            ? "w-[210px] border-accent-border bg-background/80 sm:w-[300px]"
            : "w-[140px] border-bento-border bg-background/55 hover:bg-accent/60 sm:w-[190px]",
          !isWorkspaceReady && "pointer-events-none opacity-50",
        )}
      >
        <Search
          className={cn(
            "h-3.5 w-3.5 shrink-0 transition-colors duration-150",
            isFocused ? "text-primary" : "text-muted-foreground",
          )}
          strokeWidth={1.5}
          aria-hidden="true"
        />

        <input
          ref={inputRef}
          type="text"
          value={query}
          disabled={!isWorkspaceReady}
          placeholder="Ara..."
          aria-label="Çalışma alanında ara"
          aria-expanded={isOpen}
          aria-autocomplete="list"
          role="combobox"
          spellCheck={false}
          autoComplete="off"
          onFocus={() => {
            setIsFocused(true);
            setIsOpen(true);
          }}
          onBlur={(event) => {
            setIsFocused(false);
            const nextTarget = event.relatedTarget as Node | null;
            if (
              nextTarget &&
              !containerRef.current?.contains(nextTarget) &&
              !dropdownRef.current?.contains(nextTarget)
            ) {
              setIsOpen(false);
            }
          }}
          onChange={(event) => {
            setQuery(event.target.value);
            if (!isOpen) {
              setIsOpen(true);
            }
          }}
          onKeyDown={handleInputKeyDown}
          className="h-full min-w-0 flex-1 bg-transparent text-[12.5px] text-foreground placeholder:text-muted-foreground/80 focus:outline-none"
        />

        {query.length > 0 ? (
          <button
            type="button"
            onMouseDown={(event) => event.preventDefault()}
            onClick={handleClearQuery}
            aria-label="Aramayı temizle"
            className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors duration-150 hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          >
            <X className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
          </button>
        ) : (
          showShortcutHint && (
            <kbd className="pointer-events-none hidden shrink-0 rounded-md border border-bento-border bg-bento-panel px-1.5 py-0.5 font-mono text-[10px] leading-none text-subtle-foreground md:inline-flex">
              Ctrl+K
            </kbd>
          )
        )}
      </div>

      {dropdownPortal}
    </>
  );
}
