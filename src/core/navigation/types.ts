import type { AgendaViewMode, WorkspaceSection } from "@/core/storage";
import { getTodayDateKey } from "@/features/agenda/dateUtils";

export type NavigationLocation =
  | {
      section: "notes";
      noteId: string | null;
      folderId: string | null;
    }
  | {
      section: "agenda";
      date: string;
      viewMode: AgendaViewMode;
      itemId: string | null;
    }
  | {
      section: "mindmap";
      mindMapId: string | null;
    };

const DATE_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export function isValidDateKey(value: string): boolean {
  if (!DATE_KEY_PATTERN.test(value)) {
    return false;
  }
  const [yearStr, monthStr, dayStr] = value.split("-");
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);

  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }

  const check = new Date(year, month - 1, day, 12, 0, 0, 0);
  return (
    check.getFullYear() === year &&
    check.getMonth() + 1 === month &&
    check.getDate() === day
  );
}

export function createDefaultLocation(
  section: WorkspaceSection,
): NavigationLocation {
  if (section === "notes") {
    return {
      section: "notes",
      noteId: null,
      folderId: null,
    };
  }
  if (section === "agenda") {
    return {
      section: "agenda",
      date: getTodayDateKey(),
      viewMode: "day",
      itemId: null,
    };
  }
  return {
    section: "mindmap",
    mindMapId: null,
  };
}

export function areLocationsEqual(
  a: NavigationLocation,
  b: NavigationLocation,
): boolean {
  if (a.section !== b.section) {
    return false;
  }
  if (a.section === "notes" && b.section === "notes") {
    return a.noteId === b.noteId && a.folderId === b.folderId;
  }
  if (a.section === "agenda" && b.section === "agenda") {
    return (
      a.date === b.date && a.viewMode === b.viewMode && a.itemId === b.itemId
    );
  }
  if (a.section === "mindmap" && b.section === "mindmap") {
    return a.mindMapId === b.mindMapId;
  }
  return false;
}
