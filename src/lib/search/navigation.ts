import type { MessageKey } from "@/lib/i18n/i18n-messages";
import type { PracticeMode, TimingMode } from "@/lib/training/practice-preferences";

export const NAV: Array<{ href: string; labelKey: MessageKey; icon: string }> = [
  { href: "/practice", labelKey: "nav.practice", icon: "practice" },
  { href: "/trainer", labelKey: "nav.trainer", icon: "trainer" },
  { href: "/formulas", labelKey: "nav.formulas", icon: "cube" },
  { href: "/articles", labelKey: "nav.tutorials", icon: "tutorials" },
  { href: "/stats", labelKey: "nav.stats", icon: "stats" },
  { href: "/settings", labelKey: "nav.settings", icon: "settings" },
];

export const practiceEntries = {
  scramble: ["打乱练习", "Scramble practice", "打乱", "还原"],
  free: ["自由练习", "Free practice", "自由模式", "自由打乱"],
  timer: ["纯计时器", "Manual timer", "普通魔方", "手动计时", "空格计时", "spacebar"],
  "smart-cube": ["智能魔方练习", "Smart cube practice", "蓝牙魔方", "bluetooth"],
  daily: ["每日测试", "Daily test", "每日挑战", "今日测试", "daily challenge"],
} satisfies Record<PracticeMode | TimingMode | "daily", string[]>;
