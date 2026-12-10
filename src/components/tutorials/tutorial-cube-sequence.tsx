"use client";

import { useLanguage } from "@/components/i18n/language-provider";
import { Fragment } from "react";
import { useCubeAppearance } from "@/components/cube/cube-appearance-provider";
import { TutorialStaticCube } from "@/components/tutorials/tutorial-static-cube";
import { MoveToken } from "@/components/ui/move-token";

export type TutorialCubeSequenceProps = {
  cubes: {
    facelets: string;
    cameraLatitude?: number;
    cameraLongitude?: number;
  }[];
  transitions: string[];
  content?: string;
};

export function TutorialCubeSequence({ cubes, transitions, content }: TutorialCubeSequenceProps) {
  const { t } = useLanguage();
  const { faceColors, orientation } = useCubeAppearance();

  return (
    <figure className="tutorial-cube-sequence">
      <div className="tutorial-cube-sequence-scroll" tabIndex={0} aria-label={t("魔方转动过程")}>
        <div className="tutorial-cube-sequence-track">
          {cubes.map(({ facelets, cameraLatitude = 25, cameraLongitude = 35 }, index) => (
            <Fragment key={index}>
              {index > 0 ? (
                <div className={`tutorial-cube-sequence-transition${transitions[index - 1].includes(" ") ? " tutorial-cube-sequence-transition-formula" : ""}`}>
                  {transitions[index - 1].includes(" ")
                    ? <span>{transitions[index - 1]}</span>
                    : <MoveToken move={transitions[index - 1]} />}
                  <svg aria-hidden="true">
                    <line x1="2" y1="10" x2="100%" y2="10" />
                    <svg x="100%" width="12" height="20" overflow="visible">
                      <path d="M-8 3l8 7-8 7" />
                    </svg>
                  </svg>
                </div>
              ) : null}
              <div className="tutorial-cube-sequence-cube" role="img" aria-label={`${t("魔方状态")} ${index + 1}`}>
                <TutorialStaticCube
                  formulaFacelets={facelets}
                  faceColors={faceColors}
                  orientation={orientation}
                  cameraDistance={6.4}
                  cameraLatitude={cameraLatitude}
                  cameraLongitude={cameraLongitude}
                  sizes="(width <= 700px) 24vw, 160px"
                />
              </div>
            </Fragment>
          ))}
        </div>
      </div>
      {content ? <figcaption>{content}</figcaption> : null}
    </figure>
  );
}
