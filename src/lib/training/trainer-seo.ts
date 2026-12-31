import type { Locale } from "@/lib/i18n/i18n";
import type { TrainerSpecialty } from "./trainer-routes";

export const trainerSeo = {
  f2l: {
    zh: { title: "F2L 专项练习｜三阶魔方前两层配对与插槽", description: "从 41 种 F2L 情形中挑选难点，连接智能魔方练习角棱配对与插槽。开启公式提示或专注模式，分别查看观察时间和复原用时。" },
    en: { title: "F2L Trainer – 41 Pairing and Insertion Cases", description: "Choose from 41 F2L cases and practice pairing corners and edges on a smart cube. Use algorithm hints or focus mode and compare recognition and execution times." },
  },
  oll: {
    zh: { title: "OLL 专项练习｜三阶魔方顶面定向训练", description: "从 57 种 OLL 情形中选择要练的顶面图案，连接智能魔方练习识别和顶面定向。切换观察角度，跟随公式提示练习并比较每轮用时。" },
    en: { title: "OLL Trainer – 57 Last Layer Orientation Cases", description: "Drill any of the 57 OLL cases on a smart cube. Recognize patterns from different angles, follow algorithm hints and track how long it takes to orient the last layer." },
  },
  pll: {
    zh: { title: "PLL 专项练习｜三阶魔方顶层排列训练", description: "从 21 种 PLL 情形中选择易混淆的组合，连接智能魔方练习顶层角块和棱块换位。比较观察与复原用时，找出识别或执行较慢的情形。" },
    en: { title: "PLL Trainer – 21 Last Layer Permutation Cases", description: "Choose from 21 PLL cases and practice permuting last-layer corners and edges on a smart cube. Compare recognition and execution times across rounds." },
  },
  "turn-recognition": {
    zh: { title: "魔方转动专项练习｜公式符号与转向识别", description: "根据随机出现的魔方公式符号，在智能魔方上做出对应转动。可加入中层和双层转动，练习顺逆时针判断，查看每组训练成绩。" },
    en: { title: "Cube Notation Trainer – Move Recognition Drills", description: "Read random move symbols and perform each turn on a smart cube. Practice clockwise and counterclockwise turns, add slice and wide moves, and review your results." },
  },
  "color-reaction": {
    zh: { title: "魔方颜色反应训练｜配色与方位判断", description: "根据魔方顶色和正面颜色，快速判断目标色在左面、背面还是右面。用键盘或点击作答，查看正确率、平均反应时间和错题。" },
    en: { title: "Cube Color Reaction Trainer – Color Scheme Quiz", description: "Use the top and front colors to decide whether the target color is on the left, back or right. Answer by keyboard or tap, then check your accuracy and reaction time." },
  },
} satisfies Record<TrainerSpecialty, Record<Locale, { title: string; description: string }>>;
