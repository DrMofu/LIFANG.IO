import { descriptions, pllUi, relations, terms } from "@/lib/tutorials/pll-recognition";
import type { RecognitionFeature } from "@/lib/tutorials/pll-recognition-notes";

// Match only feature names in the tutorial copy. A mixed row (三格各异) is not a block.
const tags = new Map<string, { id: RecognitionFeature; kind: string; definition: string }>();

function tag(id: RecognitionFeature, kind: string = id,
  variants: { zh?: string[]; en?: string[] } = {}) {
  const relation = id === "adjacent" || id === "opposite";
  const name = relation ? relations[id] : terms[id];
  const definition = relation ? relations[id].description : descriptions[id];
  for (const locale of ["zh", "en"] as const) {
    for (const word of [name[locale], ...(variants[locale] ?? [])]) {
      tags.set(word.toLowerCase(), { id, kind, definition: definition[locale] });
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
tag("block-2", "block");
tag("bar", "block", { en: ["3×1 blocks"] });
tag("inner", "block", { en: ["inner blocks"] });
tag("outer", "block", { en: ["outer blocks"] });
tag("mixed", "mixed", { en: [pllUi.en.differentColors] });
tag("checker-4", "checker");
tag("checker-5", "checker");
tag("checker-6", "checker");

const words = [...tags.keys()].sort((a, b) => b.length - a.length);
const tokens = new RegExp("(" + words.map(word => {
  if (word === "adjacent") return "\\badjacent\\b(?! swap)";
  return /^[a-z0-9]/.test(word) ? "\\b" + word + "\\b" : word;
}).join("|") + ")", "i");

export function PllText({ children, onHighlight, placement = "bottom" }: {
  children: string;
  onHighlight?: (feature: RecognitionFeature | null) => void;
  placement?: "top" | "bottom";
}) {
  return children.split(tokens).map((part, i) => {
    if (i % 2 === 0) return part;
    const { id, kind, definition } = tags.get(part.toLowerCase())!;
    const splitLabel = (kind === "block" && /^(内侧|外侧|inner |outer )/i.test(part))
      || kind === "checker" || kind.endsWith("-headlight");
    const cut = part.indexOf(" ") + 1 || 2;
    return (
      <span className="pll-term" data-recognition={kind} data-tooltip={definition} data-tooltip-placement={placement} data-tooltip-cursor=""
        data-tooltip-tap={onHighlight ? "" : undefined} tabIndex={onHighlight ? 0 : undefined}
        onFocus={onHighlight && (() => onHighlight(id))}
        onBlur={onHighlight && (() => onHighlight(null))}
        onPointerEnter={onHighlight && (event => { if (event.pointerType !== "touch") onHighlight(id); })}
        onPointerLeave={onHighlight && (event => { if (event.pointerType !== "touch") onHighlight(null); })}
        onPointerCancel={onHighlight && (() => onHighlight(null))}
        data-split={splitLabel || undefined} key={i}>
        {splitLabel ? <>
          <span>{part.slice(0, cut)}</span>
          <span>{part.slice(cut)}</span>
        </> : part}
      </span>
    );
  });
}
