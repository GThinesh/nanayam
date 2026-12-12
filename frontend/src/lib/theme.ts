export const THEME_IDS = [
  "clarity",
  "clarity-dark",
  "clarity-classic",
  "banknote",
  "ink",
  "sage",
  "graphite",
] as const;

export type ThemeId = (typeof THEME_IDS)[number];

export const DEFAULT_THEME: ThemeId = "clarity-dark";
export const THEME_STORAGE_KEY = "nanayam-theme";

export interface ThemeOption {
  id: ThemeId;
  label: string;
  paper: string;
  blue: string;
}

export const THEMES: readonly ThemeOption[] = [
  { id: "clarity", label: "Clarity", paper: "#f9fbfc", blue: "#0079ad" },
  { id: "clarity-dark", label: "Clarity Dark", paper: "#17252a", blue: "#4db8e6" },
  { id: "clarity-classic", label: "Clarity Navy", paper: "#1b2b32", blue: "#4db8e6" },
  { id: "banknote", label: "Banknote", paper: "#f2ede1", blue: "#1d5a6b" },
  { id: "ink", label: "Ink", paper: "#0f1614", blue: "#6fb6c4" },
  { id: "sage", label: "Sage", paper: "#e9ede3", blue: "#3f6152" },
  { id: "graphite", label: "Graphite", paper: "#ecefef", blue: "#365d6e" },
];

export function isThemeId(value: string | null | undefined): value is ThemeId {
  return value !== null && value !== undefined && (THEME_IDS as readonly string[]).includes(value);
}

function readStoredTheme(): ThemeId | null {
  try {
    const stored = localStorage.getItem(THEME_STORAGE_KEY);
    return isThemeId(stored) ? stored : null;
  } catch {
    return null;
  }
}

function readRequestedTheme(): ThemeId | null {
  try {
    const requested = new URLSearchParams(window.location.search).get("theme");
    return isThemeId(requested) ? requested : null;
  } catch {
    return null;
  }
}

/** A ?theme= query wins over the saved choice, which wins over Ink. */
export function resolveInitialTheme(): ThemeId {
  return readRequestedTheme() ?? readStoredTheme() ?? DEFAULT_THEME;
}

export function applyTheme(theme: ThemeId): void {
  document.documentElement.setAttribute("data-theme", theme);
}

export function persistTheme(theme: ThemeId): void {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    /* storage can be unavailable; the choice still applies for this session */
  }
}
