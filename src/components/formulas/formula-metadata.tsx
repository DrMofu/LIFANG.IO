import { useLanguage } from "@/components/i18n/language-provider";
import type { FormulaRoute } from "@/lib/formulas/formula-routes";
import { FORMULA_CATALOG, getFormulaVariants } from "@/lib/formulas/formulas-data";
import { LANGUAGE_TAGS, localizedPath, SUPPORTED_LOCALES } from "@/lib/i18n/i18n";
import { formulaLibrary, siteUrl } from "@/lib/seo";

const ollAliases: Record<string, string> = {
  "oll-21": "H", "oll-22": "Pi", "oll-23": "Headlights", "oll-24": "Chameleon",
  "oll-25": "Bowtie", "oll-26": "Anti-Sune", "oll-27": "Sune",
};

// React hoists these tags into <head> on both static renders and history changes.
export function FormulaMetadata({ path, route }: { path: string; route?: FormulaRoute }) {
  const { locale, t } = useLanguage();
  const zh = locale === "zh";
  const library = formulaLibrary[locale];
  const canonical = siteUrl(localizedPath(path, locale));
  const image = siteUrl("/practice.jpg");
  let { title, description } = library;
  if (route) {
    const { category, item } = route;
    const group = FORMULA_CATALOG[category];
    const name = t(group.name);
    const count = group.items.length;
    if (item) {
      const variants = getFormulaVariants(item);
      const algo = variants[0].algo.replace(/[()]/g, "");
      const alias = ollAliases[item.id];
      let label = t(item.name);
      if (alias) label += zh ? `（${alias}）` : ` (${alias})`;
      if (category === "f2l" && !zh) label = label.replace(/^F2L 0?/, "F2L Case ");
      if (category === "cross") label = zh ? `底十字 Cross ${label}` : `Cross ${label}`;
      if (category === "triggers") label += zh ? " 触发" : " Trigger";

      const context = { pll: "｜三阶魔方 PLL", f2l: "｜三阶魔方 CFOP", oll: alias ? "" : "｜三阶魔方", cross: "", triggers: "" };
      const noun = variants.length === 1 ? "Algorithm" : "Algorithms";
      title = zh
        ? `${label}${alias || category === "cross" || category === "triggers" ? "" : " "}公式与 3D 指法教程${context[category]}`
        : `${label}${alias ? " –" : ""} ${noun} & 3D Finger Tricks${category === "pll" ? " (PLL)" : ""}`;
      const intro = variants.length === 1
        ? (zh ? `${label} 公式：${algo}。` : `Learn the ${label} algorithm: ${algo}.`)
        : (zh ? `学习 ${label} 的 ${variants.length} 种公式，包括 ${algo}。` : `Learn ${variants.length} ${label} algorithms, including ${algo}.`);
      description = intro + (zh
        ? "慢放 3D 双手指法动画，逐步观察手指位置和转动顺序，在线跟练并记录用时。"
        : " Watch 3D finger tricks in slow motion, practice move by move and track your times.");
    } else if (category === "triggers") {
      title = zh ? "魔方常用手法与触发公式大全" : "Rubik's Cube Triggers & Finger Tricks";
      description = zh
        ? `浏览 ${count} 条魔方触发公式，跟随 3D 指法动画练习 Sexy、Sledgehammer、Sune 等常用手法。`
        : `Explore ${count} cube triggers, including Sexy, Sledgehammer and Sune. Practice each sequence with 3D hand animations.`;
    } else if (category === "cross") {
      title = zh ? "三阶魔方底十字 Cross 公式与动画教程" : "3×3 Cross Algorithms & Animated Tutorial";
      description = zh
        ? `通过 ${count} 组连携练习三阶魔方底十字，慢放 3D 指法动画，逐步跟练每组转动。`
        : `Practice the 3×3 cross with ${count} move sequences. Slow down the 3D hand animations and follow each turn.`;
    } else {
      title = zh
        ? `${name} 公式大全与 3D 指法教程`
        : `${name} Algorithms & 3D Finger Tricks`;
      description = zh
        ? `按图查找三阶魔方全部 ${count} 种 ${name} 情形，对比不同解法，慢放 3D 双手指法动画并在线跟练。`
        : `Browse all ${count} ${name} cases by diagram. Compare algorithms, watch 3D finger tricks in slow motion and practice online.`;
    }
  }
  const shareTitle = zh ? `${title}｜立方` : `${title} | LiFang.io`;
  return (
    <>
      <link rel="preload" href="/fonts/lifang-timer.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
      <title>{shareTitle}</title>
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
