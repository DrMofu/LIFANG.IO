import type { Locale } from "../i18n/i18n";
import type { descriptions, relations, Shape, View } from "./pll-recognition";
import zhCases from "../../content/tutorials/pll-six-sticker-recognition/zh-CN/cases.json" with { type: "json" };
import enCases from "../../content/tutorials/pll-six-sticker-recognition/en/cases.json" with { type: "json" };
import zhComparisons from "../../content/tutorials/pll-six-sticker-recognition/zh-CN/comparisons.json" with { type: "json" };
import enComparisons from "../../content/tutorials/pll-six-sticker-recognition/en/comparisons.json" with { type: "json" };

type Caption = { detail: string; table?: string; enlarged?: string };
const captions: Record<Locale, Record<string, Record<string, Caption>>> = { zh: zhCases, en: enCases };

// A number frames a sticker. A pair draws a color link and frames only matches.
// All positions follow the visible strip from left to right, starting at zero.
type Focus = (number | [number, number])[];
export type RecognitionLink = {
  kind: "headlight" | "bookend" | "checker" | "opposite" | "adjacent" | "match";
  from: number;
  to: number;
};

// A bookend shares an outer block's frame, but stays separate from an inner block.
export function stickerFrames(strip: string, mark: readonly number[], links: readonly RecognitionLink[], offset: number) {
  const pairs = links.filter(link => link.kind === "match");
  const bookend = links.some(link => link.kind === "bookend");
  const frames: { start: number; end: number }[] = [];
  let previous: RecognitionLink | undefined;
  for (let i = 0; i < 3; i++) {
    const position = offset + i;
    if (!mark.includes(position)) continue;
    const pair = pairs.find(link => link.from === position || link.to === position);
    const last = frames.at(-1);
    const sameGroup = pair === previous && (!bookend || strip[i] === strip[i - 1]);
    if (last && last.end === i - 1 && sameGroup) last.end = i;
    else frames.push({ start: i, end: i });
    previous = pair;
  }
  return frames;
}

const oppositeColors = (a: string, b: string) => ["FB", "BF", "LR", "RL"].includes(a + b);

function patternLinks(code: string) {
  const links: RecognitionLink[] = [];
  for (const from of [0, 3]) {
    if (code[from] === code[from + 2] && code[from] !== code[from + 1]) {
      links.push({ kind: "headlight", from, to: from + 2 });
    }
  }
  if (code[0] === code[5]) links.push({ kind: "bookend", from: 0, to: 5 });

  // Only the longest alternating run gets a bracket, even when it spans the seam.
  let longest: RecognitionLink | undefined;
  for (let from = 0; from <= 2; from++) {
    if (code[from] === code[from + 1]) continue;
    let to = from + 1;
    while (to < 5 && code[to + 1] === code[to - 1]) to++;
    if (to - from >= 3 && (!longest || to - from > longest.to - longest.from)) {
      longest = { kind: "checker", from, to };
    }
  }
  if (longest) links.push(longest);
  return links;
}

function colorLink(code: string, from: number, to: number): RecognitionLink {
  const kind = code[from] === code[to] ? "match" : oppositeColors(code[from], code[to]) ? "opposite" : "adjacent";
  return { kind, from, to };
}

function annotate(code: string, focus: Focus, patterns: RecognitionLink[] = []) {
  const links = [...patterns];
  const mark = new Set<number>();
  for (const pair of focus) {
    if (typeof pair === "number") {
      mark.add(pair);
      continue;
    }
    const link = colorLink(code, ...pair);
    links.push(link);
    if (link.kind === "match") mark.add(link.from).add(link.to);
  }
  return { mark: [...mark], links };
}

// Headlights use arcs only. The opposite side may have its own feature.
export function headlightDiagram(code: string, showColors = true) {
  const lights = patternLinks(code).filter(link => link.kind === "headlight");
  const links = [...lights];
  if (showColors) {
    for (const { from, to } of lights) links.push(colorLink(code, from, from + 1), colorLink(code, from + 1, to));
  }
  return { mark: [] as number[], links };
}

// Only draw the relationship used by the caption. A sticker code is independent of
// the physical colors and viewing corner, just like the keys in cases.json.
const detailFocus: Record<string, Focus> = {
  // Inner pairs: compare the outer corner on the indicated side, or the two middles.
  FRRBLF: [[0, 1]], FRBLLF: [[4, 5]],
  FBBLRF: [[1, 4]], FLRBBF: [[1, 4]],
  // An outer pair opposite three different stickers.
  FFRBLF: [[2, 4]], FRBLFF: [[1, 3]],
  FFRBRF: [[1, 4]], FLBLFF: [[1, 4]],
  FFBLBF: [[4, 5]], FBRBFF: [[0, 1]],
  // All different on both sides: cross-side matches or a local opposite pair.
  FRBLBR: [[1, 5]], FLBLFR: [[0, 4]], FRBLFR: [[0, 4], [1, 5]],
  FBRBLF: [[0, 1]], FLRBRF: [[1, 2]], FLBLRF: [[3, 4]], FRBLBF: [[4, 5]],
};

const sideFrames: Record<Shape, [number[], number[]]> = {
  headlight: [[], []],
  inner: [[1, 2], [3, 4]],
  outer: [[0, 1], [4, 5]],
  bar: [[0, 1, 2], [3, 4, 5]],
  mixed: [[0, 1, 2], [3, 4, 5]],
};

function sideMarks(left: Shape, right: Shape) {
  return [...sideFrames[left][0], ...sideFrames[right][1]];
}

export type RecognitionFeature = keyof typeof descriptions | keyof typeof relations;

// Use the same sticker indices as the diagram, independent of the language and cube orientation.
export function featureHighlight(view: View, links: RecognitionLink[], feature: RecognitionFeature) {
  const stickers: number[] = [];
  const activeLinks: RecognitionLink[] = [];
  let frames: "single" | "group" | undefined;
  if (feature === "bookend") {
    stickers.push(0, 5);
    frames = "single";
    activeLinks.push(...links.filter(link => link.kind === "bookend"));
  } else if (feature === "adjacent" || feature === "opposite") {
    for (const link of links) {
      if (link.kind !== feature) continue;
      stickers.push(link.from, link.to);
      activeLinks.push(link);
    }
  } else if (feature.startsWith("checker-")) {
    const checker = links.find(link => link.kind === "checker");
    if (checker) {
      for (let i = checker.from; i <= checker.to; i++) stickers.push(i);
      activeLinks.push(checker);
    }
  } else if (feature.startsWith("colors-")) {
    stickers.push(0, 1, 2, 3, 4, 5);
  } else {
    for (const side of [0, 1] as const) {
      const shape = side === 0 ? view.front : view.right;
      const light = side === 0 ? view.leftLight : view.rightLight;
      if (light && (feature === "headlight" || feature === light)) {
        const start = side * 3;
        stickers.push(start, start + 1, start + 2);
        activeLinks.push(...links.filter(link => link.from >= start && link.to <= start + 2 &&
          (link.kind === "headlight" || feature === link.kind + "-headlight")));
      } else if (feature === shape || (feature === "block-2" && (shape === "inner" || shape === "outer"))) {
        stickers.push(...sideFrames[shape][side]);
        frames = "group";
      }
    }
  }
  return stickers.length ? { stickers, links: activeLinks, frames } : undefined;
}

function diagramFor({ code, front: left, right, leftLight, rightLight }: View) {
  if (code === "FFBLRF") return checkBookends(code, [1, [3, 4]]);
  if (code === "FLRBFF") return checkBookends(code, [[1, 2], 4]);
  const focus = detailFocus[code];
  if (focus) {
    const diagram = annotate(code, focus);
    // A cross-face match needs its individual endpoints, not two full-face frames.
    if (!diagram.mark.length) diagram.mark = sideMarks(left, right);
    return diagram;
  }

  const patterns = patternLinks(code);
  const checker = patterns.find(link => link.kind === "checker");
  const bookend = patterns.find(link => link.kind === "bookend");

  if (checker?.from === 0 && checker.to === 5) return { mark: [], links: [checker] };
  if (leftLight && rightLight) {
    const diagram = headlightDiagram(code);
    if (checker && leftLight === rightLight) diagram.links.push(checker);
    return diagram;
  }
  if (checker) {
    // A four-sticker bracket can share a sticker with an all-different side.
    if (bookend) return { mark: [0, 5], links: [bookend, checker] };
    const middle = checker.from === 1 && checker.to === 4;
    const mark = !middle && checker.to - checker.from === 3 ? sideMarks(left, right) : [];
    return { mark, links: [checker] };
  }
  if (leftLight || rightLight) {
    const diagram = headlightDiagram(code, left !== "outer" && right !== "outer");
    return { mark: sideMarks(left, right), links: diagram.links };
  }
  if (bookend) {
    const focus: Focus = sideMarks(left, right);
    if (left === "inner" && right === "inner") focus.push([4, 5]);
    return checkBookends(code, focus);
  }
  return { mark: sideMarks(left, right), links: [] };
}

export function cue(view: View, locale: Locale, compact = false) {
  const copy = captions[locale][view.id]?.[view.code];
  if (!copy?.detail) throw new Error(`Missing PLL caption: ${locale}/${view.id}/${view.code}`);
  return {
    text: copy.table ?? copy.detail,
    description: compact ? copy.detail : copy.enlarged ?? copy.detail,
    ...diagramFor(view),
  };
}

// Different ends have no mark of their own. Comparisons only show a present bookend.
function checkBookends(code: string, next: Focus = []) {
  if (code[0] !== code[5]) return { mark: [], links: [] };
  return annotate(code, [0, ...next, 5], patternLinks(code).filter(link => link.kind === "bookend"));
}

// A comparison shows only the requested difference, even when the strip has other patterns.
type Difference = Focus | "bookend" | "checker" | "light-type" | { afterBookends: Focus };

function differenceDiagram(code: string, focus: Difference) {
  if (focus === "light-type") return headlightDiagram(code);
  if (focus === "bookend") return checkBookends(code);
  if (Array.isArray(focus)) return annotate(code, focus);
  if (typeof focus === "object") return checkBookends(code, focus.afterBookends);
  const links = patternLinks(code).filter(link => link.kind === focus);
  return { mark: [], links };
}

function compare(id: keyof typeof zhComparisons, examples: [string, string, Difference][]) {
  const zh = zhComparisons[id];
  const en = enComparisons[id];
  const cnRows: Record<string, string> = zh.rows;
  const enRows: Record<string, string> = en.rows;
  const rows = examples.map(([name, code, focus]) => {
    const key = name + "-" + code;
    if (!cnRows[key] || !enRows[key]) throw new Error(`Missing PLL comparison: ${id}/${key}`);
    return { name, code, ...differenceDiagram(code, focus), zh: cnRows[key], en: enRows[key] };
  });
  return { id, zh: zh.heading, en: en.heading, rows, names: [...new Set(rows.map(row => row.name))] };
}

export const comparisons = [
  compare("left-bar", [
    ["Ja", "FFFRRB", [3, 4]],
    ["Jb", "FFFRBB", [4, 5]],
    ["F", "FFFRLB", [3, 4, 5]],
  ]),
  compare("right-bar", [
    ["Ja", "FFRBBB", [0, 1]],
    ["Jb", "FRRBBB", [1, 2]],
    ["F", "FLRBBB", [0, 1, 2]],
  ]),
  compare("lights-inner", [
    ["T", "FBFRRB", "light-type"],
    ["Ra", "FLFRRB", "light-type"],
    ["T", "FRRBFB", "light-type"],
    ["Rb", "FRRBLB", "light-type"],
  ]),
  compare("aa-ga", [
    ["Aa", "FRFRBB", "checker"],
    ["Ga", "FLFRBB", [1, 3]],
  ]),
  compare("ab-gc", [
    ["Ab", "FFRBRB", "checker"],
    ["Gc", "FFRBLB", [2, 4]],
  ]),
  compare("left-adjacent", [
    ["Rb", "FRFRFB", "checker"],
    ["Gc", "FRFRLB", "checker"],
    ["Ab", "FLFRFB", [1, 3]],
  ]),
  compare("right-adjacent", [
    ["Ra", "FBRBRB", "checker"],
    ["Ga", "FLRBRB", "checker"],
    ["Aa", "FBRBLB", [2, 4]],
  ]),
  compare("left-opposite", [
    ["Gd", "FBFRFB", [[0, 4], 2]],
    ["Gb", "FBFRLB", [0, 2, 4]],
  ]),
  compare("right-opposite", [
    ["Gb", "FBRBFB", [3, [1, 5]]],
    ["Gd", "FLRBFB", [1, 3, 5]],
  ]),
  compare("two-inner", [
    ["V", "FBBLLR", "bookend"],
    ["Aa", "FRRBBF", { afterBookends: [[4, 5]] }],
    ["Ab", "FBBLLF", { afterBookends: [[4, 5]] }],
  ]),
  compare("left-outer-right-inner", [
    ["Ja", "FFRBBF", "bookend"],
    ["Nb", "FFBLLR", "bookend"],
  ]),
  compare("left-inner-right-outer", [
    ["Jb", "FRRBFF", "bookend"],
    ["Na", "FBBLRR", "bookend"],
  ]),
  compare("four-color-pairs", [
    ["Na", "FBBLRR", [1, 2, 4, 5]],
    ["Nb", "FFBLLR", [0, 1, 3, 4]],
    ["V", "FBBLLR", [1, 2, 3, 4]],
    ["Y", "FFBLRR", [0, 1, 4, 5]],
  ]),
  compare("left-inner-mixed", [
    ["Y", "FBBLFR", "bookend"],
    ["Ga", "FRRBLF", [[1, 4]]],
    ["Gb", "FBBLRF", [[1, 4]]],
  ]),
  compare("right-inner-mixed", [
    ["Y", "FRBLLR", "bookend"],
    ["Gc", "FRBLLF", [[1, 4]]],
    ["Gd", "FLRBBF", [[1, 4]]],
  ]),
  compare("left-outer-bookends", [
    ["Aa", "FFBLRF", { afterBookends: [[3, 4]] }],
    ["T", "FFRBLF", { afterBookends: [[3, 4]] }],
    ["V", "FFBLBR", "bookend"],
  ]),
  compare("right-outer-bookends", [
    ["Ab", "FLRBFF", { afterBookends: [[1, 2]] }],
    ["T", "FRBLFF", { afterBookends: [[1, 2]] }],
    ["V", "FLBLRR", "bookend"],
  ]),
  compare("left-outer-three", [
    ["Ra", "FFRBRF", [[1, 4]]],
    ["Gd", "FFBLBF", [[1, 4]]],
  ]),
  compare("right-outer-three", [
    ["Rb", "FLBLFF", [[1, 4]]],
    ["Gb", "FBRBFF", [[1, 4]]],
  ]),
  compare("middle-checker", [
    ["F", "FBRBRF", "bookend"],
    ["V", "FLBLBR", "bookend"],
  ]),
  compare("e-y-v", [
    ["E", "FRBLBR", [[1, 5]]],
    ["E", "FLBLFR", [[0, 4]]],
    ["Y", "FRBLFR", [[0, 4], [1, 5]]],
    ["V", "FLBLBR", [0, 1, 4, 5]],
  ]),
  compare("mixed-bookends", [
    ["Gc", "FBRBLF", [[0, 1]]],
    ["Rb", "FLRBRF", [[1, 2]]],
    ["Ra", "FLBLRF", [[3, 4]]],
    ["Ga", "FRBLBF", [[4, 5]]],
  ]),
  compare("h-z", [
    ["H", "FBFRLR", [[4, 5]]],
    ["Z", "FLFRBR", [[4, 5]]],
  ]),
  compare("ua-ub-FFFRBR", [
    ["Ua", "FFFRBR", [[4, 5]]],
    ["Ub", "FFFRLR", [[4, 5]]],
  ]),
  compare("ua-ub-FBFRRR", [
    ["Ua", "FBFRRR", [[0, 1]]],
    ["Ub", "FLFRRR", [[0, 1]]],
  ]),
  compare("ua-ub-FRFRLR", [
    ["Ua", "FRFRLR", "checker"],
    ["Ub", "FBFRFR", "checker"],
  ]),
  compare("ua-ub-z", [
    ["Ua", "FRFRBR", "checker"],
    ["Ub", "FLFRFR", "checker"],
    ["Z", "FRFRFR", "checker"],
    ["Z", "FLFRBR", []],
  ]),
];
