/* The Cut: a word only counts if it's one of the best on the board, or the best for
   any of its letters. Without that second way in, one K or Y can be in every word
   that makes it, and the rest of the board is no use. Pure. */
import type { Bouquet } from "./bouquet";

/* The cut is the score of the word that's this far down the list */
export const TOP_WORDS = 10;

export type Cut = {
  line: number; // the fewest points that will always do
  bestAt: number[]; // what the best word through each cell is worth
  words: Set<string>; // the familiar words that make it
};

const pointsByWord = ({ flowers }: Bouquet) => new Map(flowers.map((f) => [f.word, f.points]));

export function cutFor(bouquet: Bouquet): Cut {
  let points = [...pointsByWord(bouquet).values()].sort((a, b) => b - a);
  let average = points.reduce((sum, p) => sum + p, 0) / points.length;
  let cut: Cut = {
    // Never below the average, or a board with only a few words left would let them all in
    line: points.length
      ? Math.max(Math.ceil(average), points[Math.min(TOP_WORDS, points.length) - 1])
      : 0,
    bestAt: [],
    words: new Set(),
  };
  for (let { path, points } of bouquet.flowers) {
    for (let cell of path) cut.bestAt[cell] = Math.max(cut.bestAt[cell] ?? 0, points);
  }
  let makers = bouquet.flowers.filter((f) => makesCut(cut, f.word, f.path, f.points));
  cut.words = new Set(makers.map((f) => f.word));
  return cut;
}

/* A word that can be made two ways makes it either way */
export const makesCut = (cut: Cut, word: string, path: number[], points: number) =>
  cut.words.has(word) ||
  points >= cut.line ||
  path.some((cell) => points >= (cut.bestAt[cell] ?? 0));

/* Where a word comes among the familiar ones, 1 being best */
export const rankOf = (bouquet: Bouquet, points: number) =>
  1 + [...pointsByWord(bouquet).values()].filter((p) => p > points).length;
