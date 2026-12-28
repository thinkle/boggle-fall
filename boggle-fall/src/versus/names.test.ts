import { expect, test } from "vitest";
import { isRude } from "./names";

test.each([
  "fuck", "Sh1t", "b1tch", "fùck", "ｆｕｃｋ", "fu\u200bck", "f u c k", "f.u.c.k", "f_u_c_k",
  "xx f u c k", "hitler", "H1tler", "Nazi", "kkk", "KKK 4", "kys", "kill yourself", "phuck",
])("%s is refused", (name) => {
  expect(isRude(name)).toBe(true);
});

test.each([
  "Tom", "J K R", "A J", "Mr T", "Player 1", "Cassandra", "Hassan", "Hancock", "Dickson",
  "Fukuda", "Nishit", "Dikshit", "Fagan", "Van Dyke", "Nazir", "Nazia", "Spicer", "Thoth",
  "Kkristen", "Zoë", "李明", "Мария", "🐸",
])("%s is fine", (name) => {
  expect(isRude(name)).toBe(false);
});
