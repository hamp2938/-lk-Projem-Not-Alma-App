import { useCallback, useRef, useState } from "react";
import { saveLocalSettings, type WorkspaceSection } from "@/core/storage";
import {
  areLocationsEqual,
  createDefaultLocation,
  type NavigationLocation,
} from "./types";

const MAX_HISTORY_ENTRIES = 100;

interface HistoryState {
  entries: NavigationLocation[];
  index: number;
}

export function useNavigationHistory(initialSection: WorkspaceSection) {
  const [history, setHistory] = useState<HistoryState>(() => ({
    entries: [createDefaultLocation(initialSection)],
    index: 0,
  }));

  const lastBySectionRef = useRef<
    Partial<Record<WorkspaceSection, NavigationLocation>>
  >({
    [initialSection]: createDefaultLocation(initialSection),
  });

  const currentLocation =
    history.entries[history.index] ?? createDefaultLocation(initialSection);
  const currentSection = currentLocation.section;
  const previousLocation =
    history.index > 0 ? (history.entries[history.index - 1] ?? null) : null;
  const nextLocation =
    history.index < history.entries.length - 1
      ? (history.entries[history.index + 1] ?? null)
      : null;

  const canGoBack = history.index > 0;
  const canGoForward = history.index < history.entries.length - 1;

  const navigateTo = useCallback((location: NavigationLocation) => {
    setHistory((prev) => {
      const active = prev.entries[prev.index];
      if (active && areLocationsEqual(active, location)) {
        return prev;
      }

      const sliced = [...prev.entries.slice(0, prev.index + 1), location];
      const nextEntries =
        sliced.length > MAX_HISTORY_ENTRIES
          ? sliced.slice(sliced.length - MAX_HISTORY_ENTRIES)
          : sliced;

      lastBySectionRef.current[location.section] = location;
      saveLocalSettings({ lastSection: location.section });

      return {
        entries: nextEntries,
        index: nextEntries.length - 1,
      };
    });
  }, []);

  const replaceLocation = useCallback((location: NavigationLocation) => {
    setHistory((prev) => {
      const active = prev.entries[prev.index];
      if (active && areLocationsEqual(active, location)) {
        return prev;
      }

      const nextEntries = [...prev.entries];
      nextEntries[prev.index] = location;
      lastBySectionRef.current[location.section] = location;
      saveLocalSettings({ lastSection: location.section });

      return {
        entries: nextEntries,
        index: prev.index,
      };
    });
  }, []);

  const navigateToSection = useCallback(
    (section: WorkspaceSection) => {
      const target =
        lastBySectionRef.current[section] ?? createDefaultLocation(section);
      navigateTo(target);
    },
    [navigateTo],
  );

  const goBack = useCallback(() => {
    setHistory((prev) => {
      if (prev.index <= 0) {
        return prev;
      }
      const nextIndex = prev.index - 1;
      const target = prev.entries[nextIndex];
      if (target) {
        lastBySectionRef.current[target.section] = target;
        saveLocalSettings({ lastSection: target.section });
      }
      return {
        ...prev,
        index: nextIndex,
      };
    });
  }, []);

  const goForward = useCallback(() => {
    setHistory((prev) => {
      if (prev.index >= prev.entries.length - 1) {
        return prev;
      }
      const nextIndex = prev.index + 1;
      const target = prev.entries[nextIndex];
      if (target) {
        lastBySectionRef.current[target.section] = target;
        saveLocalSettings({ lastSection: target.section });
      }
      return {
        ...prev,
        index: nextIndex,
      };
    });
  }, []);

  return {
    currentLocation,
    currentSection,
    previousLocation,
    nextLocation,
    navigateTo,
    replaceLocation,
    navigateToSection,
    goBack,
    goForward,
    canGoBack,
    canGoForward,
  };
}
