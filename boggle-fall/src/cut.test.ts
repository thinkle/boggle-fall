import { expect, test } from "vitest";
import { gardener } from "./bouquet";
import { MORE_WORDS, TOP_WORDS, cutFor, rankOf } from "./cut";
import { makeDictionary } from "./versus/rules";

// On a 4×4 board of different letters, each word is found once
const BOARD = "abcdefghijklmnop";
const bouquetOf = (points: Record<string, number>, board = BOARD) =>
  gardener(() => makeDictionary(Object.keys(points)), 2, (w) => points[w])(board);
const makers = (points: Record<string, number>) => [...cutFor(bouquetOf(points)).words].sort();

test("the line is the score of the last of the top words, and ties with it make it too", () => {
  let words = "ab bc cd ef fg gh ij jk kl mn no op ae bf cg dh ei fj".split(" ");
  let points = (i: number) => (i < TOP_WORDS - 1 ? 42 : i < TOP_WORDS + 1 ? 40 : 1);
  let cut = cutFor(bouquetOf(Object.fromEntries(words.map((w, i) => [w, points(i)]))));
  expect(cut.line).toBe(40);
  expect(cut.words.size).toBe(TOP_WORDS + 1);
});

test("with few words left, they have to be average or better", () => {
  expect(cutFor(bouquetOf({ ab: 20, bc: 6, cd: 5 })).line).toBe(11);
});

test("lowering it lets in more each time, until anything counts", () => {
  let words = "ab bc cd ef fg gh ij jk kl mn no op ae bf cg dh ei fj gk hl im jn ko lp af be bg cf ch dg".split(" ");
  let bouquet = bouquetOf(Object.fromEntries(words.map((w, i) => [w, 100 - i])));
  let sizes = [0, 1, 2, 3, 4].map((n) => cutFor(bouquet, n).words.size);
  expect(sizes).toEqual([TOP_WORDS, TOP_WORDS + MORE_WORDS, 25, 30, 30]);
  expect([1, 3, 4].map((n) => cutFor(bouquet, n).line)).toEqual([81, 71, 0]);
});

test("lowering it does something even when the average set it", () => {
  let bouquet = bouquetOf({ ab: 20, bc: 6, cd: 5 });
  expect(cutFor(bouquet, 1)).toEqual({ line: 0, words: new Set(["ab", "bc", "cd"]) });
});

test("a scrap doesn't count just because there's nothing better in its corner", () => {
  expect(makers({ ab: 20, abc: 19, op: 3 })).toEqual(["ab", "abc"]);
});

test("the only word left makes the cut, and an empty board has none", () => {
  expect(makers({ ab: 5 })).toEqual(["ab"]);
  expect(cutFor(bouquetOf({ zz: 5 }))).toEqual({ line: 0, words: new Set() });
});

test("a word made two ways takes up one place", () => {
  let bouquet = bouquetOf({ ab: 9, cd: 4 }, "abab" + "....".repeat(2) + "..cd");
  expect(bouquet.flowers.length).toBeGreaterThan(2);
  expect(cutFor(bouquet).line).toBe(7); // the average of 9 and 4
  expect([rankOf(bouquet, 9), rankOf(bouquet, 4)]).toEqual([1, 2]);
});
