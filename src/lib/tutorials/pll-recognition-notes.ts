import type { Locale } from "../i18n/i18n";
import type { View } from "./pll-recognition";

export const introductions = {
  bar: { zh: "正面三格同色，右面的五种形状对应六个视角。", en: "With a solid front row, the five patterns on the right give six views." },
  headlight: { zh: "两面都有车灯时，先数颜色。两色是 Z，三色是 Ua 或 Ub，四色是 H 或 Z。", en: "With headlights on both sides, count the colors. Two means Z, three means Ua or Ub, four means H or Z." },
  inner: { zh: "正面右两格同色，紧靠接缝。两面都是内侧两格时，三色是 Aa 或 Ab，四色是 V。", en: "The front pair touches the seam. With two inner pairs, three colors means Aa or Ab and four means V." },
  outer: { zh: "正面左两格同色，远离接缝。右面也有外侧两格时是 Y。", en: "The two stickers at the far left match. Two outer pairs identify Y." },
  mixed: { zh: "正面出现三种颜色。两面都三格各异时，先看六格最左和最右是否同色。", en: "All three front stickers differ. If the same holds on the right, compare the far left and far right stickers first." },
};

// Each cue distinguishes cases within one front/right pair. Positions run from 0 to 5.
export function cue({ code, front, right, matches }: View, locale: Locale) {
  const text = (zh: string, en: string) => locale === "zh" ? zh : en;
  const note = (zh: string, en: string, mark: number[] = []) => ({ text: text(zh, en), mark });
  const opposite = (i: number, j: number) => ["FB", "BF", "LR", "RL"].includes(code[i] + code[j]);
  const three = matches.has("colors-3");
  const bookends = matches.has("bookend");
  const hues = three ? text("三色", "Three colors") : text("四色", "Four colors");
  const middle = opposite(1, 4) ? text("两面中格互为对色", "opposite middle stickers")
    : text("两面中格并非对色", "the middle stickers are not opposites");
  const clue = (parts: string[], mark: number[] = []) => ({
    text: parts.join(text("，", ", ")) + text("。", "."), mark,
  });
  const oppositeLeft = opposite(0, 4) ? text("最左格与右面中格互为对色", "far left opposite the right middle")
    : text("最左格与右面中格是邻色", "far left adjacent in color to the right middle");
  const frontPair = opposite(1, 2) ? text("正面中格与右角互为对色", "front middle opposite its right corner")
    : text("正面中格与右角是邻色", "front middle adjacent in color to its right corner");
  if (front === "bar" || right === "bar") {
    switch (code) {
      case "FFFRRR": return note("两面整条，顶层可能仍需对齐。", "Two bars. The top may still need a final turn.");
      case "FFFRBR": return note("蓝色与正面的绿色相对。", "Blue is opposite the green bar.", [4]);
      case "FFFRLR": return note("红色与右面两端的橙色相对。", "Red is opposite the orange ends on the right.", [4]);
      case "FBFRRR": return note("蓝色与正面两端的绿色相对。", "Blue is opposite the green ends on the front.", [1]);
      case "FLFRRR": return note("红色与右面的橙色相对。", "Red is opposite the orange bar.", [1]);
      case "FFFRRB": return note("同色的两格紧靠接缝。", "The matching pair touches the seam.", [3, 4]);
      case "FFFRBB": return note("同色的两格远离接缝。", "The matching pair is away from the seam.", [4, 5]);
      case "FFRBBB": return note("正面同色的两格远离接缝。", "The front pair is away from the seam.", [0, 1]);
      case "FRRBBB": return note("正面同色的两格紧靠接缝。", "The front pair touches the seam.", [1, 2]);
      case "FFFRLB": return note("右面三格颜色各不相同。", "Three different colors on the right.");
      default: return note("正面三格颜色各不相同。", "Three different colors on the front.");
    }
  }
  if (front === "headlight" && right === "headlight") {
    if (matches.has("checker-6")) return note("两色连续交替，形成六格棋盘。", "Two colors alternate across all six stickers.");
    if (three) return code[4] === code[0]
      ? note("三色，右面中格与正面两端同色。", "Three colors. The right middle matches the front ends.", [4])
      : note("三色，右面中格与正面两端异色。", "Three colors. The right middle differs from the front ends.", [4]);
    return opposite(0, 1)
      ? note("四色，正面中格与两端互为对色。", "Four colors. The front middle is opposite its ends.", [1])
      : note("四色，正面中格与两端是邻色。", "Four colors. The front middle is adjacent in color to its ends.", [1]);
  }
  if (front === "mixed" && right === "mixed") {
    if (!bookends) {
      const pairs = Number(code[0] === code[4]) + Number(code[5] === code[1]);
      if (pairs === 2) return note("首尾异色，两个外角都与另一面的中格同色。", "No bookends. Both outer corners match the other face’s middle.", [0, 5]);
      if (!pairs) return note("首尾异色，两个外角都与另一面的中格异色。", "No bookends. Neither outer corner matches the other face’s middle.", [0, 5]);
      return code[0] === code[4]
        ? note("首尾异色，只有最左格与另一面的中格同色。", "No bookends. Only the far left matches the other face’s middle.", [0, 4])
        : note("首尾异色，只有最右格与另一面的中格同色。", "No bookends. Only the far right matches the other face’s middle.", [1, 5]);
    }
    if (three) return note("首尾同色，共三色，中间四格交替。", "Bookends and three colors. The middle four alternate.", [0, 5]);
    return opposite(1, 4)
      ? clue([text("四色书挡", "Four colors with bookends"), middle, frontPair], [1, 2])
      : clue([text("四色书挡", "Four colors with bookends"), middle, oppositeLeft], [0, 4]);
  }
  if (front === "mixed" || right === "mixed") {
    const other = front === "mixed" ? right : front;
    if (other === "inner") return bookends
      ? clue([text("首尾同色", "Bookends"), middle], [1, 4])
      : note("最左和最右两格颜色不同。", "The two outer stickers differ.", [0, 5]);
    if (other === "outer" && !three) return bookends
      ? clue([text("四色书挡", "Four colors with bookends"), frontPair], [1, 2])
      : note("共四色，首尾异色。", "Four colors without bookends.", [0, 5]);
    if (three || opposite(1, 4)) return clue([hues, middle], [1, 4]);
    return clue([hues, middle, code[0] === code[4]
      ? text("最左格与右面中格同色", "far left matches the right middle")
      : text("最左格与右面中格异色", "far left differs from the right middle")], [0, 4]);
  }
  if (front === "inner" && right === "inner" && three) return clue([hues, oppositeLeft], [0, 4]);
  if (front === "outer" && right === "outer") return note("两组同色块都远离接缝。", "Both pairs sit away from the seam.");
  return three ? note("六格共三种颜色。", "Three colors across the six stickers.")
    : note("六格共四种颜色。", "Four colors across the six stickers.");
}

export const comparisons = [
  { names: ["Aa", "Ab"], zh: "两面都是内侧两格且共三色时，最左格与右面中格互为对色的是 Aa，互为邻色的是 Ab。", en: "With two inner pairs and three colors, compare the far left with the right middle. Opposites give Aa and adjacent colors give Ab." },
  { names: ["E", "Y"], zh: "两面三格各异且首尾异色时，E 只有一个外角与另一面的中格同色，Y 有两个。", en: "When both rows have three different colors and no bookends, one outer corner matches the other face’s middle for E, both for Y." },
  { names: ["F", "T"], zh: "F 有整条，或同时有书挡和四格棋盘。T 的四种视角都能看到一组相邻的同色块。", en: "F has a bar or bookends with a four-sticker checkerboard. All four T views have a matching pair." },
  { names: ["Ga", "Gc"], zh: "两面三格各异、四色书挡且两中格并非对色时，最左格与右面中格互为对色的是 Ga，互为邻色的是 Gc。", en: "With two different-color rows, four colors, bookends and non-opposite middles, compare the far left with the right middle. Opposites give Ga, adjacent colors give Gc." },
  { names: ["Gb", "Gd"], zh: "一面车灯，另一面三格各异，共三色且两中格互为对色时，车灯在正面是 Gd，在右面是 Gb。", en: "With headlights, three different stickers on the other side, three colors and opposite middles, front headlights mean Gd and right headlights mean Gb." },
  { names: ["H", "Z"], zh: "同为四色双车灯时，H 的正面中格与两端互为对色，Z 的正面中格与两端是邻色。", en: "With four colors and two sets of headlights, the front middle is opposite its ends for H and adjacent in color for Z." },
  { names: ["Ja", "Jb"], zh: "正面整条时，右面同色的两格靠接缝是 Ja，远离接缝是 Jb。整条在右面时，正面外侧两格是 Ja，内侧两格是 Jb。", en: "With a front bar, an inner pair gives Ja and an outer pair gives Jb. With a right bar the relationship reverses." },
  { names: ["Na", "Nb", "V"], zh: "两面都有同色块且共四色时，正面内侧、右面外侧是 Na，正面外侧、右面内侧是 Nb，两面内侧是 V。", en: "With two pairs and four colors, inner then outer gives Na, outer then inner gives Nb, and two inner pairs give V." },
  { names: ["Ra", "Rb"], zh: "车灯和内侧两格同时出现且共四色时，车灯在正面是 Ra，在右面是 Rb。", en: "With headlights, an inner pair and four colors, front headlights mean Ra and right headlights mean Rb." },
  { names: ["Ua", "Ub"], zh: "一面整条、另一面车灯时，车灯中格的对色出现在正面两端是 Ua，出现在右面两端是 Ub。", en: "With a bar and headlights, the color opposite the headlights’ middle is at the two front ends for Ua and the two right ends for Ub." },
];
