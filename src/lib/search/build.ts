import "server-only";
import {
  FORMULA_CATALOG,
  formulaVariantKey,
  getFormulaVariants,
  OLL_SHAPE_LABELS,
  type FormulaItem,
  type FormulaKey,
} from "@/lib/formulas/formulas-data";
import { formulaPath, formulaRoutes } from "@/lib/formulas/formula-routes";
import { localizedPath, type Locale } from "@/lib/i18n/i18n";
import { messages } from "@/lib/i18n/i18n-messages";
import { translateEnglishSource } from "@/lib/i18n/i18n-source-messages";
import { TRAINER_SPECIALTIES, trainerPath } from "@/lib/training/trainer-routes";
import { getTutorial, getTutorials } from "@/lib/tutorials/tutorials";
import { getTutorialHeadings } from "@/lib/tutorials/tutorial-headings";
import { index, pllCasePath, pllGuides, pllGuideSlug, relations, shapes } from "@/lib/tutorials/pll-recognition";
import { comparisons } from "@/lib/tutorials/pll-recognition-notes";
import { NAV, practiceEntries } from "./navigation";
import type { Entry, SearchIndex } from "./types";

export async function buildSearch(locale: Locale) {
  const en = locale === "en";
  const t = (s: string) => (en ? translateEnglishSource(s) : s);
  const entries: Entry[] = [];
  const paths = new Set<string>();
  function add(entry: Entry) {
    if (paths.has(entry.href)) throw Error("Duplicate search target " + entry.href);
    paths.add(entry.href);
    entries.push(entry);
  }
  add({ group: "tool", href: "/", title: en ? "Home" : "首页", keywords: ["home", "首页"] });
  for (const { href, labelKey } of NAV) {
    add({
      group: "tool",
      href,
      title: messages[locale][labelKey],
      keywords: [messages.zh[labelKey], messages.en[labelKey], href.slice(1)],
    });
  }
  add({ group: "tool", href: "/settings?panel=account", title: en ? "Account" : "账号管理",
    keywords: ["账号", "登录", "邮箱", "Google", "谷歌", "account", "sign in", "login", "email", "WCA"] });
  add({ group: "tool", href: "/settings?panel=backup", title: en ? "Cloud backup" : "云端备份",
    keywords: ["云端备份", "云端同步", "上传存档", "下载存档", "恢复", "cloud backup", "upload", "download", "restore"] });
  add({ group: "tool", href: "/settings?panel=archives", title: en ? "Local profiles" : "本机存档",
    keywords: ["存档管理", "导入", "导出", "profiles", "archives", "export", "import"] });
  for (const { key, name } of TRAINER_SPECIALTIES) {
    add({
      group: "tool",
      href: trainerPath(key),
      phase: key,
      title: t(name),
      keywords: [name, translateEnglishSource(name), key, name.replace("专项", "练习")],
    });
  }
  for (const [key, keywords] of Object.entries(practiceEntries)) {
    add({ group: "tool", href: "/practice?entry=" + key, title: keywords[en ? 1 : 0], keywords });
  }
  const methodKeys = new Set<string>();
  for (const category of Object.keys(FORMULA_CATALOG) as FormulaKey[]) {
    const { items, name }: { items: FormulaItem[]; name: string } = FORMULA_CATALOG[category];
    const label = category === "triggers" && en ? "Triggers" : name;
    add({
      group: "formula",
      title: label,
      href: formulaPath(category),
      keywords: [category, name, label + "公式"],
      label: en ? items.length + " cases" : items.length + " 个情形",
    });
    for (const item of items) {
      const href = formulaPath(category, item.id);
      if (formulaRoutes.get(href)?.item !== item) throw Error("Invalid formula path " + href);
      const variants = getFormulaVariants(item);
      const methods = variants.map((v) => {
        const key = formulaVariantKey(item, v);
        if (methodKeys.has(key)) throw Error("Duplicate method " + key);
        methodKeys.add(key);
        return { key, algo: v.algo, name: t(v.name) };
      });
      const shape = item.shape && (OLL_SHAPE_LABELS[item.shape] as keyof typeof messages.zh);
      const keywords = [
        category,
        item.name,
        item.id,
        category === "pll" ? item.name.replace(/ Perm$/i, "") : undefined,
        item.triggerGroup?.name,
        shape && messages.zh[shape],
        shape && messages.en[shape],
        item.shape,
      ].filter((x): x is string => !!x);
      add({
        group: "formula",
        href,
        title: t(item.name),
        label,
        keywords,
        methods,
        facelets: item.facelets ?? variants.find((v) => v.facelets)?.facelets,
        arrows: item.arrows,
        top: category === "pll" || category === "oll",
      });
    }
  }
  for (const article of await getTutorials(locale)) {
    const { slug, title, description, searchTitle } = article;
    const href = "/articles/" + slug;
    const section = (id: string, heading: string, keywords: string[] = []) =>
      add({ group: "tutorial", href: href + "#" + id, title: heading, label: title, keywords });
    add({
      group: "tutorial",
      title,
      href,
      keywords: [
        description,
        searchTitle || "",
        slug,
        ...(slug === pllGuideSlug ? ["PLL", "六格", "PLL识别", "两面识别"] : []),
      ],
    });
    if (slug !== pllGuideSlug) {
      const content = await getTutorial(slug, locale);
      if (!content) throw Error("Missing tutorial " + slug);
      for (const h of getTutorialHeadings(content.markdown)) {
        const words = /面的转动|Face Turns/i.test(h.title)
          ? ["面转", "宽转", "宽层转动", "wide turns", "R", "U", "F", "D", "L", "B"]
          : /Slice Moves|中间层转动/i.test(h.title)
            ? ["M", "E", "S", "中层"]
            : /Whole-Cube|整颗魔方旋转/i.test(h.title)
              ? ["x", "y", "z", "整体旋转", "整转"]
              : [];
        section(h.id, h.title, words);
      }
      continue;
    }
    const guide = pllGuides[locale];
    section("reading", guide.reading);
    section("features", guide.features);
    for (const id of ["adjacent", "opposite"] as const) {
      section("feature-" + id, relations[id][locale], [relations[id].zh, relations[id].en, id]);
    }
    for (const shape of shapes) section("front-" + shape, guide.sections[shape].title);
    for (const item of index) {
      if (!formulaRoutes.has(formulaPath("pll", item.id))) throw Error("Missing PLL " + item.id);
      add({
        group: "tutorial",
        title: item.name + (en ? " recognition" : " 六格识别"),
        href: pllCasePath(item.id),
        keywords: [item.name, "PLL", item.name + " perm"],
        pll: item.id,
      });
    }
    const sentences = new Intl.Segmenter(locale, { granularity: "sentence" });
    for (const group of comparisons) {
      const target = index.find((i) => i.name === group.names[0]);
      if (!target || group.names.some((name) => !index.some((i) => i.name === name)))
        throw Error("Missing PLL comparison " + group.id);
      const [condition, ...hints] = Array.from(sentences.segment(group[locale]), (part) => part.segment.trim());
      const { code, mark, links } = group.rows[0];
      add({
        group: "tutorial",
        title: group.names.join(" / ") + (en ? " comparison" : " 辨析"),
        label: condition,
        detail: hints.join(" ") || undefined,
        diagram: { code, mark, links },
        href: pllCasePath(target.id) + "#compare-" + group.id,
        comparison: group.names,
      });
    }
  }
  const data: SearchIndex = {
    schemaVersion: 1,
    entries: entries.map((e) => ({ ...e, href: localizedPath(e.href, locale) })),
  };
  return data;
}
