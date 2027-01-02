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
// A letter in as many words as the average tile is worth 1, and this much more each time that halves
const PER_HALVING = 3;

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
  let average = wordsAt.reduce((sum, words) => sum + words.size, 0) / board.length;
  if (!average) continue;
  board.forEach((letter, cell) => {
    tiles[letter] = (tiles[letter] ?? 0) + 1;
    uses[letter] = (uses[letter] ?? 0) + wordsAt[cell].size / average;
  });
}

const scores: Record<string, number> = {};
for (let letter of Object.keys(tiles).sort()) {
  let ease = uses[letter] / tiles[letter];
  let points = Math.round(1 + PER_HALVING * Math.log2(1 / ease));
  scores[letter] = Math.max(1, Math.min(MAX, points));
  console.log(letter, ease.toFixed(2), scores[letter]);
}
writeFileSync(file("./letterScores.json"), JSON.stringify(scores, null, 2) + "\n");
