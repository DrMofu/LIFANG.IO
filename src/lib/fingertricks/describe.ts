import type { Locale } from "../i18n/i18n";
import type { PlaybackStep } from "./playback";

const names = {
  zh: ["手腕", "拇指", "食指", "中指", "无名指", "小指"],
  en: ["wrist", "thumb", "index", "middle", "ring", "little"],
};

export function describeFingers({ phases, turn }: PlaybackStep, locale: Locale) {
  const first = phases?.[0]?.[0];
  if (!phases || !first) return "";
  const en = locale === "en";
  if (/^[xyz]/.test(turn)) return en ? "Both hands" : "双手整转";
  const sameHand = phases.every(phase => phase.every(d => d.hand === first.hand));
  return phases.map((phase, i) => phase.map(({ hand, digit }, j) => {
    const side = hand === "L" ? (en ? "Left " : "左") : (en ? "Right " : "右");
    return (sameHand && (i || j) ? "" : side) + names[locale][digit];
  }).join(en ? " + " : "、")).join(" → ");
}
