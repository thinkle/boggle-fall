/* Shared-board rules for head-to-head play. Pure: no DOM, network or stores,
   so they can be tested on their own. */
import { joinIslands } from "../endgame";

export const BOARD_SIZES = [5, 6, 7, 8, 10]; // letters along each side
export const DEFAULT_SIZE = 5;
export const MAX_PLAYERS = 16;
export const PUBLIC_PLAYERS = 8; // strangers spill into another game beyond this
export const WORD_LENGTHS = [3, 4, 5]; // choices for the shortest word allowed
export const DEFAULT_LENGTH = 4;
/* Instead of a length, people can vote for The Cut (cut.ts): only the best words on the
   board count, so long as they have CUT_LENGTH letters */
export const CUT = 0;
export const CUT_LENGTH = 3;

/* Bigger tables get more letters, so everyone gets a fair few words. Rounded up
   to whole boards. */
export function tilesFor(playerCount: number, size: number) {
  let board = size * size;
  let enough = board + 35 + 20 * Math.max(0, playerCount - 2);
  return Math.ceil(enough / board) * board;
}

/* Small groups all have to agree to shuffle or to lower the cut; a crowd never would */
export function votesNeeded(voters: number) {
  return voters <= 4 ? voters : Math.floor(voters / 2) + 1;
}

/* The settings each person has asked for, and when they first picked each value */
export type Setting = "minLength" | "size";
export type Votes = Partial<Record<Setting, { choice: number; picked: Record<number, number> }>>;

/* The most votes wins, and a tie goes to whichever got a vote last. Going back to
   something you picked before keeps its old place, so re-tapping can't win a tie. */
export function winningVote(ballots: Votes[], setting: Setting, current: number) {
  let options = new Map<number, { count: number; last: number }>();
  for (let vote of ballots.map((b) => b[setting])) {
    if (!vote) continue;
    let { count, last } = options.get(vote.choice) ?? { count: 0, last: 0 };
    options.set(vote.choice, {
      count: count + 1,
      last: Math.max(last, vote.picked[vote.choice]),
    });
  }
  let [winner] = [...options].sort(([, a], [, b]) => b.count - a.count || b.last - a.last);
  return winner ? winner[0] : current;
}

export type Tile = { id: number; letter: string };
export type Board = (Tile | null)[];

export type Player = {
  name: string;
  score: number;
  stuck: boolean;
  shuffle: boolean; // has asked for a shuffle
  lower: boolean; // has asked to lower the cut
  connected: boolean;
  waiting: boolean; // not in a round: in the lobby, or arrived after one ended
  votes: Votes;
};
export type Move = {
  player: number;
  word: string;
  points: number;
  best: number; // the most anyone could have scored on that board
  tied: number[]; // others who had the same word, so nobody scored
  beaten: Attempt[]; // words that lost these letters to this one
  // For looking back: the board it was found on, and which cells (see bouquet.ts)
  board: string;
  path: number[];
  lowered?: number; // how many times the cut had been lowered for it
};
/* A board people gave up on, though it had words: they voted to shuffle it, or were
   all stuck. For looking back. */
export type Stop = {
  why: "shuffle" | "stuck";
  after: number; // how many moves came before it
  board: string;
  lowered?: number;
};
export type Attempt = { player: number; word: string };
/* A word someone has made but not yet been given: a better one can take it */
export type Claim = Move & {
  id: number;
  tiles: number[];
  due: number; // when it's settled
};
export type Ending = "words" | "stuck";
export type Phase = "lobby" | "countdown" | "playing" | "over";

export type GameState = {
  open: boolean; // anyone can be sent here to play
  phase: Phase;
  ended: Ending | null; // why the last round finished
  // Between rounds, these two are what the votes favor; the board on show may differ
  minLength: number; // or then it can be CUT
  size: number;
  playedLength: number; // the shortest word allowed in the latest round
  cutting: boolean; // whether that round was The Cut
  lowered: number; // how many times the cut has been lowered for this board
  board: Board;
  bagCount: number;
  // Anyone waiting comes after everyone in the round
  players: Player[];
  moves: Move[];
  stops: Stop[];
  claims: Claim[]; // never share a letter
  shuffles: number;
  agreed: boolean; // whether the last shuffle was voted for
};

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

/* Boards are square, so their length says how wide they are */
export function sizeOf(board: Board) {
  return Math.sqrt(board.length);
}

export function touching(a: number, b: number, size: number) {
  return (
    a != b &&
    Math.abs((a % size) - (b % size)) < 2 &&
    Math.abs(Math.floor(a / size) - Math.floor(b / size)) < 2
  );
}

/* The tiles for a path, or null if it isn't a legal path on this board. */
export function resolvePath(board: Board, ids: number[]): Tile[] | null {
  if (new Set(ids).size != ids.length) return null;
  let indices = ids.map((id) => board.findIndex((t) => t?.id === id));
  if (indices.includes(-1)) return null;
  for (let i = 1; i < indices.length; i++) {
    if (!touching(indices[i - 1], indices[i], sizeOf(board))) return null;
  }
  return indices.map((i) => board[i] as Tile);
}

export function toWord(tiles: Tile[]) {
  return tiles.map((t) => t.letter).join("");
}

/* Remove tiles; what's above falls, and the bag refills from the top. Once it's
   empty, islands slide together. */
export function removeTiles(board: Board, ids: number[], bag: Tile[]) {
  let size = sizeOf(board);
  let next: Board = Array(board.length).fill(null);
  let rest = [...bag];
  for (let col = 0; col < size; col++) {
    let row = size - 1;
    for (let r = size - 1; r >= 0; r--) {
      let tile = board[r * size + col];
      if (tile && !ids.includes(tile.id)) {
        next[row * size + col] = tile;
        row--;
      }
    }
    for (; row >= 0; row--) {
      next[row * size + col] = rest.shift() || null;
    }
  }
  return { board: joinIslands(next, size, (tile) => !tile), bag: rest };
}

/* Depth-first walk of every path, pruned by `keep`. Stops when `done`. */
function search(
  board: Board,
  keep: (word: string) => boolean,
  done: (word: string) => boolean
): number[] | null {
  let size = sizeOf(board);
  function walk(path: number[], word: string): number[] | null {
    if (done(word)) return path;
    let last = path[path.length - 1];
    for (let i = 0; i < board.length; i++) {
      let tile = board[i];
      if (!tile || path.includes(i) || !touching(last, i, size)) continue;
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

/* Whether there are at least `count` different words to choose from. */
export function hasWords(board: Board, dict: Dictionary, minLength: number, count: number) {
  let found = new Set<string>();
  return !!search(
    board,
    (w) => dict.prefixes.has(w),
    (w) => {
      if (w.length >= minLength && dict.words.has(w)) found.add(w);
      return found.size >= count;
    }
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
