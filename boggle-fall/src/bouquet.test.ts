import { expect, test } from "vitest";
import { flowerNear, gardener, samePath, SCENE } from "./bouquet";
import { makeDictionary } from "./versus/rules";

const POINTS: Record<string, number> = { cat: 5, cats: 9, act: 5, sat: 4, dog: 6 };
const dict = makeDictionary(Object.keys(POINTS));
const grow = gardener(() => dict, 3, (w) => POINTS[w] ?? 1);
/* c a t
   . s x
   d o g */
const BOARD = "cat.sxdog";

test("there's a flower for every word that can be made", () => {
  let { words, best } = grow(BOARD);
  expect([...words].sort()).toEqual(["cat", "cats", "dog", "sat"]);
  expect(best?.word).toBe("cats");
  expect(best?.path).toEqual([0, 1, 2, 4]);
});

test("the same word made two ways has two flowers but counts once", () => {
  let { words, flowers } = grow("cat" + "xax" + "xxx");
  expect(words).toEqual(["cat"]);
  expect(flowers.length).toBe(2);
});

test("a word that was played is there even if the dictionary leaves it out", () => {
  let { flowers } = grow(BOARD, [6, 7]);
  expect(flowers.some((f) => f.word == "do" && samePath(f.path, [6, 7]))).toBe(true);
  expect(grow(BOARD).words).not.toContain("do");
});

test("a board's bouquet looks the same when it's grown again, and stays in the picture", () => {
  let again = gardener(() => dict, 3, (w) => POINTS[w] ?? 1);
  let spots = grow(BOARD).flowers.map((f) => f.to);
  expect(again(BOARD).flowers.map((f) => f.to)).toEqual(spots);
  for (let n of spots.flat()) expect(n > 0 && n < SCENE).toBe(true);
});

test("tapping near a flower finds it, and far from any finds nothing", () => {
  let bouquet = grow(BOARD);
  let [x, y] = bouquet.flowers[0].to;
  expect(flowerNear(bouquet, x, y, 20)).toBe(bouquet.flowers[0]);
  expect(flowerNear(bouquet, SCENE - 1, 1, 20)).toBeNull();
});

test("an empty board grows nothing", () => {
  expect(grow(".........")).toMatchObject({ flowers: [], words: [], best: null });
});
