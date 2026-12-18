import { useLanguage } from "@/components/i18n/language-provider";
import type { FormulaRoute } from "@/lib/formulas/formula-routes";
import { FORMULA_CATALOG, getFormulaVariants } from "@/lib/formulas/formulas-data";
import { LANGUAGE_TAGS, localizedPath, SUPPORTED_LOCALES } from "@/lib/i18n/i18n";
import { formulaLibrary, siteUrl } from "@/lib/seo";

// React hoists these tags into <head> on both static renders and history changes.
export function FormulaMetadata({ path, route }: { path: string; route?: FormulaRoute }) {
  const { locale, t } = useLanguage();
  const zh = locale === "zh";
  const library = formulaLibrary[locale];
  const canonical = siteUrl(localizedPath(path, locale));
  const image = siteUrl("/practice.jpg");
  let { title, description, shareTitle } = library;
  if (route) {
    const { category, item } = route;
    const group = FORMULA_CATALOG[category];
    const name = t(group.name);
    let label = name;
    if (item) {
      const caseName = t(item.name);
      if (category === "triggers") label = zh ? `${caseName} 触发` : `${caseName} Trigger`;
      else if (category === "pll" && !zh) label = `${caseName} (PLL)`;
      else label = caseName.startsWith(name) ? caseName : `${name} ${caseName}`;
    }
    title = zh ? `${label} 公式` : `${label} Algorithms`;
    shareTitle = `${title} | LiFang.io`;
    if (item) {
      const algo = getFormulaVariants(item)[0].algo;
      description = zh
        ? `${label} 公式 ${algo}。跟随 3D 魔方逐步查看转动顺序，练习并记录用时。`
        : `Practice ${label} with ${algo}. Follow each move on the 3D cube and track your times.`;
    } else if (category === "triggers") {
      description = zh
        ? `按类型浏览 ${group.items.length} 条魔方触发公式，逐步播放 Sexy、Sledgehammer、Sune 等手法并跟练。`
        : `Explore ${group.items.length} cube triggers by family. Practice Sexy, Sledgehammer, Sune and other sequences with step-by-step 3D playback.`;
    } else {
      description = zh
        ? `查看 ${group.items.length} 种 ${name} 情形的三阶魔方公式，逐步播放 3D 动画并跟练。`
        : `Explore all ${group.items.length} ${name} cases for the 3×3 cube. Choose a diagram and practice the moves with step-by-step 3D playback.`;
    }
  }
  return (
    <>
      <link rel="preload" href="/fonts/lifang-timer.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
      <title>{`${zh ? "立方" : "LIFANG.IO"} | ${title}`}</title>
      <meta name="description" content={description} />
      <link rel="canonical" href={canonical} />
      {SUPPORTED_LOCALES.map((language) => (
        <link key={language} rel="alternate" hrefLang={LANGUAGE_TAGS[language]} href={siteUrl(localizedPath(path, language))} />
      ))}
      <link rel="alternate" hrefLang="x-default" href={siteUrl(path)} />
      <meta property="og:type" content="website" />
      <meta property="og:site_name" content="LiFang.io" />
      <meta property="og:url" content={canonical} />
      <meta property="og:locale" content={zh ? "zh_CN" : "en_US"} />
      <meta property="og:title" content={shareTitle} />
      <meta property="og:description" content={description} />
      <meta property="og:image" content={image} />
      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:title" content={shareTitle} />
      <meta name="twitter:description" content={description} />
      <meta name="twitter:image" content={image} />
    </>
  );
}
