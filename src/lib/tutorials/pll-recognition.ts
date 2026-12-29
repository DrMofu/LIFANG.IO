import catalog from "../../data/tutorials/pll-six-sticker-recognition.json" with { type: "json" };
import type { Locale } from "../i18n/i18n";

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
const patterns = [...shapes, "bookend", "checker"] as const;

export const terms = {
  bar: { zh: "三格", en: "3×1 block", aliases: ["整条", "bar", "三格同色", "3x1", "3x1色块", "block-3", "solid", "solidbar"] },
  headlight: { zh: "车灯", en: "Headlights", aliases: ["headlight", "两端同色"] },
  inner: { zh: "内侧两格", en: "Inner pair", aliases: ["内侧两格同色", "内块", "内侧", "内侧2x1", "inner", "innerblock"] },
  outer: { zh: "外侧两格", en: "Outer pair", aliases: ["外侧两格同色", "外块", "外侧", "外侧2x1", "outer", "outerblock"] },
  mixed: { zh: "三格各异", en: "All different", aliases: ["各异", "三格不同", "全异", "mixed", "distinct"] },
  bookend: { zh: "书挡", en: "Bookends", aliases: ["bookend", "首尾同色"] },
  checker: { zh: "棋盘", en: "Checkerboard", aliases: ["交替", "checker"] },
  "block-2": { zh: "两格", en: "2×1 block", aliases: ["2×1 色块", "2x1", "两格同色", "pair"] },
  "checker-4": { zh: "四格棋盘", en: "4-sticker checkerboard", aliases: ["4格棋盘", "4checker"] },
  "checker-5": { zh: "五格棋盘", en: "5-sticker checkerboard", aliases: ["5格棋盘", "5checker"] },
  "checker-6": { zh: "六格棋盘", en: "6-sticker checkerboard", aliases: ["6格棋盘", "6checker"] },
  "colors-2": { zh: "两色", en: "2 colors", aliases: ["2色", "二色", "双色", "2种颜色"] },
  "colors-3": { zh: "三色", en: "3 colors", aliases: ["3色", "3种颜色"] },
  "colors-4": { zh: "四色", en: "4 colors", aliases: ["4色", "4种颜色"] },
  epll: { zh: "角块归位", en: "Solved corners", aliases: ["epll"] },
  "diag-cp": { zh: "对角换角", en: "Diagonal swap", aliases: ["diagcp", "对角"] },
  "adj-cp": { zh: "邻角换角", en: "Adjacent swap", aliases: ["adjcp", "邻角"] },
};
export type Term = keyof typeof terms;
export const groups: { zh: string; en: string; single?: boolean; options: Term[] }[] = [
  { zh: "可见特征", en: "Features", options: [...patterns, "block-2"] },
  { zh: "棋盘长度", en: "Checkerboard", single: true, options: ["checker-4", "checker-5", "checker-6"] },
  { zh: "颜色数量", en: "Colors", single: true, options: ["colors-2", "colors-3", "colors-4"] },
  { zh: "角块置换", en: "Corner permutation", single: true, options: ["epll", "diag-cp", "adj-cp"] },
];

export const relations = {
  opposite: { zh: "对色", en: "Opposite", description: { zh: "两色中心块位于相对面，如红和橙。", en: "The centers are on opposite faces, like red and orange." } },
  adjacent: { zh: "邻色", en: "Adjacent", description: { zh: "两色中心块位于相邻面，如蓝和橙。", en: "The centers are on adjacent faces, like blue and orange." } },
};

export const descriptions = {
  bar: { zh: "同一侧三格全部同色。", en: "All three stickers on one side match." },
  headlight: { zh: "同一侧两端同色，中格异色。", en: "The two ends match and the middle sticker differs." },
  inner: { zh: "靠近接缝的两格同色，第三格异色。", en: "The matching pair touches the seam between the two sides." },
  outer: { zh: "远离接缝的两格同色，第三格异色。", en: "The matching pair sits away from the seam." },
  mixed: { zh: "同一侧三格颜色各不相同。", en: "All three stickers on a face have different colors." },
  bookend: { zh: "六格首尾同色。", en: "The far left and far right stickers of the six match." },
  "block-2": { zh: "同一侧恰有相邻两格同色，第三格异色。", en: "Two neighboring stickers on one side match and the third differs." },
  "checker-4": { zh: "两色连续交替，最长四格，可跨过接缝。", en: "Two colors alternate for exactly four stickers, even across the seam." },
  "checker-5": { zh: "两色连续交替，最长五格。", en: "The longest alternating run spans five stickers." },
  "checker-6": { zh: "两色交替贯穿六格。", en: "Two colors alternate across all six stickers." },
  checker: { zh: "两色连续交替，可跨过接缝。按最长的一段计算格数。", en: "Two colors alternate across four, five or six stickers. Count the longest run, including across the seam." },
};

export const features = Object.keys(descriptions) as (keyof typeof descriptions)[];

function shape(edge: string, middle: string, seam: string): Shape {
  if (edge === seam) return middle === edge ? "bar" : "headlight";
  if (middle === seam) return "inner";
  return middle === edge ? "outer" : "mixed";
}

// Skip completes the pattern matrix but has no formula or recognition page.
export const index = catalog.cases
  .filter(item => item.id !== "pll-skip")
  .sort((a, b) => a.name.localeCompare(b.name, "en"));

export const views = catalog.cases.flatMap(({ id, name, scenarios }) =>
  scenarios.map(({ code, tags }) => {
    // On the right face the seam comes first. Read from the outer end on both faces.
    const front = shape(code[0], code[1], code[2]);
    const right = shape(code[5], code[4], code[3]);
    const matches = new Set([...tags, front, right]);
    if (tags.some(tag => tag.startsWith("checker-"))) matches.add("checker");
    return { id, name, code, front, right, matches };
  }),
).sort((a, b) => shapes.indexOf(a.front) - shapes.indexOf(b.front) || shapes.indexOf(a.right) - shapes.indexOf(b.right));
export type View = typeof views[number];

// The catalog names the first sticker F. Keep the actual colors for the fixed top view.
function relativeCode(stickers: string) {
  const cycle = "FRBL";
  const offset = cycle.indexOf(stickers[0]);
  return Array.from(stickers, face => cycle[(cycle.indexOf(face) - offset + 4) % 4]).join("");
}

export function pllObservations(item: typeof index[number], facelets: string) {
  // F + R, R + B, B + L, L + F, starting at the bottom-right corner of the top view.
  const rows = [18, 9, 45, 36].map(start => facelets.slice(start, start + 3));
  const angles = rows.map((row, corner) => {
    const stickers = row + rows[(corner + 1) % 4];
    return { corner, stickers, code: relativeCode(stickers) };
  });
  // Preserve the lesson numbering. Symmetric cases use the first matching corner only.
  const ordered = item.id === "pll-ua" || item.id === "pll-ub"
    ? item.scenarios.map(({ code }) => views.find(view => view.code === code)!)
    : views.filter(view => view.id === item.id);
  if (item.id === "pll-z") ordered.sort((a, b) => Number(b.matches.has("checker-6")) - Number(a.matches.has("checker-6")));
  return ordered.map(view => {
    const angle = angles.find(a => a.code === view.code);
    if (!angle) throw new Error(`Missing observation angle for ${item.id} / ${view.code}`);
    return { view, corner: angle.corner, stickers: angle.stickers };
  });
}

export function caseLabel(item: { id: string; name: string }, locale: Locale) {
  return item.id === "pll-skip" ? (locale === "zh" ? "跳过" : "Skip") : item.name;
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
        : view[face] === term);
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
