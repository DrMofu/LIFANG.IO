import "server-only";

import type { Locale } from "../i18n/i18n";

type Copy = { title: string; description: string };

function page(zhTitle: string, enTitle: string, zh: string, en: string) {
  return { zh: { title: zhTitle, description: zh }, en: { title: enTitle, description: en } };
}

// The identifying cue in each title describes one illustrated view of that case.
const cases: Record<string, Record<Locale, Copy>> = {
  "pll-aa": page("Aa Perm 识别｜三色内侧两格与 Ab、Ga 的区别", "Aa Perm Recognition – Inner Pairs and Aa vs Ab",
    "对照 Aa Perm 的四种六格图。两侧都是内侧两格且共三色时，最左格与右侧中格互为对色。另有 Aa、Ab 和 Ga 的相似图案对比。",
    "Compare four views of Aa Perm. With two inner pairs and three colors, the far left is opposite the right middle. See how Aa differs from Ab and Ga."),
  "pll-ab": page("Ab Perm 识别｜用邻色区分 Ab 和 Aa", "Ab Perm Recognition – Adjacent Colors and Ab vs Aa",
    "从四种观察角度识别 Ab Perm。两侧都是内侧两格且共三色时，比较最左格与右侧中格的邻色关系，另看 Ab 和 Gc 的车灯区别。",
    "Learn four views of Ab Perm. With two inner pairs and three colors, check for adjacent colors at the far left and right middle. Compare Ab with Aa and Gc."),
  "pll-e": page("E Perm 识别｜两种外角配色与 Y、V 的区别", "E Perm Recognition – How to Tell E, Y and V Apart",
    "E Perm 有两种六格图。左右两侧各有三种颜色且首尾异色时，看哪一个外角与另一侧中格同色，对照 Y 和 V 的配对数量。",
    "Read both E Perm views. With three different colors on each side and different ends, exactly one outer corner matches the other middle. Compare E with Y and V."),
  "pll-f": page("F Perm 识别｜书挡、四格棋盘与 T Perm 的区别", "F Perm Recognition – Bookends, Checkerboards and F vs T",
    "通过三格同色或书挡配四格棋盘识别 F Perm。查看四种六格图，比较 F 与 T 的同色块长度和中间四格的颜色顺序。",
    "Identify F Perm by a 3×1 block or bookends around a four-sticker checkerboard. Compare all four views with T Perm using block length and color order."),
  "pll-ga": page("Ga Perm 识别｜用书挡和中格区分 Gb、Gc", "Ga Perm Recognition – Using Bookends to Compare Gb and Gc",
    "对照 Ga Perm 的四种图案。左侧内侧两格同色、右侧三格各异且有书挡时，两侧中格互为对色。比较 Ga 与 Gb、Gc、Aa。",
    "Study four Ga Perm views. With bookends, an inner pair on the left and three different colors on the right, the middles are opposites. Compare Ga, Gb, Gc and Aa."),
  "pll-gb": page("Gb Perm 识别｜车灯方向与 Ga、Gd 的区别", "Gb Perm Recognition – Headlights and Gb vs Gd",
    "Gb Perm 的四种六格图解。只有一侧是车灯、另一侧三格各异，共三色且两侧中格互为对色时，车灯在右侧。对照 Gd 和 Ga。",
    "Compare the four Gb Perm views with Gd and Ga. With three colors, opposite middles and three different stickers on one side, look for headlights on the right."),
  "pll-gc": page("Gc Perm 识别｜四色书挡与 Ga、Gd 的区别", "Gc Perm Recognition – Four-Color Bookends and Gc vs Ga",
    "识别 Gc Perm 的四种六格图。两侧各有三种颜色、共四色且有书挡时，比较两侧中格，再看最左格与右侧中格的关系。",
    "Read four Gc Perm views. For four-color bookends with three different colors on each side, check the middles, then compare the far left with the right middle."),
  "pll-gd": page("Gd Perm 识别｜左侧车灯与 Gb、Gc 的区别", "Gd Perm Recognition – Left Headlights and Gd vs Gb",
    "查看 Gd Perm 的四种情形。三色且两侧中格互为对色时，左侧车灯配右侧三格各异可识别 Gd。另有 Gc 和 Gd 的书挡对照。",
    "Recognize Gd Perm in four views. With three colors and opposite middles, look for left headlights and three different colors on the right. Compare with Gb and Gc."),
  "pll-h": page("H Perm 识别｜四色双车灯与 Z Perm 的区别", "H Perm Recognition – H vs Z with Four-Color Headlights",
    "H Perm 的六格共四色，左右两侧都是车灯，每侧中格与两端互为对色。用六格图对照 Z Perm 的邻色关系，区分两种双车灯。",
    "H Perm shows four colors and headlights on both sides. Each middle is opposite its ends. Compare the six stickers with the adjacent colors of Z Perm."),
  "pll-ja": page("Ja Perm 识别｜看同色块位置区分 Ja 和 Jb", "Ja Perm Recognition – Inner and Outer Pairs vs Jb",
    "Ja Perm 左侧三格同色时，右侧同色块靠近接缝。三格同色在右侧时，左侧同色块远离接缝。对照四种图案和 Jb Perm。",
    "In Ja Perm, a left 3×1 block goes with an inner pair on the right. A right block goes with an outer pair on the left. Compare four views with Jb Perm."),
  "pll-jb": page("Jb Perm 识别｜三格同色时如何区分 Jb 和 Ja", "Jb Perm Recognition – 3×1 Blocks and Jb vs Ja",
    "Jb Perm 左侧三格同色时，右侧同色块远离接缝。三格同色在右侧时，左侧同色块紧靠接缝。查看四种情形及 Ja 对照图。",
    "For Jb Perm, a left 3×1 block goes with an outer pair on the right. A right block goes with an inner pair on the left. Check all four views against Ja Perm."),
  "pll-na": page("Na Perm 识别｜左内右外与 Nb、V、Y 的区别", "Na Perm Recognition – Left Inner Pair and Na vs Nb",
    "Na Perm 只有一种六格图。六格共四色，左侧同色块靠近接缝，右侧同色块远离接缝。对照 Nb、V 和 Y 的同色块位置。",
    "Na Perm has one distinct view. With four colors, the left pair touches the seam and the right pair sits outside. Compare the pair positions with Nb, V and Y."),
  "pll-nb": page("Nb Perm 识别｜左外右内与 Na、V、Y 的区别", "Nb Perm Recognition – Right Inner Pair and Nb vs Na",
    "Nb Perm 的六格共四色，左侧同色块远离接缝，右侧同色块靠近接缝。用图案对照表区分 Nb、Na、V 和 Y。",
    "Nb Perm shows four colors, an outer pair on the left and an inner pair on the right. Compare its single six-sticker pattern with Na, V and Y."),
  "pll-ra": page("Ra Perm 识别｜四色车灯与 Rb、T 的区别", "Ra Perm Recognition – Four-Color Headlights vs Rb and T",
    "Ra Perm 有四种六格图。左侧是车灯、右侧内侧两格同色时，数颜色并比较左侧中格与最右格，区分 Ra、Rb 和 T。",
    "Read four Ra Perm views. With left headlights and a right inner pair, count colors and compare the left middle with the far right. See how Rb and T differ."),
  "pll-rb": page("Rb Perm 识别｜五格棋盘与 Ra、T 的区别", "Rb Perm Recognition – Five-Sticker Checkerboard and Rb vs Ra",
    "从左起的五格棋盘或右侧车灯等特征识别 Rb Perm。查看四种情形，比较 Rb 和 Ra 的车灯方向，以及与 T 的颜色数量差异。",
    "Spot the five-sticker checkerboard starting on the left in one Rb Perm view. Compare all four patterns with Ra and T using headlight position and color count."),
  "pll-t": page("T Perm 识别｜两格同色与 F、Ra、Rb 的区别", "T Perm Recognition – Matching Pairs vs F, Ra and Rb",
    "T Perm 四种情形都有一组相邻两格同色。比较同色块长度、车灯位置和颜色数量，用六格图区分 T、F、Ra 与 Rb。",
    "All four T Perm views have a matching pair. Compare block length, headlights and color count to distinguish T from F, Ra and Rb using six stickers."),
  "pll-ua": page("Ua Perm 识别｜三色双车灯与 Ub Perm 的区别", "Ua Perm Recognition – Ua vs Ub with Three-Color Headlights",
    "对照 Ua Perm 的四种情形。出现三色双车灯时，左侧中格与右侧两端同色。另看三格同色配车灯时如何区分 Ua、Ub 和跳过。",
    "Recognize Ua Perm in four views. With three-color headlights on both sides, the left middle matches the right ends. Compare Ua, Ub and PLL skip."),
  "pll-ub": page("Ub Perm 识别｜用中格位置区分 Ub 和 Ua", "Ub Perm Recognition – How the Middle Sticker Differs from Ua",
    "Ub Perm 出现三色双车灯时，右侧中格与左侧两端同色。查看四种观察情形，比较 Ub、Ua 和 PLL 跳过的六格颜色。",
    "For Ub Perm with three-color headlights, the right middle matches the left ends. See all four views and compare the six stickers with Ua Perm and PLL skip."),
  "pll-v": page("V Perm 识别｜同色块靠近接缝，如何区分 V、Y 和 E", "V Perm Recognition – Two Inner Pairs and V vs Y",
    "V Perm 的四种六格图解。两侧同色块都靠近接缝且共四色时可识别 V。两侧三格各异时，对照 E 和 Y 的外角配色。",
    "Compare four V Perm views. Two inner pairs with four colors identify V. When each side has three colors, compare the outer corners with E and Y."),
  "pll-y": page("Y Perm 识别｜同色块远离接缝，如何区分 Y、V 和 E", "Y Perm Recognition – Two Outer Pairs and Y vs V",
    "Y Perm 的四种情形中，两侧同色块都远离接缝是独有特征。也可通过外角和另一侧中格的同色关系，区分 Y、V 和 E。",
    "Learn four Y Perm views. Two outer pairs identify Y. Compare each outer corner with the middle on the other side to distinguish Y from V and E."),
  "pll-z": page("Z Perm 识别｜六格棋盘、四色双车灯与 H 的区别", "Z Perm Recognition – Checkerboard and Z vs H",
    "Z Perm 有两种情形。两色交替形成六格棋盘，或四色双车灯中每侧中格与两端互为邻色。对照 H Perm 的对色关系。",
    "Z Perm appears as a two-color checkerboard or four-color headlights with adjacent colors on each side. Compare both patterns with H Perm."),
  "pll-skip": page("PLL 跳过怎么判断？两侧三格同色与 Ua、Ub 的区别", "PLL Skip Recognition – Two Solid Blocks vs Ua and Ub",
    "完成 OLL 后，左右两侧顶行各自三格同色即可跳过 PLL。对照 Ua 和 Ub 的车灯，判断是否只需转动顶层对齐。",
    "After OLL, two solid 3×1 blocks mean PLL skip. Compare both top rows with Ua and Ub headlights and check whether a final top-layer turn is needed."),
};

export function pllCaseCopy(id: string, locale: Locale) {
  return cases[id][locale];
}
