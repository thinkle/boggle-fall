import { expect, test } from "vitest";
import { joinIslands } from "./endgame";

const join = (...rows: string[]) => {
  let size = rows[0].length;
  let joined = joinIslands([...rows.join("")], size, (c) => c == ".").join("");
  return rows.map((_, i) => joined.slice(i * size, (i + 1) * size));
};

test("a small island slides over to the biggest", () => {
  expect(join("...d.", "a..ef")).toEqual(["...d.", "..aef"]);
  expect(join("ab...", "cd..e")).toEqual(["ab...", "cde.."]);
});

test("islands on both sides close in, keeping their order", () => {
  expect(join("..x..", "a.b.c")).toEqual(["..x..", ".abc."]);
  expect(join("......y", "a.b.c.d")).toEqual(["......y", "...abcd"]);
});

test("a board that's all connected stays where it is", () => {
  expect(join(".....", ".ab..")).toEqual([".....", ".ab.."]);
  expect(join(".....", ".....")).toEqual([".....", "....."]);
});
