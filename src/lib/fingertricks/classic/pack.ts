import rest from "../rest.json";
import type { Clip, Section, HandBridge, ParallelGrip } from "./clip";
import type { PlaybackStep, Digit, Side } from "../playback";

type Grip = { start: number; end: number; clip: number };
type Light = [Side, Digit][];
type Stroke = { L: number[][]; progress: number[]; lead?: number; seconds?: number; release: number };
export type LeftRoute = {
  name?: string;
  leftOnly: true;
  verified?: boolean;
  steps: (PlaybackStep & { grips: []; contact: number })[];
  stride: number;
  seconds: number;
  R: Stroke;
  "R'"?: Stroke;
  U?: Stroke;
  "U'": Stroke;
};
export type Route = {
  name?: string;
  leftOnly?: false;
  verified?: boolean;
  steps: (PlaybackStep & {
    clip: number; contact: number;
    grips: Grip[];
    light: Light; relay?: Light;
  })[];
  joins: number[];
  preparation?: string;
  lanes?: number[];
  parallel?: ParallelGrip[];
  bridges?: HandBridge[];
  tail?: Grip[];
};
export type MotionPack = {
  rig: string;
  pitch: number;
  baseRate: number;
  methods: Record<string, (Route | LeftRoute)[]>;
  clips: Clip[];
  joins: { entry: Section; exit: Section }[];
};

// LFM1 (solver) and LFM2 (playback), little endian: magic, JSON byte count, channel count, reference count,
// JSON, uint16 channel byte lengths, channel references, signed delta streams.
export const magic = 0x314d464c;
export const headerSize = 16;
export const width = 67;
export const scale = 10_000_000;
export const playbackMagic = 0x324d464c;
export const playbackScale = 65_536;

// Both hands use the same bind rotations, mirrored after sampling. Keep the
// two off-axis residuals too: contact corrections need not be pure hinges.
export const bindRotations = Object.values(rest.R.joints)
  .filter((_, i) => i % 5 >= 1 && i % 5 <= 3)
  .map(({ quaternion: q }) => {
    const n = Math.hypot(...q);
    return q.map(v => v / n);
  });

function restoreRotations(row: number[]) {
  for (let i = 0; i < bindRotations.length; i++) {
    const k = 7 + 4*i;
    const a = row[k], c = row[k+2], b = row[k+1] + a*c;
    const d = (1 + row[k+3]) / Math.sqrt(1 + a*a + b*b + c*c);
    const [x, y, z, w] = bindRotations[i];
    row[k]   = d * (w*a + x + y*c - z*b);
    row[k+1] = d * (w*b + y + z*a - x*c);
    row[k+2] = d * (w*c + z + x*b - y*a);
    row[k+3] = d * (w - x*a - y*b - z*c);
  }
}

type Tracks = Pick<Section, "hands" | "before" | "after"> & { entry?: Pick<Section, "hands" | "before"> };

function invalid(): never {
  throw Error("手部动作包格式异常，请重新生成曲线");
}

export function openMotionPack(bytes: Uint8Array): MotionPack {
  const header = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
  if (bytes.length < headerSize) invalid();
  const compact = header.getUint32(0, true) === playbackMagic;
  if (!compact && header.getUint32(0, true) !== magic) invalid();
  const start = headerSize + header.getUint32(4, true);
  const count = header.getUint32(8, true), references = header.getUint32(12, true);
  const stride = count <= 65536 ? 2 : 4;
  const payload = count * 2 + references * stride;
  if (!count || start + payload >= bytes.length) invalid();

  // Keep only the binary portion alive after parsing the small timeline index.
  const data = new Uint8Array(bytes.subarray(start));
  const view = new DataView(data.buffer);
  const offsets = new Uint32Array(count + 1);
  offsets[0] = payload;
  for (let i = 0; i < count; i++) {
    offsets[i+1] = offsets[i] + view.getUint16(i*2, true);
    if (offsets[i+1] <= offsets[i] || offsets[i+1] > data.length) invalid();
  }
  if (offsets[count] !== data.length) invalid();

  let anchors: number[][] | undefined;
  function track(ref: number, length: number, grid = compact ? playbackScale : 0) {
    const predict = grid > 0;
    if (!Number.isInteger(length) || length < 1 || length > 65535) invalid();
    const rows = Array.from({length}, () => new Array<number>(width).fill(0.0));
    for (let k = 0; k < width; k++) {
      const at = count * 2 + (ref+k) * stride;
      const id = stride === 2 ? view.getUint16(at, true) : view.getUint32(at, true);
      if (id >= count) invalid();
      let pos = offsets[id], value = 0, delta = 0, acceleration = 0;
      const end = offsets[id+1];
      for (let i = 0; i < length; i++) {
        let code = 0, shift = 0, byte;
        // LFM2 omits the tail once the remaining samples are predictable.
        if (!predict || pos < end) do {
          if (pos >= end || shift > 28) invalid();
          byte = data[pos++];
          code |= (byte & 127) << shift;
          shift += 7;
        } while (byte & 128);
        const residual = (code >>> 1) ^ -(code & 1);
        if (predict) {
          if (i === 0) value = residual;
          else {
            if (i === 1) delta = residual;
            else { acceleration += residual; delta += acceleration; }
            value += delta;
          }
        } else {
          delta += residual;
          value += delta;
        }
        rows[i][k] = value / (grid || scale);
      }
      if (pos !== end) invalid();
    }
    if (predict) for (const row of rows) restoreRotations(row);
    if (anchors && endpoints) {
      const key = 2 * ref / width;
      const first = anchors[endpoints.stops[key]-1], last = anchors[endpoints.stops[key+1]-1];
      // A planted wrist or stationary joint must retain its bind value for
      // the entire interval, including the cut between different sections.
      const stop = first ?? last;
      if (stop) for (let k = 0; k < width; k++) {
        if (rows.every(row => row[k] === rows[0][k]))
          for (const row of rows) row[k] = stop[k];
      }
      if (first) rows[0] = first.slice();
      if (last) rows[length-1] = last.slice();
    }
    return rows;
  }

  // A staggered V2 frame samples at most two sections. Retain the previous
  // one only there, so alternating hands never decode two splines per frame.
  let current = -1, cached: Tracks, previous = -1, previousTracks: Tracks;
  function progressOf(section: Section) {
    const progress: unknown = section.progress;
    if (typeof progress !== "number" || !curves[progress]?.length) invalid();
    section.progress = curves[progress];
  }
  function attach(section: Section & {grid?: number}, entry?: Section) {
    progressOf(section);
    if (entry) progressOf(entry);
    const key: unknown = section.hands;
    if (!Array.isArray(key) || key.length !== 3) invalid();
    const [ref, left, right] = key;
    if (!Number.isInteger(ref) || ref < 0 || ref + 2*width > references) invalid();
    const before = !!section.before, after = !!section.after;
    if (entry && (!after || before || !entry.before || entry.after ||
        left !== right || left !== section.progress.length + entry.progress.length - 1)) invalid();
    const grid = compact ? section.grid : undefined;
    if (grid !== undefined && (!Number.isSafeInteger(grid) || grid < 0 || grid > scale)) invalid();
    function read() {
      if (current !== ref) {
        if (ref === previous) return previousTracks;
        previous = current; previousTracks = cached;
        const L = track(ref, left, grid), R = track(ref+width, right, grid);
        const result: Tracks = {hands:{L,R}};
        if (entry) {
          // Split only after decoding the shared cut and its tangent keys.
          const i = section.progress.length-1;
          result.entry = { hands: {L:L.slice(i), R:R.slice(i)}, before: {L:L[i-1], R:R[i-1]} };
          result.after = {L:L[i+1], R:R[i+1]};
          L.length = R.length = i+1;
        } else {
          if (before) result.before = {L:L.shift()!, R:R.shift()!};
          if (after) result.after = {L:L.pop()!, R:R.pop()!};
        }
        if (!L.length || !R.length) invalid();
        cached = result;
        current = ref;
      }
      return cached;
    }
    if (entry) {
      Object.defineProperty(entry, "hands", {enumerable:true, get: () => read().entry!.hands});
      Object.defineProperty(entry, "before", {get: () => read().entry!.before});
    }
    Object.defineProperty(section, "hands", {get: () => read().hands});
    if (before) Object.defineProperty(section, "before", {get: () => read().before});
    if (after) Object.defineProperty(section, "after", {get: () => read().after});
  }
  const { pack, curves, endpoints }: {
    pack: MotionPack; curves: number[][];
    endpoints?: {stops: number[]; ref: number; count: number};
  } =
    JSON.parse(new TextDecoder().decode(bytes.subarray(headerSize, start)));
  if (compact) {
    if (!endpoints || endpoints.ref !== references-width || endpoints.stops.length !== 2*endpoints.ref/width ||
        endpoints.stops.some(k => !Number.isInteger(k) || k < 0 || k > endpoints.count)) invalid();
    anchors = track(endpoints.ref, endpoints.count, 0);
  }
  if (!pack.clips?.length || pack.rig !== "classic-v2" || pack.pitch !== .24 || !(pack.baseRate > 0) || !pack.methods) invalid();
  for (const clip of pack.clips) for (const section of clip.sections) attach(section);
  for (const link of pack.joins) {
    if (compact) attach(link.exit, link.entry);
    else { attach(link.entry); attach(link.exit); }
  }
  for(const variants of Object.values(pack.methods)) for(const route of variants) {
    if(route.leftOnly)continue;
    for(const {index,section,resume,side} of route.parallel??[]) {
      const step=route.steps[index];
      if(!step?.grips.length || !route.steps[index+1] || (side!=="L" && side!=="R") ||
        !(step.turnEnd && step.turnEnd>step.contact && step.turnEnd<=step.end)) invalid();
      attach(section);
      if(resume)attach(resume);
    }
    for(const bridge of route.bridges??[]) {
      const ref: unknown=bridge.curve;
      const {phases,side,from}=bridge;
      if(!Array.isArray(ref) || ref.length!==2 || !Number.isInteger(ref[0]) || ref[0]<0 ||
        ref[0]+width>references || ref[1]<2 || (side!=="L" && side!=="R") || !Number.isInteger(from) ||
        from<0 || !Array.isArray(phases) || phases.length<4 || phases.length%2 ||
        from+phases.length/2>=route.steps.length || phases[0]!==0 || phases.at(-1)!==1 ||
        phases.some((v,i)=>!Number.isFinite(v) || (i>0 && v<phases[i-1]))) invalid();
      bridge.curve=track(ref[0],ref[1]);
    }
  }
  return pack;
}
