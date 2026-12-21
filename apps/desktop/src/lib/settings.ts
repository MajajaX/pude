import type { AppSettings } from "../types";

export const defaultSettings = {
  theme: "dark",
  language: "auto",
  fontSize: 14,
  tabSize: 2,
  insertSpaces: true,
  wordWrap: false,
  lineNumbers: true,
  showWhitespace: false,
  autoCloseBrackets: true,
  trimTrailingWhitespace: false,
  insertFinalNewline: false,
  sidebarWidth: 276,
  terminalHeight: 238,
  terminalFontSize: 13,
  activatePythonEnvironments: true,
  hideDotFiles: false,
  groupGitIgnoredFiles: true,
  checkForUpdates: true,
  watcherExcludes: [],
} satisfies AppSettings;

type NumericSetting = "fontSize" | "tabSize" | "sidebarWidth" | "terminalHeight" | "terminalFontSize";

const ranges: Record<NumericSetting, { min: number; max: number }> = {
  fontSize: { min: 11, max: 24 },
  tabSize: { min: 1, max: 8 },
  sidebarWidth: { min: 215, max: 520 },
  terminalHeight: { min: 160, max: 1200 },
  terminalFontSize: { min: 8, max: 32 },
};

export const settingRange = (name: NumericSetting) => ranges[name];

export function clampSetting(name: NumericSetting, value: unknown, fallback: number): number {
  // Number("") and Number(null) are 0, which would clamp a cleared field to the minimum.
  if (value === null || (typeof value === "string" && !value.trim())) return fallback;
  const numeric = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(numeric)) return fallback;
  const range = ranges[name];
  return Math.min(range.max, Math.max(range.min, Math.round(numeric)));
}

export type BooleanSetting = {
  [Key in keyof AppSettings]: AppSettings[Key] extends boolean ? Key : never;
}[keyof AppSettings];

const booleanSettings: readonly BooleanSetting[] = [
  "insertSpaces",
  "wordWrap",
  "lineNumbers",
  "showWhitespace",
  "autoCloseBrackets",
  "trimTrailingWhitespace",
  "insertFinalNewline",
  "activatePythonEnvironments",
  "hideDotFiles",
  "groupGitIgnoredFiles",
  "checkForUpdates",
];

export function validateSettings(value: unknown, defaults: AppSettings): AppSettings {
  const stored = isRecord(value) ? value : {};
  const settings: AppSettings = {
    ...defaults,
    theme: stored.theme === "light" || stored.theme === "dark" ? stored.theme : defaults.theme,
    language:
      stored.language === "auto" || stored.language === "en" || stored.language === "zh-Hant"
        ? stored.language
        : defaults.language,
    fontSize: clampSetting("fontSize", stored.fontSize, defaults.fontSize),
    tabSize: clampSetting("tabSize", stored.tabSize, defaults.tabSize),
    sidebarWidth: clampSetting("sidebarWidth", stored.sidebarWidth, defaults.sidebarWidth),
    terminalFontSize: clampSetting("terminalFontSize", stored.terminalFontSize, defaults.terminalFontSize),
    terminalHeight: clampSetting("terminalHeight", stored.terminalHeight, defaults.terminalHeight),
    watcherExcludes: parseWatcherExcludes(stored.watcherExcludes, defaults.watcherExcludes),
  };
  for (const name of booleanSettings) {
    if (typeof stored[name] === "boolean") settings[name] = stored[name];
  }
  return settings;
}

export const SETTINGS_STORAGE_KEY = "pude-settings-v1";

export function parseWatcherExcludes(value: unknown, fallback: readonly string[] = []): string[] {
  const values = Array.isArray(value) ? value : typeof value === "string" ? value.split(/[\r\n,]+/) : fallback;
  const seen = new Set<string>();
  const excludes: string[] = [];
  for (const value of values) {
    if (typeof value !== "string") continue;
    const normalized = value.trim();
    if (!normalized || normalized.length > 512 || seen.has(normalized)) continue;
    seen.add(normalized);
    excludes.push(normalized);
    if (excludes.length >= 64) break;
  }
  return excludes;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

export type { NumericSetting };
