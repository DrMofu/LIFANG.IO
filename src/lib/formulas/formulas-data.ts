import crossFormulas from "@/data/formulas/cross.json";
import f2lFormulas from "@/data/formulas/f2l.json";
import ollFormulas from "@/data/formulas/oll.json";
import pllFormulas from "@/data/formulas/pll.json";
import triggerFormulas from "@/data/formulas/triggers.json";

type RawFormulaItem = {
  id?: unknown;
  name?: unknown;
  shape?: unknown;
  description?: unknown;
  algo?: unknown;
  algos?: unknown;
  image?: unknown;
  facelets?: unknown;
  arrows?: unknown;
};

type RawFormulaVariant = {
  id?: unknown;
  name?: unknown;
  description?: unknown;
  algo?: unknown;
  facelets?: unknown;
  arrows?: unknown;
};

type RawFormulaCategory = {
  name?: unknown;
  items?: unknown;
};

export type FormulaItem = {
  id: string;
  name: string;
  shape?: OllShape;
  triggerGroup?: { id: string; name: string };
  description?: string;
  algo?: string;
  algos?: FormulaVariant[];
  image?: string;
  facelets?: string;
  arrows?: FormulaArrow[];
};

export const OLL_SHAPES = [
  "ocll",
  "t",
  "w",
  "all-corners-oriented",
  "square",
  "c",
  "p",
  "dot",
  "fish",
  "knight-move",
  "l",
  "lightning",
  "line",
  "awkward",
] as const;

export type OllShape = (typeof OLL_SHAPES)[number];

export const OLL_SHAPE_LABELS: Record<OllShape, string> = {
  "all-corners-oriented": "formula.shape.allCornersOriented",
  awkward: "formula.shape.awkward",
  c: "formula.shape.c",
  dot: "formula.shape.dot",
  fish: "formula.shape.fish",
  "knight-move": "formula.shape.knightMove",
  l: "formula.shape.l",
  lightning: "formula.shape.lightning",
  line: "formula.shape.line",
  ocll: "formula.shape.ocll",
  p: "formula.shape.p",
  square: "formula.shape.square",
  t: "formula.shape.t",
  w: "formula.shape.w",
};

function isOllShape(value: unknown): value is OllShape {
  return typeof value === "string" && OLL_SHAPES.some((shape) => shape === value);
}

export type FormulaArrow = {
  from: number;
  to: number;
  bidirectional: boolean;
};

export type FormulaVariant = {
  id: string;
  name: string;
  description?: string;
  algo: string;
  facelets?: string;
  arrows?: FormulaArrow[];
};

type FormulaCategory = {
  name: string;
  items: FormulaItem[];
};

const FORMULA_SOURCES = [
  { key: "cross", data: crossFormulas },
  { key: "f2l", data: f2lFormulas },
  { key: "oll", data: ollFormulas },
  { key: "pll", data: pllFormulas },
  { key: "triggers", data: triggerFormulas },
] as const satisfies readonly { key: string; data: RawFormulaCategory }[];

export type FormulaKey = (typeof FORMULA_SOURCES)[number]["key"];

function normalizeVariant(raw: unknown, index: number): FormulaVariant | null {
  if (!raw || typeof raw !== "object") return null;
  const variant = raw as RawFormulaVariant;
  if (typeof variant.algo !== "string") return null;
  const facelets = normalizeFacelets(variant.facelets);
  const arrows = normalizeArrows(variant.arrows);
  return {
    id: typeof variant.id === "string" && variant.id ? variant.id : `v${index + 1}`,
    name: typeof variant.name === "string" && variant.name ? variant.name : `公式 ${index + 1}`,
    ...(typeof variant.description === "string" && variant.description ? { description: variant.description } : {}),
    algo: variant.algo,
    ...(facelets ? { facelets } : {}),
    ...(arrows ? { arrows } : {}),
  };
}

function normalizeFacelets(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  if (!/^[URFDLBX]+$/.test(raw) || raw.length !== 54) return null;
  return raw;
}

function isTopStickerIndex(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 8;
}

function normalizeArrow(raw: unknown): FormulaArrow | null {
  if (Array.isArray(raw)) {
    if (raw.length !== 2) return null;
    const [from, to] = raw;
    if (!isTopStickerIndex(from) || !isTopStickerIndex(to) || from === to) return null;
    return { from, to, bidirectional: true };
  }

  if (!raw || typeof raw !== "object") return null;
  const arrow = raw as { from?: unknown; to?: unknown; bidirectional?: unknown };
  if (!isTopStickerIndex(arrow.from) || !isTopStickerIndex(arrow.to) || arrow.from === arrow.to) return null;
  return { from: arrow.from, to: arrow.to, bidirectional: arrow.bidirectional === true };
}

function normalizeArrows(raw: unknown): FormulaArrow[] | null {
  if (!Array.isArray(raw)) return null;
  const arrows = raw.map(normalizeArrow).filter((arrow): arrow is FormulaArrow => Boolean(arrow));
  return arrows.length > 0 ? arrows : null;
}

function normalizeItem(raw: unknown, index: number): FormulaItem | null {
  if (!raw || typeof raw !== "object") return null;
  const item = raw as RawFormulaItem;
  const id = typeof item.id === "string" && item.id ? item.id : `case-${index + 1}`;
  const name = typeof item.name === "string" && item.name ? item.name : id;
  const fromAlgos = Array.isArray(item.algos) ? item.algos : Array.isArray(item.algo) ? item.algo : null;
  const algos = fromAlgos?.map(normalizeVariant).filter((variant): variant is FormulaVariant => Boolean(variant));
  const facelets = normalizeFacelets(item.facelets);
  const arrows = normalizeArrows(item.arrows);

  return {
    id,
    name,
    ...(isOllShape(item.shape) ? { shape: item.shape } : {}),
    ...(typeof item.description === "string" && item.description ? { description: item.description } : {}),
    ...(typeof item.algo === "string" ? { algo: item.algo } : {}),
    ...(algos && algos.length > 0 ? { algos } : {}),
    ...(typeof item.image === "string" ? { image: item.image } : {}),
    ...(facelets ? { facelets } : {}),
    ...(arrows ? { arrows } : {}),
  };
}

function normalizeCategory(key: FormulaKey, raw: RawFormulaCategory): FormulaCategory {
  const items = Array.isArray(raw.items)
    ? raw.items.map(normalizeItem).filter((item): item is FormulaItem => Boolean(item))
    : [];
  return {
    name: typeof raw.name === "string" ? raw.name : key.toUpperCase(),
    items,
  };
}

export const FORMULAS = Object.fromEntries(
  FORMULA_SOURCES.map(({ key, data }) => [key, normalizeCategory(key, data)]),
) as Record<FormulaKey, FormulaCategory>;

export function getFormulaVariants(item: FormulaItem): FormulaVariant[] {
  if (item.algos?.length) return item.algos;
  return item.algo ? [{ id: "main", name: "主公式", algo: item.algo }] : [];
}

// Keep the first trigger's existing URL. Each sibling gets its own catalog entry.
const triggerCases = FORMULAS.triggers.items.flatMap((group) =>
  getFormulaVariants(group).map((variant, index) => ({
    id: index === 0 ? group.id : variant.id,
    name: variant.id === "main" ? group.name : variant.name,
    triggerGroup: { id: group.id, name: group.name },
    algos: [{ ...variant, name: "主公式" }],
  })),
);

export const FORMULA_CATALOG = {
  ...FORMULAS,
  triggers: { ...FORMULAS.triggers, items: triggerCases },
} satisfies Record<FormulaKey, FormulaCategory>;

// Favorites, learning status and timings are keyed by the original group and method.
export function formulaVariantKey(item: FormulaItem, variant: FormulaVariant) {
  return `${item.triggerGroup?.id ?? item.id}:${variant.id}`;
}

export function getFormulaVariantKeys(category?: FormulaKey) {
  const categories = category ? [FORMULA_CATALOG[category]] : Object.values(FORMULA_CATALOG);
  return new Set(categories.flatMap(({ items }) =>
    items.flatMap((item) => getFormulaVariants(item).map((variant) => formulaVariantKey(item, variant))),
  ));
}
