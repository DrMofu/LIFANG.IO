"use client";

import { useEffect, useState } from "react";
import { useLanguage } from "@/components/i18n/language-provider";
import { PracticeCollapsibleCard } from "@/components/practice/practice-settings-card";
import { SOLVED_FACELETS } from "@/lib/cube/cube-state";
import { applyMovesToFacelets, FACELET_ORDER } from "@/lib/cube/facelets-pattern";
import type { CubeFace } from "@/lib/cube/smart-cube";

const NET = {
  U: [1, 0],
  L: [0, 1], F: [1, 1], R: [2, 1], B: [3, 1],
  D: [1, 2],
};

export function PracticeScramblePreview({ moves, faceColors, isSmallScreen }: {
  isSmallScreen: boolean;
  moves: string[];
  faceColors: Record<CubeFace, string>;
}) {
  const { t } = useLanguage();
  const [preview, setPreview] = useState<{ moves: string[]; facelets: string } | null>(null);

  useEffect(() => {
    let active = true;
    applyMovesToFacelets(SOLVED_FACELETS, moves).then(facelets => {
      if (active) setPreview({ moves, facelets });
    }).catch(error => console.error("Scramble preview failed", error));
    return () => { active = false; };
  }, [moves]);

  const facelets = preview?.moves === moves ? preview.facelets : "";
  const net = (
    <svg className="scramble-preview-net" viewBox="-1 -1 258 192" role="img" aria-label={t("打乱图")}>
      {Object.entries(NET).map(([face, [x, y]]) => {
        const offset = FACELET_ORDER.indexOf(face) * 9;
        return (
          <g key={face} transform={`translate(${x * 66} ${y * 66})`}>
            {facelets.slice(offset, offset + 9).split("").map((color, i) => (
              <rect key={i} x={i % 3 * 20} y={Math.floor(i / 3) * 20} width="18" height="18" rx="3.6"
                fill={faceColors[color as CubeFace]} stroke="#253656" strokeOpacity=".25" />
            ))}
          </g>
        );
      })}
    </svg>
  );

  if (isSmallScreen) {
    return (
      <div className="scramble-preview-panel ui-info-panel">
        <div className="practice-title-line">
          <span className="practice-card-title">{t("打乱图")}</span>
          <span className="practice-kicker" aria-hidden="true">PREVIEW</span>
        </div>
        {net}
      </div>
    );
  }

  return (
    <PracticeCollapsibleCard
      className="scramble-preview-panel"
      title={t("打乱图")}
      kicker="PREVIEW"
      storageKey="cube-practice-scramble-preview-collapsed"
    >
      {net}
    </PracticeCollapsibleCard>
  );
}
