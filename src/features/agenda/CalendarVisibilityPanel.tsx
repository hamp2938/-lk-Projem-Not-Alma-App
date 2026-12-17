import { useMemo } from "react";
import { Eye, EyeOff } from "lucide-react";
import type { AgendaItem } from "@/core/storage";
import { cn } from "@/lib/utils";
import { AGENDA_TYPE_META, getDefaultShowInCalendar } from "./agendaUtils";
import { formatTurkishShortDate } from "./dateUtils";
import type { BatchVisibilityUpdate } from "./useAgendaData";

export interface VisibilityDateGroup {
  date: string;
  items: AgendaItem[];
}

interface CalendarVisibilityPanelProps {
  periodLabel: string;
  itemsByDate: VisibilityDateGroup[];
  onToggleItem: (item: AgendaItem) => Promise<void>;
  onBatchSetVisibility: (updates: BatchVisibilityUpdate[]) => Promise<void>;
  onJumpToItem?: (date: string, itemId: string) => void;
}

export function CalendarVisibilityPanel({
  periodLabel,
  itemsByDate,
  onToggleItem,
  onBatchSetVisibility,
}: CalendarVisibilityPanelProps) {
  const nonEmptyGroups = useMemo(
    () => itemsByDate.filter((group) => group.items.length > 0),
    [itemsByDate],
  );

  const allItems = useMemo(
    () => nonEmptyGroups.flatMap((group) => group.items),
    [nonEmptyGroups],
  );

  const visibleCount = useMemo(
    () => allItems.filter((item) => item.showInCalendar).length,
    [allItems],
  );

  const handleBatchShow = () => {
    void onBatchSetVisibility(
      allItems.map((item) => ({
        date: item.date,
        itemId: item.id,
        showInCalendar: true,
      })),
    );
  };

  const handleBatchHide = () => {
    void onBatchSetVisibility(
      allItems.map((item) => ({
        date: item.date,
        itemId: item.id,
        showInCalendar: false,
      })),
    );
  };

  const handleBatchDefault = () => {
    void onBatchSetVisibility(
      allItems.map((item) => ({
        date: item.date,
        itemId: item.id,
        showInCalendar: getDefaultShowInCalendar(item.type),
      })),
    );
  };

  const showDateHeaders = nonEmptyGroups.length > 1;
  const hasItems = allItems.length > 0;

  return (
    <aside
      aria-label={`Takvim Görünürlük Listesi (${periodLabel})`}
      className="flex h-full min-h-0 w-full flex-col bg-transparent"
    >
      {/* Card Header: Title + Lavender Count Badge */}
      <div className="flex shrink-0 items-center justify-between gap-2 px-3.5 pt-3.5 pb-2">
        <div className="flex min-w-0 items-center gap-2">
          <h2 className="truncate text-[13px] font-semibold tracking-tight text-foreground">
            Takvim Görünürlük Listesi
          </h2>
          <span className="inline-flex h-5 shrink-0 items-center rounded-full bg-accent-soft px-2 font-mono text-[11px] font-medium text-primary">
            {visibleCount}/{allItems.length}
          </span>
        </div>
      </div>

      {/* Quiet Batch Actions Row */}
      {hasItems && (
        <div className="flex shrink-0 items-center gap-1.5 border-b border-bento-border px-3.5 pb-2.5 text-[11px] text-muted-foreground">
          <button
            type="button"
            onClick={handleBatchShow}
            className="rounded-md px-1.5 py-0.5 transition-colors duration-150 hover:bg-accent hover:text-foreground"
          >
            Tümü
          </button>
          <span aria-hidden="true" className="text-subtle-foreground/60">
            ·
          </span>
          <button
            type="button"
            onClick={handleBatchHide}
            className="rounded-md px-1.5 py-0.5 transition-colors duration-150 hover:bg-accent hover:text-foreground"
          >
            Gizle
          </button>
          <span aria-hidden="true" className="text-subtle-foreground/60">
            ·
          </span>
          <button
            type="button"
            onClick={handleBatchDefault}
            className="rounded-md px-1.5 py-0.5 transition-colors duration-150 hover:bg-accent hover:text-foreground"
          >
            Varsayılan
          </button>
        </div>
      )}

      {/* Clean Divider-Separated Visibility Rows with Eye Toggle */}
      <div className="min-h-0 flex-1 overflow-y-auto px-2 py-2">
        {!hasItems ? (
          <div className="flex h-32 items-center justify-center px-3 text-center text-xs text-muted-foreground">
            Bu dönemde kayıt bulunmuyor.
          </div>
        ) : (
          <div className="space-y-2.5">
            {nonEmptyGroups.map((group) => (
              <div key={group.date}>
                {showDateHeaders && (
                  <div className="mb-1 px-2 text-[11px] font-medium text-subtle-foreground">
                    {formatTurkishShortDate(group.date)}
                  </div>
                )}

                <div className="space-y-1">
                  {group.items.map((item) => {
                    const meta = AGENDA_TYPE_META[item.type];
                    const isVisible = item.showInCalendar;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        role="switch"
                        aria-checked={isVisible}
                        data-active={isVisible ? "true" : "false"}
                        aria-label={`${item.title} — ${isVisible ? "Takvimde görünür" : "Takvimde gizli"}`}
                        onClick={() => void onToggleItem(item)}
                        className={cn(
                          "workspace-glow-row flex min-h-[40px] w-full items-center justify-between gap-2.5 rounded-xl px-2.5 py-1.5 text-left transition-colors duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring md:min-h-[36px]",
                          isVisible
                            ? "bg-accent-soft/75 hover:bg-accent-soft"
                            : "hover:bg-accent",
                        )}
                      >
                        <span className="flex min-w-0 flex-1 items-center gap-2">
                          <span
                            aria-hidden="true"
                            className={cn(
                              "h-1.5 w-1.5 shrink-0 rounded-full transition-opacity",
                              !isVisible && "opacity-40",
                            )}
                            style={{ backgroundColor: meta.dotVar }}
                          />
                          {item.time && (
                            <span className="shrink-0 font-mono text-[11px] text-subtle-foreground">
                              {item.time}
                            </span>
                          )}
                          <span
                            className={cn(
                              "truncate text-[13px] transition-colors",
                              isVisible
                                ? "text-foreground"
                                : "text-muted-foreground opacity-75",
                              item.type === "task" &&
                                item.completed &&
                                "line-through opacity-65",
                            )}
                          >
                            {item.title}
                          </span>
                        </span>

                        <span
                          aria-hidden="true"
                          className={cn(
                            "inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg transition-colors",
                            isVisible
                              ? "text-muted-foreground"
                              : "text-subtle-foreground/60",
                          )}
                        >
                          {isVisible ? (
                            <Eye className="h-4 w-4" strokeWidth={1.5} />
                          ) : (
                            <EyeOff className="h-4 w-4" strokeWidth={1.5} />
                          )}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </aside>
  );
}
