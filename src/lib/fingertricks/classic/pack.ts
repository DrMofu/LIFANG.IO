import type { Clip, Section } from "./clip";
import type { PlaybackStep, Digit, Side } from "../playback";

type Grip = { start: number; end: number; clip: number };
type Light = [Side, Digit][];
type Stroke = { L: number[][]; progress: number[]; lead?: number; seconds?: number; release: number };
export type LeftRoute = {
  leftOnly: true;
  steps: (PlaybackStep & { grips: []; contact: number })[];
  stride: number;
  seconds: number;
  R: Stroke;
  "R'"?: Stroke;
  U?: Stroke;
  "U'": Stroke;
};
export type Route = {
  leftOnly?: false;
  steps: (PlaybackStep & {
    newRow: boolean; clip: number; contact: number;
    grips: Grip[];
    light: Light; relay?: Light;
  })[];
  joins: number[];
  preparation?: string;
  lanes?: number[];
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

// LFM1, little endian: magic, JSON byte count, channel count, reference count,
// JSON, uint16 channel byte lengths, channel references, signed delta streams.
export const magic = 0x314d464c;
export const headerSize = 16;
export const width = 67;
export const scale = 10_000_000;
type Tracks = Pick<Section, "hands" | "before" | "after">;

function invalid(): never {
  throw Error("手部动作包格式异常，请重新生成曲线");
}

export function openMotionPack(bytes: Uint8Array): MotionPack {
  const header = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
  if (bytes.length < headerSize || header.getUint32(0, true) !== magic) invalid();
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

  function track(ref: number, length: number) {
    if (!Number.isInteger(length) || length < 1 || length > 65535) invalid();
    const rows = Array.from({length}, () => new Array<number>(width).fill(0.0));
    for (let k = 0; k < width; k++) {
      const at = count * 2 + (ref+k) * stride;
      const id = stride === 2 ? view.getUint16(at, true) : view.getUint32(at, true);
      if (id >= count) invalid();
      let pos = offsets[id], value = 0, delta = 0;
      const end = offsets[id+1];
      for (let i = 0; i < length; i++) {
        let code = 0, shift = 0, byte;
        do {
          if (pos >= end || shift > 28) invalid();
          byte = data[pos++];
          code |= (byte & 127) << shift;
          shift += 7;
        } while (byte & 128);
        delta += (code >>> 1) ^ -(code & 1);
        value += delta;
        rows[i][k] = value / scale;
      }
      if (pos !== end) invalid();
    }
    return rows;
  }

  // A staggered V2 frame samples at most two sections. Retain the previous
  // one only there, so alternating hands never decode two splines per frame.
  let current = -1, cached: Tracks, previous = -1, previousTracks: Tracks;
  function attach(section: Section) {
    const progress: unknown = section.progress;
    if (typeof progress !== "number" || !curves[progress]?.length) invalid();
    section.progress = curves[progress];
    const key: unknown = section.hands;
    if (!Array.isArray(key) || key.length !== 3) invalid();
    const [ref, left, right] = key;
    if (!Number.isInteger(ref) || ref < 0 || ref + 2*width > references) invalid();
    const before = !!section.before, after = !!section.after;
    function read() {
      if (current !== ref) {
        if (ref === previous) return previousTracks;
        previous = current; previousTracks = cached;
        const L = track(ref, left), R = track(ref+width, right);
        const result: Tracks = {hands:{L,R}};
        if (before) result.before = {L:L.shift()!, R:R.shift()!};
        if (after) result.after = {L:L.pop()!, R:R.pop()!};
        if (!L.length || !R.length) invalid();
        cached = result;
        current = ref;
      }
      return cached;
    }
    Object.defineProperty(section, "hands", {get: () => read().hands});
    if (before) Object.defineProperty(section, "before", {get: () => read().before});
    if (after) Object.defineProperty(section, "after", {get: () => read().after});
  }
  const { pack, curves }: { pack: MotionPack; curves: number[][] } =
    JSON.parse(new TextDecoder().decode(bytes.subarray(headerSize, start)));
  if (!pack.clips?.length || pack.rig !== "classic-v2" || pack.pitch !== .24 || !(pack.baseRate > 0) || !pack.methods) invalid();
  for (const clip of pack.clips) for (const section of clip.sections) attach(section);
  for (const link of pack.joins) {
    attach(link.entry);
    attach(link.exit);
  }
  return pack;
}
