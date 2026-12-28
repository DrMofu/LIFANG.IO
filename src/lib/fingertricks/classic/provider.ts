import { leftH } from "./left-h";
import { MathUtils } from "three";
import { assetLoader } from "../assets";
import type { FingertrickClip, HandPose, PlaybackFrame, PlaybackProvider, PlaybackRequest, Transform } from "../playback";
import { bridgeSampler, curveProgress, sectionSampler, type Section } from "./clip";
import { beatSampler, buildBeats, laneProgram, laneSampler, laneTime, transferTime } from "./lanes";
import { openMotionPack, type MotionPack, type Route } from "./pack";
import { preparationWindows, sampleParts, seconds, splitTurn } from "./preparation";

const loadPack = assetLoader(process.env.FINGERTRICK_MOTION ?? "classic-v2.bin.br", bytes => openMotionPack(new Uint8Array(bytes)));

export const loadClassic: PlaybackProvider = async request => {
  const pack = await loadPack(request.signal);
  request.signal?.throwIfAborted();
  return createClip(pack, request);
};

function lights(step: Route["steps"][number], progress: number, time: number, baseRate: number) {
  const light: NonNullable<PlaybackFrame["light"]> = { L: {}, R: {} };
  const strength = MathUtils.smoothstep(Math.min(time - step.contact, (step.turnEnd ?? step.end) - time), 0, .11 / baseRate);
  // A wrist has no contact sticker. Start the finger at the exact handoff.
  const wrist = step.relay && !step.light.length;
  if (wrist && progress < .5) return light;
  const mix = wrist ? 1 : step.relay ? MathUtils.smoothstep(progress, .45, .55) : 0;
  for (const [side, digit] of step.light) light[side][digit] = strength * (1 - mix);
  for (const [side, digit] of step.relay ?? []) {
    light[side][digit] = (light[side][digit] ?? 0) + strength * mix;
  }
  return light;
}

// Section samplers reuse their workspaces and share fixed bind channels.
// A consumer can retain or edit a sampled frame without affecting later seeks.
function copyTransform({ position, quaternion, scale }: Transform): Transform {
  return { position: position.slice(), quaternion: quaternion.slice(), scale: scale.slice() };
}

function snapshot({ wrist, joints }: HandPose): HandPose {
  const bones: HandPose["joints"] = {};
  for (const name in joints) bones[name] = copyTransform(joints[name]);
  return { wrist: copyTransform(wrist), joints: bones };
}

function frame(index: number, progress: number, pose: PlaybackFrame["hands"], light?: PlaybackFrame["light"]): PlaybackFrame {
  return { stepIndex: index, turnProgress: progress, hands: { L: snapshot(pose.L), R: snapshot(pose.R) }, light };
}

export function createClip(pack: MotionPack, { method, moves, take = 0 }: PlaybackRequest): FingertrickClip {
  const route = pack.methods[method]?.[take];
  if (!route || moves.length !== route.steps.length || route.steps.some((s, i) => s.notation !== moves[i])) {
    throw Error("No matching fingering for " + method);
  }
  if (route.leftOnly) return leftH(route);
  const { steps } = route;
  const turns = steps.map((step, i) => {
    const clip = pack.clips[step.clip];
    const sections = clip.sections.slice();
    const incoming = pack.joins[route.joins[i - 1]], outgoing = pack.joins[route.joins[i]];
    if (incoming) sections[0] = incoming.entry;
    if (outgoing) sections[sections.length - 1] = outgoing.exit;
    return splitTurn({ ...clip, sections });
  });
  const breaks = steps.map(s => s.grips.length > 0);
  const windows = preparationWindows(route, turns, route.preparation);
  const beats = buildBeats(turns, windows, breaks);
  const program = laneProgram(beats, breaks, route.lanes ?? []);
  const sample = sectionSampler();
  const changes = new Map(route.parallel?.map(p => [p.index, p]));
  const overlay = sectionSampler();
  const bridge = bridgeSampler(route.bridges);
  const read = beatSampler(beats, sample), mix = laneSampler(beats, program);
  const free = (parts: Section[], phase: number) => sampleParts(parts, seconds(parts) * phase, sample);
  const turnEnd = steps.at(-1)!.end;
  const duration = route.tail?.at(-1)?.end ?? turnEnd;

  function approach(i: number, time: number) {
    const { grips, start, contact } = steps[i];
    const release = turns[i - 1]?.after ?? [];
    if (grips.length && time < grips[0].start && release.length) {
      return free(release, (time - start) / (grips[0].start - start));
    }
    for (const grip of grips) {
      if (time < grip.end) return free(pack.clips[grip.clip].sections, (time - grip.start) / (grip.end - grip.start));
    }
    const span = contact - (grips.at(-1)?.end ?? start);
    const phase = 1 - (contact - time) / span;
    if (!i || breaks[i]) {
      const parts = grips.length ? turns[i].before : release.concat(turns[i].before);
      return parts.length ? free(parts, phase) : sample(turns[i].move, 0);
    }
    const beat = beats[i];
    const u = beat.gap ? transferTime(phase, span, beat.gap) / beat.gap : 0;
    return mix(read(i, false, u), laneTime(beat, false, u));
  }

  return {
    verified: route.verified === true,
    steps: steps.map((step, i) => ({ ...step, phases: turns[i].clip.phases })),
    duration,
    sample(seconds) {
      if (!Number.isFinite(seconds)) throw RangeError("Expected finite seconds");
      const time = MathUtils.clamp(seconds, 0, duration);
      if (route.tail?.length && time > turnEnd) {
        const first = route.tail[0];
        const grip = route.tail.find(g => time <= g.end) ?? route.tail.at(-1)!;
        const pose = time < first.start
          ? free(turns.at(-1)!.after, (time - turnEnd) / (first.start - turnEnd))
          : free(pack.clips[grip.clip].sections, (time - grip.start) / (grip.end - grip.start));
        return frame(steps.length - 1, 1, pose);
      }
      const i = steps.findIndex(s => time <= s.end);
      const step = steps[i];
      const change = changes.get(i);
      if (change && time >= step.grips[0].start) {
        const start = step.grips[0].start;
        const pose = overlay(change.section, (time - start) / (step.end - start));
        if (time < step.contact || time > step.turnEnd!) return frame(i, Number(time >= step.contact), pose);
        const progress = curveProgress(turns[i].move.progress, (time - step.contact) / (step.turnEnd! - step.contact));
        return frame(i, progress, pose, lights(step, progress, time, pack.baseRate));
      }
      const prior = changes.get(i - 1);
      function resume(pose: PlaybackFrame["hands"]) {
        if (!prior?.resume || (!prior.through && time >= step.contact)) return pose;
        const u = (time - step.start) / ((prior.through ? step.end : step.contact) - step.start);
        return { ...pose, [prior.side]: overlay(prior.resume, u)[prior.side] };
      }
      if (time < step.contact) {
        const u = (time - step.start) / (step.contact - step.start);
        return frame(i, 0, resume(bridge(approach(i, time), i, false, u)));
      }
      const u = (time - step.contact) / (step.end - step.contact);
      const progress = curveProgress(turns[i].move.progress, u);
      const pose = mix(read(i, true, u), laneTime(beats[i], true, u));
      return frame(i, progress, resume(bridge(pose, i, true, u)), lights(step, progress, time, pack.baseRate));
    },
  };
}
