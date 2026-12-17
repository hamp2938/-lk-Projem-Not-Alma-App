import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { TooltipProvider } from "@/components/ui/tooltip";
import {
  describeNavigationLocation,
  NavigationProvider,
  useNavigation,
} from "@/core/navigation";
import {
  getStoredAmbientHalos,
  getStoredCardTranslucency,
  loadLocalSettings,
  persistAmbientHalos,
  persistCardTranslucency,
  useWorkspace,
  type AmbientHalosMode,
  type CardTranslucencyMode,
} from "@/core/storage";
import { useTheme } from "@/core/theme/useTheme";
import { AgendaView } from "@/features/agenda";
import { MindMapView } from "@/features/mindmap";
import { NotesView } from "@/features/notes";
import { cn } from "@/lib/utils";
import { MobileNav } from "./MobileNav";
import { SettingsDialog } from "./SettingsDialog";
import { Sidebar } from "./Sidebar";
import { TopBar } from "./TopBar";
import { WorkspaceOnboarding } from "./WorkspaceOnboarding";

interface BentoSlotsContextValue {
  topBarBeforeRefreshEl: HTMLDivElement | null;
  topBarAfterRefreshEl: HTMLDivElement | null;
  rightTopCardEl: HTMLDivElement | null;
  rightBottomExtraEl: HTMLDivElement | null;
  mobileDrawerOpen: boolean;
  openMobileDrawer: () => void;
  closeMobileDrawer: () => void;
}

const BentoSlotsContext = createContext<BentoSlotsContextValue>({
  topBarBeforeRefreshEl: null,
  topBarAfterRefreshEl: null,
  rightTopCardEl: null,
  rightBottomExtraEl: null,
  mobileDrawerOpen: false,
  openMobileDrawer: () => {},
  closeMobileDrawer: () => {},
});

export function useBentoMobileDrawer() {
  const { mobileDrawerOpen, openMobileDrawer, closeMobileDrawer } =
    useContext(BentoSlotsContext);
  return { mobileDrawerOpen, openMobileDrawer, closeMobileDrawer };
}

export function BentoTopBarBeforeRefresh({
  children,
}: {
  children: ReactNode;
}) {
  const { topBarBeforeRefreshEl } = useContext(BentoSlotsContext);
  if (!topBarBeforeRefreshEl) return null;
  return createPortal(children, topBarBeforeRefreshEl);
}

export function BentoTopBarAfterRefresh({
  children,
}: {
  children: ReactNode;
}) {
  const { topBarAfterRefreshEl } = useContext(BentoSlotsContext);
  if (!topBarAfterRefreshEl) return null;
  return createPortal(children, topBarAfterRefreshEl);
}

export function BentoRightTopCard({ children }: { children: ReactNode }) {
  const { rightTopCardEl } = useContext(BentoSlotsContext);
  if (!rightTopCardEl) return null;
  return createPortal(children, rightTopCardEl);
}

export function BentoRightBottomExtra({ children }: { children: ReactNode }) {
  const { rightBottomExtraEl } = useContext(BentoSlotsContext);
  if (!rightBottomExtraEl) return null;
  return createPortal(children, rightBottomExtraEl);
}

function AppShellContent() {
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [ambientHalos, setAmbientHalos] = useState<AmbientHalosMode>(() =>
    getStoredAmbientHalos(),
  );
  const [cardTranslucency, setCardTranslucency] =
    useState<CardTranslucencyMode>(() => getStoredCardTranslucency());
  const [isDocumentHidden, setIsDocumentHidden] = useState(
    () => typeof document !== "undefined" && document.hidden,
  );

  const [topBarBeforeRefreshEl, setTopBarBeforeRefreshEl] =
    useState<HTMLDivElement | null>(null);
  const [topBarAfterRefreshEl, setTopBarAfterRefreshEl] =
    useState<HTMLDivElement | null>(null);
  const [rightTopCardEl, setRightTopCardEl] = useState<HTMLDivElement | null>(
    null,
  );
  const [rightBottomExtraEl, setRightBottomExtraEl] =
    useState<HTMLDivElement | null>(null);

  const {
    status,
    metadata,
    isSyncing,
    lastSyncNotice,
    refreshWorkspace,
  } = useWorkspace();
  const { theme, setTheme } = useTheme();
  const {
    currentLocation,
    currentSection,
    previousLocation,
    nextLocation,
    navigateToSection,
    goBack,
    goForward,
    canGoBack,
    canGoForward,
  } = useNavigation();

  const currentDesc = describeNavigationLocation(currentLocation, metadata);
  const backTooltip = previousLocation
    ? `Geri: ${describeNavigationLocation(previousLocation, metadata).summary} (Alt+←)`
    : "Geri (Alt+←)";
  const forwardTooltip = nextLocation
    ? `İleri: ${describeNavigationLocation(nextLocation, metadata).summary} (Alt+→)`
    : "İleri (Alt+→)";

  // Close mobile right drawer on section switch
  useEffect(() => {
    setMobileDrawerOpen(false);
  }, [currentSection]);

  // Pause ambient halo GPU animation automatically when tab/window is hidden
  useEffect(() => {
    const handleVisibilityChange = () => {
      setIsDocumentHidden(document.hidden);
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, []);

  // Sync card translucency mode to document root for CSS Bento tokens
  useEffect(() => {
    document.documentElement.dataset.cardTranslucency = cardTranslucency;
  }, [cardTranslucency]);

  const handleSelectAmbientHalos = useCallback((mode: AmbientHalosMode) => {
    setAmbientHalos(mode);
    persistAmbientHalos(mode);
  }, []);

  const handleSelectCardTranslucency = useCallback(
    (mode: CardTranslucencyMode) => {
      setCardTranslucency(mode);
      persistCardTranslucency(mode);
    },
    [],
  );

  const openMobileDrawer = useCallback(() => setMobileDrawerOpen(true), []);
  const closeMobileDrawer = useCallback(() => setMobileDrawerOpen(false), []);

  const slotsValue = useMemo<BentoSlotsContextValue>(
    () => ({
      topBarBeforeRefreshEl,
      topBarAfterRefreshEl,
      rightTopCardEl,
      rightBottomExtraEl,
      mobileDrawerOpen,
      openMobileDrawer,
      closeMobileDrawer,
    }),
    [
      topBarBeforeRefreshEl,
      topBarAfterRefreshEl,
      rightTopCardEl,
      rightBottomExtraEl,
      mobileDrawerOpen,
      openMobileDrawer,
      closeMobileDrawer,
    ],
  );

  return (
    <TooltipProvider delayDuration={300}>
      <BentoSlotsContext.Provider value={slotsValue}>
        <div className="relative h-screen w-screen overflow-hidden text-foreground">
          {/* Zero-Blur Pre-Feathered Ambient Background Halos */}
          {ambientHalos !== "off" && (
            <div
              aria-hidden="true"
              data-halo-mode={ambientHalos}
              data-halo-paused={isDocumentHidden ? "true" : "false"}
              className="ambient-halo-layer pointer-events-none fixed inset-0 z-0 overflow-hidden"
            >
              <div className="ambient-halo-orb ambient-halo-orb-1" />
              <div className="ambient-halo-orb ambient-halo-orb-2" />
              <div className="ambient-halo-orb ambient-halo-orb-3" />
              <div className="ambient-halo-orb ambient-halo-orb-4" />
            </div>
          )}

          <div className="relative z-10 flex h-full w-full flex-col gap-2.5 overflow-hidden p-2.5 min-[900px]:gap-3 min-[900px]:p-3">
            {/* Split Top Floating Capsules */}
          <TopBar
            activeSection={currentSection}
            detailTitle={currentDesc.detailTitle}
            canGoBack={canGoBack}
            canGoForward={canGoForward}
            backTooltip={backTooltip}
            forwardTooltip={forwardTooltip}
            showMobileDrawerToggle={status === "ready"}
            mobileDrawerOpen={mobileDrawerOpen}
            onToggleMobileDrawer={() => setMobileDrawerOpen((prev) => !prev)}
            theme={theme}
            isWorkspaceReady={status === "ready"}
            isSyncing={isSyncing}
            lastSyncNotice={lastSyncNotice}
            onGoBack={goBack}
            onGoForward={goForward}
            onRefreshWorkspace={() => void refreshWorkspace({ manual: true })}
            onSelectTheme={setTheme}
            onOpenSettings={() => setSettingsOpen(true)}
            beforeRefreshSlotRef={setTopBarBeforeRefreshEl}
            afterRefreshSlotRef={setTopBarAfterRefreshEl}
          />

          {/* 3-Zone Editorial Bento Body */}
          <div className="relative flex min-h-0 flex-1 gap-3 overflow-hidden">
            {/* Zone 1 + 2: View Left Vertical Floating Strip + Center Workspace Bento Card */}
            <main className="flex min-h-0 min-w-0 flex-1 overflow-hidden">
              {status !== "ready" ? (
                <div className="flex min-h-0 flex-1 overflow-auto rounded-2xl border border-bento-border bg-bento-canvas">
                  <WorkspaceOnboarding />
                </div>
              ) : (
                <>
                  {currentSection === "notes" && <NotesView />}
                  {currentSection === "agenda" && <AgendaView />}
                  {currentSection === "mindmap" && <MindMapView />}
                </>
              )}
            </main>

            {/* Mobile Scrim for Right Contextual Drawer (zero backdrop-blur) */}
            {mobileDrawerOpen && (
              <div
                role="presentation"
                onClick={closeMobileDrawer}
                className="fixed inset-0 z-40 bg-black/50 min-[900px]:hidden"
              />
            )}

            {/* Zone 3: Right Bento Column (Top-Right Contextual Card + Bottom-Right Dock) */}
            <div
              className={cn(
                "flex-col gap-3 overflow-hidden",
                mobileDrawerOpen
                  ? "fixed inset-y-2.5 right-2.5 z-50 flex w-[min(316px,calc(100vw-20px))] min-[900px]:static min-[900px]:z-auto min-[900px]:w-[284px] xl:w-[296px] min-[900px]:shrink-0"
                  : "hidden min-[900px]:flex min-[900px]:w-[284px] xl:w-[296px] min-[900px]:shrink-0",
              )}
            >
              {/* Top-Right Contextual Bento Card */}
              <div
                ref={setRightTopCardEl}
                className={cn(
                  "flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-bento-border bg-bento-panel",
                  status !== "ready" && "hidden",
                )}
              />

              {/* Bottom-Right Consistent Dock Card */}
              <Sidebar
                activeSection={currentSection}
                theme={theme}
                onSelectSection={(sec) => {
                  navigateToSection(sec);
                  setMobileDrawerOpen(false);
                }}
                onSelectTheme={setTheme}
                onOpenSettings={() => {
                  setSettingsOpen(true);
                  setMobileDrawerOpen(false);
                }}
                extraSlotRef={setRightBottomExtraEl}
              />
            </div>
          </div>

          <MobileNav
            activeSection={currentSection}
            onSelectSection={navigateToSection}
          />

          <SettingsDialog
            open={settingsOpen}
            onOpenChange={setSettingsOpen}
            theme={theme}
            onSelectTheme={setTheme}
            ambientHalos={ambientHalos}
            onSelectAmbientHalos={handleSelectAmbientHalos}
            cardTranslucency={cardTranslucency}
            onSelectCardTranslucency={handleSelectCardTranslucency}
          />
          </div>
        </div>
      </BentoSlotsContext.Provider>
    </TooltipProvider>
  );
}

export function AppShell() {
  const [initialSection] = useState(() => loadLocalSettings().lastSection);

  return (
    <NavigationProvider initialSection={initialSection}>
      <AppShellContent />
    </NavigationProvider>
  );
}
