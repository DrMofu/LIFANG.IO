export type CfopMilestones = {
  cross: boolean;
  f2l: boolean;
  solvedSlots: number;
  oll: boolean;
  pll: boolean;
};

export const SOLVED_FACELETS = "UUUUUUUUURRRRRRRRRFFFFFFFFFDDDDDDDDDLLLLLLLLLBBBBBBBBB";
const FACE_STARTS = [0, 9, 18, 27, 36, 45];
export type F2lTargetSlot = "fl" | "fr" | "br" | "bl";

function faceSolved(facelets: string, start: number) {
  const center = facelets[start + 4];
  for (let i = start; i < start + 9; i++) {
    if (facelets[i] !== center) return false;
  }
  return true;
}

export function isSolvedFacelets(facelets: string | null) {
  if (!facelets || facelets.length !== SOLVED_FACELETS.length) return false;
  return FACE_STARTS.every((start) => faceSolved(facelets, start));
}

function stickersMatch(facelets: string, indexes: number[], centerIndex: number) {
  return indexes.every((index) => facelets[index] === facelets[centerIndex]);
}

function bottomCrossSolved(facelets: string) {
  return (
    stickersMatch(facelets, [28, 30, 32, 34], 31) &&
    facelets[25] === facelets[22] &&
    facelets[16] === facelets[13] &&
    facelets[43] === facelets[40] &&
    facelets[52] === facelets[49]
  );
}

function topCrossSolved(facelets: string) {
  return (
    stickersMatch(facelets, [1, 3, 5, 7], 4) &&
    facelets[19] === facelets[22] &&
    facelets[10] === facelets[13] &&
    facelets[37] === facelets[40] &&
    facelets[46] === facelets[49]
  );
}

// Each side of a slot has a middle edge, two possible corners, and a face center.
const F2L_SLOTS = {
  fl: [{ edge: 21, bottom: 24, top: 18, center: 22 }, { edge: 41, bottom: 44, top: 38, center: 40 }],
  fr: [{ edge: 23, bottom: 26, top: 20, center: 22 }, { edge: 12, bottom: 15, top: 9, center: 13 }],
  br: [{ edge: 14, bottom: 17, top: 11, center: 13 }, { edge: 48, bottom: 51, top: 45, center: 49 }],
  bl: [{ edge: 39, bottom: 42, top: 36, center: 40 }, { edge: 50, bottom: 53, top: 47, center: 49 }],
};
const slots = Object.values(F2L_SLOTS);

export function detectF2lTargetEdgeSolved(facelets: string | null, slot: F2lTargetSlot) {
  if (!facelets || facelets.length !== SOLVED_FACELETS.length) return false;
  return F2L_SLOTS[slot].every(({ edge, center }) => facelets[edge] === facelets[center]);
}

function solvedSlotCount(facelets: string, side: "top" | "bottom") {
  let count = 0;
  for (const slot of slots) {
    if (slot.every((part) => facelets[part.edge] === facelets[part.center]
      && facelets[part[side]] === facelets[part.center])) count++;
  }
  return count;
}

export function detectCfopMilestones(facelets: string | null): CfopMilestones {
  if (!facelets || facelets.length !== SOLVED_FACELETS.length) {
    return { cross: false, f2l: false, solvedSlots: 0, oll: false, pll: false };
  }

  const bottomCross = bottomCrossSolved(facelets);
  const topCross = topCrossSolved(facelets);
  const bottomSlots = bottomCross ? solvedSlotCount(facelets, "bottom") : 0;
  const topSlots = topCross ? solvedSlotCount(facelets, "top") : 0;
  const solvedSlots = Math.max(bottomSlots, topSlots);
  const oll = (bottomSlots === 4 && faceSolved(facelets, 0)) || (topSlots === 4 && faceSolved(facelets, 27));
  return {
    cross: bottomCross || topCross,
    f2l: solvedSlots === 4,
    solvedSlots,
    oll,
    pll: oll && isSolvedFacelets(facelets),
  };
}
