import { useEffect, useMemo, useRef, useState } from "react";
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  FileText,
  Folder,
  Network,
  Search,
  X,
} from "lucide-react";
import { useWorkspace, type CrossLinkTargetType } from "@/core/storage";
import {
  addDays,
  addMonths,
  formatTurkishFullDate,
  formatTurkishMonthYear,
  formatTurkishNumericDate,
  getMonthGridCells,
  getTodayDateKey,
  parseTurkishOrIsoDateInput,
  TR_DAYS_SHORT,
} from "@/features/agenda/dateUtils";
import {
  compareTurkish,
  getFolderBreadcrumb,
  normalizeTr,
} from "@/features/notes/treeUtils";
import { cn } from "@/lib/utils";
import type { LinkTargetOption } from "./linkUtils";

type PickerTab = "all" | "note" | "folder" | "mindmap" | "agenda";

const PICKER_TABS: ReadonlyArray<{ id: PickerTab; label: string }> = [
  { id: "all", label: "Tümü" },
  { id: "note", label: "Notlar" },
  { id: "folder", label: "Klasörler" },
  { id: "mindmap", label: "Haritalar" },
  { id: "agenda", label: "Takvim" },
];

interface LinkTargetPickerContentProps {
  variant?: "picker" | "palette";
  selectedText?: string;
  searchPlaceholder?: string;
  searchAriaLabel?: string;
  listAriaLabel?: string;
  listMaxHeightClass?: string;
  onSelectTarget: (target: LinkTargetOption) => void;
  onClose: () => void;
}

function renderOptionIcon(type: CrossLinkTargetType) {
  if (type === "note") {
    return (
      <FileText
        className="h-3.5 w-3.5 shrink-0 text-muted-foreground"
        strokeWidth={1.5}
      />
    );
  }
  if (type === "folder") {
    return (
      <Folder
        className="h-3.5 w-3.5 shrink-0 text-primary"
        strokeWidth={1.5}
      />
    );
  }
  if (type === "mindmap") {
    return (
      <Network
        className="h-3.5 w-3.5 shrink-0 text-muted-foreground"
        strokeWidth={1.5}
      />
    );
  }
  return (
    <Calendar
      className="h-3.5 w-3.5 shrink-0 text-primary"
      strokeWidth={1.5}
    />
  );
}

export function LinkTargetPickerContent({
  variant = "picker",
  selectedText = "",
  searchPlaceholder = "Not, klasör, harita veya tarih ara...",
  searchAriaLabel = "Bağlantı hedefi ara",
  listAriaLabel = "Bağlantı hedefleri",
  listMaxHeightClass = "max-h-64",
  onSelectTarget,
  onClose,
}: LinkTargetPickerContentProps) {
  const { metadata } = useWorkspace();
  const [query, setQuery] = useState("");
  const [activeTab, setActiveTab] = useState<PickerTab>("all");
  const [activeIndex, setActiveIndex] = useState(0);
  const [calendarMonthDate, setCalendarMonthDate] = useState(() =>
    getTodayDateKey(),
  );

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const listContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const id = window.requestAnimationFrame(() => {
      searchInputRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(id);
  }, []);

  const folders = metadata?.folders ?? {};
  const index = metadata?.index ?? {};

  const noteOptions = useMemo<LinkTargetOption[]>(() => {
    return Object.values(index)
      .filter((entry) => entry.type === "note")
      .sort((a, b) => compareTurkish(a.title, b.title))
      .map((entry) => {
        const breadcrumb = getFolderBreadcrumb(entry.parentId, folders);
        return {
          targetType: "note",
          targetId: entry.id,
          title: entry.title,
          subtitle:
            breadcrumb.length > 0
              ? breadcrumb.map((f) => f.title).join(" / ")
              : "Kök dizin",
        };
      });
  }, [folders, index]);

  const folderOptions = useMemo<LinkTargetOption[]>(() => {
    return Object.values(folders)
      .sort((a, b) => compareTurkish(a.title, b.title))
      .map((folder) => {
        const breadcrumb = getFolderBreadcrumb(folder.parentId, folders);
        return {
          targetType: "folder",
          targetId: folder.id,
          title: folder.title,
          subtitle:
            breadcrumb.length > 0
              ? breadcrumb.map((f) => f.title).join(" / ")
              : "Ana klasör",
        };
      });
  }, [folders]);

  const mindMapOptions = useMemo<LinkTargetOption[]>(() => {
    return Object.values(index)
      .filter((entry) => entry.type === "mindmap")
      .sort((a, b) => compareTurkish(a.title, b.title))
      .map((entry) => {
        const breadcrumb = getFolderBreadcrumb(entry.parentId, folders);
        return {
          targetType: "mindmap",
          targetId: entry.id,
          title: entry.title,
          subtitle:
            breadcrumb.length > 0
              ? breadcrumb.map((f) => f.title).join(" / ")
              : "Zihin Haritası",
        };
      });
  }, [folders, index]);

  const todayKey = getTodayDateKey();
  const quickDateOptions = useMemo<LinkTargetOption[]>(() => {
    const tomorrow = addDays(todayKey, 1);
    const yesterday = addDays(todayKey, -1);
    return [
      {
        targetType: "agenda",
        targetId: todayKey,
        title: `Bugün · ${formatTurkishFullDate(todayKey)}`,
        subtitle: formatTurkishNumericDate(todayKey),
      },
      {
        targetType: "agenda",
        targetId: tomorrow,
        title: `Yarın · ${formatTurkishFullDate(tomorrow)}`,
        subtitle: formatTurkishNumericDate(tomorrow),
      },
      {
        targetType: "agenda",
        targetId: yesterday,
        title: `Dün · ${formatTurkishFullDate(yesterday)}`,
        subtitle: formatTurkishNumericDate(yesterday),
      },
    ];
  }, [todayKey]);

  const filteredItems = useMemo<LinkTargetOption[]>(() => {
    if (activeTab === "agenda") {
      return [];
    }

    const q = normalizeTr(query);
    const trimmedRaw = query.trim();
    const parsedDateKey = parseTurkishOrIsoDateInput(trimmedRaw);

    let pool: LinkTargetOption[] = [];
    if (activeTab === "all") {
      pool = [...noteOptions, ...folderOptions, ...mindMapOptions];
      if (!q) {
        pool = [...pool, ...quickDateOptions];
      } else if (parsedDateKey) {
        pool = [
          {
            targetType: "agenda",
            targetId: parsedDateKey,
            title: formatTurkishFullDate(parsedDateKey),
            subtitle: formatTurkishNumericDate(parsedDateKey),
          },
          ...pool,
        ];
      }
    } else if (activeTab === "note") {
      pool = noteOptions;
    } else if (activeTab === "folder") {
      pool = folderOptions;
    } else if (activeTab === "mindmap") {
      pool = mindMapOptions;
    }

    if (!q) {
      return pool;
    }

    return pool.filter((item) => {
      if (parsedDateKey && item.targetType === "agenda" && item.targetId === parsedDateKey) {
        return true;
      }
      const titleMatch = normalizeTr(item.title).includes(q);
      const subtitleMatch = item.subtitle
        ? normalizeTr(item.subtitle).includes(q)
        : false;
      const idMatch = item.targetId.toLowerCase().includes(q);
      return titleMatch || subtitleMatch || idMatch;
    });
  }, [
    activeTab,
    folderOptions,
    mindMapOptions,
    noteOptions,
    query,
    quickDateOptions,
  ]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query, activeTab]);

  useEffect(() => {
    const container = listContainerRef.current;
    if (!container) return;
    const activeEl = container.querySelector<HTMLElement>(
      `[data-option-index="${activeIndex}"]`,
    );
    activeEl?.scrollIntoView({ block: "nearest" });
  }, [activeIndex]);

  const monthCells = useMemo(
    () => getMonthGridCells(calendarMonthDate),
    [calendarMonthDate],
  );

  const handleSearchKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      onClose();
      return;
    }

    if (activeTab === "agenda" || filteredItems.length === 0) {
      return;
    }

    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((prev) => (prev + 1) % filteredItems.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex(
        (prev) => (prev - 1 + filteredItems.length) % filteredItems.length,
      );
    } else if (event.key === "Enter") {
      event.preventDefault();
      const target = filteredItems[activeIndex];
      if (target) {
        onSelectTarget(target);
      }
    }
  };

  const trimmedSelected = selectedText.trim();
  const isPalette = variant === "palette";

  return (
    <div className="flex flex-col">
      {/* Search Bar */}
      <div
        className={cn(
          "flex items-center gap-2.5 border-b border-border/50",
          isPalette ? "h-11 px-3.5" : "h-10 px-3",
        )}
      >
        <Search
          className={cn(
            "shrink-0 text-muted-foreground",
            isPalette ? "h-4 w-4" : "h-3.5 w-3.5",
          )}
          strokeWidth={1.5}
        />
        <input
          ref={searchInputRef}
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={handleSearchKeyDown}
          placeholder={searchPlaceholder}
          aria-label={searchAriaLabel}
          className={cn(
            "min-w-0 flex-1 bg-transparent text-foreground outline-none placeholder:text-subtle-foreground",
            isPalette ? "text-sm" : "text-[13px]",
          )}
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery("")}
            aria-label="Aramayı temizle"
            className="inline-flex h-6 w-6 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          >
            <X className="h-3.5 w-3.5" strokeWidth={1.5} />
          </button>
        )}
      </div>

      {/* Selected Text Hint */}
      {trimmedSelected && (
        <div className="flex items-center justify-between gap-2 border-b border-border/40 bg-drawer/50 px-3 py-1 text-[11px] text-muted-foreground">
          <span className="truncate">
            Seçili metin:{" "}
            <strong className="font-medium text-foreground">
              &ldquo;{trimmedSelected}&rdquo;
            </strong>
          </span>
        </div>
      )}

      {/* Filter Tabs */}
      <div
        role="tablist"
        aria-label="Bağlantı hedef türleri"
        className="flex items-center gap-0.5 overflow-x-auto border-b border-border/40 px-2.5 py-1.5"
      >
        {PICKER_TABS.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                "shrink-0 rounded-md px-2 py-1 text-xs font-medium transition-colors",
                active
                  ? "bg-accent text-foreground"
                  : "text-muted-foreground hover:bg-accent/50 hover:text-foreground",
              )}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Content Area */}
      {activeTab === "agenda" ? (
        <div className="p-3">
          {/* Month Navigation */}
          <div className="mb-2 flex items-center justify-between gap-1">
            <button
              type="button"
              onClick={() =>
                setCalendarMonthDate((prev) => addMonths(prev, -1))
              }
              aria-label="Önceki ay"
              className="inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            >
              <ChevronLeft className="h-4 w-4" strokeWidth={1.5} />
            </button>

            <div className="flex items-center gap-1.5">
              <span className="text-[13px] font-medium text-foreground">
                {formatTurkishMonthYear(calendarMonthDate)}
              </span>
              <button
                type="button"
                onClick={() => setCalendarMonthDate(todayKey)}
                className="rounded-md bg-drawer px-2 py-0.5 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
              >
                Bugün
              </button>
            </div>

            <button
              type="button"
              onClick={() =>
                setCalendarMonthDate((prev) => addMonths(prev, 1))
              }
              aria-label="Sonraki ay"
              className="inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            >
              <ChevronRight className="h-4 w-4" strokeWidth={1.5} />
            </button>
          </div>

          {/* Weekday Header (Monday-first) */}
          <div className="mb-1 grid grid-cols-7 gap-0.5 text-center">
            {TR_DAYS_SHORT.map((day) => (
              <span
                key={day}
                className="py-1 font-mono text-[10px] font-medium text-subtle-foreground"
              >
                {day}
              </span>
            ))}
          </div>

          {/* Days Grid */}
          <div className="grid grid-cols-7 gap-0.5">
            {monthCells.map((cell) => {
              const isToday = cell.date === todayKey;
              return (
                <button
                  key={cell.date}
                  type="button"
                  onClick={() =>
                    onSelectTarget({
                      targetType: "agenda",
                      targetId: cell.date,
                      title: formatTurkishFullDate(cell.date),
                      subtitle: formatTurkishNumericDate(cell.date),
                    })
                  }
                  aria-label={formatTurkishFullDate(cell.date)}
                  className={cn(
                    "flex h-8 items-center justify-center rounded-md font-mono text-xs transition-colors",
                    cell.inCurrentMonth
                      ? "text-foreground hover:bg-accent"
                      : "text-subtle-foreground/60 hover:bg-accent/50",
                    isToday && "bg-primary/15 font-semibold text-primary",
                  )}
                >
                  {cell.dayNumber}
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        <div
          ref={listContainerRef}
          role="listbox"
          aria-label={listAriaLabel}
          className={cn("overflow-y-auto p-1.5", listMaxHeightClass)}
        >
          {filteredItems.length === 0 ? (
            <div className="px-3 py-8 text-center text-[13px] text-muted-foreground">
              {activeTab === "mindmap" && mindMapOptions.length === 0
                ? "Henüz zihin haritası oluşturulmadı."
                : "Eşleşen öğe bulunamadı."}
            </div>
          ) : (
            filteredItems.map((item, idx) => {
              const isHighlighted = idx === activeIndex;
              return (
                <button
                  key={`${item.targetType}:${item.targetId}`}
                  type="button"
                  role="option"
                  aria-selected={isHighlighted}
                  data-option-index={idx}
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => onSelectTarget(item)}
                  className={cn(
                    "flex h-9 w-full items-center justify-between gap-3 rounded-md px-2.5 text-left transition-colors",
                    isHighlighted
                      ? "bg-accent text-foreground"
                      : "text-foreground hover:bg-accent/55",
                  )}
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    {renderOptionIcon(item.targetType)}
                    <span className="truncate text-[13px] font-medium">
                      {item.title}
                    </span>
                  </span>
                  {item.subtitle && (
                    <span
                      className={cn(
                        "max-w-[160px] shrink-0 truncate text-[11px] text-subtle-foreground",
                        item.targetType === "agenda" && "font-mono",
                      )}
                    >
                      {item.subtitle}
                    </span>
                  )}
                </button>
              );
            })
          )}
        </div>
      )}

      {/* Subtle Keyboard Hint Footer */}
      {activeTab !== "agenda" && (
        <div className="flex items-center justify-between border-t border-border/40 bg-drawer/40 px-3 py-1.5 text-[11px] text-subtle-foreground">
          <span>
            {isPalette
              ? "↑↓ Gezin · Enter Aç · Esc Kapat"
              : "↑↓ Gezin · Enter Bağla · Esc Kapat"}
          </span>
        </div>
      )}
    </div>
  );
}
