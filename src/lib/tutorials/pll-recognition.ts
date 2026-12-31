import catalog from "../../data/tutorials/pll-six-sticker-recognition.json" with { type: "json" };
import type { Locale } from "../i18n/i18n";

import zhGuide from "../../content/tutorials/pll-six-sticker-recognition/zh-CN/guide.json" with { type: "json" };
import enGuide from "../../content/tutorials/pll-six-sticker-recognition/en/guide.json" with { type: "json" };
import zhFeatures from "../../content/tutorials/pll-six-sticker-recognition/zh-CN/features.json" with { type: "json" };
import enFeatures from "../../content/tutorials/pll-six-sticker-recognition/en/features.json" with { type: "json" };
import zhUi from "../../content/tutorials/pll-six-sticker-recognition/zh-CN/ui.json" with { type: "json" };
import enUi from "../../content/tutorials/pll-six-sticker-recognition/en/ui.json" with { type: "json" };

export const pllGuides = { zh: zhGuide, en: enGuide };
export const pllUi = { zh: zhUi, en: enUi };

export const pllGuideSlug = "pll-six-sticker-recognition";
export const pllGuidePath = "/articles/" + pllGuideSlug;

export function pllCaseSlug(id: string) {
  return id.slice("pll-".length) + "-perm";
}

export function pllCasePath(id: string) {
  return pllGuidePath + "/" + pllCaseSlug(id);
}

export const shapes = ["bar", "headlight", "inner", "outer", "mixed"] as const;
export type Shape = typeof shapes[number];
const patterns = ["bar", "headlight", "adjacent-headlight", "opposite-headlight", "inner", "outer", "mixed", "bookend", "checker"] as const;

export type Term = Exclude<keyof typeof zhFeatures, "opposite" | "adjacent">;

function term(id: Term) {
  return {
    zh: zhFeatures[id].name,
    en: enFeatures[id].name,
    aliases: [...zhFeatures[id].aliases, ...enFeatures[id].aliases],
  };
}

function relation(id: "adjacent" | "opposite") {
  return {
    zh: zhFeatures[id].name,
    en: enFeatures[id].name,
    description: { zh: zhFeatures[id].description, en: enFeatures[id].description },
  };
}

export const terms = Object.fromEntries(
  (Object.keys(zhFeatures) as (keyof typeof zhFeatures)[])
    .filter(id => id !== "adjacent" && id !== "opposite")
    .map(id => [id, term(id)]),
) as Record<Term, ReturnType<typeof term>>;

export const groups: { zh: string; en: string; single?: boolean; options: Term[] }[] = [
  { zh: zhUi.featuresGroup, en: enUi.featuresGroup, options: [...patterns, "block-2"] },
  { zh: zhUi.checkerGroup, en: enUi.checkerGroup, single: true, options: ["checker-4", "checker-5", "checker-6"] },
  { zh: zhUi.colorGroup, en: enUi.colorGroup, single: true, options: ["colors-2", "colors-3", "colors-4"] },
  { zh: zhUi.cornerGroup, en: enUi.cornerGroup, single: true, options: ["epll", "diag-cp", "adj-cp"] },
];

export const relations = { opposite: relation("opposite"), adjacent: relation("adjacent") };

type DescribedTerm = { [K in Term]: typeof zhFeatures[K] extends { description: string } ? K : never }[Term];
export const features = (Object.keys(terms) as Term[]).filter(
  (id): id is DescribedTerm => "description" in zhFeatures[id],
);
export const descriptions = Object.fromEntries(features.map(id => [
  id, { zh: zhFeatures[id].description, en: enFeatures[id].description },
])) as Record<DescribedTerm, Record<Locale, string>>;

export const glossaryExamples = [
  { id: "adjacent", code: "FLFRBR", mark: [4, 5] },
  { id: "opposite", code: "FBFRLR", mark: [4, 5] },
  { id: "headlight", code: "FFFRBR", mark: [] },
  { id: "adjacent-headlight", code: "FFFRBR", mark: [] },
  { id: "opposite-headlight", code: "FFFRLR", mark: [] },
  { id: "bookend", code: "FRRBBF", mark: [0, 5] },
  { id: "colors-3", code: "FBFRFR", mark: [] },
  { id: "colors-4", code: "FBFRLR", mark: [] },
  { id: "block-2", code: "FFRBBF", mark: [0, 1, 3, 4] },
  { id: "inner", code: "FFFRRB", mark: [3, 4] },
  { id: "outer", code: "FFFRBB", mark: [4, 5] },
  { id: "bar", code: "FFFRLB", mark: [0, 1, 2] },
  { id: "mixed", code: "FFFRLB", mark: [3, 4, 5] },
  { id: "checker-4", code: "FBRBRF", mark: [1, 2, 3, 4] },
  { id: "checker-5", code: "FRFRFB", mark: [0, 1, 2, 3, 4] },
  { id: "checker-6", code: "FRFRFR", mark: [0, 1, 2, 3, 4, 5] },
] as const;

function shape(edge: string, middle: string, seam: string): Shape {
  if (edge === seam) return middle === edge ? "bar" : "headlight";
  if (middle === seam) return "inner";
  return middle === edge ? "outer" : "mixed";
}

export const oppositeColors = (a: string, b: string) => ["FB", "BF", "LR", "RL"].includes(a + b);

function headlightType(code: string, start: number): "opposite-headlight" | "adjacent-headlight" {
  return oppositeColors(code[start], code[start + 1]) ? "opposite-headlight" : "adjacent-headlight";
}

// Skip is searchable but has no formula or recognition page.
export const index = catalog.cases
  .filter(item => item.id !== "pll-skip")
  .sort((a, b) => a.name.localeCompare(b.name, "en"));

export const views = catalog.cases.flatMap(({ id, name, scenarios }) =>
  scenarios.map(({ code, tags }) => {
    // On the right face the seam comes first. Read from the outer end on both faces.
    const front = shape(code[0], code[1], code[2]);
    const right = shape(code[5], code[4], code[3]);
    const matches = new Set([...tags, front, right]);
    const leftLight = front === "headlight" ? headlightType(code, 0) : undefined;
    const rightLight = right === "headlight" ? headlightType(code, 3) : undefined;
    if (leftLight) matches.add(leftLight);
    if (rightLight) matches.add(rightLight);
    if (tags.some(tag => tag.startsWith("checker-"))) matches.add("checker");
    return { id, name, code, front, right, leftLight, rightLight, matches };
  }),
).sort((a, b) => shapes.indexOf(a.front) - shapes.indexOf(b.front) || shapes.indexOf(a.right) - shapes.indexOf(b.right));
export type View = typeof views[number];

// The catalog names the first sticker F. Keep the actual colors for the fixed top view.
function relativeCode(stickers: string) {
  const cycle = "FRBL";
  const offset = cycle.indexOf(stickers[0]);
  return Array.from(stickers, face => cycle[(cycle.indexOf(face) - offset + 4) % 4]).join("");
}

export function lessonViews(item: typeof index[number]) {
  // Preserve the lesson numbering. Symmetric cases use the first matching corner only.
  const ordered = item.id === "pll-ua" || item.id === "pll-ub"
    ? item.scenarios.map(({ code }) => views.find(view => view.code === code)!)
    : views.filter(view => view.id === item.id);
  if (item.id === "pll-z") ordered.sort((a, b) => Number(b.matches.has("checker-6")) - Number(a.matches.has("checker-6")));
  return ordered;
}

export function pllObservations(item: typeof index[number], facelets: string) {
  // F + R, R + B, B + L, L + F, starting at the bottom-right corner of the top view.
  const rows = [18, 9, 45, 36].map(start => facelets.slice(start, start + 3));
  const angles = rows.map((row, corner) => {
    const stickers = row + rows[(corner + 1) % 4];
    return { corner, stickers, code: relativeCode(stickers) };
  });
  return lessonViews(item).map(view => {
    const angle = angles.find(a => a.code === view.code);
    if (!angle) throw new Error(`Missing observation angle for ${item.id} / ${view.code}`);
    return { view, corner: angle.corner, stickers: angle.stickers };
  });
}

export function caseLabel(item: { id: string; name: string }, locale: Locale) {
  return item.id === "pll-skip" ? pllUi[locale].skip : item.name;
}

function normalize(text: string) {
  return text.normalize("NFKC").toLowerCase().replace(/×/g, "x").replace(/[\s-]/g, "");
}

const aliases = new Map<string, Term>();
for (const id of Object.keys(terms) as Term[]) {
  const term = terms[id];
  for (const word of [id, term.en, term.zh, ...term.aliases]) aliases.set(normalize(word), id);
}

// Older shared links use the cube face names. The article describes the diagram from left to right.
const sidePrefix = /^(左侧|右侧|left|right|正面|右面|front)/;

// Keep multi-word names and labels intact in the removable search chips.
function queryWords(input: string) {
  const words = input.trim().split(/[\s,，、+]+/).filter(Boolean);
  const phrases: string[] = [];
  for (let i = 0; i < words.length;) {
    let end = Math.min(i + 4, words.length);
    for (; end > i + 1; end--) {
      const key = normalize(words.slice(i, end).join(""));
      if (findCase(key) || aliases.has(key.replace(sidePrefix, "")) || key === "doubleheadlights") break;
    }
    phrases.push(words.slice(i, end).join(" "));
    i = end;
  }
  return phrases;
}

function findCase(word: string, cases = catalog.cases) {
  const key = normalize(word).replace(/^pll/, "").replace(/perm$/, "");
  return cases.find(item => item.id === "pll-" + (key === "跳过" ? "skip" : key));
}

export function searchViews(query: string, filters: Term[] = []) {
  const words = queryWords(query);
  const required = [...filters];
  let results = views;
  for (const word of words) {
    const key = normalize(word);
    const item = findCase(key);
    const side = sidePrefix.exec(key)?.[0];
    const term = aliases.get(key.slice(side?.length ?? 0));
    if (item) {
      results = results.filter(view => view.id === item.id);
    } else if (side && term) {
      const face = side === "右侧" || side === "右面" || side === "right" ? "right" : "front";
      results = results.filter(view => term === "block-2"
        ? view[face] === "inner" || view[face] === "outer"
        : view[face] === term || view[face === "front" ? "leftLight" : "rightLight"] === term);
    } else if (term) {
      required.push(term);
    } else if (key === "双车灯" || key === "doubleheadlights" || /^([两二双三四234]色)双车灯$/.test(key)) {
      const count = aliases.get(key.slice(0, -3));
      if (count) required.push(count);
      results = results.filter(view => view.front === "headlight" && view.right === "headlight");
    } else if (/^[frbl]{6}$/.test(key)) {
      const code = relativeCode(key.toUpperCase());
      results = results.filter(view => view.code === code);
    } else if (key !== "pll") {
      results = results.filter(view => view.name.toLowerCase().startsWith(key));
    }
  }
  results = results.filter(view => required.every(term => view.matches.has(term)));
  return {
    results, words, required,
    item: words.length === 1 && !filters.length ? findCase(words[0], index) : undefined,
  };
}
