import { expect, test } from "vitest";
import { gardener } from "./bouquet";
import { TOP_WORDS, countMakers, cutFor } from "./cut";
import { makeDictionary } from "./versus/rules";

// On a 4×4 board of different letters, each two-letter word is found once
const BOARD = "abcdefghijklmnop";
const bouquetOf = (points: Record<string, number>) =>
  gardener(() => makeDictionary(Object.keys(points)), 2, (w) => points[w])(BOARD);

test("the cut is the tenth best word's score, and ties with it make it too", () => {
  let pairs = ["ab", "bc", "cd", "ef", "fg", "gh", "ij", "jk", "kl", "mn", "no", "op", "ae"];
  let bouquet = bouquetOf(Object.fromEntries(pairs.map((w, i) => [w, i < 9 ? 45 : i < 11 ? 40 : 1])));
  expect(cutFor(bouquet)).toBe(40);
  expect(countMakers(bouquet, 40)).toBe(TOP_WORDS + 1);
});

test("with few words left, they have to be average or better", () => {
  let bouquet = bouquetOf({ ab: 20, bc: 6, cd: 5 });
  expect(cutFor(bouquet)).toBe(11);
  expect(countMakers(bouquet, 11)).toBe(1);
});

test("the only word left makes the cut, and an empty board has none", () => {
  expect(cutFor(bouquetOf({ ab: 5 }))).toBe(5);
  expect(cutFor(bouquetOf({ zz: 5 }))).toBe(0);
});

test("a word made two ways takes up one place", () => {
  let bouquet = gardener(() => makeDictionary(["ab", "cd"]), 2, (w) => (w == "ab" ? 9 : 4))("abab" + "....".repeat(2) + "..cd");
  expect(bouquet.flowers.length).toBeGreaterThan(2);
  expect(cutFor(bouquet)).toBe(7); // the average of 9 and 4
});
