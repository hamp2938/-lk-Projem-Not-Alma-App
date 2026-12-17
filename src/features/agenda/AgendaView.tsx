import { useCallback, useMemo, useState } from "react";
import {
  Calendar,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  FileText,
  ListFilter,
} from "lucide-react";
import {
  BentoRightTopCard,
  BentoTopBarBeforeRefresh,
} from "@/components/layout/AppShell";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useNavigation } from "@/core/navigation";
import { cn } from "@/lib/utils";
import { sortAgendaItems, type AgendaViewMode } from "./agendaUtils";
import {
  CalendarVisibilityPanel,
  type VisibilityDateGroup,
} from "./CalendarVisibilityPanel";
import { DailyAgendaView, type DailyTypeFilter } from "./DailyAgendaView";
import {
  addDays,
  addMonths,
  formatTurkishFullDate,
  formatTurkishMonthNumeric,
  formatTurkishMonthYear,
  formatTurkishNumericDate,
  formatTurkishWeekRange,
  getIsoWeekNumber,
  getMonthGridCells,
  getTodayDateKey,
  getWeekDates,
} from "./dateUtils";
import { MonthlyAgendaView } from "./MonthlyAgendaView";
import { useAgendaData } from "./useAgendaData";
import { WeeklyAgendaView } from "./WeeklyAgendaView";

const VIEW_MODES: ReadonlyArray<{ id: AgendaViewMode; label: string }> = [
  { id: "day", label: "Günlük" },
  { id: "week", label: "Haftalık" },
  { id: "month", label: "Aylık" },
];

const TYPE_FILTER_ICONS: ReadonlyArray<{
  id: DailyTypeFilter;
  label: string;
  icon: typeof ListFilter;
}> = [
  { id: "all", label: "Tümü", icon: ListFilter },
  { id: "event", label: "Etkinlik", icon: Calendar },
  { id: "task", label: "Görev", icon: CheckSquare },
  { id: "note", label: "Günlük Not", icon: FileText },
];

export function AgendaView() {
  const { currentLocation, navigateTo, replaceLocation } = useNavigation();
  const [weeklyShowHidden, setWeeklyShowHidden] = useState(false);
  const [typeFilter, setTypeFilter] = useState<DailyTypeFilter>("all");

  const viewMode: AgendaViewMode =
    currentLocation.section === "agenda" ? currentLocation.viewMode : "day";
  const selectedDate =
    currentLocation.section === "agenda"
      ? currentLocation.date
      : getTodayDateKey();
  const expandedItemId =
    currentLocation.section === "agenda" ? currentLocation.itemId : null;

  const weekDates = useMemo(() => getWeekDates(selectedDate), [selectedDate]);
  const monthCells = useMemo(
    () => getMonthGridCells(selectedDate),
    [selectedDate],
  );

  const activeDates = useMemo(() => {
    if (viewMode === "day") {
      return [selectedDate];
    }
    if (viewMode === "week") {
      return weekDates;
    }
    return monthCells.map((cell) => cell.date);
  }, [monthCells, selectedDate, viewMode, weekDates]);

  const periodDatesForVisibility = useMemo(() => {
    if (viewMode === "day") {
      return [selectedDate];
    }
    if (viewMode === "week") {
      return weekDates;
    }
    return monthCells
      .filter((cell) => cell.inCurrentMonth)
      .map((cell) => cell.date);
  }, [monthCells, selectedDate, viewMode, weekDates]);

  const {
    daysByDate,
    isLoading,
    error,
    externalSyncVersion,
    refresh,
    createItem,
    updateItem,
    deleteItem,
    toggleCompleted,
    toggleShowInCalendar,
    batchSetVisibility,
  } = useAgendaData(activeDates);

  const periodTitle = useMemo(() => {
    if (viewMode === "day") {
      return formatTurkishFullDate(selectedDate);
    }
    if (viewMode === "week") {
      return formatTurkishWeekRange(weekDates);
    }
    return formatTurkishMonthYear(selectedDate);
  }, [selectedDate, viewMode, weekDates]);

  const periodMonoTag = useMemo(() => {
    if (viewMode === "day") {
      return formatTurkishNumericDate(selectedDate);
    }
    if (viewMode === "week") {
      return `${getIsoWeekNumber(selectedDate)}. Hafta`;
    }
    return formatTurkishMonthNumeric(selectedDate);
  }, [selectedDate, viewMode]);

  const visibilityGroups = useMemo<VisibilityDateGroup[]>(() => {
    return periodDatesForVisibility
      .map((date) => ({
        date,
        items: sortAgendaItems(daysByDate[date]?.items ?? []),
      }))
      .filter((group) => group.items.length > 0);
  }, [daysByDate, periodDatesForVisibility]);

  const handleStepPeriod = (direction: -1 | 1) => {
    const nextDate =
      viewMode === "day"
        ? addDays(selectedDate, direction)
        : viewMode === "week"
          ? addDays(selectedDate, direction * 7)
          : addMonths(selectedDate, direction);

    replaceLocation({
      section: "agenda",
      date: nextDate,
      viewMode,
      itemId: null,
    });
  };

  const handleJumpToday = () => {
    replaceLocation({
      section: "agenda",
      date: getTodayDateKey(),
      viewMode,
      itemId: null,
    });
  };

  const handleSetViewMode = (nextMode: AgendaViewMode) => {
    replaceLocation({
      section: "agenda",
      date: selectedDate,
      viewMode: nextMode,
      itemId: nextMode === "day" ? expandedItemId : null,
    });
  };

  const handleSelectMonthDate = useCallback(
    (date: string) => {
      replaceLocation({
        section: "agenda",
        date,
        viewMode: "month",
        itemId: null,
      });
    },
    [replaceLocation],
  );

  const handleSelectExpandedItem = useCallback(
    (itemId: string | null) => {
      replaceLocation({
        section: "agenda",
        date: selectedDate,
        viewMode,
        itemId,
      });
    },
    [replaceLocation, selectedDate, viewMode],
  );

  const handleOpenDailyView = useCallback(
    (date: string) => {
      navigateTo({
        section: "agenda",
        date,
        viewMode: "day",
        itemId: null,
      });
    },
    [navigateTo],
  );

  const handleOpenItemInDaily = useCallback(
    (date: string, itemId: string) => {
      navigateTo({
        section: "agenda",
        date,
        viewMode: "day",
        itemId,
      });
    },
    [navigateTo],
  );

  const handleStripTypeFilterClick = (nextFilter: DailyTypeFilter) => {
    setTypeFilter(nextFilter);
    if (viewMode !== "day") {
      handleSetViewMode("day");
    }
  };

  return (
    <section
      aria-label="Ajanda çalışma alanı"
      className="flex h-full min-h-0 flex-1 flex-col gap-2.5 overflow-hidden sm:flex-row sm:gap-3"
    >
      {/* Top-Right Floating Capsule: < Bugün > Date Stepper */}
      <BentoTopBarBeforeRefresh>
        <div className="inline-flex h-8 items-center rounded-xl border border-bento-border bg-background/55 p-0.5">
          <button
            type="button"
            onClick={() => handleStepPeriod(-1)}
            aria-label="Önceki dönem"
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          >
            <ChevronLeft className="h-3.5 w-3.5" strokeWidth={1.5} />
          </button>

          <button
            type="button"
            onClick={handleJumpToday}
            className="inline-flex h-7 items-center justify-center rounded-lg px-2.5 text-[12px] font-medium text-foreground transition-colors hover:bg-accent"
          >
            Bugün
          </button>

          <button
            type="button"
            onClick={() => handleStepPeriod(1)}
            aria-label="Sonraki dönem"
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          >
            <ChevronRight className="h-3.5 w-3.5" strokeWidth={1.5} />
          </button>
        </div>
      </BentoTopBarBeforeRefresh>

      {/* Top-Right Bento Card: Takvim Görünürlük Listesi */}
      <BentoRightTopCard>
        <CalendarVisibilityPanel
          periodLabel={periodTitle}
          itemsByDate={visibilityGroups}
          onToggleItem={toggleShowInCalendar}
          onBatchSetVisibility={batchSetVisibility}
          onJumpToItem={handleOpenItemInDaily}
        />
      </BentoRightTopCard>

      {/* Left Vertical Floating Strip: Günlük / Haftalık / Aylık + Type Filter Icons */}
      <aside
        aria-label="Ajanda görünüm ve tür filtresi"
        className="flex shrink-0 items-center justify-between gap-2 overflow-x-auto rounded-2xl border border-bento-border bg-bento-panel p-1.5 sm:w-[76px] sm:flex-col sm:justify-start sm:overflow-visible sm:px-1.5 sm:py-2.5"
      >
        <div
          role="tablist"
          aria-label="Ajanda görünüm seçici"
          className="flex items-center gap-1 sm:w-full sm:flex-col"
        >
          {VIEW_MODES.map((mode) => {
            const active = viewMode === mode.id;
            return (
              <button
                key={mode.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-active={active ? "true" : "false"}
                onClick={() => handleSetViewMode(mode.id)}
                className={cn(
                  "workspace-glow-pill inline-flex h-9 items-center justify-center rounded-xl px-3 text-[12px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring sm:h-8 sm:w-full sm:px-1.5",
                  active
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:bg-accent hover:text-foreground",
                )}
              >
                {mode.label}
              </button>
            );
          })}
        </div>

        <span
          aria-hidden="true"
          className="h-5 w-px shrink-0 bg-bento-border sm:my-1.5 sm:h-px sm:w-9"
        />

        <div
          role="group"
          aria-label="Kayıt türü filtresi"
          className="flex items-center gap-1 sm:flex-col sm:gap-1.5"
        >
          {TYPE_FILTER_ICONS.map((item) => {
            const Icon = item.icon;
            const active = viewMode === "day" && typeFilter === item.id;
            return (
              <Tooltip key={item.id}>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    aria-label={`Filtre: ${item.label}`}
                    aria-pressed={active}
                    data-active={active ? "true" : "false"}
                    onClick={() => handleStripTypeFilterClick(item.id)}
                    className={cn(
                      "workspace-glow-pill inline-flex h-9 w-9 items-center justify-center rounded-xl transition-colors duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring sm:h-8 sm:w-8",
                      active
                        ? "bg-accent-soft text-primary"
                        : "text-muted-foreground hover:bg-accent hover:text-foreground",
                    )}
                  >
                    <Icon className="h-4 w-4" strokeWidth={1.5} />
                  </button>
                </TooltipTrigger>
                <TooltipContent side="right" sideOffset={8}>
                  {item.label}
                </TooltipContent>
              </Tooltip>
            );
          })}
        </div>
      </aside>

      {/* Center Editorial Agenda Bento Card */}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-2xl border border-bento-border bg-bento-canvas">
        {/* Error Banner */}
        {error && (
          <div
            role="alert"
            className="flex shrink-0 items-center justify-between gap-2 border-b border-bento-border bg-destructive/10 px-5 py-2 text-xs text-destructive"
          >
            <span>{error}</span>
            <Button
              type="button"
              variant="outline"
              size="xs"
              onClick={() => void refresh()}
            >
              Tekrar Dene
            </Button>
          </div>
        )}

        {/* Editorial Breadcrumb + Newsreader Date Heading */}
        <div
          className={cn(
            "shrink-0 px-5 pt-6 pb-3 sm:px-8 sm:pt-7",
            viewMode === "day" && "mx-auto w-full max-w-3xl",
          )}
        >
          <div className="mb-1.5 font-mono text-[11px] text-subtle-foreground">
            Ajanda · {periodMonoTag}
          </div>
          <div className="flex flex-wrap items-baseline gap-2.5">
            <h1 className="font-editorial text-[26px] leading-tight font-medium tracking-tight text-foreground sm:text-[30px]">
              {periodTitle}
            </h1>
            <span className="font-mono text-xs text-subtle-foreground">
              {periodMonoTag}
            </span>
          </div>
        </div>

        {/* Main Agenda Body */}
        <div className="flex min-h-0 flex-1 overflow-hidden">
          {viewMode === "day" && (
            <DailyAgendaView
              date={selectedDate}
              items={daysByDate[selectedDate]?.items ?? []}
              isLoading={isLoading}
              typeFilter={typeFilter}
              onTypeFilterChange={setTypeFilter}
              externalSyncVersion={externalSyncVersion}
              expandedItemId={expandedItemId}
              onSelectExpandedItem={handleSelectExpandedItem}
              onCreateItem={createItem}
              onUpdateItem={updateItem}
              onDeleteItem={deleteItem}
              onToggleCompleted={toggleCompleted}
              onToggleShowInCalendar={toggleShowInCalendar}
            />
          )}

          {viewMode === "week" && (
            <WeeklyAgendaView
              weekDates={weekDates}
              selectedDate={selectedDate}
              daysByDate={daysByDate}
              showHidden={weeklyShowHidden}
              onToggleShowHidden={setWeeklyShowHidden}
              onSelectDay={handleOpenDailyView}
              onOpenItemInDaily={handleOpenItemInDaily}
              onCreateItem={createItem}
              onToggleCompleted={toggleCompleted}
              onToggleShowInCalendar={toggleShowInCalendar}
            />
          )}

          {viewMode === "month" && (
            <MonthlyAgendaView
              cells={monthCells}
              selectedDate={selectedDate}
              daysByDate={daysByDate}
              onSelectDate={handleSelectMonthDate}
              onOpenDailyView={handleOpenDailyView}
              onOpenItemInDaily={handleOpenItemInDaily}
              onCreateItem={createItem}
              onToggleCompleted={toggleCompleted}
              onToggleShowInCalendar={toggleShowInCalendar}
            />
          )}
        </div>
      </div>
    </section>
  );
}
