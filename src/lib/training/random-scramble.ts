const FACES = ["U", "D", "L", "R", "F", "B"] as const;
const AXIS = { U: "ud", D: "ud", L: "lr", R: "lr", F: "fb", B: "fb" };
const SUFFIXES = ["", "'", "2"];

export function generateScramble(): string[] {
  const moves: string[] = [];
  let previousAxis: string | undefined;
  while (moves.length < 20) {
    const face = FACES[Math.floor(Math.random() * FACES.length)];
    if (AXIS[face] === previousAxis) continue;
    moves.push(face + SUFFIXES[Math.floor(Math.random() * SUFFIXES.length)]);
    previousAxis = AXIS[face];
  }
  return moves;
}
