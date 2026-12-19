import { getArchiveScopedStorageKey } from "@/lib/records/solve-history";

// Canvas and Three.js use fixed sticker colors. Projection edges and turn hints adapt to the backdrop.
export const CUBE_RENDER_COLORS = {
  outline: 0x0e0e0c,
  nightProjectionOutline: 0x69788f,
  nightArrow: 0xffffff,
  nightArrowOutline: 0x1d1d1f,
  dimmedSticker: "#9B9B96",
  transparentBody: "#DCE3E1",
  unknownFacelet: "#A6ACB5",
  ivorySeam: "rgba(86, 63, 41, 0.45)",
  topViewArrow: "rgba(68, 72, 82, 0.96)",
} as const;

// Sizes are fractions of one cubie's pitch.
export const CUBE_STYLE_SPECS = {
  classic: { bodySize: 1, bodyColor: "#000000", stickerSize: 0.90, radius: 0.08, offset: 0.502 },
  matte: { bodySize: 1, bodyColor: "#33302D", stickerSize: 0.974, radius: 0.094, offset: 0.50 },
  ivory: { bodySize: 1, bodyColor: "#F5EEE3", stickerSize: 0.89, radius: 0.072, offset: 0.50 },
} as const;
export type CubeStyle = keyof typeof CUBE_STYLE_SPECS;
export const CUBE_STYLES = Object.keys(CUBE_STYLE_SPECS) as CubeStyle[];
export const DEFAULT_CUBE_STYLE: CubeStyle = "classic";
export const CUBE_STYLE_KEY = "cube-style";

// Use the sticker's arc center so the rim stays equally wide at the tip.
export function cubeCornerRadius(style: CubeStyle) {
  const { bodySize, stickerSize, radius } = CUBE_STYLE_SPECS[style];
  return radius + (bodySize - stickerSize) / 2;
}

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
