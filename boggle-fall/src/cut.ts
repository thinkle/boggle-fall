/* The Cut: a word only counts if it's one of the best on the board. Pure. */
import type { Bouquet } from "./bouquet";

/* The cut is the score of the word that's this far down the list. With only ten, one
   K or Y is often in nearly all of them, and the rest of the board is no use. Don't
   make sure every letter has a word that counts: late in the game, a corner with no
   vowels would let in any scrap. */
export const TOP_WORDS = 15;
/* Lowering the cut lets in at least this many more. Ties often make it a lot more */
export const MORE_WORDS = 5;

export type Cut = {
  line: number; // the fewest points that will do, wherever the word is. 0 if it's been lowered to nothing
  words: Set<string>; // the familiar words that make it
};

const pointsByWord = ({ flowers }: Bouquet) => new Map(flowers.map((f) => [f.word, f.points]));

/* Never below the average, or a board with only a few words left would let them all
   in. Something always makes it. `lowered` is how many times it's been lowered: once
   that reaches the whole list, any word counts, even one without a flower. */
export function cutFor(bouquet: Bouquet, lowered = 0): Cut {
  let words = [...pointsByWord(bouquet)].sort(([, a], [, b]) => b - a);
  if (!words.length) return { line: 0, words: new Set() };
  let average = words.reduce((sum, [, points]) => sum + points, 0) / words.length;
  let line = Math.max(Math.ceil(average), words[Math.min(TOP_WORDS, words.length) - 1][1]);
  for (let i = 0; i < lowered && line; i++) {
    let made = words.filter(([, points]) => points >= line).length;
    line = words[made + MORE_WORDS - 1]?.[1] ?? 0;
  }
  return { line, words: new Set(words.filter(([, points]) => points >= line).map(([w]) => w)) };
}

/* Where a word comes among the familiar ones, 1 being best */
export const rankOf = (bouquet: Bouquet, points: number) =>
  1 + [...pointsByWord(bouquet).values()].filter((p) => p > points).length;
