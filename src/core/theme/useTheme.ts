import { useCallback, useEffect, useState } from "react";
import {
  THEME_STORAGE_KEY,
  getStoredTheme,
  normalizeThemeMode,
  saveLocalSettings,
  type ThemeMode,
} from "@/core/storage";

export interface ThemePackDefinition {
  id: ThemeMode;
  name: string;
  polarity: "dark" | "light";
  /** 4 preview swatches: [base, primary, secondary, halo] */
  swatches: readonly [string, string, string, string];
}

export const THEME_PACKS: readonly ThemePackDefinition[] = [
  {
    id: "editorial-night",
    name: "Editoryal Gece",
    polarity: "dark",
    swatches: ["#16181D", "#7E82D4", "#D8885E", "#5C6ED6"],
  },
  {
    id: "bloody-moon",
    name: "Kızıl Ay",
    polarity: "dark",
    swatches: ["#151116", "#CE8054", "#B35340", "#233342"],
  },
  {
    id: "deep-forest",
    name: "Derin Orman",
    polarity: "dark",
    swatches: ["#0F1910", "#8DA750", "#537B2F", "#E4EB9C"],
  },
  {
    id: "lillypad-garden",
    name: "Nilüfer Bahçesi",
    polarity: "dark",
    swatches: ["#0B1B20", "#1CB6BB", "#E9409B", "#8B920A"],
  },
  {
    id: "parchment",
    name: "Parşömen & Ardıç",
    polarity: "light",
    swatches: ["#F1ECDB", "#7E2625", "#868859", "#3C1B0F"],
  },
  {
    id: "dusty-navy",
    name: "Gece & Gül Kurusu",
    polarity: "dark",
    swatches: ["#131A26", "#DB8084", "#E4A93C", "#8FA1B1"],
  },
  {
    id: "aurora-borealis",
    name: "Kuzey Işıkları",
    polarity: "dark",
    swatches: ["#0F172A", "#79D695", "#317F82", "#9F72BD"],
  },
  {
    id: "amethyst-marble",
    name: "Ametist Mermer",
    polarity: "dark",
    swatches: ["#161229", "#9475BF", "#657EBE", "#F2E1AE"],
  },
  {
    id: "kachi-poppy",
    name: "Kachi Çivit & Gelincik",
    polarity: "dark",
    swatches: ["#1A1622", "#CF4A4D", "#FFA67A", "#817965"],
  },
] as const;

export function getThemePack(theme: ThemeMode): ThemePackDefinition {
  return THEME_PACKS.find((pack) => pack.id === theme) ?? THEME_PACKS[0];
}

export function isLightTheme(theme: ThemeMode): boolean {
  return theme === "parchment";
}

function applyThemeToDocument(theme: ThemeMode): void {
  const root = document.documentElement;
  const isDark = !isLightTheme(theme);

  root.dataset.theme = theme;
  root.classList.toggle("dark", isDark);

  const meta = document.querySelector('meta[name="color-scheme"]');
  if (meta) {
    meta.setAttribute("content", isDark ? "dark" : "light");
  }
}

export function useTheme() {
  const [theme, setThemeState] = useState<ThemeMode>(() => getStoredTheme());

  useEffect(() => {
    applyThemeToDocument(theme);
  }, [theme]);

  useEffect(() => {
    const handleStorage = (event: StorageEvent) => {
      if (event.key === THEME_STORAGE_KEY) {
        setThemeState(normalizeThemeMode(event.newValue));
      }
    };

    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, []);

  const setTheme = useCallback((nextTheme: ThemeMode) => {
    const normalized = normalizeThemeMode(nextTheme);
    setThemeState(normalized);
    saveLocalSettings({ theme: normalized });
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeState((prev) => {
      const next: ThemeMode = isLightTheme(prev)
        ? "editorial-night"
        : "parchment";
      saveLocalSettings({ theme: next });
      return next;
    });
  }, []);

  return {
    theme,
    setTheme,
    toggleTheme,
  };
}
