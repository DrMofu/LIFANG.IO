import type { Metadata } from "next";
import { LANGUAGE_TAGS, localizedPath, SUPPORTED_LOCALES, type Locale } from "@/lib/i18n/i18n";

export const SITE_URL = "https://www.lifang.io";

export const formulaLibrary = {
  zh: {
    title: "三阶魔方公式大全｜CFOP 公式与 3D 指法教程",
    shareTitle: "三阶魔方公式大全｜CFOP 公式与 3D 指法教程｜立方",
    description: "按图查找三阶魔方 CFOP 公式，浏览 41 种 F2L、57 种 OLL 和 21 种 PLL 情形。慢放 3D 双手指法动画，逐步跟练并记录用时。",
  },
  en: {
    title: "3×3 Rubik's Cube Algorithms & 3D Finger Tricks",
    shareTitle: "3×3 Rubik's Cube Algorithms & 3D Finger Tricks | LiFang.io",
    description: "Browse 41 F2L, 57 OLL and 21 PLL cases by diagram. Watch 3D finger tricks in slow motion, compare algorithms and practice online.",
  },
};

const pages = {
  "/": {
    zh: {
      title: "魔方练习与公式学习",
      shareTitle: "立方 LiFang.io｜在线魔方计时器与 CFOP 公式练习",
      description: "用立方为三阶魔方复原计时，跟随 3D 动画学习 F2L、OLL 和 PLL 公式。连接 GAN 智能魔方，还能记录 CFOP 各阶段用时、步数和转速。",
    },
    en: {
      title: "Rubik's Cube Practice and Algorithm Learning",
      shareTitle: "Online Cube Timer & CFOP Algorithm Trainer | LiFang.io",
      description: "Time your 3×3 solves and learn F2L, OLL and PLL algorithms with interactive 3D demos. Connect a GAN smart cube to track CFOP splits, moves and turns per second.",
    },
  },
  "/practice": {
    zh: {
      title: "魔方在线练习与计时",
      shareTitle: "在线魔方计时器，支持 GAN 智能魔方与 CFOP 分段统计｜立方",
      description: "使用空格键或触屏为三阶魔方计时，查看打乱公式和平均成绩。连接 GAN 智能魔方可自动计时，复盘每次还原的分段用时与步数。",
    },
    en: {
      title: "Online Rubik's Cube Practice and Timer",
      shareTitle: "Online 3×3 Cube Timer with GAN Smart Cube Support | LiFang.io",
      description: "Use the space bar or touch controls to time your solves, get scrambles and track averages. Connect a GAN smart cube for automatic timing and CFOP splits.",
    },
  },
  "/formulas": formulaLibrary,
  "/trainer": {
    zh: {
      title: "三阶魔方专项练习｜CFOP、转动与颜色反应训练",
      shareTitle: "三阶魔方专项练习｜立方",
      description: "选择 F2L、OLL 和 PLL 情形进行计时练习，跟随随机符号练习魔方转动，或通过颜色反应测试熟悉魔方配色与方位。",
    },
    en: {
      title: "3×3 Cube Drills – CFOP, Move Recognition and Color Reaction",
      shareTitle: "3×3 Cube Drills | LiFang.io",
      description: "Practice selected F2L, OLL and PLL cases, drill cube notation with random turns or test your color scheme knowledge with a timed reaction quiz.",
    },
  },
  "/articles": {
    zh: {
      title: "教程",
      shareTitle: "三阶魔方教程，公式符号与 PLL 六格观察法｜立方",
      description: "通过交互式魔方学习三阶魔方的转动符号和复原方法，观察左右两侧顶行的六格，识别 21 种 PLL。",
    },
    en: {
      title: "Tutorials",
      shareTitle: "3×3 Cube Tutorials – Notation and PLL Recognition | LiFang.io",
      description: "Learn how to read cube notation with interactive 3D examples and identify PLL cases using six stickers on two adjacent faces.",
    },
  },
  "/stats": {
    zh: { title: "魔方练习可视化统计", shareTitle: "魔方练习成绩统计｜立方", description: "查看个人最佳成绩、平均用时、阶段表现和练习趋势。" },
    en: { title: "Rubik's Cube Practice Statistics and Visualization", shareTitle: "Your Cube Statistics | LiFang.io", description: "Review personal bests, averages, phase times and practice trends." },
  },
  "/privacy": {
    zh: { title: "隐私政策", shareTitle: "隐私政策｜立方", description: "了解立方如何处理登录信息、练习记录、智能魔方数据与云端备份，以及如何管理和删除数据。" },
    en: { title: "Privacy policy", shareTitle: "Privacy policy | LiFang.io", description: "How LiFang.io handles sign-in details, practice records, smart cube data and cloud backups, and how to manage or delete your data." },
  },
  "/terms": {
    zh: { title: "服务条款", shareTitle: "服务条款｜立方", description: "了解立方的游客功能、账号使用、存档与备份、设备连接和内容使用规则。" },
    en: { title: "Terms of service", shareTitle: "Terms of service | LiFang.io", description: "Terms for using LiFang.io as a guest or with an account, including local profiles, cloud backups, connected devices and content." },
  },
  "/settings": {
    zh: { title: "设置", shareTitle: "魔方练习设置｜立方", description: "设置魔方外观、语言、计时偏好和个人数据同步。" },
    en: { title: "Settings", shareTitle: "Cube Settings | LiFang.io", description: "Manage cube appearance, language, timer preferences and data sync." },
  },
} satisfies Record<string, Record<Locale, { title: string; shareTitle: string; description: string }>>;

export const trainerLibrary = pages["/trainer"];

type PagePath = keyof typeof pages;

export const publicPaths = (Object.keys(pages) as PagePath[]).filter(
  (path) => path !== "/stats" && path !== "/settings",
);

export function siteUrl(path: string) {
  return path === "/" ? SITE_URL : new URL(path, SITE_URL).href;
}

export function localizedMetadata({
  path, locale, title, shareTitle, description, locales = SUPPORTED_LOCALES, noIndex = false, cover,
}: {
  path: string;
  locale: Locale;
  title: string;
  shareTitle: string;
  description: string;
  locales?: readonly Locale[];
  noIndex?: boolean;
  cover?: string;
}): Metadata {
  const canonical = siteUrl(localizedPath(path, locale));
  const languages = Object.fromEntries(locales.map((language) => [
    LANGUAGE_TAGS[language], siteUrl(localizedPath(path, language)),
  ]));
  const image = siteUrl(cover ?? "/practice.jpg");
  return {
    title: `${locale === "zh" ? "立方" : "LIFANG.IO"} | ${title}`,
    description,
    alternates: {
      canonical,
      ...(!noIndex && locales.length > 1 && {
        languages: { ...languages, "x-default": languages["zh-CN"] ?? canonical },
      }),
    },
    ...(noIndex && { robots: { index: false, follow: true } }),
    openGraph: {
      type: cover ? "article" : "website",
      siteName: "LiFang.io",
      url: canonical,
      locale: locale === "zh" ? "zh_CN" : "en_US",
      title: shareTitle,
      description,
      images: [image],
    },
    twitter: { card: "summary_large_image", title: shareTitle, description, images: [image] },
  };
}

export function pageMetadata(path: PagePath, locale: Locale) {
  return localizedMetadata({
    ...pages[path][locale], path, locale,
    noIndex: !publicPaths.some((publicPath) => publicPath === path),
  });
}
