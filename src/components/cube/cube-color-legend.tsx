"use client";

import { useCubeAppearance } from "@/components/cube/cube-appearance-provider";
import { useClientReady } from "@/lib/browser/client-ready";
import { COLOR_LABEL, COLOR_PALETTES, getFaceColors } from "@/lib/cube/cube-appearance";
import type { CubeFace } from "@/lib/cube/smart-cube";
import { useLanguage } from "@/components/i18n/language-provider";
import type { MessageKey } from "@/lib/i18n/i18n-messages";

const WHITE_SWATCHES = new Set(Object.values(COLOR_PALETTES).map(({ colors }) => colors.white));

const CUBE_FACE_LEGEND: Array<{ face: CubeFace; labelKey: MessageKey }> = [
  { face: "U", labelKey: "cube.face.u" },
  { face: "F", labelKey: "cube.face.f" },
  { face: "R", labelKey: "cube.face.r" },
  { face: "D", labelKey: "cube.face.d" },
  { face: "B", labelKey: "cube.face.b" },
  { face: "L", labelKey: "cube.face.l" },
];

type CubeColorLegendProps = {
  faceColors: Record<CubeFace, string>;
  className?: string;
  "aria-label"?: string;
};

export function CubeColorLegend({ faceColors, className, "aria-label": ariaLabel }: CubeColorLegendProps) {
  const ready = useClientReady();
  const { t } = useLanguage();
  return (
    <div className={["legend-grid", className].filter(Boolean).join(" ")} aria-label={ariaLabel}>
      {CUBE_FACE_LEGEND.map(({ face, labelKey }) => (
        <div key={face} className="lg-row">
          <span
            className="lg-sw"
            data-white={ready && WHITE_SWATCHES.has(faceColors[face]) ? "" : undefined}
            style={{ backgroundColor: ready ? faceColors[face] : undefined }}
          />
          <span className="lg-label">{t(labelKey)}</span>
        </div>
      ))}
    </div>
  );
}

export function CubeFaceLabel({ face }: { face: CubeFace }) {
  const { orientation, faceColors } = useCubeAppearance();
  const ready = useClientReady();
  const { t } = useLanguage();
  const color = getFaceColors(orientation)[face];

  return (
    <span className="cube-inline-face" role="img" aria-label={ready ? `${face} ${t(COLOR_LABEL[color])}` : face}>
      <span className="cube-inline-face-swatch" style={{ background: ready ? faceColors[face] : undefined }} aria-hidden="true" />
    </span>
  );
}
