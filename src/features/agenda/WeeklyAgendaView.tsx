import { useMemo, useState, type FormEvent } from "react";
import { CalendarCheck2, CalendarOff, Check, Plus, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import type { AgendaDayDocument, AgendaItem } from "@/core/storage";
import { cn } from "@/lib/utils";
import { AGENDA_TYPE_META, sortAgendaItems } from "./agendaUtils";
import {
  getTodayDateKey,
  parseDateKey,
  TR_DAYS_SHORT,
} from "./dateUtils";
import type { CreateAgendaItemInput } from "./useAgendaData";

interface WeeklyAgendaViewProps {
  weekDates: string[];
  selectedDate: string;
  daysByDate: Record<string, AgendaDayDocument>;
  showHidden: boolean;
  onToggleShowHidden: (next: boolean) => void;
  onSelectDay: (date: string) => void;
  onOpenItemInDaily: (date: string, itemId: string) => void;
  onCreateItem: (input: CreateAgendaItemInput) => Promise<AgendaItem | null>;
  onToggleCompleted: (item: AgendaItem) => Promise<void>;
  onToggleShowInCalendar: (item: AgendaItem) => Promise<void>;
}

export function WeeklyAgendaView({
  weekDates,
  selectedDate,
  daysByDate,
  showHidden,
  onToggleShowHidden,
  onSelectDay,
  onOpenItemInDaily,
  onCreateItem,
  onToggleCompleted,
  onToggleShowInCalendar,
}: WeeklyAgendaViewProps) {
  const todayKey = getTodayDateKey();
  const [addingDate, setAddingDate] = useState<string | null>(null);
  const [quickTitle, setQuickTitle] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const hiddenWeekCount = useMemo(() => {
    let count = 0;
    for (const date of weekDates) {
      const items = daysByDate[date]?.items ?? [];
      for (const item of items) {
        if (!item.showInCalendar) {
          count += 1;
        }
      }
    }
    return count;
  }, [daysByDate, weekDates]);

  const handleQuickAddSubmit = async (e: FormEvent, date: string) => {
    e.preventDefault();
    const trimmed = quickTitle.trim();
    if (!trimmed || isSubmitting) {
      return;
    }
    setIsSubmitting(true);
    try {
      const created = await onCreateItem({
        date,
        type: "task",
        title: trimmed,
        showInCalendar: true,
      });
      if (created !== null) {
        setQuickTitle("");
        setAddingDate(null);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      {/* Sub-bar with Hidden Items Filter Switch */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-y border-bento-border bg-bento-card/45 px-5 py-1.5 sm:px-8">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            role="switch"
            aria-checked={showHidden}
            onClick={() => onToggleShowHidden(!showHidden)}
            className="inline-flex h-8 items-center gap-2 rounded-md px-2 text-[13px] font-medium text-foreground transition-colors hover:bg-accent"
          >
            <span
              aria-hidden="true"
              className={cn(
                "relative inline-flex h-4 w-7 shrink-0 items-center rounded-full transition-colors",
                showHidden ? "bg-primary" : "bg-border",
              )}
            >
              <span
                className={cn(
                  "inline-block h-3 w-3 rounded-full bg-background transition-transform",
                  showHidden ? "translate-x-3.5" : "translate-x-0.5",
                )}
              />
            </span>
            <span>Gizli kayıtları da göster</span>
          </button>

          <span className="font-mono text-[11px] text-subtle-foreground">
            {hiddenWeekCount} gizli
          </span>
        </div>

        <span className="font-mono text-[11px] text-subtle-foreground">
          Pzt – Paz
        </span>
      </div>

      {/* 7-Column Grid */}
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="grid min-h-full grid-cols-1 divide-y divide-bento-border sm:grid-cols-2 sm:divide-x sm:divide-y-0 lg:grid-cols-7">
          {weekDates.map((date, idx) => {
            const { day } = parseDateKey(date);
            const isToday = date === todayKey;
            const isSelected = date === selectedDate;
            const allItems = sortAgendaItems(daysByDate[date]?.items ?? []);
            const visibleItems = showHidden
              ? allItems
              : allItems.filter((item) => item.showInCalendar);
            const hiddenDayCount = allItems.length - allItems.filter((i) => i.showInCalendar).length;

            return (
              <section
                key={date}
                aria-label={`${TR_DAYS_SHORT[idx]} ${day}`}
                className={cn(
                  "flex min-h-[180px] flex-col border-b border-bento-border lg:min-h-0 lg:border-b-0",
                  isSelected && "bg-accent-soft/35",
                )}
              >
                {/* Day Column Header */}
                <div className="flex items-center justify-between border-b border-bento-border bg-bento-card/55 px-2.5 py-2">
                  <button
                    type="button"
                    onClick={() => onSelectDay(date)}
                    className="flex min-h-[28px] items-center gap-1.5 text-left"
                  >
                    <span className="text-xs font-medium text-muted-foreground">
                      {TR_DAYS_SHORT[idx]}
                    </span>
                    <span
                      className={cn(
                        "inline-flex h-6 min-w-[24px] items-center justify-center rounded-sm px-1 font-mono text-xs font-medium",
                        isToday
                          ? "bg-primary text-primary-foreground"
                          : isSelected
                            ? "border border-primary/50 text-foreground"
                            : "text-foreground",
                      )}
                    >
                      {day}
                    </span>
                    {!showHidden && hiddenDayCount > 0 && (
                      <span
                        title={`${hiddenDayCount} gizli kayıt`}
                        className="font-mono text-[10px] text-subtle-foreground"
                      >
                        +{hiddenDayCount}
                      </span>
                    )}
                  </button>

                  <Tooltip>
                    <TooltipTrigger asChild>
                      <button
                        type="button"
                        onClick={() => {
                          if (addingDate === date) {
                            setAddingDate(null);
                            setQuickTitle("");
                          } else {
                            setAddingDate(date);
                            setQuickTitle("");
                          }
                        }}
                        aria-label={`${TR_DAYS_SHORT[idx]} ${day} için hızlı görev ekle`}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-sm text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                      >
                        {addingDate === date ? (
                          <X className="h-3.5 w-3.5" strokeWidth={1.5} />
                        ) : (
                          <Plus className="h-3.5 w-3.5" strokeWidth={1.5} />
                        )}
                      </button>
                    </TooltipTrigger>
                    <TooltipContent side="top">Hızlı görev ekle</TooltipContent>
                  </Tooltip>
                </div>

                {/* Inline Column Quick Add */}
                {addingDate === date && (
                  <form
                    onSubmit={(e) => void handleQuickAddSubmit(e, date)}
                    className="border-b border-border bg-background p-2"
                  >
                    <Input
                      autoFocus
                      type="text"
                      value={quickTitle}
                      onChange={(e) => setQuickTitle(e.target.value)}
                      placeholder="Görev ekle..."
                      aria-label="Hızlı görev başlığı"
                      className="h-8 text-xs"
                    />
                  </form>
                )}

                {/* Day Items */}
                <div className="flex-1 space-y-1.5 p-2">
                  {visibleItems.length === 0 ? (
                    <p className="py-4 text-center text-[11px] text-subtle-foreground">
                      Kayıt yok
                    </p>
                  ) : (
                    visibleItems.map((item) => {
                      const meta = AGENDA_TYPE_META[item.type];
                      const isCompleted =
                        item.type === "task" && item.completed;

                      return (
                        <div
                          key={item.id}
                          className={cn(
                            "group flex items-start gap-1.5 rounded-lg border border-bento-border bg-bento-card/75 px-2 py-1.5 transition-colors hover:bg-accent",
                            !item.showInCalendar && "opacity-65",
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
                              className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center"
                            >
                              <span
                                className={cn(
                                  "flex h-3.5 w-3.5 items-center justify-center rounded-sm border",
                                  item.completed
                                    ? "border-primary bg-primary text-primary-foreground"
                                    : "border-border bg-background",
                                )}
                              >
                                {item.completed && (
                                  <Check className="h-2.5 w-2.5" strokeWidth={2} />
                                )}
                              </span>
                            </button>
                          ) : (
                            <span
                              aria-hidden="true"
                              className="mt-1.5 h-2 w-2 shrink-0 rounded-full"
                              style={{ backgroundColor: meta.dotVar }}
                            />
                          )}

                          <button
                            type="button"
                            onClick={() => onOpenItemInDaily(item.date, item.id)}
                            className="min-w-0 flex-1 text-left"
                          >
                            {item.time && (
                              <span className="block font-mono text-[10px] text-muted-foreground">
                                {item.time}
                              </span>
                            )}
                            <span
                              className={cn(
                                "line-clamp-2 text-xs font-medium text-foreground",
                                isCompleted &&
                                  "text-muted-foreground line-through",
                              )}
                            >
                              {item.title}
                            </span>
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
                              "inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-sm transition-colors",
                              item.showInCalendar
                                ? "text-primary hover:bg-primary/10"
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
                    })
                  )}
                </div>
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
}
