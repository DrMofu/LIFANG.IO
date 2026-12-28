import { sectionSampler, jointChannels, type Clip, type Section } from "./clip";
import type { Side } from "../playback";
import type { Route } from "./pack";

export const seconds = (parts: Section[]) => parts.reduce((total, p) => total + p.duration, 0);

export function splitTurn(clip: Clip) {
  const parts = clip.sections;
  const i = parts.findIndex(part => part.stage >= 0);
  if (i < 0 || parts[i].progress.at(-1) !== 1) throw Error("自研模型缺少完整转层");
  return { clip, before: parts.slice(0, i), move: parts[i], after: parts.slice(i + 1) };
}

function driver(clip: Clip, previous?: { hand: Side; mask: number }) {
  let drivers = clip.phases.flat();
  const hand = drivers[0]?.hand;
  if (!hand || drivers.some(d => d.hand !== hand)) return;
  // Only the opposite hand can prepare a wrist-led relay as a whole.
  // Keep the wrist out of the digit mask and never lend it to a same-hand reach.
  const [first, ...rest] = clip.phases;
  if (previous?.mask && previous.hand !== hand && first.length === 1 && first[0].digit === 0 &&
      rest.length && rest.every(phase => phase.length && phase.every(d => d.digit > 0))) {
    drivers = rest.flat();
  }
  if (drivers.every(d => d.digit > 0))
    return { hand, mask: drivers.reduce((m, d) => m | (1 << (d.digit - 1)), 0) };
  if (drivers.every(d => !d.digit) && /^[RrLl]/.test(clip.turn)) return { hand, mask: 0 };
}

// Use the post-join splines. A wrist can already carry the previous release
// or part of the next reach. Neither case is a stationary passive hand.
export function handoff(base: Route, turns: ReturnType<typeof splitTurn>[], i: number) {
  if (i < 1 || base.steps[i].grips.length) return;
  const a = turns[i - 1], b = turns[i];
  const out = driver(a.clip), incoming = driver(b.clip, out);
  if (!out || !incoming?.mask || (!out.mask && a.after.length)) return;
  const H = out.hand, K = incoming.hand;
  const transfer = a.after.concat(b.before);
  const T = seconds(transfer);
  const first = a.move, last = b.move;
  const kind = H !== K ? (out.mask ? "alternate" : "wrist") : (out.mask ? "digits" : "wristDigit");
  if (H === K) {
    // Never borrow a joint from a double flick (including its second pad).
    // A wrist already joined to this very reach has a nonzero cut velocity.
    if (out.mask & incoming.mask || (!out.mask && first.after)) return;
  }
  // A shared palm still needs time to traverse its bridge. Limit its
  // playback rate by leaving at least half the original gap.
  const limit = Math.min(T, first.duration, last.duration) / (H === K ? 2 : 1);
  if (!(limit > 0) || transfer.some(s => s.stage >= 0)) return;
  return { kind, H, K, releaseMask: out.mask, reachMask: incoming.mask, first, last,
    transfer, T, limit };
}

type Pair = NonNullable<ReturnType<typeof handoff>>;

// The extent of a changed curve and the actual time saving are distinct.
// Reserve both in the formula planner, including the ramps back to unit speed.
export function windowFor(pair: Pair, n: number) {
  const shift = pair.limit * n / 8;
  const advance = pair.kind === "alternate" ? shift :
    pair.kind === "wrist" ? pair.first.duration : pair.first.duration / 2;
  const recover = pair.H !== pair.K ? shift : pair.releaseMask ? pair.last.duration / 2 : 0;
  return { ...pair, shift, advance, recover, gap: pair.T - shift };
}

type Window = ReturnType<typeof windowFor>;

// One digit per boundary. Older alternating-hand codes retain their meaning.
export function preparationWindows(base: Route, turns: ReturnType<typeof splitTurn>[], code = "") {
  if (code && (code.length !== turns.length - 1 || /[^0-8]/.test(code)))
    throw Error("自研模型双手排程格式异常");
  let previous = 0;
  return turns.map((_, i) => {
    const n = Number(code[i - 1] ?? 0);
    if (!n) { previous = 0; return; }
    const pair = handoff(base, turns, i);
    if (!pair) throw Error("自研模型双手排程与指法不符");
    const w = windowFor(pair, n);
    if (previous + w.advance > pair.first.duration + 1e-9) throw Error("同一只手不能同时回收和准备");
    previous = w.recover;
    return w;
  });
}

function ramp(x: number) {
  return x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x);
}

// t = 0 at the end of the old turn. Return times on the original path
// (negative in the old turn, 0..T in the bridge, >T in the new turn).
export function channelTimes(w: Window, t: number) {
  const { shift, gap, T, advance, recover } = w;
  const reach = t + shift * (w.kind === "alternate" ? 1 : ramp(1 + t / advance));
  const release = t + (w.H === w.K && recover ? shift * ramp((t - gap) / recover) : 0);
  const shared = t <= 0 ? t : t >= gap ? t + shift : t * T / gap;
  return { reach, release, shared };
}

export function sampleParts(parts: Section[], time: number, read: ReturnType<typeof sectionSampler>) {
  for (const part of parts) {
    if (time <= part.duration) return read(part, Math.max(0, time / part.duration));
    time -= part.duration;
  }
  return read(parts.at(-1)!, 1);
}

// Keep the wrist and supporting digits on their common clock. Moving only
// the three local rotations of each free finger preserves its bone lengths.
export function staggerSampler(main = sectionSampler()) {
  const early = sectionSampler();
  let late: ReturnType<typeof sectionSampler> | undefined;
  function at(w: Window, t: number, read: ReturnType<typeof sectionSampler>) {
    if (t <= 0) return read(w.first, Math.max(0, 1 + t / w.first.duration));
    if (t >= w.T) return read(w.last, Math.min(1, (t - w.T) / w.last.duration));
    return sampleParts(w.transfer, t, read);
  }
  return (w: Window, t: number) => {
    const { shared, release, reach } = channelTimes(w, t);
    const { H, K } = w;
    if (H !== K) {
      const a = at(w, release, main), b = at(w, reach, early);
      return { ...(t <= 0 ? a : b), [H]: a[H], [K]: b[K] };
    }
    const base = at(w, shared, main);
    const prep = t < w.gap ? at(w, reach, early)[K] : undefined;
    // A third scratch frame is only needed during a same-hand handoff.
    const back = w.releaseMask && t > 0 ? at(w, release, late ??= sectionSampler())[H] : undefined;
    const joints = { ...base[H].joints };
    for (const [i, name] of jointChannels[H].entries()) {
      const mask = 1 << Math.floor(i / 3);
      if (prep && (w.reachMask & mask)) joints[name] = prep.joints[name];
      if (back && (w.releaseMask & mask)) joints[name] = back.joints[name];
    }
    return { ...base, [H]: { wrist: base[H].wrist, joints } };
  };
}
