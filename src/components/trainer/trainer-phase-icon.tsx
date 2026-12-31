import { memo } from "react";
import { Redo, Undo } from "lucide-react";
import { FormulaCubeImage, FormulaTopViewImage } from "@/components/cube/formula-cube-image";
import { COLOR_HEX } from "@/lib/cube/cube-appearance";
import type { TrainerSpecialty } from "@/lib/training/trainer-session-model";

const iconColors = {
  U: "#f4f7ff", R: "#d6e1f4", F: "#e6edf9",
  D: COLOR_HEX.yellow, L: "#609eff", B: "#3678ea",
};

// In U/R/F order, color the FR edge and DFR corner on both visible sides.
const iconFacelets = {
  "color-reaction": "DDDDDDDDD" + "RRRRRRRRR" + "FFFFFFFFF",
  f2l: "UUUUUUUUU" + "RRRBRRBRR" + "FFFFFLFFL",
  oll: "UDUDDDUDU",
  pll: "DDDDDDDDD",
  "turn-recognition": "UUUUUUUUU" + "RRRRRRRRR" + "FFFFFFFFF",
};

const colorIcon = { ...iconColors, R: COLOR_HEX.orange, F: COLOR_HEX.green };

export const TrainerPhaseIcon = memo(function TrainerPhaseIcon({ phase }: { phase: TrainerSpecialty }) {
  const facelets = iconFacelets[phase];
  return (
    <span className="trainer-phase-icon" aria-hidden="true">
      {phase === "oll" || phase === "pll" ? (
        <FormulaTopViewImage faceOnly transparentBackground cubeStyle="classic" facelets={facelets} faceColors={iconColors} />
      ) : (
        <FormulaCubeImage className="trainer-phase-cube" cubeStyle="classic" facelets={facelets} faceColors={phase === "color-reaction" ? colorIcon : iconColors} />
      )}
      {phase === "pll" && <>
        <Undo className="trainer-swap-top" size={16} strokeWidth={3} />
        <Undo className="trainer-swap-bottom" size={16} strokeWidth={3} />
      </>}
      {phase === "turn-recognition" && <Redo className="trainer-turn-arrow" size={40} strokeWidth={2} />}
    </span>
  );
});
