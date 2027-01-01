/* The Cut: a word only counts if it's one of the best on the board. Pure. */
import type { Bouquet } from "./bouquet";

/* The cut is the score of the word that's this far down the list */
export const TOP_WORDS = 10;

function pointsByWord({ flowers }: Bouquet) {
  return [...new Map(flowers.map((f) => [f.word, f.points])).values()].sort((a, b) => b - a);
}

/* The fewest points that will do on this board. Never below the average, or a board
   with only a few words left would let them all in. Something always makes it. */
export function cutFor(bouquet: Bouquet) {
  let points = pointsByWord(bouquet);
  if (!points.length) return 0;
  let average = points.reduce((sum, p) => sum + p, 0) / points.length;
  return Math.max(Math.ceil(average), points[Math.min(TOP_WORDS, points.length) - 1]);
}

export const countMakers = (bouquet: Bouquet, cut: number) =>
  pointsByWord(bouquet).filter((p) => p >= cut).length;
