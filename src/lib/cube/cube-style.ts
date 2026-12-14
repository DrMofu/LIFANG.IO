import { getArchiveScopedStorageKey } from "@/lib/records/solve-history";

// Sizes are fractions of one cubie's pitch.
export const CUBE_STYLE_SPECS = {
  classic: { bodySize: 1, bodyColor: "#000000", stickerSize: 0.90, radius: 0.08, offset: 0.502 },
  satin: { bodySize: 0.912, bodyColor: "#15171B", stickerSize: 0.896, radius: 0.128, offset: 0.481 },
} as const;
export type CubeStyle = keyof typeof CUBE_STYLE_SPECS;
export const CUBE_STYLES = Object.keys(CUBE_STYLE_SPECS) as CubeStyle[];
export const DEFAULT_CUBE_STYLE: CubeStyle = "classic";
export const CUBE_STYLE_KEY = "cube-style";

export function normalizeCubeStyle(value: unknown): CubeStyle {
  return CUBE_STYLES.find((style) => style === value) ?? DEFAULT_CUBE_STYLE;
}

export function loadCubeStyle(): CubeStyle {
  if (typeof window === "undefined") return DEFAULT_CUBE_STYLE;
  try {
    const raw = window.localStorage.getItem(getArchiveScopedStorageKey(CUBE_STYLE_KEY));
    return normalizeCubeStyle(JSON.parse(raw ?? "null"));
  } catch {
    return DEFAULT_CUBE_STYLE;
  }
}

export function saveCubeStyle(style: CubeStyle) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(getArchiveScopedStorageKey(CUBE_STYLE_KEY), JSON.stringify(style));
  } catch {
    // Keep the in-memory selection when local storage is unavailable.
  }
}
