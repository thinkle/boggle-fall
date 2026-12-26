/* Shared-board rules for head-to-head play. Pure: no DOM, network or stores,
   so the same code runs in the browser and on whatever is hosting the game. */

export const SIZE = 5;
export const MAX_PLAYERS = 4;

/* Bigger tables get more letters, so rounds last about as long */
export function tilesFor(playerCount: number) {
  return 60 + 20 * Math.max(0, playerCount - 2);
}

export type Tile = { id: number; letter: string };
export type Board = (Tile | null)[];

export type Player = {
  name: string;
  minLength: number;
  score: number;
  stuck: boolean;
  connected: boolean;
  waiting: boolean; // not in this round: in the lobby, or arrived late
};
export type Move = {
  player: number;
  word: string;
  points: number;
  best: number; // the most anyone could have scored on that board
  cells: number[]; // where the word was, before its letters fell away
};
export type Phase = "lobby" | "countdown" | "playing" | "over";

export type GameState = {
  phase: Phase;
  board: Board;
  bagCount: number;
  // Anyone waiting comes after everyone in the round
  players: Player[];
  moves: Move[];
  shuffles: number;
};

export type ServerMessage =
  | { type: "state"; state: GameState; you: number | null }
  | { type: "tracing"; player: number; active: boolean }
  | { type: "reject"; reason: string };

export type ClientMessage =
  | { type: "join"; token: string; name: string; minLength: number }
  | { type: "start" }
  | { type: "tracing"; active: boolean }
  | { type: "claim"; ids: number[] }
  | { type: "stuck"; stuck: boolean };

export type Dictionary = { words: Set<string>; prefixes: Set<string> };

export function parseWords(raw: string): string[] {
  return raw
    .split("\n")
    .map((w) => w.replace(/\s/g, "").toLowerCase())
    .filter((w) => w);
}

export function makeDictionary(words: string[]): Dictionary {
  let prefixes = new Set<string>();
  for (let w of words) {
    for (let i = 1; i <= w.length; i++) prefixes.add(w.substring(0, i));
  }
  return { words: new Set(words), prefixes };
}

export function touching(a: number, b: number) {
  return (
    a != b &&
    Math.abs((a % SIZE) - (b % SIZE)) < 2 &&
    Math.abs(Math.floor(a / SIZE) - Math.floor(b / SIZE)) < 2
  );
}

/* The tiles for a path, or null if it isn't a legal path on this board. */
export function resolvePath(board: Board, ids: number[]): Tile[] | null {
  if (new Set(ids).size != ids.length) return null;
  let indices = ids.map((id) => board.findIndex((t) => t?.id === id));
  if (indices.includes(-1)) return null;
  for (let i = 1; i < indices.length; i++) {
    if (!touching(indices[i - 1], indices[i])) return null;
  }
  return indices.map((i) => board[i] as Tile);
}

export function toWord(tiles: Tile[]) {
  return tiles.map((t) => t.letter).join("");
}

/* Remove tiles; what's above falls, and the bag refills from the top. */
export function removeTiles(board: Board, ids: number[], bag: Tile[]) {
  let next: Board = Array(SIZE * SIZE).fill(null);
  let rest = [...bag];
  for (let col = 0; col < SIZE; col++) {
    let row = SIZE - 1;
    for (let r = SIZE - 1; r >= 0; r--) {
      let tile = board[r * SIZE + col];
      if (tile && !ids.includes(tile.id)) {
        next[row * SIZE + col] = tile;
        row--;
      }
    }
    for (; row >= 0; row--) {
      next[row * SIZE + col] = rest.shift() || null;
    }
  }
  return { board: next, bag: rest };
}

/* Depth-first walk of every path, pruned by `keep`. Stops when `done`. */
function search(
  board: Board,
  keep: (word: string) => boolean,
  done: (word: string) => boolean
): number[] | null {
  function walk(path: number[], word: string): number[] | null {
    if (done(word)) return path;
    let last = path[path.length - 1];
    for (let i = 0; i < board.length; i++) {
      let tile = board[i];
      if (!tile || path.includes(i) || !touching(last, i)) continue;
      if (!keep(word + tile.letter)) continue;
      let found = walk([...path, i], word + tile.letter);
      if (found) return found;
    }
    return null;
  }
  for (let i = 0; i < board.length; i++) {
    let tile = board[i];
    if (tile && keep(tile.letter)) {
      let found = walk([i], tile.letter);
      if (found) return found.map((idx) => (board[idx] as Tile).id);
    }
  }
  return null;
}

/* Some playable word of at least minLength, as tile ids. */
export function findAnyWord(board: Board, dict: Dictionary, minLength: number) {
  return search(
    board,
    (w) => dict.prefixes.has(w),
    (w) => w.length >= minLength && dict.words.has(w)
  );
}

/* The most points any word of at least minLength is worth on this board. */
export function bestScore(
  board: Board,
  dict: Dictionary,
  minLength: number,
  score: (word: string) => number
) {
  let best = 0;
  search(
    board,
    (w) => dict.prefixes.has(w),
    (w) => {
      if (w.length >= minLength && dict.words.has(w)) {
        best = Math.max(best, score(w));
      }
      return false; // keep looking
    }
  );
  return best;
}

/* Where a typed word sits on the board, as tile ids. */
export function findPath(board: Board, word: string) {
  return search(
    board,
    (w) => word.startsWith(w),
    (w) => w == word
  );
}
