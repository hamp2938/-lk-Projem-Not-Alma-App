import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  type ReactNode,
} from "react";
import {
  useWorkspace,
  type CrossLinkRef,
  type WorkspaceMetadataFile,
  type WorkspaceSection,
} from "@/core/storage";
import { formatTurkishShortDate } from "@/features/agenda/dateUtils";
import { isValidDateKey, type NavigationLocation } from "./types";
import { useNavigationHistory } from "./useNavigationHistory";

const SECTION_LABELS: Record<WorkspaceSection, string> = {
  notes: "Notlar",
  agenda: "Ajanda",
  mindmap: "Zihin Haritası",
};

export interface NavigationDescription {
  sectionTitle: string;
  detailTitle: string | null;
  summary: string;
}

export function describeNavigationLocation(
  location: NavigationLocation,
  metadata: WorkspaceMetadataFile | null,
): NavigationDescription {
  const sectionTitle = SECTION_LABELS[location.section];

  if (location.section === "notes") {
    if (location.noteId) {
      const noteTitle = metadata?.index[location.noteId]?.title;
      const detail = noteTitle || "Not";
      return {
        sectionTitle,
        detailTitle: detail,
        summary: `${sectionTitle} · ${detail}`,
      };
    }
    if (location.folderId) {
      const folderTitle = metadata?.folders[location.folderId]?.title;
      const detail = folderTitle || "Klasör";
      return {
        sectionTitle,
        detailTitle: detail,
        summary: `${sectionTitle} · ${detail}`,
      };
    }
    return {
      sectionTitle,
      detailTitle: null,
      summary: sectionTitle,
    };
  }

  if (location.section === "agenda") {
    const formattedDate = isValidDateKey(location.date)
      ? formatTurkishShortDate(location.date)
      : location.date;
    return {
      sectionTitle,
      detailTitle: formattedDate,
      summary: `${sectionTitle} · ${formattedDate}`,
    };
  }

  if (location.mindMapId) {
    const mapTitle = metadata?.index[location.mindMapId]?.title;
    const detail = mapTitle || "Harita";
    return {
      sectionTitle,
      detailTitle: detail,
      summary: `${sectionTitle} · ${detail}`,
    };
  }

  return {
    sectionTitle,
    detailTitle: null,
    summary: sectionTitle,
  };
}

interface NavigationContextValue {
  currentLocation: NavigationLocation;
  currentSection: WorkspaceSection;
  previousLocation: NavigationLocation | null;
  nextLocation: NavigationLocation | null;
  canGoBack: boolean;
  canGoForward: boolean;
  navigateTo: (location: NavigationLocation) => void;
  replaceLocation: (location: NavigationLocation) => void;
  navigateToSection: (section: WorkspaceSection) => void;
  navigateToCrossLink: (ref: CrossLinkRef) => boolean;
  goBack: () => void;
  goForward: () => void;
}

const NavigationContext = createContext<NavigationContextValue | null>(null);

export function NavigationProvider({
  initialSection,
  children,
}: {
  initialSection: WorkspaceSection;
  children: ReactNode;
}) {
  const { metadata } = useWorkspace();
  const history = useNavigationHistory(initialSection);

  const navigateToCrossLink = useCallback(
    (ref: CrossLinkRef): boolean => {
      if (ref.targetType === "note") {
        const entry = metadata?.index[ref.targetId];
        if (!entry || entry.type !== "note") {
          return false;
        }
        history.navigateTo({
          section: "notes",
          noteId: ref.targetId,
          folderId: null,
        });
        return true;
      }

      if (ref.targetType === "folder") {
        const folder = metadata?.folders[ref.targetId];
        if (!folder) {
          return false;
        }
        history.navigateTo({
          section: "notes",
          noteId: null,
          folderId: ref.targetId,
        });
        return true;
      }

      if (ref.targetType === "mindmap") {
        const entry = metadata?.index[ref.targetId];
        if (!entry || entry.type !== "mindmap") {
          return false;
        }
        history.navigateTo({
          section: "mindmap",
          mindMapId: ref.targetId,
        });
        return true;
      }

      if (ref.targetType === "agenda") {
        if (!isValidDateKey(ref.targetId)) {
          return false;
        }
        history.navigateTo({
          section: "agenda",
          date: ref.targetId,
          viewMode: "day",
          itemId: null,
        });
        return true;
      }

      return false;
    },
    [history.navigateTo, metadata],
  );

  // Global Alt+Left / Alt+Right history shortcuts (capture phase)
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (!event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) {
        return;
      }
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        history.goBack();
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        history.goForward();
      }
    };

    window.addEventListener("keydown", handleKeyDown, { capture: true });
    return () => {
      window.removeEventListener("keydown", handleKeyDown, { capture: true });
    };
  }, [history.goBack, history.goForward]);

  const value = useMemo<NavigationContextValue>(
    () => ({
      currentLocation: history.currentLocation,
      currentSection: history.currentSection,
      previousLocation: history.previousLocation,
      nextLocation: history.nextLocation,
      canGoBack: history.canGoBack,
      canGoForward: history.canGoForward,
      navigateTo: history.navigateTo,
      replaceLocation: history.replaceLocation,
      navigateToSection: history.navigateToSection,
      navigateToCrossLink,
      goBack: history.goBack,
      goForward: history.goForward,
    }),
    [
      history.currentLocation,
      history.currentSection,
      history.previousLocation,
      history.nextLocation,
      history.canGoBack,
      history.canGoForward,
      history.navigateTo,
      history.replaceLocation,
      history.navigateToSection,
      navigateToCrossLink,
      history.goBack,
      history.goForward,
    ],
  );

  return (
    <NavigationContext.Provider value={value}>
      {children}
    </NavigationContext.Provider>
  );
}

export function useNavigation(): NavigationContextValue {
  const ctx = useContext(NavigationContext);
  if (!ctx) {
    throw new Error(
      "useNavigation yalnızca NavigationProvider içinde kullanılabilir.",
    );
  }
  return ctx;
}
