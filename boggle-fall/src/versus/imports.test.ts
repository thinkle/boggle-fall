import { existsSync, readFileSync } from "fs";
import { dirname, join } from "path";
import { expect, test } from "vitest";

/* Solo's stores deal a board as they load, and write it in the page's address. On the
   head-to-head page that would wipe out the game code someone followed a link to. */
test("head-to-head never loads solo's stores", () => {
  let seen = new Set<string>();
  function follow(file: string) {
    if (seen.has(file)) return;
    seen.add(file);
    let source = readFileSync(file, "utf8");
    for (let [, what, from] of source.matchAll(/^\s*(?:import|export)\s([^;]*?)from\s+"(\.[^"?]+)"/gm)) {
      if (what.startsWith("type ")) continue;
      let path = join(dirname(file), from);
      let found = [path, `${path}.ts`].find((p) => /\.(ts|svelte)$/.test(p) && existsSync(p));
      if (found) follow(found);
    }
  }
  follow("src/versus/main.ts");
  expect([...seen]).toContain("src/lib/LetterBlock.svelte"); // it does follow them
  expect([...seen]).not.toContain("src/stores.ts");
});
