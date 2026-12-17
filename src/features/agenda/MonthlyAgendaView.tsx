import { useMemo } from "react";
import {
  ArrowUpRight,
  CalendarCheck2,
  CalendarOff,
  Check,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import type { AgendaDayDocument, AgendaItem } from "@/core/storage";
import { cn } from "@/lib/utils";
import { AGENDA_TYPE_META, sortAgendaItems } from "./agendaUtils";
import {
  formatTurkishFullDate,
  getTodayDateKey,
  TR_DAYS_SHORT,
  type MonthGridCell,
} from "./dateUtils";
import { QuickAddBar } from "./QuickAddBar";
import type { CreateAgendaItemInput } from "./useAgendaData";

interface MonthlyAgendaViewProps {
  cells: MonthGridCell[];
  selectedDate: string;
  daysByDate: Record<string, AgendaDayDocument>;
  onSelectDate: (date: string) => void;
  onOpenDailyView: (date: string) => void;
  onOpenItemInDaily: (date: string, itemId: string) => void;
  onCreateItem: (input: CreateAgendaItemInput) => Promise<AgendaItem | null>;
  onToggleCompleted: (item: AgendaItem) => Promise<void>;
  onToggleShowInCalendar: (item: AgendaItem) => Promise<void>;
}

export function MonthlyAgendaView({
  cells,
  selectedDate,
  daysByDate,
  onSelectDate,
  onOpenDailyView,
  onOpenItemInDaily,
  onCreateItem,
  onToggleCompleted,
  onToggleShowInCalendar,
}: MonthlyAgendaViewProps) {
  const todayKey = getTodayDateKey();

  const selectedDayItems = useMemo(
    () => sortAgendaItems(daysByDate[selectedDate]?.items ?? []),
    [daysByDate, selectedDate],
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden lg:flex-row">
      {/* Left/Main Calendar Grid */}
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
        {/* Weekday Header Row (Pzt – Paz) */}
        <div className="grid grid-cols-7 border-y border-bento-border bg-bento-card/55">
          {TR_DAYS_SHORT.map((dayName) => (
            <div
              key={dayName}
              className="border-r border-bento-border px-2 py-1.5 text-center text-[11px] font-medium text-muted-foreground last:border-r-0"
            >
              {dayName}
            </div>
          ))}
        </div>

        {/* Month Grid Cells */}
        <div className="grid flex-1 auto-rows-fr grid-cols-7">
          {cells.map((cell) => {
            const isToday = cell.date === todayKey;
            const isSelected = cell.date === selectedDate;
            const dayItems = sortAgendaItems(
              daysByDate[cell.date]?.items ?? [],
            );
            const visibleItems = dayItems.filter((item) => item.showInCalendar);
            const hiddenCount = dayItems.length - visibleItems.length;
            const displayItems = visibleItems.slice(0, 3);
            const overflowCount = visibleItems.length - displayItems.length;

            return (
              <div
                key={cell.date}
                role="button"
                tabIndex={0}
                onClick={() => onSelectDate(cell.date)}
                onDoubleClick={() => onOpenDailyView(cell.date)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onSelectDate(cell.date);
                  }
                }}
                aria-label={`${formatTurkishFullDate(cell.date)} — ${visibleItems.length} takvim kaydı`}
                aria-pressed={isSelected}
                className={cn(
                  "flex min-h-[74px] cursor-pointer flex-col border-b border-r border-bento-border p-1.5 text-left transition-colors outline-none focus-visible:ring-1 focus-visible:ring-ring sm:min-h-[104px] [&:nth-child(7n)]:border-r-0",
                  !cell.inCurrentMonth && "bg-bento-card/35 text-muted-foreground",
                  isSelected && "bg-accent-soft/65 ring-1 ring-inset ring-accent-border",
                  !isSelected && "hover:bg-accent/60",
                )}
              >
                <div className="flex items-center justify-between gap-1">
                  <span
                    className={cn(
                      "inline-flex h-5 min-w-[20px] items-center justify-center rounded-sm px-1 font-mono text-[11px] font-medium",
                      isToday
                        ? "bg-primary text-primary-foreground"
                        : cell.inCurrentMonth
                          ? "text-foreground"
                          : "text-subtle-foreground",
                    )}
                  >
                    {cell.dayNumber}
                  </span>

                  {hiddenCount > 0 && (
                    <span
                      title={`${hiddenCount} gizli kayıt`}
                      className="inline-flex items-center gap-0.5 font-mono text-[10px] text-subtle-foreground"
                    >
                      <span
                        aria-hidden="true"
                        className="h-1.5 w-1.5 rounded-full bg-subtle-foreground/70"
                      />
                      <span className="hidden sm:inline">{hiddenCount}</span>
                    </span>
                  )}
                </div>

                {/* Desktop / Tablet Soft-Tinted Strips */}
                <div className="mt-1 hidden flex-col gap-0.5 sm:flex">
                  {displayItems.map((item) => {
                    const meta = AGENDA_TYPE_META[item.type];
                    const isCompleted =
                      item.type === "task" && item.completed;
                    return (
                      <div
                        key={item.id}
                        style={{ backgroundColor: meta.bgVar }}
                        className="flex items-center gap-1 truncate rounded-sm px-1.5 py-0.5 text-[11px]"
                      >
                        <span
                          aria-hidden="true"
                          className="h-1.5 w-1.5 shrink-0 rounded-full"
                          style={{ backgroundColor: meta.dotVar }}
                        />
                        {item.time && (
                          <span className="shrink-0 font-mono text-[10px] text-muted-foreground">
                            {item.time}
                          </span>
                        )}
                        <span
                          className={cn(
                            "truncate font-medium",
                            isCompleted && "line-through opacity-70",
                          )}
                          style={{ color: meta.textVar }}
                        >
                          {item.title}
                        </span>
                      </div>
                    );
                  })}
                  {overflowCount > 0 && (
                    <span className="px-1 font-mono text-[10px] text-muted-foreground">
                      +{overflowCount} daha
                    </span>
                  )}
                </div>

                {/* Mobile Dots */}
                {visibleItems.length > 0 && (
                  <div className="mt-1.5 flex flex-wrap items-center gap-1 sm:hidden">
                    {visibleItems.slice(0, 4).map((item) => (
                      <span
                        key={item.id}
                        aria-hidden="true"
                        className="h-1.5 w-1.5 rounded-full"
                        style={{
                          backgroundColor: AGENDA_TYPE_META[item.type].dotVar,
                        }}
                      />
                    ))}
                    {visibleItems.length > 4 && (
                      <span className="font-mono text-[9px] text-muted-foreground">
                        +{visibleItems.length - 4}
                      </span>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Right / Bottom Selected Day Preview Pane */}
      <aside
        aria-label="Seçili gün önizlemesi"
        className="flex w-full shrink-0 flex-col border-t border-bento-border bg-bento-card/45 lg:w-72 lg:border-t-0 lg:border-l xl:w-80"
      >
        <div className="flex items-start justify-between gap-2 border-b border-border/40 px-3.5 py-3">
          <div className="min-w-0">
            <h2 className="truncate text-sm font-medium text-foreground">
              {formatTurkishFullDate(selectedDate)}
            </h2>
            <p className="mt-0.5 font-mono text-[11px] text-muted-foreground">
              {selectedDate} · {selectedDayItems.length} kayıt
            </p>
          </div>

          <Button
            type="button"
            variant="ghost"
            size="xs"
            onClick={() => onOpenDailyView(selectedDate)}
            className="shrink-0 text-muted-foreground hover:text-foreground"
          >
            <span>Günlük</span>
            <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.5} />
          </Button>
        </div>

        <div className="border-b border-border/40 p-3">
          <QuickAddBar date={selectedDate} compact onAdd={onCreateItem} />
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-2 py-1.5">
          {selectedDayItems.length === 0 ? (
            <p className="py-6 text-center text-[13px] text-muted-foreground">
              Bu gün için kayıt bulunmuyor.
            </p>
          ) : (
            <div className="divide-y divide-border/40">
              {selectedDayItems.map((item) => {
                const meta = AGENDA_TYPE_META[item.type];
                const isCompleted = item.type === "task" && item.completed;
                return (
                  <div
                    key={item.id}
                    className={cn(
                      "flex min-h-[38px] items-center gap-2 rounded-sm px-2 py-1.5 transition-colors hover:bg-accent/50",
                      !item.showInCalendar && "opacity-70",
                    )}
                  >
                    {item.type === "task" ? (
                      <button
                        type="button"
                        onClick={() => void onToggleCompleted(item)}
                        aria-label={
                          item.completed
                            ? "Tamamlanmadı olarak işaretle"
                            : "Tamamlandı olarak işaretle"
                        }
                        className="flex h-5 w-5 shrink-0 items-center justify-center"
                      >
                        <span
                          className={cn(
                            "flex h-4 w-4 items-center justify-center rounded-sm border",
                            item.completed
                              ? "border-primary bg-primary text-primary-foreground"
                              : "border-border bg-background",
                          )}
                        >
                          {item.completed && (
                            <Check className="h-3 w-3" strokeWidth={2} />
                          )}
                        </span>
                      </button>
                    ) : (
                      <span
                        aria-hidden="true"
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: meta.dotVar }}
                      />
                    )}

                    <button
                      type="button"
                      onClick={() => onOpenItemInDaily(item.date, item.id)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="flex items-center gap-1.5">
                        {item.time && (
                          <span className="font-mono text-[11px] text-muted-foreground">
                            {item.time}
                          </span>
                        )}
                        <span
                          className={cn(
                            "truncate text-xs font-medium text-foreground hover:underline",
                            isCompleted && "text-muted-foreground line-through",
                          )}
                        >
                          {item.title}
                        </span>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => void onToggleShowInCalendar(item)}
                      aria-pressed={item.showInCalendar}
                      aria-label={
                        item.showInCalendar
                          ? "Takvimden gizle"
                          : "Takvimde göster"
                      }
                      className={cn(
                        "inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md transition-colors",
                        item.showInCalendar
                          ? "bg-primary/12 text-primary"
                          : "text-muted-foreground hover:bg-accent hover:text-foreground",
                      )}
                    >
                      {item.showInCalendar ? (
                        <CalendarCheck2
                          className="h-3.5 w-3.5"
                          strokeWidth={1.5}
                        />
                      ) : (
                        <CalendarOff
                          className="h-3.5 w-3.5"
                          strokeWidth={1.5}
                        />
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
