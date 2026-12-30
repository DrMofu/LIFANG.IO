import { descriptions, pllUi, relations, terms } from "@/lib/tutorials/pll-recognition";

// Match only feature names in the tutorial copy. A mixed row (三格各异) is not a block.
const tags = new Map<string, { kind: string; definition: string }>();

function tag(id: keyof typeof descriptions | keyof typeof relations, kind: string = id,
  variants: { zh?: string[]; en?: string[] } = {}) {
  const relation = id === "adjacent" || id === "opposite";
  const name = relation ? relations[id] : terms[id];
  const definition = relation ? relations[id].description : descriptions[id];
  for (const locale of ["zh", "en"] as const) {
    for (const word of [name[locale], ...(variants[locale] ?? [])]) {
      tags.set(word.toLowerCase(), { kind, definition: definition[locale] });
    }
  }
}

tag("colors-3", "colors-3", { en: ["three colors"] });
tag("colors-4", "colors-4", { en: ["four colors"] });
tag("adjacent-headlight");
tag("opposite-headlight");
tag("headlight");
tag("opposite", "opposite", { en: ["opposites"] });
tag("adjacent");
tag("bookend");
tag("block-2", "block", { en: ["pair", "pairs"] });
tag("bar", "block", { en: ["3×1 blocks"] });
tag("inner", "block", { en: ["inner pairs"] });
tag("outer", "block", { en: ["outer pairs"] });
tag("mixed", "mixed", { en: [pllUi.en.differentColors] });
tag("checker-4", "checker");
tag("checker-5", "checker");
tag("checker-6", "checker");

const words = [...tags.keys()].sort((a, b) => b.length - a.length);
const tokens = new RegExp("(" + words.map(word => {
  if (word === "adjacent") return "\\badjacent\\b(?! swap)";
  return /^[a-z0-9]/.test(word) ? "\\b" + word + "\\b" : word;
}).join("|") + ")", "i");

export function PllText({ children }: { children: string }) {
  return children.split(tokens).map((part, i) => {
    if (i % 2 === 0) return part;
    const { kind, definition } = tags.get(part.toLowerCase())!;
    const splitLabel = (kind === "block" && /^(内侧|外侧|inner |outer )/i.test(part))
      || kind === "checker" || kind.endsWith("-headlight");
    const cut = part.indexOf(" ") + 1 || 2;
    return (
      <span className="pll-term" data-recognition={kind} data-tooltip={definition}
        data-split={splitLabel || undefined} key={i}>
        {splitLabel ? <>
          <span>{part.slice(0, cut)}</span>
          <span>{part.slice(cut)}</span>
        </> : part}
      </span>
    );
  });
}
