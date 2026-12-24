// One lane per wrist / digit. The full-hand IK solution supplies both the
// moving base and the local departure / arrival poses. Never move a tip in
// world space independently of its phalanges.
import { Quaternion } from "three";
import { jointChannels, sectionSampler, type Section } from "./clip";
import type { HandPose as Pose } from "../playback";
import rest from "../rest.json";
import { sampleParts, seconds, staggerSampler, type splitTurn, type preparationWindows } from "./preparation";

type Turn = ReturnType<typeof splitTurn>;
type Handoff = ReturnType<typeof preparationWindows>[number];
type Frame = ReturnType<ReturnType<typeof sectionSampler>>;
export type Beat = {
  move: Section; transfer: Section[]; window?: Handoff; turn: string;
  start: number; end: number; gap: number; locks: number; drives: number;
};
export const sideOf = (lane: number) => lane < 6 ? "L" : "R";
export const laneCount = 12;

export function buildBeats(turns: Turn[], windows: Handoff[], breaks: boolean[]) {
  let end = 0;
  return turns.map(({ clip, move, before }, i): Beat => {
    const transfer = i && !breaks[i] ? turns[i-1].after.concat(before) : [];
    const window = windows[i], gap = window?.gap ?? seconds(transfer);
    const start = end + gap;
    end = start + move.duration;
    let drives = 0, locks = 0;
    for (const d of clip.phases.flat()) {
      const wrist = d.hand === "L" ? 0 : 6;
      drives |= 1 << (wrist + d.digit);
      // A finger's force point depends on its whole wrist. Reserve both
      // digits throughout a double flick, including the interval at 90°.
      locks |= 1 << wrist;
      if (!d.digit && !/^[RrLl]/.test(clip.turn)) locks |= 63 << wrist;
    }
    if (!drives) locks = 4095;
    if (clip.stance) locks |= 1 << (clip.stance === "L" ? 1 : 7);
    return { move, transfer, window, turn: clip.turn, start, end, gap, drives, locks: locks | drives };
  });
}

export function beatSampler(beats: Beat[], read = sectionSampler()) {
  const stagger = staggerSampler(read);
  return (i: number, turn: boolean, u: number) => {
    const beat = beats[i], w = beat.window;
    if (!turn) {
      if (w) return stagger(w, u * w.gap);
      if (!beat.transfer.length) return read(beat.move, 0);
      return sampleParts(beat.transfer, u * beat.gap, read);
    }
    const elapsed = u * beat.move.duration, remaining = (1-u) * beat.move.duration;
    if (w && elapsed < w.recover) return stagger(w, w.gap + elapsed);
    const next = beats[i+1]?.window;
    if (next && remaining < next.advance) return stagger(next, -remaining);
    return read(beat.move, u);
  };
}

// The master follows the exact cube angle. Only the free-lane blend clocks
// ease to zero velocity at turn boundaries, so an inserted YUBI wait never
// freezes a moving blend. An interval can cover several turns and gaps.
const smooth = (x: number) => x*x*(3-2*x);
export function laneTime(beat: Beat, turn: boolean, u: number) {
  return turn ? beat.start + smooth(u) * beat.move.duration : beat.start - (1-smooth(u))*beat.gap;
}
type Cue = { lane: number; anchor: number; lead: boolean; start: number; end: number; gain: number };
export function weightAt(cue: Cue, t: number) {
  if (t <= cue.start || t >= cue.end) return 0;
  const u = (t-cue.start)/(cue.end-cue.start), phase = cue.lead ? u : 1-u;
  // Stay near the target while the base path catches up. A long lead
  // must not let go a full turn before contact.
  const taper = Math.min(.32, .18/(cue.end-cue.start));
  return cue.gain * smooth(Math.min(1,phase / .56)) * smooth(Math.min(1,(1-phase)/taper));
}

// Records are [lane, signed one-based anchor, duration ms, gain per mille].
// Positive anchors approach contact, negative anchors extend recovery.
// The extra tag 12 records milliseconds removed from an unforced gap.
export function laneProgram(beats: Beat[], breaks: boolean[], records: number[]) {
  if (records.length % 4 || !records.every(Number.isSafeInteger)) throw Error("分指轨迹数据格式异常");
  const tracks: Cue[][] = Array.from({length: laneCount}, () => []);
  const cuts = beats.map(() => 0);
  for (let j=0; j<records.length; j+=4) {
    const [lane, ref, ms, strength] = records.slice(j, j+4);
    const anchor = Math.abs(ref)-1, b = beats[anchor], lead = ref>0;
    if (!b || lane<0 || lane>laneCount || ms<=0) throw Error("分指轨迹索引越界");
    if (lane===laneCount) {
      if (breaks[anchor] || !anchor || !lead || strength || cuts[anchor] || ms/1000 > b.gap*.25)
        throw Error("分指排程不能压缩行间、换握或转层");
      cuts[anchor] = ms/1000;
      continue;
    }
    const bit = 1<<lane;
    const start = lead ? b.start-ms/1000 : b.end, end = lead ? b.start : b.end+ms/1000;
    const owner = lane%6 ? bit : 63<<lane;
    if (!(b.drives & owner) || strength<=0 || strength>1000 || start < -1e-8 || end>beats.at(-1)!.end+1e-8)
      throw Error("分指轨迹超出动作范围");
    for (const [i, beat] of beats.entries()) {
      if (i && breaks[i] && (anchor >= i ? start < beat.start-1e-8 : end > beat.start+1e-8))
        throw Error("分指轨迹跨越换行或换握");
      if ((beat.locks & bit) && start < beat.end-1e-8 && end > beat.start+1e-8)
        throw Error("分指轨迹占用发力关节");
    }
    tracks[lane].push({lane, anchor, lead, start, end, gain: strength/1000});
  }
  for (const track of tracks) {
    track.sort((a,b)=>a.start-b.start);
    for (let i=1; i<track.length; i++) if (track[i].start < track[i-1].end-1e-8)
      throw Error("同一关节同时准备和回收");
  }
  for(const [i,cut] of cuts.entries()) {
    if(cut && !tracks.some((track,lane)=>lane%6 && track.some(c=>c.anchor+Number(!c.lead)===i)))
      throw Error("分指排程缺少对应的准备或回收动作");
  }
  return { tracks, cuts };
}

type Program = ReturnType<typeof laneProgram>;
const wrap = (angle:number) => Math.atan2(Math.sin(angle),Math.cos(angle));

// Relative to rest, each finger base rotates around local Z then X. Each
// hinge has only the X axis. Interpolate those angles, preserving residual
// rotation in the original solved curve instead of adding axial twist.
const local = new Quaternion(), basis = new Quaternion();
function angles(q: number[], zero: number[], base: boolean) {
  local.fromArray(zero).invert().multiply(basis.fromArray(q));
  return [base ? 2*Math.atan2(local.z,local.w) : 0, 2*Math.atan2(local.x,local.w)];
}
type Target = { position: number[]; rotation: number[]; angles: number[][] };
function goal(beat: Beat, cue: Cue): Target {
  const side=sideOf(cue.lane), digit=cue.lane%6;
  const keys=beat.move.hands[side], row=keys[cue.lead ? 0 : keys.length-1];
  const names=digit ? jointChannels[side].slice((digit-1)*3,digit*3) : [];
  const home: Pose=rest[side];
  return { position:row.slice(0,3), rotation:row.slice(3,7), angles:names.map((name,j)=>{
    const k=7+(digit-1)*12+j*4;
    return angles(row.slice(k,k+4),home.joints[name].quaternion,!j);
  }) };
}

// Only mutate the borrowed frame's numeric buffers. Every call to the
// section sampler fills them afresh, including on reverse seek.
export function laneSampler(beats: Beat[], program: Program) {
  const targets = new Map<Cue,Target>();
  const q = new Quaternion(), r = new Quaternion(), delta = new Quaternion();
  return (frame: Frame, t: number) => {
    for (const track of program.tracks) {
      const cue = track.find(c => t>c.start && t<c.end);
      if (!cue) continue;
      const w = weightAt(cue,t);
      let target = targets.get(cue);
      if (!target) targets.set(cue,target=goal(beats[cue.anchor],cue));
      const side=sideOf(cue.lane), digit=cue.lane%6, pose=frame[side];
      if (!digit) {
        const {position,quaternion}=pose.wrist;
        for (let k=0;k<3;k++) position[k]+=(target.position[k]-position[k])*w;
        q.fromArray(quaternion).slerp(r.fromArray(target.rotation).normalize(),w).toArray(quaternion);
        continue;
      }
      const home: Pose=rest[side];
      for (let j=0;j<3;j++) {
        const name=jointChannels[side][(digit-1)*3+j], zero=home.joints[name].quaternion;
        const data=pose.joints[name].quaternion, [z,x]=angles(data,zero,j===0);
        const [toZ,toX]=target.angles[j];
        const a=wrap(toZ-z)*w/2, b=wrap(toX-x)*w/2;
        q.fromArray(zero);
        r.copy(q).invert().multiply(delta.fromArray(data));
        q.multiply(delta.set(0,0,Math.sin(a),Math.cos(a))).multiply(r)
          .multiply(delta.set(Math.sin(b),0,0,Math.cos(b))).normalize().toArray(data);
      }
    }
    return frame;
  };
}

// Comparison may wait for a longer reference transition. Linear rescaling
// would abruptly slow a finger already moving across the cut. Enter and
// leave at unit speed, easing to rest in the middle for very long waits.
// The map stays monotone, so the checked pairs of poses stay unchanged.
export function transferTime(phase:number, span:number, gap:number) {
  if (!gap || Math.abs(span-gap) <= 1e-9) return phase * gap;
  if (gap * 3 >= span)
    return phase * span - (span - gap) * phase * phase * (3 - 2 * phase);
  const u = Math.min(1,Math.min(phase,1-phase) * span / (1.5 * gap));
  const edge = .5 * gap * (1 - (1-u)**3);
  return phase <= .5 ? edge : gap - edge;
}
