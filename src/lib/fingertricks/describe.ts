import type { Locale } from "../i18n/i18n";
import type { PlaybackStep } from "./playback";

const names = {
  zh: ["手腕", "拇指", "食指", "中指", "无名指", "小指"],
  en: ["wrist", "thumb", "index", "middle", "ring", "little"],
};

const holds = {
  zh: { F: "前握", U: "顶握", D: "底握", B_U: "经上背握", B_D: "经下背握" },
  en: { F: "thumb on front", U: "thumb on top", D: "thumb on bottom", B_U: "thumb on back via top", B_D: "thumb on back via bottom" },
};

export function describeGrip(symbol: string, locale: Locale) {
  return symbol.slice(2, -1).split("+").map(target => {
    const [hand, position] = target.split("@");
    const side = locale === "zh" ? (hand === "L" ? "左手" : "右手") : (hand === "L" ? "Left " : "Right ");
    return side + holds[locale][position as keyof typeof holds.zh];
  });
}

export function describeFingers({ phases, turn }: PlaybackStep, locale: Locale) {
  const first = phases?.[0]?.[0];
  if (!phases || !first) return "";
  const en = locale === "en";
  if (/^[xyz]/.test(turn)) return en ? "Both hands" : "双手整转";
  const sameHand = phases.every(phase => phase.every(d => d.hand === first.hand));
  // Adjacent quarters driven by the same wrist are one uninterrupted motion.
  const actions = phases.filter(([driver, other], i) => {
    const previous = phases[i - 1];
    return other || driver?.digit !== 0 || previous?.length !== 1 ||
      previous[0].digit !== 0 || previous[0].hand !== driver.hand;
  });
  return actions.map((phase, i) => phase.map(({ hand, digit }, j) => {
    const side = hand === "L" ? (en ? "Left " : "左") : (en ? "Right " : "右");
    return (sameHand && (i || j) ? "" : side) + names[locale][digit];
  }).join(en ? " + " : "、")).join(" → ");
}
