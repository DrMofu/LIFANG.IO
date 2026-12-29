// Only solveFlow emits a matched nonzero slope at a 180° + 90° wrist cut.
// Keep unit speed at both ends in real time, with zero added acceleration.
export const wristDuration = 0.8;
export function wristSource(u: number) {
  const blend = u * u * u * (10 + u * (-15 + 6 * u));
  return u + (1 - wristDuration) * (blend - u);
}
