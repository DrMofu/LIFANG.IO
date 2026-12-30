import { wristDuration, wristSource } from "./wrist-pace";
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

// A written inverse can be played as a positive half turn and a quarter turn.
// Sample both baked strokes, but keep one cursor, one seek target and one token.
function groupTripleTurns(clip: FingertrickClip, moves: readonly string[], method: string): FingertrickClip {
  const steps = [];
  const mapping: { index: number; offset: number; scale: number }[] = [];
  for (const [index, move] of moves.entries()) {
    const a = clip.steps[mapping.length], b = clip.steps[mapping.length + 1];
    if (a?.notation === move) {
      steps.push(a);
      mapping.push({ index, offset: 0, scale: 1 });
      continue;
    }
    const face = move[0];
    if ((move !== face + "'" && move !== face + "3") || a?.turn !== face + "2" || b?.turn !== face ||
        a.notation !== a.turn || b.notation !== b.turn || a.turnEnd != null || b.turnEnd != null ||
        a.phases?.length !== 1 || b.phases?.length !== 1 || b.symbol.includes(" ")) {
      throw Error("No matching fingering for " + method);
    }
    const turn = face + "3";
    // The physical half turn stays continuous. Written relays list one driver per quarter.
    const start = a.symbol.lastIndexOf("(");
    const wrist = a.symbol.slice(start + 1, -1);
    const last = b.symbol.slice(2, -1);
    const continuous = wrist === last && /^[LR]0$/.test(wrist);
    const drivers = continuous ? wrist : [wrist, wrist, last].join(",");
    const symbol = a.symbol.slice(0, start - 2) + turn + "(" + drivers + ")";
    const phases = continuous ? a.phases : [a.phases[0], a.phases[0], b.phases[0]];
    steps.push({ ...a, notation: turn, turn, symbol, end: b.end, phases, estimated: a.estimated || b.estimated });
    mapping.push({ index, offset: 0, scale: 2/3 }, { index, offset: 2/3, scale: 1/3 });
  }
  if (mapping.length !== clip.steps.length) throw Error("No matching fingering for " + method);
  return { ...clip, steps, sample(time) {
    const frame = clip.sample(time);
    const { index, offset, scale } = mapping[frame.stepIndex];
    return { ...frame, stepIndex: index, turnProgress: offset + scale * frame.turnProgress };
  }};
}

export function createClip(pack: MotionPack, { method, moves, take = 0 }: PlaybackRequest): FingertrickClip {
  const routes = pack.methods[method];
  const route = routes?.[take];
  if (!route) throw Error("No matching fingering for " + method);
  const clip = createRouteClip(pack, route, moves, method);
  return routes.length > 1 ? { ...clip, takeNames: routes.map(r => r.name ?? "") } : clip;
}

function createRouteClip(pack: MotionPack, route: MotionPack["methods"][string][number], moves: readonly string[], method: string) {
  if (!route.leftOnly && route.steps.length > moves.length) {
    return groupTripleTurns(createPairedClip(pack, route), moves, method);
  }
  if (moves.length !== route.steps.length || route.steps.some((s, i) => s.notation !== moves[i])) {
    throw Error("No matching fingering for " + method);
  }
  if (route.leftOnly) return leftH(route);
  return createPairedClip(pack, route);
}

function createPairedClip(pack: MotionPack, route: Route): FingertrickClip {
  const turns = route.steps.map((step, i) => {
    const clip = pack.clips[step.clip];
    const sections = clip.sections.slice();
    const incoming = pack.joins[route.joins[i - 1]], outgoing = pack.joins[route.joins[i]];
    if (incoming) {
      // Continuous wrist turns carry the reach into contact before the cut.
      const count = incoming.entry.slopeIn ? sections.findIndex(s => s.stage >= 0) + 1 : 1;
      sections.splice(0, count, incoming.entry);
    }
    if (outgoing) sections[sections.length - 1] = outgoing.exit;
    return splitTurn({ ...clip, sections });
  });
  // Move later markers by the saved duration without changing the packed route,
  // preparation intervals, parallel grips or the following quarter turn.
  const continuous = turns.map(({move}, i) => !!(move.slopeOut && turns[i+1]?.move.slopeIn));
  let saved = 0;
  const shift = (g: Route["steps"][number]["grips"][number]) =>
    ({ ...g, start: g.start - saved, end: g.end - saved });
  const steps = route.steps.map((s, i) => {
    if (!saved && !continuous[i]) return s;
    const start = s.start - saved, contact = s.contact - saved, grips = s.grips.map(shift);
    const turnEnd = s.turnEnd === undefined ? undefined : s.turnEnd - saved;
    if (continuous[i]) saved += (1 - wristDuration) * (s.end - s.contact);
    return { ...s, start, contact, grips, turnEnd, end: s.end - saved };
  });
  const tail = saved ? route.tail?.map(shift) : route.tail;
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
  const duration = tail?.at(-1)?.end ?? turnEnd;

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
      if (tail?.length && time > turnEnd) {
        const first = tail[0];
        const grip = tail.find(g => time <= g.end) ?? tail.at(-1)!;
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
        const progress = curveProgress(turns[i].move.progress, (time - step.contact) / (step.turnEnd! - step.contact), turns[i].move);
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
      const phase = (time - step.contact) / (step.end - step.contact);
      // A shortened bottom turn keeps unit velocity at both handoffs.
      // Match the Lab's eased source time for the cube and all joint tracks.
      const tempo = (step.end - step.contact) / turns[i].move.duration;
      const u = continuous[i] ? wristSource(phase)
        : tempo < 1 - 1e-9 && /^D[2']?$/.test(step.turn) ? transferTime(phase, tempo, 1) : phase;
      const progress = curveProgress(turns[i].move.progress, u, turns[i].move);
      const pose = mix(read(i, true, u), laneTime(beats[i], true, u));
      return frame(i, progress, resume(bridge(pose, i, true, u)), lights(step, progress, time, pack.baseRate));
    },
  };
}
