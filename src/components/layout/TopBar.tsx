import {
  ChevronLeft,
  ChevronRight,
  PanelRightClose,
  PanelRightOpen,
  RefreshCw,
  Settings,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import type { SyncNotice, ThemeMode, WorkspaceSection } from "@/core/storage";
import { GlobalSearchBar } from "@/features/search/GlobalSearchBar";
import { cn } from "@/lib/utils";
import { ThemePickerPopover } from "./ThemePickerPopover";

const SECTION_TITLES: Record<WorkspaceSection, string> = {
  notes: "Notlar",
  agenda: "Ajanda",
  mindmap: "Zihin Haritası",
};

interface TopBarProps {
  activeSection: WorkspaceSection;
  detailTitle?: string | null;
  canGoBack: boolean;
  canGoForward: boolean;
  backTooltip?: string;
  forwardTooltip?: string;
  showMobileDrawerToggle?: boolean;
  mobileDrawerOpen?: boolean;
  onToggleMobileDrawer?: () => void;
  theme: ThemeMode;
  isWorkspaceReady?: boolean;
  isSyncing?: boolean;
  lastSyncNotice?: SyncNotice | null;
  onGoBack: () => void;
  onGoForward: () => void;
  onRefreshWorkspace?: () => void;
  onSelectTheme: (theme: ThemeMode) => void;
  onOpenSettings: () => void;
  beforeRefreshSlotRef?: (node: HTMLDivElement | null) => void;
  afterRefreshSlotRef?: (node: HTMLDivElement | null) => void;
}

export function TopBar({
  activeSection,
  detailTitle = null,
  canGoBack,
  canGoForward,
  backTooltip = "Geri (Alt+←)",
  forwardTooltip = "İleri (Alt+→)",
  showMobileDrawerToggle = false,
  mobileDrawerOpen = false,
  onToggleMobileDrawer,
  theme,
  isWorkspaceReady = false,
  isSyncing = false,
  lastSyncNotice = null,
  onGoBack,
  onGoForward,
  onRefreshWorkspace,
  onSelectTheme,
  onOpenSettings,
  beforeRefreshSlotRef,
  afterRefreshSlotRef,
}: TopBarProps) {
  return (
    <header className="flex shrink-0 flex-wrap items-center justify-between gap-2 min-[900px]:flex-nowrap min-[900px]:gap-3">
      {/* Left Floating Capsule: History Arrows + Breadcrumb + Live Global Search Bar */}
      <div className="flex h-11 min-w-0 max-w-full items-center gap-1 rounded-2xl border border-bento-border bg-bento-panel px-2">
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              disabled={!canGoBack}
              onClick={onGoBack}
              aria-label="Geri"
              className="min-h-[38px] min-w-[38px] rounded-xl text-muted-foreground hover:text-foreground min-[900px]:min-h-0 min-[900px]:min-w-0 min-[900px]:h-8 min-[900px]:w-8"
            >
              <ChevronLeft className="h-4 w-4" strokeWidth={1.5} />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="bottom">{backTooltip}</TooltipContent>
        </Tooltip>

        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              disabled={!canGoForward}
              onClick={onGoForward}
              aria-label="İleri"
              className="min-h-[38px] min-w-[38px] rounded-xl text-muted-foreground hover:text-foreground min-[900px]:min-h-0 min-[900px]:min-w-0 min-[900px]:h-8 min-[900px]:w-8"
            >
              <ChevronRight className="h-4 w-4" strokeWidth={1.5} />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="bottom">{forwardTooltip}</TooltipContent>
        </Tooltip>

        <div className="flex min-w-0 items-center gap-1.5 px-1.5">
          <span className="shrink-0 text-[13px] font-medium text-muted-foreground">
            {SECTION_TITLES[activeSection]}
          </span>
          {detailTitle && (
            <>
              <span className="shrink-0 text-xs text-subtle-foreground">/</span>
              <span className="min-w-0 max-w-[140px] truncate text-[13px] font-semibold text-foreground sm:max-w-[220px]">
                {detailTitle}
              </span>
            </>
          )}
        </div>

        <GlobalSearchBar isWorkspaceReady={isWorkspaceReady} />
      </div>

      {/* Right Floating Capsule: Contextual View Status/Actions + Yenile + Sync Notice */}
      <div className="ml-auto flex h-11 shrink-0 items-center gap-1.5 rounded-2xl border border-bento-border bg-bento-panel px-2.5">
        {lastSyncNotice && (
          <span
            aria-live="polite"
            className={cn(
              "hidden items-center gap-1.5 px-1.5 font-mono text-[11px] xl:inline-flex",
              lastSyncNotice.kind === "error"
                ? "text-destructive"
                : lastSyncNotice.kind === "updated"
                  ? "text-primary"
                  : "text-subtle-foreground",
            )}
          >
            <span
              aria-hidden="true"
              className={cn(
                "h-1.5 w-1.5 rounded-full",
                lastSyncNotice.kind === "error"
                  ? "bg-destructive"
                  : lastSyncNotice.kind === "updated"
                    ? "bg-primary"
                    : "bg-subtle-foreground",
              )}
            />
            <span>{lastSyncNotice.message}</span>
          </span>
        )}

        {/* View-injected status/actions before Yenile */}
        <div
          ref={beforeRefreshSlotRef}
          className="empty:hidden flex items-center gap-1.5"
        />

        {onRefreshWorkspace && (
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                disabled={!isWorkspaceReady || isSyncing}
                onClick={onRefreshWorkspace}
                aria-label="Yenile"
                className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-xl px-2.5 text-[12px] font-medium text-muted-foreground transition-colors duration-150 hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50"
              >
                <RefreshCw
                  className={cn("h-3.5 w-3.5", isSyncing && "animate-spin")}
                  strokeWidth={1.5}
                />
                <span className="hidden sm:inline">Yenile</span>
              </button>
            </TooltipTrigger>
            <TooltipContent side="bottom">
              Çalışma alanını diskten yenile
            </TooltipContent>
          </Tooltip>
        )}

        {/* View-injected actions after Yenile (e.g. Delete note icon) */}
        <div
          ref={afterRefreshSlotRef}
          className="empty:hidden flex items-center gap-1"
        />

        {/* Mobile/Tablet (<900px) Drawer, Theme & Settings Controls */}
        <div className="flex items-center gap-0.5 min-[900px]:hidden">
          {showMobileDrawerToggle && onToggleMobileDrawer && (
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={onToggleMobileDrawer}
              aria-label={
                mobileDrawerOpen ? "Sağ paneli kapat" : "Sağ paneli aç"
              }
              aria-pressed={mobileDrawerOpen}
              className="h-9 w-9 rounded-xl text-muted-foreground hover:text-foreground"
            >
              {mobileDrawerOpen ? (
                <PanelRightClose className="h-4 w-4" strokeWidth={1.5} />
              ) : (
                <PanelRightOpen className="h-4 w-4" strokeWidth={1.5} />
              )}
            </Button>
          )}

          <ThemePickerPopover
            theme={theme}
            onSelectTheme={onSelectTheme}
            side="bottom"
            align="end"
          />

          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={onOpenSettings}
            aria-label="Ayarlar"
            className="h-9 w-9 rounded-xl text-muted-foreground hover:text-foreground"
          >
            <Settings className="h-4 w-4" strokeWidth={1.5} />
          </Button>
        </div>
      </div>
    </header>
  );
}
