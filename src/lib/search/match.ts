import { localizedPath, type Locale } from "@/lib/i18n/i18n";
import {
  glossaryExamples,
  index,
  lessonViews,
  pllGuidePath,
  searchViews,
  terms,
  features,
  type Term,
} from "@/lib/tutorials/pll-recognition";
import { searchMoves } from "./moves";
import type { Diagram, Entry, Group, SearchIndex } from "./types";

function normalize(text: string) {
  return text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\s-]/g, "")
    .replace(/(oll|f2l|cross)0+(?=\d)/g, "$1");
}

const termByName = new Map<string, Term>();
for (const id of Object.keys(terms) as Term[]) {
  const term = terms[id];
  for (const alias of [id, term.zh, term.en, ...term.aliases]) termByName.set(normalize(alias), id);
}

// Separate tokens keep R, R', R2 and r distinct even in compact notation.
function sequence(input: string) {
  const compact = searchMoves(input);
  const moves = compact.match(/[URFDLBMESxyzurfdlb]w?(?:'[23]|[23]?'?)/g);
  return moves?.join("") === compact ? " " + moves.join(" ") + " " : "";
}

// Only load lesson data when search opens. A search result uses the first
// matching angle in the same order as the recognition page.
const angles = new Map(index.map((item) => [item.id, lessonViews(item)]));

function glossaryDiagram(id: string): Diagram | undefined {
  const example = glossaryExamples.find((example) => example.id === id);
  if (!example) return;
  const { code, mark } = example;
  if (id.endsWith("headlight")) return { code, links: [{ kind: "headlight", from: 3, to: 5 }] };
  if (id === "bookend") return { code, links: [{ kind: "bookend", from: 0, to: 5 }] };
  return { code, mark };
}

function moveExcerpt(algo: string, match: string) {
  // Both strings are space-padded sequences of complete turn tokens.
  const start = algo.indexOf(match);
  const left = algo.slice(0, start).trim().split(" ");
  const right = algo
    .slice(start + match.length)
    .trim()
    .split(" ");
  return {
    before: (left.length > 3 ? "… " : "") + left.slice(-3).join(" "),
    hit: match.trim(),
    after: right.slice(0, 3).join(" ") + (right.length > 3 ? " …" : ""),
  };
}

export function prepare(index: SearchIndex) {
  return index.entries.map((entry) => ({
    entry: entry.pll
      ? { ...entry, diagram: { code: angles.get(entry.pll)?.[0]?.code ?? "" } }
      : entry.href.includes("#feature-")
        ? { ...entry, diagram: glossaryDiagram(entry.href.split("#feature-")[1]) }
        : entry,
    title: normalize(entry.title),
    keywords: entry.keywords?.map(normalize) ?? [],
    methods: entry.methods?.map((method) => ({ ...method, moves: sequence(method.algo) })) ?? [],
  }));
}

// A one- or two-letter case name should not match the middle of an English word.
function textScore(query: string, title: string, keywords: string[]) {
  if (title === query) return 120;
  if (keywords.includes(query)) return 100;
  if (title.startsWith(query)) return 80;
  if (/^[a-z]{1,2}$/.test(query)) return 0;
  if (title.includes(query)) return 65;
  return keywords.some((word) => word.includes(query)) ? 45 : 0;
}

export type ResultGroup = { group: Group; items: Entry[] };
export function search(data: ReturnType<typeof prepare>, input: string, locale: Locale): ResultGroup[] {
  const en = locale === "en";
  const raw = input.trim();
  const query = normalize(raw);
  if (!query)
    return [
      {
        group: "tool",
        items: data
          .filter(
            (r) =>
              r.entry.group === "tool" &&
              /\/(practice|trainer|formulas|articles|stats|settings)$/.test(r.entry.href),
          )
          .map((r) => r.entry),
      },
    ];
  const read = /怎么认|如何识别|识别|六格|recognition|recognize/i;
  const train = /练习|训练|专项|drills?|practice|trainer/i;
  const intent = read.test(raw) ? "tutorial" : train.test(raw) ? "tool" : null;
  const key =
    normalize(
      raw
        .replace(read, "")
        .replace(train, "")
        .replace(/公式|algorithms?/i, ""),
    ) || query;
  const moves = sequence(raw);
  const singleMove = moves && !moves.trim().includes(" ") ? moves.trim()[0].toLowerCase() : null;
  const short = /^[a-z]{1,2}$/.test(query);
  const hits: { entry: Entry; score: number }[] = [];
  const add = (entry: Entry, score: number) => hits.push({ entry, score });
  const guide = localizedPath(pllGuidePath, locale);
  const pair = raw
    .replace(/有什么区别|区别|对比|比较|difference|compare/gi, "")
    .split(/\s*(?:和|与|、|\/|\bvs\.?\b|\band\b)\s*|\s+/i)
    .filter(Boolean)
    .map(normalize);
  const comparing = new Set(pair).size >= 2;
  const concept = termByName.get(query);
  const phrase = raw
    .replace(/右面/g, "右侧")
    .replace(/左(?!侧)/g, "左侧")
    .replace(/右(?!侧)/g, "右侧")
    .replace(/三同色/g, "三格同色");
  const { results, item } = searchViews(phrase);
  const ids = new Set(results.map((view) => view.id));
  const pllSearch =
    !item &&
    results.length > 0 &&
    query !== "pll" &&
    (concept || /[\u4e00-\u9fff]|^[frbl]{6}$|[\s-]|light|checker|bar|skip/i.test(phrase));
  const count = ids.size - Number(ids.has("pll-skip"));
  if (pllSearch && data.some((r) => r.entry.href === guide)) {
    if (concept && features.some((id) => id === concept)) {
      add(
        {
          group: "tutorial",
          href: guide + "#feature-" + (concept === "checker" ? "checker-4" : concept),
          title: terms[concept][locale] + (en ? " diagram" : "图解"),
          diagram: glossaryDiagram(concept === "checker" ? "checker-4" : concept),
        },
        150,
      );
    }
    add(
      {
        group: "tutorial",
        href: guide + "#" + new URLSearchParams({ q: phrase }),
        title: count
          ? en
            ? "View " + count + (count === 1 ? " PLL case" : " PLL cases")
            : "查看 " + count + " 个 PLL"
          : en
            ? "PLL skip"
            : "PLL 跳过",
        label: en ? results.length + (results.length === 1 ? " view" : " views") : results.length + " 个视图",
      },
      count > 0 && count <= 2 ? 92 : 138,
    );
  }
  for (const { entry, title, keywords, methods } of data) {
    const comparison = entry.comparison;
    if (comparison) {
      if (comparing && pair.every((q) => comparison.some((n) => normalize(n) === q)))
        add(entry, 160 - comparison.length);
      continue;
    }
    const exact = moves && methods.find((m) => m.moves === moves);
    const part = exact || (moves && moves.trim().includes(" ") && methods.find((m) => m.moves.includes(moves)));
    if (part) {
      add(
        {
          ...entry,
          href: entry.href + "?method=" + encodeURIComponent(part.key),
          label: part.name,
          moveMatch: moveExcerpt(part.moves, moves),
        },
        exact ? 180 : 40,
      );
      continue;
    }
    if (pllSearch && entry.pll && ids.has(entry.pll)) {
      const view = angles.get(entry.pll)?.find((view) => results.includes(view));
      add(view ? { ...entry, diagram: { code: view.code } } : entry, 110);
      continue;
    }
    if (
      pllSearch &&
      ids.size === 1 &&
      count === 1 &&
      entry.group === "formula" &&
      entry.methods &&
      entry.keywords?.some((k) => ids.has(k))
    ) {
      add(entry, 90);
      continue;
    }
    if (singleMove && entry.group === "tutorial" && !entry.pll && keywords.includes(singleMove)) {
      add(entry, 145);
      continue;
    }
    let score = textScore(query, title, keywords);
    if (key !== query && (keywords.includes(key) || title === key || title.startsWith(key)))
      score = Math.max(score, 80);
    if (!score) continue;
    if (
      entry.group === "tool" &&
      (title === query || keywords.includes(query)) &&
      entry.href.includes("?") &&
      !["oll", "pll", "f2l"].includes(query)
    )
      score += 50;
    if (intent === entry.group) score += 42;
    if (entry.group === "formula" && !methods.length) score += 12;
    if (entry.group === "formula" && keywords.includes(query) && short) score += 15;
    if (entry.href === guide && (key === "pll" || query === "六格")) score += 15;
    if (entry.pll && keywords.includes(key) && key !== "pll") score += 5;
    add(entry, score);
  }
  const groups = new Map<Group, Entry[]>();
  for (const { entry } of hits.sort((a, b) => b.score - a.score)) {
    if (!groups.has(entry.group)) groups.set(entry.group, []);
    groups.get(entry.group)!.push(entry);
  }
  return Array.from(groups, ([group, items]) => ({ group, items }));
}
