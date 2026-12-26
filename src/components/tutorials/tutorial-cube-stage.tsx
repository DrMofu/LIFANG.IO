"use client";

import { ChevronRight } from "lucide-react";
import { Fragment } from "react";
import { FormulaTopViewImage } from "@/components/cube/formula-cube-image";
import { useCubeAppearance } from "@/components/cube/cube-appearance-provider";
import { TutorialStaticCube } from "@/components/tutorials/tutorial-static-cube";
import type { CubeOrientation } from "@/lib/cube/cube-appearance";
import type { CubeFace } from "@/lib/cube/smart-cube";

type StageView = {
  facelets: string;
  cameraLatitude?: number;
};

type StageNote = {
  title: string;
  content: string;
  // Sticker center and label height in the 300 × 200 SVG coordinate system.
  x: number;
  y: number;
  lineY: number;
};

export type TutorialCubeStageProps = StageView & {
  left: StageNote;
  right: StageNote;
};

function StageCube({
  item,
  sizes = "(width <= 700px) 80px, 178px",
  faceColors,
  orientation,
}: {
  item: StageView;
  sizes?: string;
  faceColors: Record<CubeFace, string>;
  orientation: CubeOrientation;
}) {
  return (
    <TutorialStaticCube
      className="tutorial-stage-cube-render"
      formulaFacelets={item.facelets}
      cameraDistance={6.4}
      cameraLatitude={item.cameraLatitude}
      faceColors={faceColors}
      orientation={orientation}
      sizes={sizes}
    />
  );
}

export function TutorialCubeStage({ left, right, ...view }: TutorialCubeStageProps) {
  const { faceColors, orientation } = useCubeAppearance();
  const notes = [left, right];

  return (
    <figure className="tutorial-stage-figure">
      <div className="tutorial-stage-cube">
        <StageCube item={view} faceColors={faceColors} orientation={orientation} sizes="240px" />
        <svg viewBox="0 0 300 200" aria-hidden="true">
          {notes.map(({ x, y, lineY }, index) => {
            const path = `M${x} ${y} L${index === 0 ? 67 : 233} ${lineY} H${index === 0 ? 36 : 264}`;
            return (
              <g key={index}>
                <path d={path} stroke="white" strokeWidth="3" opacity="0.66" />
                <path d={path} stroke="currentColor" strokeWidth="1.5" />
                <circle cx={x} cy={y} r="5.2" stroke="white" strokeWidth="2" fill="currentColor" />
              </g>
            );
          })}
        </svg>
      </div>
      <figcaption>
        {notes.map(({ title, content, lineY }, index) => (
          <div key={index} style={{ top: lineY - 14 }}>
            <strong>{title}</strong>
            {content}
          </div>
        ))}
      </figcaption>
    </figure>
  );
}

export type TutorialFlowStep = StageView & {
  id: string;
  label: string;
  check: string;
};

export function TutorialSolveFlow({ steps }: { steps: TutorialFlowStep[] }) {
  const { faceColors, orientation } = useCubeAppearance();

  return (
    <ol className="tutorial-solve-flow" aria-label="复原流程">
      {steps.map(({ id, label, check, ...view }, index) => (
        <li key={id}>
          <a href={`#${id}`}>
            <StageCube item={view} faceColors={faceColors} orientation={orientation} />
            <strong>
              <span className="tutorial-solve-flow-number" aria-hidden="true">{index + 1}</span>
              {label}
            </strong>
            <small>{check}</small>
            <ChevronRight size={16} aria-hidden="true" />
          </a>
          <svg viewBox="0 0 62 18" aria-hidden="true">
            <path d="M2 9H60m-7-7 7 7-7 7" />
          </svg>
        </li>
      ))}
    </ol>
  );
}

const TOP_CROSS = "xuxuuuxux";
const CROSS_STEPS = ["xxxxuxxxx", "xuxuuxxxx", "xxxuuuxxx", TOP_CROSS];

export function TutorialTopCornerAlignment() {
  const { faceColors } = useCubeAppearance();

  return (
    <div className="tutorial-corner-alignment">
      {["两角相邻", "两角相对"].map((label, index) => (
        <figure key={label}>
          <div className="tutorial-cross-focus">
            <FormulaTopViewImage faceOnly transparentBackground facelets={TOP_CROSS} faceColors={faceColors} />
            <svg viewBox="0 0 120 120" fill="none" stroke="var(--stage-marker)" strokeWidth="4" aria-hidden="true">
              <circle cx="20" cy="20" r="12" />
              <circle cx="100" cy={index === 0 ? 20 : 100} r="12" />
            </svg>
          </div>
          <figcaption>
            <strong>{label}</strong>
            {index === 0 ? "只转 " : "做一次公式，再转 "}<code>U&apos;</code>
          </figcaption>
        </figure>
      ))}
    </div>
  );
}

export function TutorialTopCrossFocus() {
  const { faceColors } = useCubeAppearance();

  return (
    <div className="tutorial-cross-focus" role="img" aria-label="顶面中心格和上、下、左、右四格分别用圆圈标出">
      <FormulaTopViewImage faceOnly transparentBackground facelets="xxxxxxxxx" faceColors={faceColors} />
      <svg viewBox="0 0 120 120" fill="none" stroke="#FFE36A" strokeWidth="3.5" aria-hidden="true">
        {[1, 3, 4, 5, 7].map(index => (
          <circle key={index} cx={20 + (index % 3) * 40} cy={20 + Math.floor(index / 3) * 40} r="12" />
        ))}
      </svg>
    </div>
  );
}

export function TutorialTopCrossFlow() {
  const { faceColors } = useCubeAppearance();

  return (
    <div className="tutorial-top-cross" role="img" aria-label="顶面俯视：中心点、左上折角、横线、十字">
      {CROSS_STEPS.map((facelets, index) => (
        <Fragment key={facelets}>
          {index > 0 && <span>→</span>}
          <FormulaTopViewImage faceOnly transparentBackground facelets={facelets} faceColors={faceColors} />
        </Fragment>
      ))}
    </div>
  );
}
