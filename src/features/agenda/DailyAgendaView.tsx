import { useMemo } from "react";
import { Calendar } from "lucide-react";
import type {
  AgendaDayDocument,
  AgendaItem,
  AgendaItemType,
} from "@/core/storage";
import { cn } from "@/lib/utils";
import { AgendaItemRow } from "./AgendaItemRow";
import {
  AGENDA_TYPE_META,
  AGENDA_TYPE_ORDER,
  sortAgendaItems,
} from "./agendaUtils";
import { QuickAddBar } from "./QuickAddBar";
import type {
  CreateAgendaItemInput,
  UpdateAgendaItemPatch,
} from "./useAgendaData";

export type DailyTypeFilter = "all" | AgendaItemType;

interface DailyAgendaViewProps {
  date: string;
  items: AgendaItem[];
  isLoading: boolean;
  typeFilter: DailyTypeFilter;
  onTypeFilterChange: (next: DailyTypeFilter) => void;
  externalSyncVersion?: number;
  expandedItemId: string | null;
  onSelectExpandedItem: (itemId: string | null) => void;
  onCreateItem: (input: CreateAgendaItemInput) => Promise<AgendaItem | null>;
  onUpdateItem: (
    date: string,
    itemId: string,
    patch: UpdateAgendaItemPatch,
  ) => Promise<AgendaDayDocument | null>;
  onDeleteItem: (date: string, itemId: string) => Promise<void>;
  onToggleCompleted: (item: AgendaItem) => Promise<void>;
  onToggleShowInCalendar: (item: AgendaItem) => Promise<void>;
}

export function DailyAgendaView({
  date,
  items,
  isLoading,
  typeFilter,
  onTypeFilterChange,
  externalSyncVersion = 0,
  expandedItemId,
  onSelectExpandedItem,
  onCreateItem,
  onUpdateItem,
  onDeleteItem,
  onToggleCompleted,
  onToggleShowInCalendar,
}: DailyAgendaViewProps) {
  const sortedItems = useMemo(() => sortAgendaItems(items), [items]);

  const filteredItems = useMemo(() => {
    if (typeFilter === "all") {
      return sortedItems;
    }
    return sortedItems.filter((item) => item.type === typeFilter);
  }, [sortedItems, typeFilter]);

  const visibleInCalendarCount = useMemo(
    () => items.filter((item) => item.showInCalendar).length,
    [items],
  );

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-5 pt-2 pb-8 sm:px-8">
        <QuickAddBar date={date} onAdd={onCreateItem} />

        {/* Filter Pills & Tabular Stats Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-bento-border pb-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => onTypeFilterChange("all")}
              aria-pressed={typeFilter === "all"}
              data-active={typeFilter === "all" ? "true" : "false"}
              className={cn(
                "workspace-glow-pill h-[30px] rounded-lg px-3 text-[12px] font-medium transition-colors duration-150",
                typeFilter === "all"
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:bg-accent hover:text-foreground",
              )}
            >
              Tümü
            </button>
            {AGENDA_TYPE_ORDER.map((itemType) => {
              const meta = AGENDA_TYPE_META[itemType];
              const active = typeFilter === itemType;
              return (
                <button
                  key={itemType}
                  type="button"
                  onClick={() => onTypeFilterChange(itemType)}
                  aria-pressed={active}
                  data-active={active ? "true" : "false"}
                  className={cn(
                    "workspace-glow-pill inline-flex h-[30px] items-center gap-1.5 rounded-lg px-2.5 text-[12px] font-medium transition-colors duration-150",
                    active
                      ? "bg-accent-soft text-foreground"
                      : "text-muted-foreground hover:bg-accent hover:text-foreground",
                  )}
                >
                  <span
                    aria-hidden="true"
                    className="h-1.5 w-1.5 rounded-full"
                    style={{ backgroundColor: meta.dotVar }}
                  />
                  <span>{meta.label}</span>
                </button>
              );
            })}
          </div>

          <span className="font-mono text-[11px] text-subtle-foreground">
            Toplam {items.length} · Takvimde {visibleInCalendarCount}
          </span>
        </div>

        {/* Item List */}
        {isLoading && items.length === 0 ? (
          <div className="flex h-40 items-center justify-center text-[13px] text-muted-foreground">
            Ajanda kayıtları yükleniyor...
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
            <Calendar
              className="mb-3 h-5 w-5 text-muted-foreground"
              strokeWidth={1.5}
              aria-hidden="true"
            />
            <p className="text-sm font-medium text-foreground">
              {items.length === 0
                ? "Bu gün için henüz kayıt yok"
                : "Seçili filtreye uygun kayıt bulunamadı"}
            </p>
            <p className="mt-1 text-[13px] text-muted-foreground">
              {items.length === 0
                ? "Yukarıdaki hızlı ekleme alanından etkinlik, görev veya günlük not ekleyebilirsiniz."
                : "Farklı bir tür seçerek diğer kayıtları görüntüleyebilirsiniz."}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-bento-border">
            {filteredItems.map((item) => (
              <AgendaItemRow
                key={item.id}
                item={item}
                externalSyncVersion={externalSyncVersion}
                isExpanded={expandedItemId === item.id}
                onToggleExpand={() =>
                  onSelectExpandedItem(
                    expandedItemId === item.id ? null : item.id,
                  )
                }
                onToggleCompleted={onToggleCompleted}
                onToggleShowInCalendar={onToggleShowInCalendar}
                onUpdateItem={onUpdateItem}
                onDeleteItem={onDeleteItem}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
