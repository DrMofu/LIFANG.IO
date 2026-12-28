import type { Locale } from "../i18n/i18n";
import type { Shape, View } from "./pll-recognition";

export const introductions = {
  bar: { zh: "左侧三格同色。右侧有车灯时，比较右侧中格与两端的颜色。", en: "With a 3×1 block on the left and headlights on the right, compare the right middle with both ends on the right." },
  headlight: { zh: "遇到双车灯，先数六格的颜色。两色是 Z，三色是 Ua 或 Ub。四色时看最后两格，对色是 H，邻色是 Z。", en: "With headlights on both sides, count the colors. Two means Z, three means Ua or Ub. With four colors, check the last two stickers. Opposite colors mean H, adjacent colors mean Z." },
  inner: { zh: "左侧靠近接缝的两格同色。两侧都是内侧两格时，三色是 Aa 或 Ab，四色是 V。", en: "The left pair touches the seam. With two inner pairs, three colors means Aa or Ab and four means V." },
  outer: { zh: "左侧远离接缝的两格同色。如果右侧也是外侧两格，就是 Y。", en: "The left pair sits away from the seam. Two outer pairs identify Y." },
  mixed: { zh: "左侧三格各异。如果右侧也三格各异，先比较最左格和最右格，判断有没有书挡。", en: "The left side has three different colors. If the right side does too, compare the two outermost stickers for bookends." },
};

const patterns = {
  bar: { zh: "三格同色", en: "a 3×1 block" },
  headlight: { zh: "是车灯", en: "headlights" },
  inner: { zh: "靠近接缝的两格同色", en: "an inner pair" },
  outer: { zh: "远离接缝的两格同色", en: "an outer pair" },
  mixed: { zh: "三格各异", en: "three different colors" },
};

function patternSentence(left: Shape, right: Shape, locale: Locale) {
  if (left === right) {
    if (left === "headlight") return locale === "zh" ? "左右两侧形成双车灯" : "Both sides have headlights";
    if (locale === "en") return "Each side has " + patterns[left].en;
    if (left === "mixed") return "左右两侧各有三种颜色";
    if (left === "bar") return "左右两侧都是三格同色";
    return left === "inner" ? "左右两侧都是内侧两格同色" : "左右两侧都是外侧两格同色";
  }
  return locale === "zh" ? "左侧" + patterns[left].zh + "，右侧" + patterns[right].zh
    : "The left side has " + patterns[left].en + " and the right has " + patterns[right].en;
}

// A number highlights a sticker. A pair also compares the two colors.
// All positions follow the visible strip from left to right, starting at zero.
type Focus = (number | [number, number])[];
export type RecognitionLink = {
  kind: "headlight" | "bookend" | "checker" | "opposite" | "adjacent" | "match";
  from: number;
  to: number;
};

const oppositeColors = (a: string, b: string) => ["FB", "BF", "LR", "RL"].includes(a + b);
const leftEnds: Focus = [[0, 1], [1, 2]];
const rightEnds: Focus = [[3, 4], [4, 5]];
const lastTwo: Focus = [[4, 5]];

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

function annotate(code: string, focus: Focus, patterns = patternLinks(code)) {
  const links = [...patterns];
  for (const pair of focus) {
    if (typeof pair === "number") continue;
    const [from, to] = pair;
    if (code[from] === code[to]) {
      // A checkerboard already explains the matching stickers in the alternating run.
      if (!patterns.some(link => link.kind === "checker" && from >= link.from && to <= link.to)) {
        links.push({ kind: "match", from, to });
      }
      continue;
    }
    links.push({ kind: oppositeColors(code[from], code[to]) ? "opposite" : "adjacent", from, to });
  }
  return { mark: [...new Set(focus.flat())], links };
}

// Ua follows the four consecutive views in the lesson. Keep its captions and arcs together.
function uaCue(code: string, locale: Locale) {
  function caption(focus: Focus, zh: string, en: string) {
    const description = locale === "zh" ? zh : en;
    const text = locale === "zh" ? zh.replaceAll("\n", "，") + "。" : en.replaceAll("\n", ". ") + ".";
    return { text, description, ...annotate(code, focus) };
  }
  if (code === "FBFRRR") return caption(leftEnds,
    "左侧有车灯且中格与两端互为对色\n右侧三格同色",
    "Headlights on the left\nEdge vs. corners on the left: Opposite\n3×1 block on the right");
  if (code === "FFFRBR") return caption(rightEnds,
    "左侧三格同色\n右侧有车灯且中格与两端互为邻色",
    "3×1 block on the left\nHeadlights on the right\nEdge vs. corners on the right: Adjacent");
  const opposite = oppositeColors(code[4], code[5]);
  return caption(lastTwo,
    "左起四格棋盘，两侧都有车灯\n最后两格互为" + (opposite ? "对色" : "邻色"),
    "4-sticker checkerboard from the left\nHeadlights on both sides\nLast two stickers: " + (opposite ? "Opposite" : "Adjacent"));
}

export function cue({ id, code, front: left, right, matches }: View, locale: Locale) {
  if (id === "pll-ua") return uaCue(code, locale);
  const zh = locale === "zh";
  const t = (cn: string, en: string) => zh ? cn : en;
  const opposite = (i: number, j: number) => oppositeColors(code[i], code[j]);
  const three = matches.has("colors-3");
  const links = patternLinks(code);
  const bookends = links.some(link => link.kind === "bookend");
  const checker = links.find(link => link.kind === "checker");
  if (checker?.from === 0 && checker.to === 5) {
    const text = t("六格棋盘", "6-sticker checkerboard");
    return { text, description: text, mark: [0, 1, 2, 3, 4, 5], links: [checker] };
  }
  const count = three ? t("三色", "Three colors") : matches.has("colors-2") ? t("两色", "Two colors") : t("四色", "Four colors");
  const shape = patternSentence(left, right, locale);
  const shared: string[] = [];
  if (bookends) shared.push(t("首尾同色，形成书挡", "The outermost stickers match, forming bookends"));
  if (checker) {
    const { from, to } = checker;
    if (to - from === 4) shared.push(from === 0
      ? t("前五格形成五格棋盘", "The first five form a 5-sticker checkerboard")
      : t("后五格形成五格棋盘", "The last five form a 5-sticker checkerboard"));
    else shared.push(t(["前四格", "中间四格", "后四格"][from] + "形成四格棋盘",
      ["The first", "The middle", "The last"][from] + " four form a 4-sticker checkerboard"));
  }
  function note(focus: Focus, ...details: string[]) {
    const end = zh ? "。" : ".";
    const sentences = (parts: string[]) => parts.map(sentence => sentence + end).join(zh ? "" : " ");
    const colors = (zh ? "共" : "") + count + end;
    const text = [colors, sentences(shared), sentences(details)].filter(Boolean).join(zh ? "" : " ");
    const summary = zh ? shape + "，六格" + colors : shape + ". " + count + " in total.";
    const description = [summary, sentences(shared), sentences(details)].filter(Boolean).join("\n");
    return { text, description, ...annotate(code, focus, links) };
  }

  const middles = opposite(1, 4) ? t("两侧中格互为对色", "The two middle stickers are opposite colors")
    : t("两侧中格互为邻色", "The two middle stickers are adjacent colors");
  const cross = opposite(0, 4) ? t("最左格与右侧中格互为对色", "The far left and the right middle are opposite colors")
    : t("最左格与右侧中格互为邻色", "The far left and the right middle are adjacent colors");
  const innerCorner = opposite(1, 2) ? t("左侧中格与接缝左边一格互为对色", "The left middle and the sticker just left of the seam are opposite colors")
    : t("左侧中格与接缝左边一格互为邻色", "The left middle and the sticker just left of the seam are adjacent colors");

  if (left === "bar" || right === "bar") {
    if (left === right) return note([0, 1, 2, 3, 4, 5], t("无需做 PLL，顶层可能仍需转动对齐", "Skip PLL and turn the top layer to align it if needed"));
    if (right === "headlight") return opposite(0, 4)
      ? note([0, [1, 4], 2], t("右侧中格与左侧的颜色互为对色", "The right middle is opposite the left 3×1 block"))
      : note(rightEnds, t("右侧中格与右侧两端互为对色", "The right middle is opposite both ends on the right"));
    if (left === "headlight") return opposite(0, 1)
      ? note(leftEnds, t("左侧中格与左侧两端互为对色", "The left middle is opposite both ends on the left"))
      : note([3, [1, 4], 5], t("左侧中格与右侧的颜色互为对色", "The left middle is opposite the right 3×1 block"));
    if (left === "mixed" || right === "mixed") return note(left === "bar" ? [0, 1, 2] : [3, 4, 5]);
    return note(left === "bar" ? (right === "inner" ? [3, 4] : [4, 5]) : (left === "inner" ? [1, 2] : [0, 1]));
  }

  if (left === "headlight" && right === "headlight") {
    if (three) {
      const match = code[1] === code[5]
        ? t("左侧中格与右侧两端同色", "The left middle matches the right ends")
        : t("右侧中格与左侧两端同色", "The right middle matches the left ends");
      return note(code[1] === code[5] ? [[1, 4], 3, 5] : [0, 2, [1, 4]], match, middles);
    }
    const pattern = t("双车灯，六格共四色", "Headlights on both sides · Four colors");
    const relation = opposite(4, 5)
      ? t("最后两格互为对色", "Last two stickers: Opposite")
      : t("最后两格互为邻色", "Last two stickers: Adjacent");
    return {
      text: zh ? pattern + "，" + relation + "。" : pattern + ". " + relation + ".",
      description: pattern + "\n" + relation,
      ...annotate(code, lastTwo, links),
    };
  }

  if (left === "mixed" && right === "mixed") {
    if (!bookends) {
      const a = code[0] === code[4], b = code[5] === code[1];
      if (a && b) return note([[0, 4], [1, 5]], t("首尾异色，两个外角都与另一侧的中格同色", "The ends differ. Both outer corners match the middle on the other side"));
      if (!a && !b) return note([0, 1, 4, 5], t("首尾异色，两个外角都与另一侧的中格异色", "The ends differ. Neither outer corner matches the middle on the other side"));
      return a ? note([[0, 4]], t("首尾异色，只有最左格与右侧中格同色", "The ends differ. Only the far left matches the right middle"))
        : note([[1, 5]], t("首尾异色，只有最右格与左侧中格同色", "The ends differ. Only the far right matches the left middle"));
    }
    if (three) return note([[0, 1]], opposite(0, 1)
      ? t("最左格与左侧中格互为对色", "The far left and the left middle are opposite colors")
      : t("最左格与左侧中格互为邻色", "The far left and the left middle are adjacent colors"));
    return opposite(1, 4) ? note([[1, 2], [1, 4]], middles, innerCorner) : note([[0, 4], [1, 4]], middles, cross);
  }

  if (left === "mixed" || right === "mixed") {
    const other = left === "mixed" ? right : left;
    if (other !== "headlight" && !bookends) return note([0, 5], t("首尾异色", "The outermost stickers differ"));
    if (other === "outer" && !three) return note([[1, 2]], innerCorner);
    if (other === "headlight" && !three && !opposite(1, 4)) return note([code[0] === code[4] ? [0, 4] : 0, [1, 4]], middles, code[0] === code[4]
      ? t("最左格与右侧中格同色", "The far left matches the right middle")
      : t("最左格与右侧中格异色", "The far left differs from the right middle"));
    return note([[1, 4]], middles);
  }

  if (left === "headlight" || right === "headlight") {
    // Compare the middle of the headlights to the single sticker outside the pair.
    const leftIndex = left === "headlight" ? 1 : left === "inner" ? 0 : 2;
    const rightIndex = right === "headlight" ? 4 : right === "inner" ? 5 : 3;
    const a = [t("最左格", "The far left"), t("左侧中格", "The left middle"), t("接缝左边一格", "The sticker just left of the seam")][leftIndex];
    const b = [t("接缝右边一格", "the sticker just right of the seam"), t("右侧中格", "the right middle"), t("最右格", "the far right")][rightIndex - 3];
    const relation = code[leftIndex] === code[rightIndex] ? t("同色", " match")
      : opposite(leftIndex, rightIndex) ? t("互为对色", " are opposite colors") : t("互为邻色", " are adjacent colors");
    return note([[leftIndex, rightIndex]], a + t("与", " and ") + b + relation);
  }
  if (bookends) return left === right ? note([[0, 4]], cross) : note([[1, 4]], middles);
  return note([...(left === "inner" ? [1, 2] : [0, 1]), ...(right === "inner" ? [3, 4] : [4, 5])],
    t("首尾异色", "The outermost stickers differ"));
}

function example(name: string, code: string, focus: Focus, zh: string, en: string) {
  return { name, code, ...annotate(code, focus), zh, en };
}

function compare(zh: string, en: string, ...rows: ReturnType<typeof example>[]) {
  return { zh, en, rows, names: [...new Set(rows.map(row => row.name))] };
}

export const comparisons = [
  compare("两侧都是内侧两格，共三色。比较最左格和右侧中格。", "Two inner pairs, three colors. Compare the far left with the middle on the right.",
    example("Aa", "FRRBBF", [[0, 4]], "绿和蓝是对色。", "Green and blue are opposite colors."),
    example("Ab", "FBBLLF", [[0, 4]], "绿和红是邻色。", "Green and red are adjacent colors."),
  ),
  compare("左侧是车灯，右侧远离接缝的两格同色。比较左侧中格和右侧靠接缝的一格。", "Left headlights and an outer pair on the right. Compare the left middle with the right sticker next to the seam.",
    example("Aa", "FRFRBB", [1, 3], "两处都是橙色，六格共三色。", "Both are orange. Three colors in total."),
    example("Ga", "FLFRBB", [[1, 3]], "红和橙是对色，六格共四色。", "Red and orange are opposites. Four colors in total."),
  ),
  compare("左侧远离接缝的两格同色，右侧是车灯。比较左侧靠接缝的一格和右侧中格。", "Outer left pair and right headlights. Compare the left sticker next to the seam with the right middle.",
    example("Ab", "FFRBRB", [2, 4], "两处都是橙色，六格共三色。", "Both are orange. Three colors in total."),
    example("Gc", "FFRBLB", [[2, 4]], "橙和红是对色，六格共四色。", "Orange and red are opposites. Four colors in total."),
  ),
  compare("左右两侧各有三种颜色，首尾异色。看两个外角能否与另一侧的中格配对。", "Each side has three different colors and the ends differ. Match each outer corner to the middle on the other side.",
    example("E", "FRBLBR", [[1, 5]], "只有最右格与左侧中格同色。", "Only the far right matches the left middle."),
    example("E", "FLBLFR", [[0, 4]], "换个情形，只有最左格与右侧中格同色。", "From the other angle, only the far left matches the right middle."),
    example("Y", "FRBLFR", [[0, 4], [1, 5]], "两边都能配对，绿对绿，橙对橙。", "Both match, green with green and orange with orange."),
    example("V", "FLBLBR", [0, 1, 4, 5], "两边都配不上。", "Neither corner matches."),
  ),
  compare("出现书挡时，看中间四格有没有交替出现的两种颜色。", "With bookends, look for alternating colors in the middle four stickers.",
    example("F", "FBRBRF", [1, 2, 3, 4], "蓝、橙、蓝、橙，形成四格棋盘。", "Blue, orange, blue, orange form a 4-sticker checkerboard."),
    example("T", "FFRBLF", [0, 1], "左侧远离接缝的两格同色，中间四格没有交替。", "The outer left pair matches. The middle four do not alternate."),
  ),
  compare("出现相邻的同色格时，看同色块有多长。", "When neighboring stickers match, count how many are in a row.",
    example("F", "FFFRLB", [0, 1, 2], "左侧三格同色，另一侧三格各异。", "The 3×1 block is on the left. All three stickers on the right differ."),
    example("T", "FBFRRB", [3, 4], "只有两格同色。T 的四个情形都有一组这样的同色块。", "Just two in a row. Every T view has one such pair."),
  ),
  compare("左右两侧各有三种颜色，形成四色书挡，两侧中格互为邻色。比较最左格和右侧中格。", "Each side has three different colors, with four colors overall, bookends and middles adjacent in color. Compare the far left with the right middle.",
    example("Ga", "FRBLBF", [[0, 4]], "绿和蓝是对色。", "Green and blue are opposite colors."),
    example("Gc", "FBRBLF", [[0, 4]], "绿和红是邻色。", "Green and red are adjacent colors."),
  ),
  compare("一侧是车灯，另一侧三格各异。共三色且两侧中格互为对色时，看车灯在哪一侧。", "One side has headlights and the other has three different colors. With three colors overall and opposite middles, locate the headlights.",
    example("Gb", "FBRBFB", [3, 5], "右侧两端都是蓝色，车灯在右侧。", "Blue ends form headlights on the right."),
    example("Gd", "FBFRFB", [0, 2], "左侧两端都是绿色，车灯在左侧。", "Green ends form headlights on the left."),
  ),
  compare("出现书挡，左侧靠近接缝的两格同色，右侧三格各异。比较两侧中格。", "Bookends, an inner pair on the left and three different colors on the right. Compare the two middles.",
    example("Ga", "FRRBLF", [[1, 4]], "橙和红是对色。", "Orange and red are opposite colors."),
    example("Gb", "FBBLRF", [[1, 4]], "蓝和橙是邻色。", "Blue and orange are adjacent colors."),
  ),
  compare("出现书挡，左侧三格各异，右侧靠近接缝的两格同色。比较两侧中格。", "Bookends, three different colors on the left and an inner pair on the right. Compare the two middles.",
    example("Gc", "FRBLLF", [[1, 4]], "橙和红是对色。", "Orange and red are opposite colors."),
    example("Gd", "FLRBBF", [[1, 4]], "红和蓝是邻色。", "Red and blue are adjacent colors."),
  ),
  compare("双车灯，六格共四色。看最后两格。", "With headlights on both sides and four colors, check the last two stickers.",
    example("H", "FBFRLR", lastTwo, "最后两格互为对色。", "The last two stickers are opposite colors."),
    example("Z", "FLFRBR", lastTwo, "最后两格互为邻色。", "The last two stickers are adjacent colors."),
  ),
  compare("左侧三格同色，看右侧的同色块。", "With a left 3×1 block, look at the pair on the right.",
    example("Ja", "FFFRRB", [3, 4], "右侧两格同色，紧靠接缝。", "The inner pair touches the seam."),
    example("Jb", "FFFRBB", [4, 5], "右侧两格同色，远离接缝。", "The outer pair sits away from the seam."),
  ),
  compare("右侧三格同色，改看左侧的同色块。", "With a right 3×1 block, look at the left pair.",
    example("Ja", "FFRBBB", [0, 1], "左侧两格同色，远离接缝。", "The outer pair sits away from the seam."),
    example("Jb", "FRRBBB", [1, 2], "左侧两格同色，紧靠接缝。", "The inner pair touches the seam."),
  ),
  compare("两侧都有同色块，共四色。看哪一组靠近接缝。", "Two pairs, four colors. Check which pairs touch the seam.",
    example("Na", "FBBLRR", [1, 2, 4, 5], "左侧靠内，右侧靠外。", "Inner on the left, outer on the right."),
    example("Nb", "FFBLLR", [0, 1, 3, 4], "左侧靠外，右侧靠内。", "Outer on the left, inner on the right."),
    example("V", "FBBLLR", [1, 2, 3, 4], "两组都靠内。", "Both pairs touch the seam."),
    example("Y", "FFBLRR", [0, 1, 4, 5], "两组都靠外。", "Both pairs sit away from the seam."),
  ),
  compare("一侧是车灯，另一侧靠近接缝的两格同色。共四色时，看车灯在哪一侧。", "Headlights and an inner pair, four colors. Locate the headlights.",
    example("Ra", "FLFRRB", [0, 2], "车灯在左侧，右侧同色块靠近接缝。", "Left headlights, inner pair on the right."),
    example("Rb", "FRRBLB", [3, 5], "车灯在右侧，左侧同色块靠近接缝。", "Right headlights, inner pair on the left."),
  ),
  compare("左侧是车灯，右侧靠近接缝的两格同色。比较左侧中格和最右格。", "Left headlights and an inner pair on the right. Compare the left middle with the far right.",
    example("Ra", "FLFRRB", [1, 5], "一红一蓝，六格共四色。", "Red and blue differ. Four colors in total."),
    example("T", "FBFRRB", [[1, 5]], "两处都是蓝色，六格共三色。", "Both are blue. Three colors in total."),
  ),
  compare("左侧靠近接缝的两格同色，右侧是车灯。比较最左格和右侧中格。", "Inner left pair and headlights on the right. Compare the far left with the right middle.",
    example("Rb", "FRRBLB", [0, 4], "一绿一红，六格共四色。", "Green and red differ. Four colors in total."),
    example("T", "FRRBFB", [[0, 4]], "两处都是绿色，六格共三色。", "Both are green. Three colors in total."),
  ),
  compare("左侧三格同色，右侧两端同色。看右侧中格。", "A 3×1 block on the left and matching ends on the right. Check the right middle.",
    example("Ua", "FFFRBR", rightEnds, "右侧中格与两端互为邻色。", "The right middle and both ends on the right are adjacent colors."),
    example("Ub", "FFFRLR", rightEnds, "红色中格与右侧两端互为对色。", "The red middle is opposite the ends on the right."),
    example("PLL skip", "FFFRRR", [3, 4, 5], "中格和两端同色，两侧都是三格同色。", "The middle matches both ends, giving two 3×1 blocks."),
  ),
  compare("右侧三格同色，左侧是车灯。看左侧中格。", "A 3×1 block on the right and headlights on the left. Check the left middle.",
    example("Ua", "FBFRRR", leftEnds, "蓝色中格与左侧两端互为对色。", "The blue middle is opposite the left ends."),
    example("Ub", "FLFRRR", [3, [1, 4], 5], "红色中格与右侧的橙色互为对色。", "The red middle is opposite the right 3×1 block."),
  ),
  compare("两侧都有车灯，看四格棋盘从哪一侧开始。", "With headlights on both sides, check which side starts the 4-sticker checkerboard.",
    example("Ua", "FRFRBR", [[4, 5]], "左起四格棋盘，最后两格互为邻色。", "4-sticker checkerboard from the left. The last two stickers are adjacent colors."),
    example("Ub", "FBFRFR", [2, 3, 4, 5], "右起四格棋盘。", "4-sticker checkerboard from the right."),
  ),
];
