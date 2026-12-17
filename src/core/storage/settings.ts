import type {
  AmbientHalosMode,
  CardTranslucencyMode,
  LocalAppSettings,
  NoteBodyFont,
  ThemeMode,
  WorkspaceSection,
} from "./types";

export const THEME_STORAGE_KEY = "workspace-theme";
export const SETTINGS_STORAGE_KEY = "workspace-settings";

export const DEFAULT_DRAWER_WIDTH = 240;
export const MIN_DRAWER_WIDTH = 220;
export const MAX_DRAWER_WIDTH = 420;

export function clampDrawerWidth(width: number): number {
  if (!Number.isFinite(width)) {
    return DEFAULT_DRAWER_WIDTH;
  }
  return Math.round(
    Math.min(MAX_DRAWER_WIDTH, Math.max(MIN_DRAWER_WIDTH, width)),
  );
}

export const DEFAULT_THEME: ThemeMode = "editorial-night";

export const VALID_THEME_MODES: readonly ThemeMode[] = [
  "editorial-night",
  "bloody-moon",
  "deep-forest",
  "lillypad-garden",
  "parchment",
  "dusty-navy",
  "aurora-borealis",
  "amethyst-marble",
  "kachi-poppy",
] as const;

const DEFAULT_SETTINGS: LocalAppSettings = {
  theme: DEFAULT_THEME,
  sidebarCollapsed: false,
  lastSection: "notes",
  workspacePath: null,
  noteBodyFont: "modern",
  drawerWidth: DEFAULT_DRAWER_WIDTH,
  ambientHalos: "animated",
  cardTranslucency: "vivid",
};

function isValidSection(value: unknown): value is WorkspaceSection {
  return value === "notes" || value === "agenda" || value === "mindmap";
}

export function isValidTheme(value: unknown): value is ThemeMode {
  return (
    typeof value === "string" &&
    (VALID_THEME_MODES as readonly string[]).includes(value)
  );
}

export function normalizeThemeMode(value: unknown): ThemeMode {
  if (value === "dark") {
    return "editorial-night";
  }
  if (value === "light") {
    return "parchment";
  }
  if (isValidTheme(value)) {
    return value;
  }
  return DEFAULT_THEME;
}

function isValidNoteBodyFont(value: unknown): value is NoteBodyFont {
  return value === "modern" || value === "editorial";
}

function isValidAmbientHalosMode(value: unknown): value is AmbientHalosMode {
  return value === "animated" || value === "static" || value === "off";
}

function isValidCardTranslucencyMode(
  value: unknown,
): value is CardTranslucencyMode {
  return value === "vivid" || value === "balanced" || value === "matte";
}

export function getStoredTheme(): ThemeMode {
  try {
    const raw = window.localStorage.getItem(THEME_STORAGE_KEY);
    const normalized = normalizeThemeMode(raw);
    if (raw === "dark" || raw === "light") {
      window.localStorage.setItem(THEME_STORAGE_KEY, normalized);
    }
    return normalized;
  } catch {
    return DEFAULT_THEME;
  }
}

export function persistTheme(theme: ThemeMode): void {
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Ignore storage failures (e.g. restricted storage)
  }
}

export function loadLocalSettings(): LocalAppSettings {
  try {
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) {
      return {
        ...DEFAULT_SETTINGS,
        theme: getStoredTheme(),
      };
    }

    const parsed = JSON.parse(raw) as Partial<LocalAppSettings>;
    return {
      theme:
        parsed.theme !== undefined
          ? normalizeThemeMode(parsed.theme)
          : getStoredTheme(),
      sidebarCollapsed:
        typeof parsed.sidebarCollapsed === "boolean"
          ? parsed.sidebarCollapsed
          : DEFAULT_SETTINGS.sidebarCollapsed,
      lastSection: isValidSection(parsed.lastSection)
        ? parsed.lastSection
        : DEFAULT_SETTINGS.lastSection,
      workspacePath:
        typeof parsed.workspacePath === "string" &&
        parsed.workspacePath.trim().length > 0
          ? parsed.workspacePath
          : null,
      noteBodyFont: isValidNoteBodyFont(parsed.noteBodyFont)
        ? parsed.noteBodyFont
        : DEFAULT_SETTINGS.noteBodyFont,
      drawerWidth:
        typeof parsed.drawerWidth === "number"
          ? clampDrawerWidth(parsed.drawerWidth)
          : DEFAULT_DRAWER_WIDTH,
      ambientHalos: isValidAmbientHalosMode(parsed.ambientHalos)
        ? parsed.ambientHalos
        : DEFAULT_SETTINGS.ambientHalos,
      cardTranslucency: isValidCardTranslucencyMode(parsed.cardTranslucency)
        ? parsed.cardTranslucency
        : DEFAULT_SETTINGS.cardTranslucency,
    };
  } catch {
    return {
      ...DEFAULT_SETTINGS,
      theme: getStoredTheme(),
    };
  }
}

export function getStoredWorkspacePath(): string | null {
  return loadLocalSettings().workspacePath;
}

export function getStoredNoteBodyFont(): NoteBodyFont {
  return loadLocalSettings().noteBodyFont;
}

export function persistNoteBodyFont(noteBodyFont: NoteBodyFont): void {
  saveLocalSettings({ noteBodyFont });
}

export function getStoredDrawerWidth(): number {
  return loadLocalSettings().drawerWidth;
}

export function persistDrawerWidth(drawerWidth: number): void {
  saveLocalSettings({ drawerWidth: clampDrawerWidth(drawerWidth) });
}

export function getStoredAmbientHalos(): AmbientHalosMode {
  return loadLocalSettings().ambientHalos;
}

export function persistAmbientHalos(ambientHalos: AmbientHalosMode): void {
  saveLocalSettings({ ambientHalos });
}

export function getStoredCardTranslucency(): CardTranslucencyMode {
  return loadLocalSettings().cardTranslucency;
}

export function persistCardTranslucency(
  cardTranslucency: CardTranslucencyMode,
): void {
  saveLocalSettings({ cardTranslucency });
}

export function saveLocalSettings(
  patch: Partial<LocalAppSettings>,
): LocalAppSettings {
  const next: LocalAppSettings = {
    ...loadLocalSettings(),
    ...patch,
  };

  if (patch.theme) {
    persistTheme(patch.theme);
  }

  try {
    window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage failures
  }

  return next;
}
