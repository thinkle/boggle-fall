import { beforeEach, expect, test, vi } from "vitest";
import { get } from "svelte/store";

// The solo game reads its settings from the browser as it loads
let saved: Record<string, string> = {};
vi.stubGlobal("localStorage", {
  getItem: (k: string) => saved[k] ?? null,
  setItem: (k: string, v: string) => (saved[k] = v),
});
vi.stubGlobal("window", { location: { hash: "#r1" } });

let game: typeof import("./stores");
beforeEach(async () => {
  saved = { mode: "Seven Words" }; // retired
  window.location.hash = "#r1";
  vi.resetModules();
  game = await import("./stores");
});
const board = () => get(game.letters);
const onBoard = () => board().filter((l) => l.letter).length;

test("someone whose mode is gone gets 75 letters", () => {
  expect(get(game.mode)).toBe("75 Letters");
  expect([onBoard(), get(game.supply)]).toEqual([25, 50]);
});

test("each mode deals exactly its number of letters, then leaves gaps", () => {
  for (let mode of game.modesFor(5).filter((m) => game.letterLimit(m) < Infinity)) {
    game.changeMode(mode);
    let dealt = new Set<number>();
    while (onBoard()) {
      for (let l of board()) if (l.letter) dealt.add(l.id);
      game.replaceLetter(board().filter((l) => l.letter).at(-1)!);
    }
    expect(dealt.size).toBe(game.letterLimit(mode));
    expect(board().length).toBe(25);
  }
});

test("letters fall, so gaps are never below a letter", () => {
  game.changeMode("50 Letters");
  for (let i = 0; i < 38; i++) game.replaceLetter(board().filter((l) => l.letter)[i % 9]);
  board().forEach((l, i) => {
    if (l.letter && i < 20) expect(board()[i + 5].letter).not.toBe("");
  });
});

test.each(["∞ Words", "Two Minutes!"])("%s never runs out of letters", (mode) => {
  game.changeMode(mode);
  for (let i = 0; i < 500; i++) game.replaceLetter(board()[24]);
  expect(onBoard()).toBe(25);
});

test("changing mode starts over on the same board", () => {
  let before = board().map((l) => l.letter);
  game.replaceLetter(board()[24]);
  game.score.set(50);
  game.changeMode("100 Letters");
  expect(board().map((l) => l.letter)).toEqual(before);
  expect([get(game.score), get(game.supply)]).toEqual([0, 75]);
});

test("a redeal changes the letters but not how many there are", () => {
  let ids = board().map((l) => l.id);
  game.redeal();
  expect(board().some((l) => ids.includes(l.id))).toBe(false);
  expect([onBoard(), get(game.supply)]).toEqual([25, 50]);
});

test("a shuffle moves the letters left, but not the gaps", () => {
  game.changeMode("50 Letters");
  while (onBoard() > 8) game.replaceLetter(board().filter((l) => l.letter)[0]);
  let gaps = () => board().map((l) => !l.letter);
  let ids = () => board().filter((l) => l.letter).map((l) => l.id).sort();
  let before = [gaps(), ids()];
  expect(game.findShuffle(() => false)).toBeNull();
  game.selected.set([board().at(-1)!]);
  game.applyShuffle(game.findShuffle(() => true)!);
  expect([gaps(), ids()]).toEqual(before);
  expect([get(game.selected), get(game.shuffles)]).toEqual([[], 1]);
});

test("the clock runs only in the timed mode, from the first letter", () => {
  game.startClock(1000);
  expect(game.tick(999999)).toBe(120000);

  game.changeMode(game.TIMED);
  expect(game.tick(999999)).toBe(120000);
  game.startClock(1000);
  game.startClock(50000); // later letters don't add time
  expect([game.tick(61000), get(game.gameOver)]).toEqual([60000, false]);
  expect([game.tick(121000), get(game.gameOver)]).toEqual([0, true]);
});

test("a new game puts the clock back", () => {
  game.changeMode(game.TIMED);
  game.startClock(1000);
  game.tick(121000);
  game.startGame(5, "random");
  expect([game.tick(130000), get(game.gameOver)]).toEqual([120000, false]);
});

test("each word is kept with the board it came from, until the next game", () => {
  let start = board().map((l) => l.letter).join("");
  game.selected.set([board()[3], board()[4]]);
  game.recordStep();
  game.replaceLetter(board()[4]);
  expect(get(game.steps)).toEqual([{ board: start, path: [3, 4] }]);
  game.startGame(7, "random");
  expect(get(game.steps)).toEqual([]);
});

test("giving up ends the game and keeps the board you left", () => {
  let left = board().map((l) => l.letter).join("");
  game.selected.set([board()[3]]);
  game.giveUp();
  expect(get(game.steps)).toEqual([{ board: left, path: [] }]);
  expect([get(game.gameOver), get(game.selected)]).toEqual([true, []]);
});

const finish = () =>
  game.gameHistory.update((h) => [
    ...h,
    { words: [], score: 9, date: new Date(), mode: get(game.mode), size: get(game.size), seed: game.prng.getSeed() },
  ]);

test("today's board comes first, then random ones, and no finished board comes back", () => {
  let seen = [game.prng.getSeed()];
  for (let i = 0; i < 5; i++) {
    finish();
    game.newGame();
    expect(game.prng.mode).toBe(i ? "random" : "daily");
    expect(seen).not.toContain(game.prng.getSeed());
    seen.push(game.prng.getSeed());
  }
});

test("the front page starts the daily game or a random board, as picked", () => {
  let pick = { size: 4, minLength: 4, cut: false, mode: "32 Letters" };
  game.play({ ...pick, daily: false });
  expect(game.prng.mode).toBe("random");
  expect([board().length, get(game.minLength), get(game.mode)]).toEqual([16, 4, "32 Letters"]);
  game.changeSize(5); // still random
  expect(game.prng.mode).toBe("random");

  game.play({ ...pick, daily: true });
  expect(game.prng.mode).toBe("daily");
  expect(game.finishedDaily(get(game.gameHistory), 4)).toBeUndefined();
  finish();
  expect(game.finishedDaily(get(game.gameHistory), 4)?.score).toBe(9);
  expect(game.finishedDaily(get(game.gameHistory), 5)).toBeUndefined();
});

test("neither changing mode nor reloading brings back a finished board", async () => {
  let first = game.prng.getSeed();
  finish();
  game.changeMode("50 Letters");
  let second = game.prng.getSeed();
  expect(second).not.toBe(first);
  finish();
  vi.resetModules();
  game = await import("./stores"); // the address still names the second board
  expect([first, second]).not.toContain(game.prng.getSeed());
  expect([onBoard(), get(game.supply)]).toEqual([25, 25]);
});

test.each([4, 6, 7, 8, 10])("a %d wide board works like any other", (size) => {
  game.changeMode("50 Letters");
  game.changeSize(size);
  let cells = size * size;
  expect(get(game.mode)).toBe(`${2 * cells} Letters`); // still two boards' worth
  expect([onBoard(), get(game.supply)]).toEqual([cells, cells]);
  let [first, last, below] = [0, size - 1, size].map((i) => board()[i]);
  expect(!!game.areTouching(first, below)).toBe(true);
  expect(!!game.areTouching(last, below)).toBe(false); // the edges don't wrap
  let above = board()[0];
  game.replaceLetter(board()[size]);
  expect(board()[size]).toBe(above);
  while (onBoard()) game.replaceLetter(board().filter((l) => l.letter)[0]);
  expect(board().length).toBe(cells);
});

test("the size is remembered, along with what you were playing on it", async () => {
  game.changeSize(8);
  game.changeMode("256 Letters");
  vi.resetModules();
  game = await import("./stores");
  expect([get(game.size), get(game.mode), onBoard()]).toEqual([8, "256 Letters", 64]);
});

test("each size has its own board for today and its own high score", () => {
  game.newGame();
  let today = game.prng.getSeed();
  finish();
  expect(get(game.bestGame)?.score).toBe(9);
  game.changeSize(6);
  expect([game.prng.getSeed(), game.prng.mode]).toEqual([today, "daily"]);
  expect(get(game.bestGame)).toBeNull();
  game.changeSize(5);
  expect(game.prng.getSeed()).not.toBe(today);
});

test("each shortest word has its own high score, and is remembered", async () => {
  expect(get(game.minLength)).toBe(3);
  let before = board().map((l) => l.letter);
  game.changeLength(5);
  expect(board().map((l) => l.letter)).toEqual(before);
  game.gameHistory.update((h) => [
    ...h,
    { words: ["crane"], score: 9, date: new Date(), mode: get(game.mode), size: 5, minLength: 5 },
  ]);
  expect(get(game.bestGame)?.score).toBe(9);
  game.changeLength(4);
  expect(get(game.bestGame)).toBeNull();
  vi.resetModules();
  game = await import("./stores");
  expect(get(game.minLength)).toBe(4);
});

test("words that miss the cut are kept with their board, once each", () => {
  game.missCut("cat", 5);
  game.missCut("dog", 6);
  game.missCut("cat", 5);
  expect(get(game.missedCut)).toEqual({ word: "cat", points: 5 });
  game.selected.set([board()[3]]);
  game.recordStep();
  expect(get(game.steps)[0].tried).toEqual(["cat", "dog"]);
  expect(get(game.tried)).toEqual([]);
});

test("lowering the cut is only for the board you're on", () => {
  game.lowerCut();
  game.lowerCut();
  game.selected.set([board()[3]]);
  game.recordStep();
  expect([get(game.steps)[0].lowered, get(game.lowered)]).toEqual([2, 0]);
  game.lowerCut();
  game.startGame(7, "random");
  expect(get(game.lowered)).toBe(0);
});

const spell = (word: string) => [...word].map((letter, id) => ({ id: -id, letter }));

test("The Cut has its own high score, and only takes words that make it", async () => {
  let { counts } = await import("./words");
  game.changeLength(3, true);
  expect(get(game.cutting)).toBe(true);
  game.gameHistory.update((h) => [
    ...h,
    { words: ["cat"], score: 30, date: new Date(), mode: get(game.mode), size: 5, minLength: 3 },
    { words: ["cat"], score: 9, date: new Date(), mode: get(game.mode), size: 5, minLength: 3, cut: true },
  ]);
  expect(get(game.bestGame)?.score).toBe(9);
  game.cut.set({ line: 12, words: new Set() });
  expect(["cat", "jumped"].filter((w) => get(counts)(spell(w)))).toEqual(["jumped"]);
  game.changeLength(3);
  expect(get(game.bestGame)?.score).toBe(30);
});

test("old games that used two-letter words don't count as 3+", () => {
  let old = { date: new Date(), mode: "75 Letters", seed: 1 };
  game.gameHistory.set([
    { ...old, words: ["go", "crane"], score: 80 },
    { ...old, words: ["cat", "crane"], score: 40 },
  ]);
  expect(get(game.bestGame)?.score).toBe(40);
});

test("only words long enough count, or get a flower", async () => {
  let { counts, growBouquet } = await import("./words");
  let text = "cat" + "xes" + "xxx"; // cat, cats, east...
  for (let n of game.LENGTHS) {
    game.changeLength(n);
    expect(["go", "cat", "cats", "crane"].filter((w) => get(counts)(spell(w))).length).toBe(6 - n);
    expect(get(growBouquet)(text).words.every((w) => w.length >= n)).toBe(true);
  }
});

test("a redeal goes on until the board will do", () => {
  let tries = 0;
  game.redeal(() => ++tries == 4);
  expect(tries).toBe(4);
  expect([onBoard(), get(game.supply)]).toEqual([25, 50]);
});

test("scores from before there were sizes count as 5×5", () => {
  game.gameHistory.set([{ words: [], score: 40, date: new Date(), mode: "75 Letters", seed: 1 }]);
  expect(get(game.bestGame)?.score).toBe(40);
});
