let lastIndex = 1;

export const SIZES = [4, 5, 6, 7, 8, 10]; // letters along each side
const DEFAULT_SIZE = 5;
let savedSize = Number(localStorage.getItem("size"));
export let size: Writable<number> = writable(
  SIZES.includes(savedSize) ? savedSize : DEFAULT_SIZE
);
size.subscribe(($size) => localStorage.setItem("size", String($size)));

export const LENGTHS = [3, 4, 5]; // choices for the shortest word allowed
let savedLength = Number(localStorage.getItem("minLength"));
export let minLength: Writable<number> = writable(
  LENGTHS.includes(savedLength) ? savedLength : LENGTHS[0]
);
minLength.subscribe(($length) => localStorage.setItem("minLength", String($length)));

/* Playing The Cut, where only the best words on the board count (cut.ts) */
export let cutting: Writable<boolean> = writable(localStorage.getItem("cut") == "yes");
cutting.subscribe(($cutting) => localStorage.setItem("cut", $cutting ? "yes" : ""));

export const INFINITE = "∞ Words";
export const TIMED = "Two Minutes!";
export const TIME_LIMIT_MS = 2 * 60 * 1000;

/* What there is to play on a board this size. The first few deal two, three or
   four boards' worth of letters. */
export const modesFor = (size: number) => [
  ...[2, 3, 4].map((boards) => `${boards * size * size} Letters`),
  TIMED,
  INFINITE,
];
const DEFAULT_MODE = 1; // three boards' worth

/* How many letters a mode deals in all */
export const letterLimit = (mode: Mode) => parseInt(mode) || Infinity;

/* One of modesFor a size, or in old high scores a mode we no longer have */
type Mode = string;

let savedMode = localStorage.getItem("mode");
export let mode: Writable<Mode> = writable(
  savedMode && modesFor(get(size)).includes(savedMode)
    ? savedMode
    : modesFor(get(size))[DEFAULT_MODE]
);
mode.subscribe(($mode) => localStorage.setItem("mode", $mode));

export type Letter = {
  id: number;
  letter: string; // "" is a gap, once the letters have run out
  selected?: boolean;
};
import { letterbank } from "./letterbank";
import { derived, get, writable } from "svelte/store";
import type { Writable } from "svelte/store";
import { boardText, type Step } from "./bouquet";
import type { Cut } from "./cut";
import { PseudoRandomGenerator, generateDailySeed } from "./pseudorandom";
import { SHUFFLE_TRIES, joinIslands, shuffled } from "./endgame";
export { letterbank };
export let prng = new PseudoRandomGenerator();

export let words: Writable<Letter[][]> = writable([]);
/* 
let starterWords = [
  "go",
  "be",
  "is",
  "am", // 4
  "are",
  "were",
  "sure",
  "mad", // 8
  "go",
  "be",
  "is",
  "am", // 12
  "are",
  "were",
  "sure",
  "mad", // 16
  "are",
  "were",
  "sure",
  "mad", // 20
  "are",
  "were",
  "sure",
  "mad", // 24
  "are",
  "were",
  "sure",
  "mad", // 28
  "you",
  "we",
  "us"
];

let wordObjs = [];
for (let w of starterWords) {
  let word = Array.from(w).map(
    (l)=>{
      let next = {letter:l,id:lastIndex,selected:false}
      lastIndex++;
      return next;
    }
  );
  wordObjs.push(word);
}
words.set(wordObjs); */

export let letters: Writable<Letter[]> = writable([{ id: 0, letter: "A" }]);

export function toLetters(letters: Letter[]) {
  return letters.map((v) => v.letter).join("");
}

export function replaceLetter(letter: Letter) {
  let rowSize = get(size);
  letters.update(($letters) => {
    let idx = $letters.indexOf(letter);
    let row = Math.floor(idx / rowSize);
    if (row == 0) {
      // If we're in the first row, just replace with new letter
      $letters[idx] = makeNewLetter();
    } else {
      // Otherwise, the letters above "fall" until we are
      // replacing the first row...
      let prevIdx = idx - rowSize;
      while (prevIdx >= 0) {
        $letters[idx] = $letters[prevIdx];
        idx = prevIdx;
        prevIdx = idx - rowSize;
      }
      $letters[idx] = makeNewLetter();
    }

    return $letters;
  });
}

export function areTouching(a: Letter, b: Letter) {
  let $letters = get(letters);
  let rowSize = get(size);
  let idxA = $letters.indexOf(a);
  let idxB = $letters.indexOf(b);
  let rowA = Math.floor(idxA / rowSize);
  let columnA = idxA % rowSize;
  let rowB = Math.floor(idxB / rowSize);
  let columnB = idxB % rowSize;
  if (Math.abs(columnA - columnB) < 2) {
    if (Math.abs(rowA - rowB) < 2) {
      return true;
    }
  }
}

/* Letters still to fall */
export let supply = writable(0);

letters.set(generateInitialLetters());

function makeNewLetter() {
  lastIndex++;
  let left = get(supply);
  if (left > 0) supply.set(left - 1);
  return {
    letter: left > 0 ? getRandomLetter() : "",
    id: lastIndex,
  };
}

/* Swap every letter on the board for a new one until it passes `good`, leaving the
   gaps alone and the supply as it was. For a board with no words while there are
   letters to come. */
export function redeal(good: (letters: Letter[]) => boolean = () => true) {
  let board = get(letters);
  for (let i = 0; i < SHUFFLE_TRIES; i++) {
    board = board.map((l) => (l.letter ? { id: ++lastIndex, letter: getRandomLetter() } : l));
    if (good(board)) break;
  }
  letters.set(board);
}

/* Once a word is gone, slide any islands together */
export function closeGaps() {
  letters.update(($letters) => joinIslands($letters, get(size), (l) => !l.letter));
}

/* An arrangement of the letters left on the board that passes `good`, if there
   is one. The gaps stay where they are. */
export function findShuffle(good: (letters: Letter[]) => boolean): Letter[] | null {
  let $letters = get(letters);
  let left = $letters.filter((l) => l.letter);
  for (let i = 0; i < SHUFFLE_TRIES; i++) {
    let pool = shuffled(left, () => prng.random());
    let board = $letters.map((l) => (l.letter ? (pool.pop() as Letter) : l));
    if (good(board)) return board;
  }
  return null;
}

/* Counts the shuffles, so the board knows to let go of a half-made word */
export let shuffles = writable(0);

export function applyShuffle(board: Letter[]) {
  selected.set([]);
  tried.set([]);
  lowered.set(0);
  letters.set(board);
  shuffles.update((n) => n + 1);
}

/* When the timed game ends, or 0 until its first letter is picked */
export let clockEnds = writable(0);

export function startClock(now = Date.now()) {
  if (get(mode) == TIMED && !get(clockEnds)) clockEnds.set(now + TIME_LIMIT_MS);
}

/* How long is left. Ends the game when that's nothing. */
export function tick(now = Date.now()) {
  let ends = get(clockEnds);
  if (!ends) return TIME_LIMIT_MS;
  if (now >= ends && !get(gameOver)) gameOver.set(true);
  return Math.max(0, ends - now);
}

/* Counts up with each new game */
export let round = writable(0);

export function startGame(seed: number, seedMode: "daily" | "random") {
  prng.reset(seed, seedMode);
  words.set([]);
  steps.set([]);
  selected.set([]);
  missedCut.set(null);
  tried.set([]);
  lowered.set(0);
  score.set(0);
  clockEnds.set(0);
  gameOver.set(false);
  letters.set(generateInitialLetters());
  round.update((n) => n + 1);
}

/* Once you've finished a board you can review it, so it's never dealt to you again.
   The same seed makes a different board at each size. */
function isFinished(seed: number) {
  return get(gameHistory).some((g) => g.seed === seed && sizeOfGame(g) == get(size));
}

/* Your game on today's board at a size, whatever the mode was */
export const finishedDaily = (history: GameHistory[], size: number) =>
  history.find((g) => g.seed === generateDailySeed() && sizeOfGame(g) == size);

/* Today's board at this size if you haven't finished it, then random ones for as long
   as you like. Or go straight to a random one. */
export function newGame(random = false) {
  let today = generateDailySeed();
  if (!random && !isFinished(today)) return startGame(today, "daily");
  let seed: number;
  do seed = Math.floor(Math.random() * 100000000);
  while (isFinished(seed));
  startGame(seed, "random");
}

/* Start what was picked on the front page */
export function play(game: {
  size: number;
  minLength: number;
  cut: boolean;
  mode: Mode;
  daily: boolean;
}) {
  size.set(game.size);
  minLength.set(game.minLength);
  cutting.set(game.cut);
  mode.set(game.mode);
  newGame(!game.daily);
}

/* Changing how many letters there are only makes sense from the start, so
   begin again on the same board, unless you've finished it */
export function changeMode(newMode: Mode) {
  mode.set(newMode);
  restart();
}

/* The same goes for how short a word can be */
export function changeLength(newLength: number, cut = false) {
  minLength.set(newLength);
  cutting.set(cut);
  restart();
}

function restart() {
  if (isFinished(prng.getSeed())) newGame();
  else startGame(prng.getSeed(), prng.mode);
}

/* A different size is a different board. Keep the kind of game, though: two boards'
   worth of letters is still two boards' worth. */
export function changeSize(newSize: number) {
  let kind = modesFor(get(size)).indexOf(get(mode));
  size.set(newSize);
  mode.set(modesFor(newSize)[kind]);
  newGame(prng.mode == "random");
}

function generateInitialLetters() {
  supply.set(letterLimit(get(mode)));
  let letters = [];
  for (let i = 0; i < get(size) ** 2; i++) {
    letters.push(makeNewLetter());
    lastIndex++;
  }
  return letters;
}

function getRandomLetter() {
  let index = Math.floor(prng.random() * letterbank.length);
  return letterbank[index];
}

export let selected: Writable<Letter[]> = writable([]);

export type GameHistory = {
  words: string[];
  score: number;
  date: Date;
  mode: Mode;
  size?: number; // missing from when they were all 5×5
  minLength?: number; // missing from when two letters were enough
  cut?: boolean; // whether it was The Cut
  seed?: number;
  seedMode?: "daily" | "random";
};

export const sizeOfGame = (game: GameHistory) => game.size ?? 5;

/* An old game with no two-letter words in it would have been fine as a 3+ one */
export const lengthOfGame = (game: GameHistory) =>
  game.minLength ?? (game.words.some((w) => w.length < 3) ? 2 : 3);

export let gameHistory: Writable<GameHistory[]> = writable([]);

let existingHistory = localStorage.getItem("history");
if (existingHistory) {
  let history = JSON.parse(existingHistory);
  history = history.map((h) => {
    if (!h.mode) {
      h.mode = "Thirty-One Words";
    }
    return h;
  });
  gameHistory.set(history);
}

gameHistory.subscribe(($history) => {
  localStorage.setItem("history", JSON.stringify($history));
});

export let bestGame = derived(
  [gameHistory, mode, size, minLength, cutting],
  ([$gameHistory, $mode, $size, $minLength, $cutting]) => {
    let highest: GameHistory | null = null;
    for (let h of $gameHistory) {
      if (
        h.mode == $mode &&
        sizeOfGame(h) == $size &&
        lengthOfGame(h) == $minLength &&
        !!h.cut == $cutting
      ) {
        if (!highest || h.score > highest.score) {
          highest = h;
        }
      }
    }
    return highest;
  }
);
export let gameOver = writable(false);

export let score = writable(0);

export let bestCurrentScore = writable(0);

/* What makes the cut on this board, or null if every word counts */
export let cut: Writable<Cut | null> = writable(null);
/* The last real word that wasn't good enough */
export let missedCut: Writable<{ word: string; points: number } | null> = writable(null);
/* All of them on this board, to show in the bouquet */
export let tried: Writable<string[]> = writable([]);

/* How many times the cut has been lowered for this board */
export let lowered = writable(0);

export function lowerCut() {
  missedCut.set(null);
  lowered.update((n) => n + 1);
}

export function missCut(word: string, points: number) {
  missedCut.set({ word, points });
  tried.update(($tried) => ($tried.includes(word) ? $tried : [...$tried, word]));
}

/* Every word taken this game and the board it came from, for looking back over. If
   you gave up, the last is the board you left, with an empty path. */
export let steps: Writable<Step[]> = writable([]);

export function recordStep() {
  let $letters = get(letters);
  let path = get(selected).map((l) => $letters.indexOf(l));
  let $tried = get(tried);
  let $lowered = get(lowered);
  steps.update(($steps) => [
    ...$steps,
    {
      board: boardText($letters),
      path,
      ...($tried.length && { tried: $tried }),
      ...($lowered && { lowered: $lowered }),
    },
  ]);
  tried.set([]);
  lowered.set(0);
}

/* Stop with words still on the board */
export function giveUp() {
  selected.set([]);
  recordStep();
  gameOver.set(true);
}

// The page's address says which board to deal, so reloading could bring back a finished one
if (isFinished(prng.getSeed())) newGame();
