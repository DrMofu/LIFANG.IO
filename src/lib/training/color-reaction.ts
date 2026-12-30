import { COLOR_LIST, getFaceColors, isValidOrientation, type CubeColor } from "@/lib/cube/cube-appearance";

export const SIDES = ["L", "B", "R"] as const;
export type Side = typeof SIDES[number];
export type ColorPrompt = { front: CubeColor; target: CubeColor; side: Side };
export type ColorAnswer = ColorPrompt & { choice: Side; ms: number };

export function sideForKey(key: string): Side | undefined {
  switch (key.toLowerCase()) {
    case "a": case "arrowleft": return "L";
    case "w": case "arrowup": return "B";
    case "d": case "arrowright": return "R";
  }
}

function shuffle<T>(items: T[]) {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

export function colorSequence(top: CubeColor, count: number) {
  const fronts = COLOR_LIST.filter(front => isValidOrientation(top, front));
  const prompts: ColorPrompt[] = [];
  while (prompts.length < count) {
    // Deal equal numbers per direction even for a partial final deck.
    const size = Math.min(12, count - prompts.length);
    const deck = shuffle([...SIDES]).flatMap((side, i) =>
      shuffle([...fronts]).slice(0, Math.floor((size + 2 - i) / 3)).map(front => ({
        front, target: getFaceColors({ top, front })[side], side,
      })));
    shuffle(deck);
    const last = prompts.at(-1);
    if (last && last.front === deck[0].front && last.side === deck[0].side) {
      if (deck.length > 1) [deck[0], deck[1]] = [deck[1], deck[0]];
      else {
        const front = shuffle(fronts.filter(color => color !== last.front))[0];
        deck[0] = { front, side: last.side, target: getFaceColors({ top, front })[last.side] };
      }
    }
    prompts.push(...deck);
  }
  return prompts;
}

export function colorScore(answers: ColorAnswer[]) {
  const count = answers.length;
  const correct = answers.filter(answer => answer.side === answer.choice).length;
  return {
    correct, wrong: count - correct,
    accuracy: count ? Math.round(correct * 1000 / count) / 10 : 0,
    average: count ? answers.reduce((sum, answer) => sum + answer.ms, 0) / count : null,
  };
}
