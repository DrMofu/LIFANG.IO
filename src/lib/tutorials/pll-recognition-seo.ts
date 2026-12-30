import "server-only";

import type { Locale } from "../i18n/i18n";
import zh from "../../content/tutorials/pll-six-sticker-recognition/zh-CN/seo.json";
import en from "../../content/tutorials/pll-six-sticker-recognition/en/seo.json";

type Copy = { title: string; description: string };
const cases: Record<Locale, Record<string, Copy>> = { zh, en };

export function pllCaseCopy(id: string, locale: Locale) {
  const copy = cases[locale][id];
  if (!copy) throw new Error(`Missing PLL metadata: ${locale}/${id}`);
  return copy;
}
