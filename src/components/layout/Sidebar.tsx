import { Calendar, FileText, Network, Settings } from "lucide-react";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import type { ThemeMode, WorkspaceSection } from "@/core/storage";
import { cn } from "@/lib/utils";
import { ThemePickerPopover } from "./ThemePickerPopover";

export interface NavItem {
  id: WorkspaceSection;
  label: string;
  icon: typeof FileText;
}

export const WORKSPACE_NAV_ITEMS: NavItem[] = [
  { id: "notes", label: "Notlar", icon: FileText },
  { id: "agenda", label: "Ajanda", icon: Calendar },
  { id: "mindmap", label: "Zihin Haritası", icon: Network },
];

interface SidebarProps {
  activeSection: WorkspaceSection;
  theme: ThemeMode;
  onSelectSection: (section: WorkspaceSection) => void;
  onSelectTheme: (theme: ThemeMode) => void;
  onOpenSettings: () => void;
  extraSlotRef?: (node: HTMLDivElement | null) => void;
}

export function Sidebar({
  activeSection,
  theme,
  onSelectSection,
  onSelectTheme,
  onOpenSettings,
  extraSlotRef,
}: SidebarProps) {
  return (
    <aside
      aria-label="Çalışma alanı modül ve ayar çubuğu"
      className="shrink-0 overflow-hidden rounded-2xl border border-bento-border bg-bento-panel select-none"
    >
      {/* Contextual Top Area (used by Notes for quick tags/tools; auto-hidden when empty) */}
      <div
        ref={extraSlotRef}
        className="empty:hidden border-b border-bento-border px-3.5 py-3"
      />

      {/* Consistent Bottom Dock Row: 3 Module Switchers + 9-Theme Palette Picker + Settings */}
      <div className="flex items-center justify-between gap-2 px-3 py-2.5">
        <nav className="flex items-center gap-1" aria-label="Bölümler">
          {WORKSPACE_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeSection === item.id;

            return (
              <Tooltip key={item.id}>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={() => onSelectSection(item.id)}
                    aria-current={isActive ? "page" : undefined}
                    aria-label={item.label}
                    data-active={isActive ? "true" : "false"}
                    className={cn(
                      "workspace-glow-pill inline-flex h-9 w-9 items-center justify-center rounded-xl transition-colors duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring",
                      isActive
                        ? "bg-primary text-primary-foreground"
                        : "text-muted-foreground hover:bg-accent hover:text-foreground",
                    )}
                  >
                    <Icon
                      className="h-[17px] w-[17px]"
                      strokeWidth={1.5}
                      aria-hidden="true"
                    />
                  </button>
                </TooltipTrigger>
                <TooltipContent side="top" sideOffset={8}>
                  {item.label}
                </TooltipContent>
              </Tooltip>
            );
          })}
        </nav>

        <div className="flex items-center gap-1">
          <ThemePickerPopover
            theme={theme}
            onSelectTheme={onSelectTheme}
            side="top"
            align="end"
          />

          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={onOpenSettings}
                aria-label="Ayarlar"
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-muted-foreground transition-colors duration-150 hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              >
                <Settings className="h-[17px] w-[17px]" strokeWidth={1.5} />
              </button>
            </TooltipTrigger>
            <TooltipContent side="top" sideOffset={8}>
              Ayarlar
            </TooltipContent>
          </Tooltip>
        </div>
      </div>
    </aside>
  );
}
