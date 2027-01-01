/* Every word on a board, as a bouquet: each stem spells its way out from a first
   letter, and each word ends in a flower that's bigger the more it's worth. Pure
   apart from drawing on the canvas it's given. */
import type { Dictionary } from "./versus/rules";

/* A board as text, a letter per cell, so that whole games are cheap to keep */
export const GAP = ".";
export const boardText = (cells: ({ letter: string } | null)[]) =>
  cells.map((c) => c?.letter || GAP).join("");

/* A word someone played, and the board they found it on */
export type Step = { board: string; path: number[]; tried?: string[]; lowered?: number };
// path is cells, in order. tried is words that missed the cut, and lowered is how many
// times it was lowered (cut.ts)

export type Stem = {
  path: number[];
  word: string;
  points: number; // 0 if it's only on the way to a word
  children: Stem[];
  // Where it's drawn: a curve from one end to the other
  from: [number, number];
  bend: [number, number, number, number];
  to: [number, number];
};
export type Bouquet = {
  stems: Stem[];
  flowers: Stem[];
  words: string[]; // each word once, though it may have several flowers
  best: Stem | null;
};
export type Grow = (board: string, played?: number[]) => Bouquet;

export const SCENE = 1200; // the canvas is this many units square
const PAD = 60;
const LENGTH = 100; // of the stem for one letter
const SPREAD = 60; // degrees between the outermost branches
const CROWDED = 500; // beyond this many flowers, let them overlap

export const flowerSize = (points: number) => Math.min(60, 3 + points);

function neighbors(board: string) {
  let size = Math.sqrt(board.length);
  return [...board].map((_, a) =>
    [...board].flatMap((letter, b) =>
      letter != GAP &&
      a != b &&
      Math.abs((a % size) - (b % size)) < 2 &&
      Math.abs(Math.floor(a / size) - Math.floor(b / size)) < 2
        ? [b]
        : []
    )
  );
}

/* A bouquet grower that remembers its last few, since the same board gets asked
   for by several parts of the screen. `dict` is a function so that it's only
   built when it's first needed. A word that was played is always in there, even
   one the dictionary keeps quiet about. */
export function gardener(
  dict: () => Dictionary,
  minLength: number,
  score: (word: string) => number
): Grow {
  let recent = new Map<string, Bouquet>();
  return (board, played = []) => {
    let key = `${board} ${played}`;
    let bouquet = recent.get(key) ?? grow(board, played, dict(), minLength, score);
    recent.delete(key);
    recent.set(key, bouquet);
    if (recent.size > 6) recent.delete(recent.keys().next().value as string);
    return bouquet;
  };
}

function grow(
  board: string,
  played: number[],
  dict: Dictionary,
  minLength: number,
  score: (word: string) => number
): Bouquet {
  let near = neighbors(board);
  let flowers: Stem[] = [];

  function sprout(path: number[], word: string): Stem | null {
    let onPlayed = path.every((cell, i) => cell == played[i]);
    if (!onPlayed && !dict.prefixes.has(word)) return null;
    let isWord =
      (word.length >= minLength && dict.words.has(word)) ||
      (onPlayed && path.length == played.length);
    let stem: Stem = {
      path,
      word,
      points: isWord ? score(word) : 0,
      children: [],
      from: [0, 0],
      bend: [0, 0, 0, 0],
      to: [0, 0],
    };
    for (let next of near[path[path.length - 1]]) {
      if (path.includes(next)) continue;
      let child = sprout([...path, next], word + board[next]);
      if (child) stem.children.push(child);
    }
    if (isWord) flowers.push(stem);
    return isWord || stem.children.length ? stem : null;
  }

  let stems = [...board].flatMap((letter, cell) => {
    let stem = letter == GAP ? null : sprout([cell], letter);
    return stem ? [stem] : [];
  });
  arrange(stems, flowers.length, randomFrom(board));
  return {
    stems,
    flowers,
    words: [...new Set(flowers.map((f) => f.word))],
    best: flowers.reduce<Stem | null>(
      (best, f) => (best && best.points >= f.points ? best : f),
      null
    ),
  };
}

/* The same board always gives the same bouquet, so you'll know it in the review */
function randomFrom(text: string) {
  let a = 0;
  for (let ch of text) a = (Math.imul(a, 31) + ch.charCodeAt(0)) | 0;
  return () => {
    let t = (a += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function arrange(stems: Stem[], count: number, random: () => number) {
  let placed: { x: number; y: number; size: number }[] = [];
  const clamp = (n: number) => Math.min(SCENE - PAD, Math.max(PAD, n));

  /* Spiral out from where a flower would go until it's clear of the others */
  function findRoom(x: number, y: number, size: number): [number, number] {
    let best: [number, number] = [x, y];
    let least = Infinity;
    let radius = 0;
    for (let angle = 0; radius < LENGTH * 0.6; angle += 0.25) {
      let cx = clamp(x + radius * Math.cos(angle));
      let cy = clamp(y + radius * Math.sin(angle));
      let overlap = 0;
      for (let p of placed) {
        overlap += Math.max(0, p.size + size - Math.hypot(cx - p.x, cy - p.y));
        if (overlap >= least) break;
      }
      if (overlap < least) {
        least = overlap;
        best = [cx, cy];
      }
      if (!overlap) break;
      radius += angle * 0.2;
    }
    return best;
  }

  function place(stem: Stem, from: [number, number], degrees: number) {
    let angle = (degrees * Math.PI) / 180;
    let to: [number, number] = [
      clamp(from[0] + LENGTH * Math.cos(angle)),
      clamp(from[1] + LENGTH * Math.sin(angle)),
    ];
    if (stem.points) {
      let size = flowerSize(stem.points);
      if (count < CROWDED) to = findRoom(...to, size);
      placed.push({ x: to[0], y: to[1], size });
    }
    let along = 0.2 + random() * 0.6;
    let sway = random() * 20;
    let bx = from[0] + along * (to[0] - from[0]);
    let by = from[1] + along * (to[1] - from[1]);
    let [dx, dy] = [-Math.sin(angle) * sway, Math.cos(angle) * sway];
    stem.from = from;
    stem.bend = [bx + dx, by + dy, bx - dx, by - dy];
    stem.to = to;
    let n = stem.children.length;
    stem.children.forEach((child, i) => {
      let turn = n > 1 ? -SPREAD / 2 + (SPREAD / n) * i : random() * 10 - 5;
      place(child, to, degrees + turn);
    });
  }
  stems.forEach((stem, i) =>
    place(stem, [PAD + (50 / stems.length) * i, SCENE], -80 + random() * 60)
  );
}

export const samePath = (a: number[], b: number[]) =>
  a.length == b.length && a.every((cell, i) => cell == b[i]);

const LIT_SCALE = 1.4;

/* The part of the scene with something in it: left, top and size of a square.
   Leaves room for any of the flowers to be lit, petals and all. */
export function frame({ flowers }: Bouquet): [number, number, number] {
  let [left, right, top] = [0, 260, SCENE - 200];
  for (let { to, points } of flowers) {
    let reach = 2 * LIT_SCALE * flowerSize(points);
    left = Math.min(left, to[0] - reach);
    right = Math.max(right, to[0] + reach);
    top = Math.min(top, to[1] - reach);
  }
  let size = Math.max(right - left, SCENE - top);
  return [left - (size - (right - left)) / 2, SCENE - size, size];
}

/* The flower nearest a point in the scene, if it's within reach */
export function flowerNear({ flowers }: Bouquet, x: number, y: number, reach: number) {
  let nearest: Stem | null = null;
  for (let f of flowers) {
    // Big flowers are easier to hit
    let distance = Math.hypot(f.to[0] - x, f.to[1] - y) - flowerSize(f.points);
    if (distance < reach) {
      reach = distance;
      nearest = f;
    }
  }
  return nearest;
}

export type Shades = { made: Set<string>; tried: Set<string> };
export type Lit = { path: number[]; color: string };

/* Draw it, with some of the words lit up, or only those words. If there's a cut,
   the words that make it stand out, and the rest are gray, or dusky if you tried them. */
export function draw(
  ctx: CanvasRenderingContext2D,
  { stems }: Bouquet,
  lit: Lit[],
  litOnly = false,
  cut: Shades | null = null
) {
  const visit = (each: (stem: Stem) => void) => {
    let walk = (stem: Stem) => (each(stem), stem.children.forEach(walk));
    stems.forEach(walk);
  };
  if (!litOnly) {
    visit((stem) => drawStem(ctx, stem, "#9db49c"));
    if (cut) {
      visit((stem) => {
        if (stem.points && !cut.made.has(stem.word) && !cut.tried.has(stem.word)) {
          drawFlower(ctx, stem, "#ececec", "#dcdcdc", "#c8c8c8");
        }
      });
      visit((stem) => {
        if (!stem.points) return;
        if (cut.made.has(stem.word)) drawFlower(ctx, stem, "#ffc53d", "#f0a800", "#a8641c");
        else if (cut.tried.has(stem.word)) drawFlower(ctx, stem, "#c995aa", "#b27a92", "#7d4a60");
      });
    } else visit((stem) => stem.points && drawFlower(ctx, stem, "#ffd4e1", "#ffc4d1", "#d2b48c"));
  }
  for (let { path } of lit) {
    visit((stem) => {
      if (samePath(stem.path, path.slice(0, stem.path.length))) {
        drawStem(ctx, stem, "#007730");
      }
    });
  }
  for (let { path, color } of lit) {
    visit((stem) => {
      if (samePath(stem.path, path)) drawFlower(ctx, stem, color, "white", "#ffcc00", LIT_SCALE);
    });
  }
}

function drawStem(ctx: CanvasRenderingContext2D, { path, from, bend, to }: Stem, color: string) {
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(8 - (path.length - 1) / 2, 3);
  ctx.beginPath();
  ctx.moveTo(...from);
  ctx.bezierCurveTo(...bend, ...to);
  ctx.stroke();
}

const PETALS = 8;
function drawFlower(
  ctx: CanvasRenderingContext2D,
  { to: [x, y], points }: Stem,
  petals: string,
  edge: string,
  center: string,
  grow = 1
) {
  let size = flowerSize(points) * grow;
  if (grow > 1) size = Math.max(size, 14); // so a lit one can't be missed
  ctx.lineWidth = 2;
  ctx.fillStyle = petals;
  ctx.strokeStyle = edge;
  for (let i = 0; i < PETALS; i++) {
    let angle = (i / PETALS) * 2 * Math.PI;
    ctx.beginPath();
    ctx.ellipse(
      x + Math.cos(angle) * size,
      y + Math.sin(angle) * size,
      size,
      size / 4,
      angle,
      0,
      2 * Math.PI
    );
    ctx.fill();
    ctx.stroke();
  }
  ctx.fillStyle = center;
  ctx.beginPath();
  ctx.arc(x, y, size / 2, 0, 2 * Math.PI);
  ctx.fill();
}
