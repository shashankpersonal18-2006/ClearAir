import { SUPPORTED_LANGUAGES } from "../i18n/translations";

export type ThemeMode = "light" | "dark";

export function resolveTheme(raw: unknown): ThemeMode {
  return raw === "dark" ? "dark" : "light";
}

export function toggleThemeValue(current: ThemeMode): ThemeMode {
  return current === "light" ? "dark" : "light";
}

export function resolveLanguageCode(raw: unknown): string {
  if (typeof raw !== "string") return "en";
  const normalized = raw.trim();
  const match = SUPPORTED_LANGUAGES.find((l) => l.code === normalized);
  return match ? match.code : "en";
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function readStoredString(storage: StorageLike | undefined, key: string, fallback: string): string {
  if (!storage) return fallback;
  try {
    const val = storage.getItem(key);
    return val ?? fallback;
  } catch {
    return fallback;
  }
}

export function writeStoredString(storage: StorageLike | undefined, key: string, value: string): boolean {
  if (!storage) return false;
  try {
    storage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}
