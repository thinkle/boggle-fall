import { expect, test } from "vitest";
import { gardener } from "./bouquet";
import { MORE_WORDS, TOP_WORDS, cutFor, rankOf } from "./cut";
import { makeDictionary } from "./versus/rules";

// On a 4×4 board of different letters, each word is found once
const BOARD = "abcdefghijklmnop";
const bouquetOf = (points: Record<string, number>, board = BOARD) =>
  gardener(() => makeDictionary(Object.keys(points)), 2, (w) => points[w])(board);
// 60 two-letter words that are all on it
const PAIRS = [...BOARD]
  .flatMap((a, i) =>
    [...BOARD].filter((_, j) => i != j && Math.abs((i % 4) - (j % 4)) < 2 && Math.abs((i >> 2) - (j >> 2)) < 2).map((b) => a + b)
  )
  .slice(0, 60);
const makers = (points: Record<string, number>) => [...cutFor(bouquetOf(points)).words].sort();

test("the line is the score of the last of the top words, and ties with it make it too", () => {
  let points = (i: number) => (i < TOP_WORDS - 1 ? 42 : i < TOP_WORDS + 1 ? 40 : 1);
  let cut = cutFor(bouquetOf(Object.fromEntries(PAIRS.map((w, i) => [w, points(i)]))));
  expect(cut.line).toBe(40);
  expect(cut.words.size).toBe(TOP_WORDS + 1);
});

// 30 words, so the top half are in
test("with fewer words, the top half make it, however big the best one is", () => {
  let points = Object.fromEntries(PAIRS.slice(0, 30).map((w, i) => [w, i ? 50 - i : 1000]));
  expect(cutFor(bouquetOf(points)).words.size).toBe(15);
});

test("at least five words make it, and with no more than that left there's no cut", () => {
  let points = (n: number) => Object.fromEntries(PAIRS.slice(0, n).map((w, i) => [w, 50 - i]));
  expect(cutFor(bouquetOf(points(6))).line).toBe(46);
  expect(cutFor(bouquetOf(points(5))).line).toBe(0);
  expect(makers({ ab: 8, bc: 7 })).toEqual(["ab", "bc"]);
});

test("lowering it lets in more each time, until anything counts", () => {
  let bouquet = bouquetOf(Object.fromEntries(PAIRS.map((w, i) => [w, 100 - i])));
  let sizes = [0, 1, 2, 7, 8].map((n) => cutFor(bouquet, n).words.size);
  expect(sizes).toEqual([TOP_WORDS, TOP_WORDS + MORE_WORDS, TOP_WORDS + 2 * MORE_WORDS, 60, 60]);
  expect([1, 7, 8].map((n) => cutFor(bouquet, n).line)).toEqual([71, 41, 0]);
});

test("lowering it does something with only a few words left", () => {
  let bouquet = bouquetOf({ ab: 20, bc: 6, cd: 5, ef: 4, gh: 3, ij: 2 });
  expect(cutFor(bouquet).line).toBe(3);
  expect(cutFor(bouquet, 1).line).toBe(0);
});

test("a scrap doesn't count just because there's nothing better in its corner", () => {
  expect(makers({ ab: 20, abc: 19, ef: 18, fg: 17, gh: 16, op: 3 })).not.toContain("op");
});

test("the only word left counts, and an empty board has none", () => {
  expect(makers({ ab: 5 })).toEqual(["ab"]);
  expect(cutFor(bouquetOf({ zz: 5 }))).toEqual({ line: 0, words: new Set() });
});

test("a word made two ways takes up one place", () => {
  let bouquet = bouquetOf({ ab: 9, cd: 4 }, "abab" + "....".repeat(2) + "..cd");
  expect(bouquet.flowers.length).toBeGreaterThan(2);
  expect([rankOf(bouquet, 9), rankOf(bouquet, 4)]).toEqual([1, 2]);
  // Six ways to make ab, but still only two words, so no cut
  expect(cutFor(bouquetOf({ ab: 9, cd: 4 }, "abababab......cd")).line).toBe(0);
});
