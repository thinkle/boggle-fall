import { expect, test } from "vitest";
import { gardener } from "./bouquet";
import { TOP_WORDS, cutFor, makesCut, rankOf } from "./cut";
import { makeDictionary } from "./versus/rules";

// On a 4×4 board of different letters, each word is found once
const BOARD = "abcdefghijklmnop";
const bouquetOf = (points: Record<string, number>, board = BOARD) =>
  gardener(() => makeDictionary(Object.keys(points)), 2, (w) => points[w])(board);
const makers = (points: Record<string, number>) => [...cutFor(bouquetOf(points)).words].sort();

test("the line is the tenth best word's score, and ties with it make it too", () => {
  // Every one of them goes through f, so there's no other way in but the last
  let words = ["fa", "fb", "fc", "fe", "fg", "fi", "fj", "fk", "ab", "bc", "ef", "af"];
  let cut = cutFor(bouquetOf(Object.fromEntries(words.map((w, i) => [w, i < 9 ? 42 : i < 11 ? 40 : 1]))));
  expect(cut.line).toBe(40);
  expect(cut.words.size).toBe(TOP_WORDS + 1);
});

test("with few words left, they have to be average or better", () => {
  expect(cutFor(bouquetOf({ ab: 20, bc: 6, abc: 5 })).line).toBe(11);
});

test("below the line, the best word for any of its letters makes it", () => {
  // bc is beaten on b, but nothing else uses c. Both of ba's letters do better in ab.
  expect(makers({ ab: 20, ba: 6, bc: 5 })).toEqual(["ab", "bc"]);
  // So one good letter can't shut out the rest of the board
  expect(makers({ ab: 30, abc: 29, op: 4, po: 3 })).toEqual(["ab", "abc", "op"]);
});

test("a word without a flower is judged the same way", () => {
  let cut = cutFor(bouquetOf({ ab: 20, bc: 6 }));
  expect(makesCut(cut, "fb", [5, 1], 13)).toBe(true); // over the line
  expect(makesCut(cut, "ba", [1, 0], 12)).toBe(false);
  expect(makesCut(cut, "cb", [2, 1], 7)).toBe(true); // the best use of the c
});

test("the only word left makes the cut, and an empty board has none", () => {
  expect(makers({ ab: 5 })).toEqual(["ab"]);
  expect(cutFor(bouquetOf({ zz: 5 }))).toMatchObject({ line: 0, words: new Set() });
});

test("a word made two ways takes up one place", () => {
  let bouquet = bouquetOf({ ab: 9, cd: 4 }, "abab" + "....".repeat(2) + "..cd");
  expect(bouquet.flowers.length).toBeGreaterThan(2);
  expect(cutFor(bouquet).line).toBe(7); // the average of 9 and 4
  expect([rankOf(bouquet, 9), rankOf(bouquet, 4)]).toEqual([1, 2]);
});
