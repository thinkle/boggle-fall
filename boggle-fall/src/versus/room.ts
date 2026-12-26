/* What can happen to a game. There's no game server: each player's browser
   runs these inside a database transaction, so when two people grab the same
   letters the database lets one through and re-runs the other on the new board.
   No Firebase in here; every function edits the room it's given and returns a
   reason when the answer is no. */
import { letterbank } from "../letterbank";
import {
  MAX_PLAYERS,
  SIZE,
  bestScore,
  findAnyWord,
  removeTiles,
  resolvePath,
  tilesFor,
  toWord,
  type Board,
  type Dictionary,
  type GameState,
  type Move,
  type Phase,
  type Tile,
} from "./rules";

const COUNTDOWN_MS = 3000;
const MAX_NAME = 14;

export type Seat = {
  token: string;
  name: string;
  minLength: number;
  score: number;
  stuck: boolean;
  waiting: boolean;
};
export type Room = {
  phase: Phase;
  startAt: number; // when the countdown ends
  updated: number;
  nextId: number;
  board: Board;
  bag: Tile[];
  seats: Seat[];
  moves: Move[];
  shuffles: number;
};
export type Context = {
  token: string; // who's asking
  here: Set<string>; // who's connected
  now: number;
};
type Refusal = string | null;

export function newRoom(now: number): Room {
  return {
    phase: "lobby",
    startAt: 0,
    updated: now,
    nextId: 1,
    board: Array(SIZE * SIZE).fill(null),
    bag: [],
    seats: [],
    moves: [],
    shuffles: 0,
  };
}

export function phaseAt(room: Room, now: number): Phase {
  return room.phase == "countdown" && now >= room.startAt ? "playing" : room.phase;
}

/* A seat is held only for someone who's part of this round */
function seatsHeld(room: Room, here: Set<string>) {
  return room.seats.filter((s) => !s.waiting || here.has(s.token));
}

export function view(room: Room, { token, here, now }: Context) {
  let seats = seatsHeld(room, here);
  let phase = phaseAt(room, now);
  let state: GameState = {
    phase,
    // Don't let anyone read the board early
    board: phase == "countdown" ? room.board.map(() => null) : room.board,
    bagCount: room.bag.length,
    players: seats.map(({ token, ...player }) => ({
      ...player,
      connected: here.has(token),
    })),
    moves: room.moves,
    shuffles: room.shuffles,
  };
  let seat = seats.findIndex((s) => s.token == token);
  return { state, you: seat < 0 ? null : seat, tokens: seats.map((s) => s.token) };
}

function shuffle<T>(items: T[]): T[] {
  let a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    let j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function createReferee(dict: Dictionary, score: (word: string) => number) {
  const letters = letterbank.toLowerCase().replace(/[^a-z]/g, "");
  const inRound = (room: Room) => room.seats.filter((s) => !s.waiting);

  /* The easiest rule at the table decides whether the board is playable */
  function playable(room: Room, board: Board) {
    let min = Math.min(...inRound(room).map((s) => s.minLength));
    return !!findAnyWord(board, dict, min);
  }

  /* Bring a room up to date before acting on it */
  function refresh(room: Room, { here, now }: Context) {
    room.seats = seatsHeld(room, here);
    room.phase = phaseAt(room, now);
    room.updated = now;
  }
  const midGame = (room: Room) =>
    room.phase == "countdown" || room.phase == "playing";

  /* No words left? Stir the board while the bag lasts, otherwise it's over. */
  function settle(room: Room) {
    if (playable(room, room.board)) return;
    if (room.bag.length) {
      for (let i = 0; i < 50; i++) {
        let mixed = shuffle([...(room.board as Tile[]), ...room.bag]);
        let board = mixed.slice(0, SIZE * SIZE);
        if (playable(room, board)) {
          room.board = board;
          room.bag = mixed.slice(SIZE * SIZE);
          room.shuffles++;
          return;
        }
      }
    }
    room.phase = "over";
  }

  function join(room: Room, ctx: Context, name: string, minLength: number): Refusal {
    refresh(room, ctx);
    let old = room.seats.find((s) => s.token == ctx.token);
    if (!old && room.seats.length >= MAX_PLAYERS && !midGame(room)) {
      // Make room by clearing out people who left, and their last results
      if (room.seats.some((s) => !ctx.here.has(s.token))) {
        room.seats = room.seats.filter((s) => ctx.here.has(s.token));
        for (let s of room.seats) s.waiting = true;
        room.phase = "lobby";
        room.moves = [];
      }
    }
    if (!old && room.seats.length >= MAX_PLAYERS) {
      return `All ${MAX_PLAYERS} seats are taken`;
    }
    let cleanName = name.trim().slice(0, MAX_NAME) || "Player";
    if (old) {
      old.name = cleanName;
      if (old.waiting || !midGame(room)) old.minLength = minLength;
    } else {
      room.seats.push({
        token: ctx.token,
        name: cleanName,
        minLength,
        score: 0,
        stuck: false,
        waiting: true,
      });
    }
    return null;
  }

  function start(room: Room, ctx: Context): Refusal {
    refresh(room, ctx);
    if (midGame(room)) return null;
    let seats = room.seats.filter((s) => ctx.here.has(s.token));
    if (seats.length < 2) return "You need at least two players";
    for (let s of seats) {
      s.score = 0;
      s.stuck = false;
      s.waiting = false;
    }
    room.seats = seats;
    room.moves = [];
    room.shuffles = 0;
    room.phase = "countdown";
    room.startAt = ctx.now + COUNTDOWN_MS;
    do {
      let tiles = Array.from({ length: tilesFor(seats.length) }, () => ({
        id: room.nextId++,
        letter: letters[Math.floor(Math.random() * letters.length)],
      }));
      room.board = tiles.slice(0, SIZE * SIZE);
      room.bag = tiles.slice(SIZE * SIZE);
    } while (!playable(room, room.board));
    return null;
  }

  function claim(room: Room, ctx: Context, ids: number[]): Refusal {
    refresh(room, ctx);
    let player = room.seats.findIndex((s) => s.token == ctx.token);
    let seat = room.seats[player];
    if (!seat || seat.waiting) return "You're in the next round";
    let tiles = resolvePath(room.board, ids);
    if (!tiles || room.phase != "playing") return "Too late!";
    let word = toWord(tiles);
    if (word.length < seat.minLength) return `You need ${seat.minLength}+ letters`;
    if (!dict.words.has(word)) return `${word.toUpperCase()} isn't a word`;
    let points = score(word);
    let best = bestScore(room.board, dict, seat.minLength, score);
    let cells = tiles.map((t) => room.board.indexOf(t));
    seat.score += points;
    room.moves.push({ player, word, points, best, cells });
    ({ board: room.board, bag: room.bag } = removeTiles(room.board, ids, room.bag));
    // New letters: anyone who had given up gets another look
    for (let s of room.seats) s.stuck = false;
    settle(room);
    return null;
  }

  function setStuck(room: Room, ctx: Context, stuck: boolean): Refusal {
    refresh(room, ctx);
    let seat = room.seats.find((s) => s.token == ctx.token);
    if (!seat || seat.waiting || room.phase != "playing") return null;
    seat.stuck = stuck;
    if (inRound(room).every((s) => s.stuck || !ctx.here.has(s.token))) {
      room.phase = "over";
    }
    return null;
  }

  return { join, start, claim, setStuck };
}
