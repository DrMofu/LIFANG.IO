import rest from "../rest.json";
import type { FingerDriver, HandPose as Pose, Side } from "../playback";

type Both<T> = Record<Side, T>;

// Runtime format. Each curve stores 3 wrist coordinates, then 16 unit
// quaternions (wrist, followed by three joints per finger, thumb first).
// The remaining bind channels, translations and scales are constant.
export type Curve = number[][];
// One hand travels between successive uses. Normalized knot boundaries
// alternate between transfers and turns of the opposite hand.
export type HandBridge = { side: Side; from: number; phases: number[]; curve: Curve };
// The layer turns inside the grip interval. Only the flicking hand
// continues on a separate path until it rejoins the next movement.
export type ParallelGrip = {
  index: number; side: Side; offset: number; drive: number;
  section: Section; resume?: Section; through?: boolean;
};
export type Section = {
  duration: number;
  stage: number;
  hands: Both<Curve>;
  progress: number[];
  // Progress per knot at a moving cut. Unspecified endpoints are at rest.
  slopeIn?: number;
  slopeOut?: number;
  // Neighbor keys from the same baked trajectory when a token or a
  // contact marker cuts a moving hand in two. Unit is one knot interval.
  before?: Both<number[]>;
  after?: Both<number[]>;
};
export type Clip = {
  formula: string;
  turn: string;
  // Only a continuous M/U run can start and finish in this support pose.
  stance?: Side;
  phases: FingerDriver[][];
  duration: number;
  sections: Section[];
};
const names = (side: Side) => Object.keys(rest[side].joints).filter((_,i)=>i%5>=1 && i%5<=3);
export const jointChannels = { L:names("L"), R:names("R") };

// C¹ Hermite interpolation, with zero velocity only at genuine stops.
// Interpolate the signed quaternion components, then project back onto S³.
export function interpolate(b: number, c: number, s: number, t: number, u: number) {
  // Do not introduce cancellation error at a shared or held knot.
  if(u===0)return b;
  if(u===1)return c;
  return b+u*(s+u*(3*(c-b)-2*s-t+u*(2*(b-c)+s+t)));
}
function createPose(side: Side): Pose {
  const initial: Pose = rest[side];
  const joints = {...initial.joints};
  for (const name of jointChannels[side]) joints[name] = {...joints[name], quaternion:[0,0,0,1]};
  return {wrist:{...initial.wrist, position:[0,0,0], quaternion:[0,0,0,1]}, joints};
}

function rotation(data: ArrayLike<number>, i: number, out: number[]) {
  const length = Math.hypot(data[i],data[i+1],data[i+2],data[i+3]);
  for (let k=0;k<4;k++) out[k]=data[i+k]/length;
}

function decode(side: Side, section: Section, t: number, pose: Pose, scratch: Float64Array) {
  decodeCurve(side,section.hands[side],t,pose,scratch,section.before?.[side],section.after?.[side]);
}

function decodeCurve(side: Side, curve: Curve, t: number, pose: Pose, scratch: Float64Array,
  before?: number[], after?: number[]) {
  const end=curve.length-1;
  let data: ArrayLike<number> = curve[0];
  if(end) {
    const x=t*end, j=Math.min(end-1,Math.floor(x)), u=x-j;
    const a=curve[j-1] ?? before;
    const b=curve[j], c=curve[j+1], d=curve[j+2] ?? after;
    for (let k=0;k<b.length;k++) {
      scratch[k]=interpolate(b[k],c[k],a ? (c[k]-a[k])/2 : 0,d ? (d[k]-b[k])/2 : 0,u);
    }
    data=scratch;
  }
  for(let k=0;k<3;k++) pose.wrist.position[k]=data[k];
  rotation(data,3,pose.wrist.quaternion);
  const names=jointChannels[side];
  for(let i=0;i<names.length;i++) rotation(data,7+4*i,pose.joints[names[i]].quaternion);
}

// Apply the checked path after ordinary per-finger scheduling. The same
// local phase works for random seeks and for a retimed comparison clock.
export function bridgeSampler(bridges: HandBridge[] = []) {
  if (!bridges.length) return <T extends Record<Side,Pose>>(frame:T) => frame;
  const scratch=new Float64Array(67);
  const poses={L:createPose("L"),R:createPose("R")};
  return <T extends Record<Side,Pose>>(frame:T, index:number, turning:boolean, u:number):T=>{
    for(const bridge of bridges){
      const {side,from,phases}=bridge;
      const k=2*(index-from-1)+Number(turning);
      if(k<0 || k+1>=phases.length)continue;
      const t=phases[k]+(phases[k+1]-phases[k])*u;
      decodeCurve(side,bridge.curve,Math.min(1,Math.max(0,t)),poses[side],scratch);
      frame={...frame,[side]:poses[side]};
    }
    return frame;
  };
}

export function curveProgress(p: number[], t: number, edge?: Pick<Section,"slopeIn"|"slopeOut">) {
  const end=p.length-1;
  const x=t*end,j=Math.min(end-1,Math.floor(x));
  // A plain cubic can reverse briefly where the layer starts from rest.
  const slope=(i:number)=>{
    if(i===0)return edge?.slopeIn ?? 0;
    if(i===end)return edge?.slopeOut ?? 0;
    const a=p[i]-p[i-1],b=p[i+1]-p[i];
    return a*b>0 ? 2*a*b/(a+b) : 0;
  };
  return interpolate(p[j],p[j+1],slope(j),slope(j+1),x-j);
}

export function sectionSampler(leftOnly = false) {
  const scratch=new Float64Array(67);
  const frame={L:createPose("L"), R:createPose("R")};
  return (section: Section, t: number) => {
    decode("L",section,t,frame.L,scratch);
    if (!leftOnly) decode("R",section,t,frame.R,scratch);
    return frame;
  };
}
