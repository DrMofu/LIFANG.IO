// Parentheses group moves visually. Case distinguishes wide and single-layer turns.
export function searchMoves(text: string) {
  return text.replace(/[\s()（）]/g, "").replace(/[’‘′]/g, "'");
}
