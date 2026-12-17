import { useState, type FormEvent } from "react";
import {
  CalendarCheck2,
  CalendarOff,
  Check,
  ChevronDown,
  Clock,
  CornerDownLeft,
  X,
} from "lucide-react";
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
import type { AgendaItemType } from "@/core/storage";
import { cn } from "@/lib/utils";
import {
  AGENDA_TYPE_META,
  AGENDA_TYPE_ORDER,
  getDefaultShowInCalendar,
} from "./agendaUtils";
import { normalizeTimeInput } from "./dateUtils";
import type { CreateAgendaItemInput } from "./useAgendaData";

interface QuickAddBarProps {
  date: string;
  compact?: boolean;
  onAdd: (input: CreateAgendaItemInput) => Promise<unknown>;
}

export function QuickAddBar({
  date,
  compact = false,
  onAdd,
}: QuickAddBarProps) {
  const [type, setType] = useState<AgendaItemType>("task");
  const [title, setTitle] = useState("");
  const [time, setTime] = useState("");
  const [showInCalendar, setShowInCalendar] = useState<boolean>(() =>
    getDefaultShowInCalendar("task"),
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [typeMenuOpen, setTypeMenuOpen] = useState(false);
  const [timePopoverOpen, setTimePopoverOpen] = useState(false);

  const selectedMeta = AGENDA_TYPE_META[type];
  const normalizedTime = normalizeTimeInput(time);
  const hasTitle = title.trim().length > 0;

  const handleSelectType = (nextType: AgendaItemType) => {
    setType(nextType);
    setShowInCalendar(getDefaultShowInCalendar(nextType));
    setTypeMenuOpen(false);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed || isSubmitting) {
      return;
    }

    setIsSubmitting(true);
    try {
      const created = await onAdd({
        date,
        type,
        title: trimmed,
        time: normalizeTimeInput(time),
        showInCalendar,
      });
      if (created !== null && created !== false) {
        setTitle("");
        setTime("");
        setShowInCalendar(getDefaultShowInCalendar(type));
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form
      onSubmit={(e) => void handleSubmit(e)}
      aria-label="Hızlı ajanda kaydı ekle"
      className={cn(
        "flex min-h-[44px] items-center gap-2 rounded-xl border border-bento-border bg-bento-card/85 px-2.5 transition-colors duration-150 focus-within:border-accent-border md:min-h-0 md:h-11",
        compact && "h-10 px-2 md:h-10",
      )}
    >
      {/* Left: Single compact type dropdown pill */}
      <Popover open={typeMenuOpen} onOpenChange={setTypeMenuOpen}>
        <PopoverTrigger asChild>
          <button
            type="button"
            aria-label={`Kayıt türü: ${selectedMeta.label}`}
            className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-lg border border-bento-border bg-bento-primary/80 px-2.5 text-[12px] font-medium text-foreground transition-colors duration-150 hover:bg-accent focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          >
            <span
              aria-hidden="true"
              className="h-1.5 w-1.5 shrink-0 rounded-full"
              style={{ backgroundColor: selectedMeta.dotVar }}
            />
            <span>{compact ? selectedMeta.shortLabel : selectedMeta.label}</span>
            <ChevronDown
              className="h-3 w-3 opacity-60"
              strokeWidth={1.5}
              aria-hidden="true"
            />
          </button>
        </PopoverTrigger>
        <PopoverContent
          align="start"
          sideOffset={6}
          className="w-40 p-1.5"
        >
          <div role="menu" aria-label="Kayıt türü seç" className="space-y-0.5">
            {AGENDA_TYPE_ORDER.map((itemType) => {
              const meta = AGENDA_TYPE_META[itemType];
              const isSelected = type === itemType;
              return (
                <button
                  key={itemType}
                  type="button"
                  role="menuitemradio"
                  aria-checked={isSelected}
                  onClick={() => handleSelectType(itemType)}
                  className={cn(
                    "flex h-8 w-full items-center gap-2 rounded-lg px-2.5 text-left text-[13px] transition-colors duration-150",
                    isSelected
                      ? "bg-accent text-foreground font-medium"
                      : "text-muted-foreground hover:bg-accent/60 hover:text-foreground",
                  )}
                >
                  <span
                    aria-hidden="true"
                    className="h-1.5 w-1.5 shrink-0 rounded-full"
                    style={{ backgroundColor: meta.dotVar }}
                  />
                  <span className="flex-1 truncate">{meta.label}</span>
                  {isSelected ? (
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

      <span
        aria-hidden="true"
        className="h-4 w-px shrink-0 bg-border/60"
      />

      {/* Middle: Seamless borderless input with subtle Enter hint */}
      <div className="flex min-w-0 flex-1 items-center gap-1.5">
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder={
            compact
              ? "Yeni kayıt ekle..."
              : "Yeni görev, etkinlik veya not..."
          }
          aria-label="Yeni görev, etkinlik veya not"
          disabled={isSubmitting}
          className="h-8 w-full min-w-0 bg-transparent px-1 text-[13px] text-foreground placeholder:text-subtle-foreground outline-none"
        />

        {hasTitle ? (
          <button
            type="submit"
            disabled={isSubmitting}
            aria-label="Kaydı ekle (Enter)"
            title="Eklemek için Enter"
            className="inline-flex h-6 shrink-0 items-center gap-1 rounded-md px-1.5 font-mono text-[11px] text-muted-foreground transition-colors duration-150 hover:bg-accent hover:text-foreground disabled:opacity-50"
          >
            <CornerDownLeft className="h-3 w-3" strokeWidth={1.5} />
          </button>
        ) : (
          <span
            aria-hidden="true"
            className="hidden shrink-0 select-none pr-1 font-mono text-[11px] text-subtle-foreground/60 sm:inline"
          >
            ↵
          </span>
        )}
      </div>

      {/* Right: Quiet clock trigger + calendar visibility icon */}
      <div className="flex shrink-0 items-center gap-0.5">
        <Popover open={timePopoverOpen} onOpenChange={setTimePopoverOpen}>
          <Tooltip>
            <TooltipTrigger asChild>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  aria-label={
                    normalizedTime
                      ? `Saat: ${normalizedTime} (düzenle)`
                      : "Saat ekle"
                  }
                  className={cn(
                    "inline-flex h-7 items-center gap-1 rounded-lg px-2 text-[12px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring",
                    normalizedTime
                      ? "bg-accent/70 font-mono text-foreground hover:bg-accent"
                      : "text-muted-foreground hover:bg-accent/70 hover:text-foreground",
                  )}
                >
                  <Clock className="h-3.5 w-3.5 shrink-0" strokeWidth={1.5} />
                  {normalizedTime ? <span>{normalizedTime}</span> : null}
                </button>
              </PopoverTrigger>
            </TooltipTrigger>
            <TooltipContent side="top">
              {normalizedTime ? `Saat: ${normalizedTime}` : "Saat ekle"}
            </TooltipContent>
          </Tooltip>
          <PopoverContent align="end" sideOffset={6} className="w-48 p-3">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[12px] font-medium text-muted-foreground">
                  Saat
                </span>
                {time ? (
                  <button
                    type="button"
                    onClick={() => {
                      setTime("");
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
                value={time}
                onChange={(e) => setTime(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    setTimePopoverOpen(false);
                  }
                }}
                aria-label="Saat seçin"
                autoFocus
                className="h-8 w-full rounded-xl bg-drawer px-2.5 font-mono text-[13px] text-foreground outline-none transition-colors focus-visible:ring-1 focus-visible:ring-ring"
              />
            </div>
          </PopoverContent>
        </Popover>

        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              onClick={() => setShowInCalendar((prev) => !prev)}
              aria-pressed={showInCalendar}
              aria-label={
                showInCalendar
                  ? "Takvimde gösterilecek (gizlemek için tıklayın)"
                  : "Takvimde gizli kalacak (göstermek için tıklayın)"
              }
              className={cn(
                "inline-flex h-7 w-7 items-center justify-center rounded-lg transition-colors duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring",
                showInCalendar
                  ? "text-primary hover:bg-primary/12"
                  : "text-subtle-foreground hover:bg-accent/70 hover:text-foreground",
              )}
            >
              {showInCalendar ? (
                <CalendarCheck2 className="h-3.5 w-3.5" strokeWidth={1.5} />
              ) : (
                <CalendarOff className="h-3.5 w-3.5" strokeWidth={1.5} />
              )}
            </button>
          </TooltipTrigger>
          <TooltipContent side="top">
            {showInCalendar
              ? "Takvimde göster (gizlemek için tıkla)"
              : "Takvimde gizli (göstermek için tıkla)"}
          </TooltipContent>
        </Tooltip>
      </div>
    </form>
  );
}
