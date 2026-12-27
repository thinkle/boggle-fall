/* Once the letters run out, the board thins into islands and then runs dry.
   These keep it going, for solo and head-to-head alike. Pure. */

/* An automatic shuffle has to offer at least this many words, so there's a choice */
export const MIN_CHOICES = 2;
/* Plenty: if a few hundred random arrangements all fail, there's rarely one to find */
export const SHUFFLE_TRIES = 300;

/* Letters fall, so an island can only be cut off by a whole empty column. Close
   those up: the biggest island stays put and the others slide over to it. */
export function joinIslands<T>(cells: T[], size: number, isGap: (cell: T) => boolean): T[] {
  let counts = Array.from({ length: size }, (_, col) =>
    cells.filter((cell, i) => i % size == col && !isGap(cell)).length
  );
  let full = counts.map((_, col) => col).filter((col) => counts[col]);

  let islands: number[][] = [];
  for (let col of full) {
    if (counts[col - 1]) islands[islands.length - 1].push(col);
    else islands.push([col]);
  }
  if (islands.length < 2) return cells;

  let letters = (island: number[]) => island.reduce((sum, col) => sum + counts[col], 0);
  let biggest = islands.reduce((a, b) => (letters(b) > letters(a) ? b : a));
  let start = biggest[0] - full.indexOf(biggest[0]);
  let empty = counts.map((_, col) => col).filter((col) => !counts[col]);
  // Which column each one is filled from
  let from = [...empty.slice(0, start), ...full, ...empty.slice(start)];
  return cells.map((_, i) => cells[i - (i % size) + from[i % size]]);
}

export function shuffled<T>(items: T[], random: () => number = Math.random): T[] {
  let a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    let j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
