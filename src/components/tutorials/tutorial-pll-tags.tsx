import { relations, terms } from "@/lib/tutorials/pll-recognition";

function names({ zh, en }: { zh: string; en: string }) {
  return [zh, en.toLowerCase()];
}

// Match only feature names in the tutorial copy. A mixed row (三格各异) is not a block.
const labels = {
  headlight: names(terms.headlight),
  opposite: [...names(relations.opposite), "opposites"],
  adjacent: names(relations.adjacent),
  bookend: names(terms.bookend),
  block: [...names(terms["block-2"]), ...names(terms.bar), "3×1 blocks", "pair", "pairs"],
  checker: [terms["checker-4"], terms["checker-5"], terms["checker-6"]].flatMap(names),
};

const kinds = new Map(Object.entries(labels).flatMap(([kind, words]) => words.map(word => [word, kind] as const)));
const words = [...kinds.keys()].sort((a, b) => b.length - a.length);
const tokens = new RegExp("(" + words.map(word => {
  if (word === "adjacent") return "\\badjacent\\b(?! swap)";
  if (word === "三格") return "三格(?=同色|，|\\n|$)";
  if (word === "两格") return "(?<!最后|前)两格";
  return /^[a-z0-9]/.test(word) ? "\\b" + word + "\\b" : word;
}).join("|") + ")", "i");

export function PllText({ children }: { children: string }) {
  return children.split(tokens).map((part, i) => i % 2
    ? <span className="pll-term" data-recognition={kinds.get(part.toLowerCase())} key={i}>{part}</span>
    : part);
}
