/* Works out what each letter is worth, by dealing boards and seeing how many words it's in.
   Run `npm run score-letters` after changing the words, the letters that fall or the
   numbers below. The boards are the same every time, so the answer is too. */
import { readFileSync, writeFileSync } from "fs";
import { gardener } from "./bouquet";
import { letterbank } from "./letterbank";
import { makeDictionary, parseWords } from "./versus/rules";

const BOARDS = 3000;
const SEED = 1;
const SIDE = 5;
const MIN_LENGTH = 3;
const MAX = 10;
// What makes a letter easy: 0 is how many words run through each tile of it, 1 is how many of
// the words on a board have it at all, which also counts how often it falls
const COMMONNESS = 0.3;
// The easiest this many letters set the bar for 1 point
const EASIEST = 2;
// What a letter gains each time it gets half as easy as that
const PER_HALVING = 1.65;

const file = (name: string) => new URL(name, import.meta.url);
const familiar = makeDictionary(parseWords(readFileSync(file("./familiar.txt"), "utf8")));
const grow = gardener(() => familiar, MIN_LENGTH, () => 1);

let state = SEED;
function random() {
  let t = (state += 0x6d2b79f5);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

const tiles: Record<string, number> = {};
const uses: Record<string, number> = {};
const inWords: Record<string, number> = {};
for (let n = 0; n < BOARDS; n++) {
  let board = Array.from(
    { length: SIDE * SIDE },
    () => letterbank[Math.floor(random() * letterbank.length)]
  );
  let wordsAt = board.map(() => new Set<string>());
  for (let { word, path } of grow(board.join("")).flowers) {
    for (let cell of path) wordsAt[cell].add(word);
  }
  // Compared with the rest of its own board, or a few rich boards would decide everything
  let words = new Set(wordsAt.flatMap((found) => [...found]));
  let average = wordsAt.reduce((sum, words) => sum + words.size, 0) / board.length;
  if (!average) continue;
  for (let word of words) {
    for (let letter of new Set(word)) inWords[letter] = (inWords[letter] ?? 0) + 1 / words.size;
  }
  board.forEach((letter, cell) => {
    tiles[letter] = (tiles[letter] ?? 0) + 1;
    uses[letter] = (uses[letter] ?? 0) + wordsAt[cell].size / average;
  });
}

const letters = Object.keys(tiles).sort();
// Each as a share of the easiest letter's
const outOf = (amounts: number[]) => amounts.map((n) => n / Math.max(...amounts));
const perTile = outOf(letters.map((l) => uses[l] / tiles[l]));
const common = outOf(letters.map((l) => inWords[l] ?? 0));
const ease = letters.map((_, i) => perTile[i] ** (1 - COMMONNESS) * common[i] ** COMMONNESS);
const bar = [...ease].sort((a, b) => b - a)[EASIEST - 1];

const scores: Record<string, number> = {};
letters.forEach((letter, i) => {
  let points = Math.round(1 + PER_HALVING * Math.log2(bar / ease[i]));
  scores[letter] = Math.max(1, Math.min(MAX, points));
  console.log(letter, perTile[i].toFixed(4), common[i].toFixed(5), scores[letter]);
});
writeFileSync(file("./letterScores.json"), JSON.stringify(scores, null, 2) + "\n");
