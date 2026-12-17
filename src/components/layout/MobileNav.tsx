import type { WorkspaceSection } from "@/core/storage";
import { cn } from "@/lib/utils";
import { WORKSPACE_NAV_ITEMS } from "./Sidebar";

interface MobileNavProps {
  activeSection: WorkspaceSection;
  onSelectSection: (section: WorkspaceSection) => void;
}

export function MobileNav({ activeSection, onSelectSection }: MobileNavProps) {
  return (
    <nav
      aria-label="Alt gezinme çubuğu"
      className="flex min-[900px]:hidden shrink-0 items-center justify-around gap-1 rounded-2xl border border-bento-border bg-bento-panel px-2 py-1"
    >
      {WORKSPACE_NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        const isActive = activeSection === item.id;

        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onSelectSection(item.id)}
            aria-current={isActive ? "page" : undefined}
            data-active={isActive ? "true" : "false"}
            className={cn(
              "workspace-glow-pill flex min-h-[44px] min-w-[76px] flex-1 flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-1 text-[11px] font-medium transition-colors duration-150",
              isActive
                ? "bg-accent-soft text-foreground"
                : "text-muted-foreground hover:bg-accent hover:text-foreground",
            )}
          >
            <Icon
              className={cn(
                "h-[18px] w-[18px]",
                isActive ? "text-primary" : "text-muted-foreground",
              )}
              strokeWidth={1.5}
              aria-hidden="true"
            />
            <span>{item.label}</span>
          </button>
        );
      })}
    </nav>
  );
}
