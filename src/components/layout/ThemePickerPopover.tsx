import { Check, Palette } from "lucide-react";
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
import type { ThemeMode } from "@/core/storage";
import { getThemePack, THEME_PACKS } from "@/core/theme/useTheme";
import { cn } from "@/lib/utils";

interface ThemeSelectorListProps {
  theme: ThemeMode;
  onSelectTheme: (theme: ThemeMode) => void;
  layout?: "list" | "grid";
  className?: string;
}

export function ThemeSelectorList({
  theme,
  onSelectTheme,
  layout = "list",
  className,
}: ThemeSelectorListProps) {
  return (
    <div
      role="listbox"
      aria-label="Tema paleti seçimi"
      className={cn(
        layout === "grid"
          ? "grid grid-cols-1 gap-1 sm:grid-cols-2"
          : "flex flex-col gap-0.5",
        className,
      )}
    >
      {THEME_PACKS.map((pack) => {
        const isActive = pack.id === theme;

        return (
          <button
            key={pack.id}
            type="button"
            role="option"
            aria-selected={isActive}
            data-active={isActive ? "true" : "false"}
            onClick={() => onSelectTheme(pack.id)}
            className={cn(
              "workspace-glow-row group flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-left transition-colors duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring",
              isActive
                ? "bg-accent-soft text-foreground"
                : "text-foreground/85 hover:bg-accent hover:text-foreground",
            )}
          >
            <span className="flex min-w-0 items-center gap-2">
              <span
                aria-hidden="true"
                className="flex shrink-0 items-center gap-0.5"
              >
                {pack.swatches.map((hex, index) => (
                  <span
                    key={`${pack.id}-${index}`}
                    className="h-2.5 w-2.5 rounded-full ring-1 ring-black/15 dark:ring-white/15"
                    style={{ backgroundColor: hex }}
                  />
                ))}
              </span>

              <span className="truncate text-[12.5px] font-medium">
                {pack.name}
              </span>

              {pack.polarity === "light" && (
                <span className="shrink-0 rounded-full bg-accent px-1.5 py-0.5 text-[10px] font-medium leading-none text-muted-foreground">
                  Açık
                </span>
              )}
            </span>

            <Check
              className={cn(
                "h-3.5 w-3.5 shrink-0 text-primary transition-opacity duration-150",
                isActive ? "opacity-100" : "opacity-0",
              )}
              strokeWidth={2}
              aria-hidden="true"
            />
          </button>
        );
      })}
    </div>
  );
}

interface ThemePickerPopoverProps {
  theme: ThemeMode;
  onSelectTheme: (theme: ThemeMode) => void;
  side?: "top" | "bottom" | "left" | "right";
  align?: "start" | "center" | "end";
  triggerClassName?: string;
}

export function ThemePickerPopover({
  theme,
  onSelectTheme,
  side = "top",
  align = "end",
  triggerClassName,
}: ThemePickerPopoverProps) {
  const activePack = getThemePack(theme);

  return (
    <Popover>
      <Tooltip>
        <TooltipTrigger asChild>
          <PopoverTrigger asChild>
            <button
              type="button"
              aria-label="Tema Seç"
              className={cn(
                "inline-flex h-9 w-9 items-center justify-center rounded-xl text-muted-foreground transition-colors duration-150 hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring data-[state=open]:bg-accent-soft data-[state=open]:text-foreground",
                triggerClassName,
              )}
            >
              <Palette className="h-[17px] w-[17px]" strokeWidth={1.5} />
            </button>
          </PopoverTrigger>
        </TooltipTrigger>
        <TooltipContent side={side} sideOffset={8}>
          Tema Seç · {activePack.name}
        </TooltipContent>
      </Tooltip>

      <PopoverContent
        side={side}
        align={align}
        sideOffset={8}
        className="w-[264px] p-2"
      >
        <div className="mb-1.5 flex items-center justify-between px-2 pt-0.5">
          <span className="text-[11px] font-medium tracking-wide text-muted-foreground">
            Tema Seç
          </span>
          <span className="font-mono text-[11px] text-subtle-foreground">
            9 palet
          </span>
        </div>

        <ThemeSelectorList
          theme={theme}
          onSelectTheme={onSelectTheme}
          layout="list"
        />
      </PopoverContent>
    </Popover>
  );
}
