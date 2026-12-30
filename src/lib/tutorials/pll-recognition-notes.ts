import type { Locale } from "../i18n/i18n";
import type { View } from "./pll-recognition";
import zhCases from "../../content/tutorials/pll-six-sticker-recognition/zh-CN/cases.json" with { type: "json" };
import enCases from "../../content/tutorials/pll-six-sticker-recognition/en/cases.json" with { type: "json" };
import zhComparisons from "../../content/tutorials/pll-six-sticker-recognition/zh-CN/comparisons.json" with { type: "json" };
import enComparisons from "../../content/tutorials/pll-six-sticker-recognition/en/comparisons.json" with { type: "json" };

type Caption = { detail: string; table?: string; enlarged?: string };
const captions: Record<Locale, Record<string, Record<string, Caption>>> = { zh: zhCases, en: enCases };

// A number highlights a sticker. A pair also compares the two colors.
// All positions follow the visible strip from left to right, starting at zero.
type Focus = (number | [number, number])[];
export type RecognitionLink = {
  kind: "headlight" | "bookend" | "checker" | "opposite" | "adjacent" | "match";
  from: number;
  to: number;
};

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

function annotate(code: string, focus: Focus, patterns: RecognitionLink[] = []) {
  const links = [...patterns];
  for (const pair of focus) {
    if (typeof pair === "number") continue;
    const [from, to] = pair;
    const kind = code[from] === code[to] ? "match" : oppositeColors(code[from], code[to]) ? "opposite" : "adjacent";
    links.push({ kind, from, to });
  }
  return { mark: [...new Set(focus.flat())], links };
}

// The blue arc joins the ends. The two lower arcs compare the middle with each end.
export function headlightDiagram(code: string) {
  const lights = patternLinks(code).filter(link => link.kind === "headlight");
  const focus: Focus = [];
  for (const { from, to } of lights) focus.push([from, from + 1], [from + 1, to]);
  return annotate(code, focus, lights);
}

// Only draw the relationship used by the caption. A sticker code is independent of
// the physical colors and viewing corner, just like the keys in cases.json.
const detailFocus: Record<string, Focus> = {
  // Inner pairs: compare the outer corner on the indicated side, or the two middles.
  FRRBBF: [[0, 1]], FBBLLF: [[4, 5]],
  FRRBLF: [[0, 1]], FRBLLF: [[4, 5]],
  FBBLRF: [[1, 4]], FLRBBF: [[1, 4]],
  // An outer pair opposite three different stickers.
  FFBLRF: [[2, 4]], FFRBLF: [[2, 4]],
  FLRBFF: [[1, 3]], FRBLFF: [[1, 3]],
  FFRBRF: [[1, 4]], FLBLFF: [[1, 4]],
  FFBLBF: [[4, 5]], FBRBFF: [[0, 1]],
  // All different on both sides: cross-side matches or a local opposite pair.
  FRBLBR: [[1, 5]], FLBLFR: [[0, 4]], FRBLFR: [[0, 4], [1, 5]],
  FBRBLF: [[0, 1]], FLRBRF: [[1, 2]], FLBLRF: [[3, 4]], FRBLBF: [[4, 5]],
};

function diagramFor({ code, front: left, right, leftLight, rightLight }: View) {
  const focus = detailFocus[code];
  if (focus) return annotate(code, focus);

  const patterns = patternLinks(code);
  const checker = patterns.find(link => link.kind === "checker");
  const bookend = patterns.find(link => link.kind === "bookend");
  const all = [0, 1, 2, 3, 4, 5];

  if (checker?.from === 0 && checker.to === 5) return { mark: all, links: [checker] };
  if ((leftLight && rightLight) || (leftLight && right === "bar") || (rightLight && left === "bar")) {
    const diagram = headlightDiagram(code);
    if (checker && leftLight === rightLight) diagram.links.push(checker);
    return diagram;
  }
  if (checker) {
    // Five alternating stickers suffice on their own. With four, inspect the remaining two.
    const mark = checker.to - checker.from === 4 ? all.slice(checker.from, checker.to + 1) : all;
    return { mark, links: bookend ? [bookend, checker] : [checker] };
  }
  if (leftLight || rightLight) {
    if (left === "outer" || right === "outer") {
      return { mark: all, links: patterns.filter(link => link.kind === "headlight") };
    }
    const diagram = headlightDiagram(code);
    if (left === "inner") diagram.mark.push(1, 2);
    if (right === "inner") diagram.mark.push(3, 4);
    return diagram;
  }
  if (left === "bar" || right === "bar") {
    if (left === "inner") return { mark: [1, 2, 3, 4, 5], links: [] };
    if (right === "inner") return { mark: [0, 1, 2, 3, 4], links: [] };
    if (left === "outer") return { mark: [0, 1, 3, 4, 5], links: [] };
    if (right === "outer") return { mark: [0, 1, 2, 4, 5], links: [] };
    return { mark: all, links: [] };
  }
  if (left === "outer" && right === "outer") return { mark: [0, 1, 4, 5], links: [] };
  return { mark: [0, 5], links: bookend ? [bookend] : [] };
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

// A comparison shows only the requested difference, even when the strip has other patterns.
type Difference = Focus | "bookend" | "checker" | "light-type";

function differenceDiagram(code: string, focus: Difference) {
  if (focus === "light-type") return headlightDiagram(code);
  if (typeof focus !== "string") return annotate(code, focus);
  const links = patternLinks(code).filter(link => link.kind === focus);
  const mark = links.flatMap(({ from, to }) => focus === "bookend"
    ? [from, to]
    : Array.from({ length: to - from + 1 }, (_, i) => from + i));
  return { mark, links };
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
  return { zh: zh.heading, en: en.heading, rows, names: [...new Set(rows.map(row => row.name))] };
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
    ["V", "FBBLLR", [0, 5]],
    ["Aa", "FRRBBF", [[0, 1]]],
    ["Ab", "FBBLLF", [[4, 5]]],
  ]),
  compare("left-outer-right-inner", [
    ["Ja", "FFRBBF", "bookend"],
    ["Nb", "FFBLLR", [0, 5]],
  ]),
  compare("left-inner-right-outer", [
    ["Jb", "FRRBFF", "bookend"],
    ["Na", "FBBLRR", [0, 5]],
  ]),
  compare("four-color-pairs", [
    ["Na", "FBBLRR", [1, 2, 4, 5]],
    ["Nb", "FFBLLR", [0, 1, 3, 4]],
    ["V", "FBBLLR", [1, 2, 3, 4]],
    ["Y", "FFBLRR", [0, 1, 4, 5]],
  ]),
  compare("left-inner-mixed", [
    ["Y", "FBBLFR", [0, 5]],
    ["Ga", "FRRBLF", [[1, 4]]],
    ["Gb", "FBBLRF", [[1, 4]]],
  ]),
  compare("right-inner-mixed", [
    ["Y", "FRBLLR", [0, 5]],
    ["Gc", "FRBLLF", [[1, 4]]],
    ["Gd", "FLRBBF", [[1, 4]]],
  ]),
  compare("left-outer-four", [
    ["Aa", "FFBLRF", [[2, 4]]],
    ["T", "FFRBLF", [[2, 4]]],
    ["V", "FFBLBR", [[2, 4]]],
  ]),
  compare("right-outer-four", [
    ["Ab", "FLRBFF", [[1, 3]]],
    ["T", "FRBLFF", [[1, 3]]],
    ["V", "FLBLRR", [[1, 3]]],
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
    ["V", "FLBLBR", [0, 5]],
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
    ["H", "FBFRLR", "light-type"],
    ["Z", "FLFRBR", "light-type"],
  ]),
  compare("ua-ub-FFFRBR", [
    ["Ua", "FFFRBR", "light-type"],
    ["Ub", "FFFRLR", "light-type"],
  ]),
  compare("ua-ub-FBFRRR", [
    ["Ua", "FBFRRR", "light-type"],
    ["Ub", "FLFRRR", "light-type"],
  ]),
  compare("ua-ub-FRFRBR", [
    ["Ua", "FRFRBR", "checker"],
    ["Ub", "FBFRFR", "checker"],
  ]),
  compare("ua-ub-z", [
    ["Ua", "FRFRBR", "checker"],
    ["Ub", "FLFRFR", "checker"],
    ["Z", "FRFRFR", "checker"],
    ["Z", "FLFRBR", [0, 1, 2, 3, 4, 5]],
  ]),
];
