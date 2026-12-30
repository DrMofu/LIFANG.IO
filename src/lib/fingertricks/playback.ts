// All time values are seconds at 1×. The rig uses local XYZ coordinates,
// XYZW quaternions and the bone names / bind transforms in rest.json.
export type Side = "L" | "R";
export type Digit = "thumb" | "index" | "middle" | "ring" | "little";
export type Transform = { position: number[]; quaternion: number[]; scale: number[] };
export type HandPose = { wrist: Transform; joints: Record<string, Transform> };

// 0 = wrist, 1..5 = thumb through little finger, matching the formula codes.
export type FingerDriver = { hand: Side; digit: 0 | 1 | 2 | 3 | 4 | 5 };

export interface PlaybackStep {
  notation: string; // Formula token
  turn: string; // Physical direction, including inverse double turns
  symbol: string; // Grip + finger notation
  // Drivers within a phase act together. Consecutive phases act in order.
  phases?: readonly (readonly FingerDriver[])[];
  estimated?: boolean;
  start: number;
  contact?: number; // Turn onset, defaults to start. May overlap a grip.
  turnEnd?: number; // Layer stops before the regrip finishes.
  end: number;
}

export interface PlaybackFrame {
  leftOnly?: boolean;
  stepIndex: number;
  turnProgress: number; // 0..1, held at zero during the approach
  hands: Record<Side, HandPose>;
  light?: Record<Side, Partial<Record<Digit, number>>>;
}

export interface FingertrickClip {
  // Ordered alternatives for the same algorithm, indexed by PlaybackRequest.take.
  readonly takeNames?: readonly string[];
  // Manual review of this take, independent of any estimated steps.
  readonly verified: boolean;
  readonly steps: readonly PlaybackStep[];
  readonly duration: number;
  // Absolute, order-independent sampling. Returned frames survive later seeks.
  sample(seconds: number): PlaybackFrame;
  // Optional return stroke outside the seek bar, only played between loops.
  readonly recoveryDuration?: number;
  sampleRecovery?(seconds: number): PlaybackFrame;
}

export interface PlaybackRequest {
  method: string;
  moves: readonly string[];
  take?: number;
  signal?: AbortSignal;
}

export type PlaybackProvider = (request: PlaybackRequest) => Promise<FingertrickClip>;

// The only algorithm selection point. The renderer and transport depend on
// FingertrickClip alone. Load the implementation only when fingering is on.
export const loadFingertricks: PlaybackProvider = async request =>
  (await import("./classic/provider")).loadClassic(request);
