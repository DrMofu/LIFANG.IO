import { curveProgress, sectionSampler } from "./clip";
import type { LeftRoute } from "./pack";
import type { FingertrickClip } from "../playback";

// The same finger repeats a quarter stroke. Its return overlaps the last
// part of the turn. The final step cuts the return at the last cube motion.
export function leftH(route: LeftRoute): FingertrickClip {
  const { steps, stride } = route;
  const duration = steps.at(-1)!.end;
  const read = sectionSampler(true);
  return {
    verified: route.verified === true,
    steps, duration,
    sample(time) {
      if (!Number.isFinite(time)) throw RangeError("Expected finite seconds");
      time = Math.max(0, Math.min(duration, time));
      const stepIndex = steps.findIndex(step => time <= step.end);
      const step = steps[stepIndex], top = step.turn.startsWith("U");
      const key = step.turn.replace("2", "");
      const strokeData = key === "R" || key === "R'" || key === "U" || key === "U'" ? route[key] : undefined;
      if (!strokeData) throw Error("Missing left-hand stroke " + step.turn);
      const { L, progress, release, lead = 0, seconds = route.seconds } = strokeData;
      const count = step.phases!.length;
      const tick = Math.max(0, (time - step.contact) / seconds);
      const stroke = Math.min(count - 1, Math.floor(tick / stride));
      const local = Math.min(stride, tick - stroke * stride);
      const t = local / stride;
      const turnProgress = (stroke + curveProgress(progress, t)) / count;
      const strength = time < step.contact ? 0 : Math.max(0, Math.min(1, local - lead + 1, release - local));
      const hands = read({ hands: { L, R: [] }, duration: stride * seconds, progress, stage: 0 }, t);
      return { stepIndex, turnProgress, leftOnly: true, hands: structuredClone(hands),
        light: { L: { [top ? "index" : "little"]: strength }, R: {} } };
    },
  };
}
