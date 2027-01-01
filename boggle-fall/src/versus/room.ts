/* What can happen to a game. There's no game server: each player's browser
   runs these inside a database transaction, so when two people grab the same
   letters the database lets one through and re-runs the other on the new board.
   No Firebase in here; every function edits the room it's given and returns a
   reason when the answer is no. */
import { MIN_CHOICES, SHUFFLE_TRIES, shuffled } from "../endgame";
import { boardText, gardener, type Grow } from "../bouquet";
import { cutFor } from "../cut";
import { letterbank } from "../letterbank";
import {
  BOARD_SIZES,
  CUT,
  CUT_LENGTH,
  DEFAULT_LENGTH,
  DEFAULT_SIZE,
  MAX_PLAYERS,
  PUBLIC_PLAYERS,
  WORD_LENGTHS,
  bestScore,
  findAnyWord,
  hasWords,
  removeTiles,
  resolvePath,
  votesNeeded,
  tilesFor,
  toWord,
  winningVote,
  type Board,
  type Claim,
  type Dictionary,
  type Ending,
  type GameState,
  type Move,
  type Phase,
  type Setting,
  type Stop,
  type Tile,
  type Votes,
} from "./rules";

const COUNTDOWN_MS = 3000;
/* How long a better word has to steal the letters. The other players watch the
   word sweep across meanwhile. */
export const CLASH_MS = 800;
const MAX_NAME = 14;
/* A game with nobody in it for this long is forgotten */
export const ABANDONED_MS = 30 * 60 * 1000;
/* People can shuffle as often as they like, but a game has to fit in the database */
export const MAX_STOPS = 30;

export type Seat = {
  token: string;
  name: string;
  score: number;
  stuck: boolean;
  shuffle: boolean;
  lower: boolean;
  waiting: boolean;
  votes: Votes;
};
export type Room = {
  open: boolean; // a public game, for playing with strangers
  phase: Phase;
  ended: Ending | null;
  minLength: number; // these two are set by the votes when a round starts
  size: number;
  cutting: boolean; // playing The Cut, which shares a vote with minLength
  lowered: number; // how many times the cut has been lowered for this board
  startAt: number; // when the countdown ends
  updated: number;
  nextId: number;
  board: Board;
  bag: Tile[];
  seats: Seat[];
  moves: Move[];
  stops: Stop[]; // the latest few
  claims: Claim[];
  shuffles: number;
  agreed: boolean;
};
export type Context = {
  token: string; // who's asking
  here: Set<string>; // who's connected
  now: number;
};
type Refusal = string | null; // "" is a no that needs no explaining

export function newRoom(now: number, open = false): Room {
  return {
    open,
    phase: "lobby",
    ended: null,
    minLength: DEFAULT_LENGTH,
    size: DEFAULT_SIZE,
    cutting: false,
    lowered: 0,
    startAt: 0,
    updated: now,
    nextId: 1,
    board: [],
    bag: [],
    seats: [],
    moves: [],
    stops: [],
    claims: [],
    shuffles: 0,
    agreed: false,
  };
}

/* Games saved by an older version may lack newer fields. Without them the
   screens crash, so anything added to Room, Seat or Move needs a default. */
export function readRoom(saved: string, now: number): Room {
  let blank = newRoom(now);
  try {
    let read: Room = { ...blank, ...JSON.parse(saved) };
    read.seats = read.seats.map((s) => ({
      ...{ score: 0, stuck: false, shuffle: false, lower: false, waiting: false, votes: {} },
      ...s,
    }));
    read.moves = read.moves.map((m) => ({
      ...{ best: m.points, tied: [], beaten: [], board: "", path: [] },
      ...m,
    }));
    return read;
  } catch {
    return blank;
  }
}

export function phaseAt(room: Room, now: number): Phase {
  return room.phase == "countdown" && now >= room.startAt ? "playing" : room.phase;
}

/* A seat is held only for someone who's part of this round */
function seatsHeld(room: Room, here: Set<string>) {
  return room.seats.filter((s) => !s.waiting || here.has(s.token));
}

/* A round under way that every one of its players has left */
function deserted(room: Room, here: Set<string>) {
  return (
    (room.phase == "countdown" || room.phase == "playing") &&
    !room.seats.some((s) => !s.waiting && here.has(s.token))
  );
}

/* Only people who are here get a say */
function favored(room: Room, here: Set<string>, setting: Setting) {
  let ballots = room.seats.filter((s) => here.has(s.token)).map((s) => s.votes);
  let current = setting == "minLength" && room.cutting ? CUT : room[setting];
  return winningVote(ballots, setting, current);
}

export function view(room: Room, { token, here, now }: Context) {
  let seats = seatsHeld(room, here);
  // It picks up again if any of them come back
  let phase = deserted(room, here) ? "lobby" : phaseAt(room, now);
  let between = phase == "lobby" || phase == "over";
  let state: GameState = {
    open: room.open,
    phase,
    ended: room.ended,
    minLength: between ? favored(room, here, "minLength") : room.minLength,
    size: between ? favored(room, here, "size") : room.size,
    playedLength: room.minLength,
    cutting: room.cutting,
    lowered: room.lowered,
    // Don't let anyone read the board early
    board: phase == "countdown" ? room.board.map(() => null) : room.board,
    bagCount: room.bag.length,
    players: seats.map(({ token, ...player }) => ({
      ...player,
      connected: here.has(token),
    })),
    moves: room.moves,
    stops: room.stops,
    claims: room.claims,
    shuffles: room.shuffles,
    agreed: room.agreed,
  };
  let seat = seats.findIndex((s) => s.token == token);
  return { state, you: seat < 0 ? null : seat, tokens: seats.map((s) => s.token) };
}

/* Where to send someone who'll play with anyone: the busiest public game with space,
   or the first empty one, so that people arriving together end up together. Takes
   the public games in order and gives back a position, or -1 if they're all full. */
export function pickPublic(games: { room: Room | null; people: number }[]) {
  let best = -1;
  games.forEach(({ room, people }, i) => {
    if (people >= PUBLIC_PLAYERS) return;
    if (people && !room?.open) return; // someone's own game
    let underWay = room?.phase == "countdown" || room?.phase == "playing";
    if (people && underWay && room && room.seats.length >= MAX_PLAYERS) return;
    if (best < 0 || people > games[best].people) best = i;
  });
  return best;
}

/* `dict` is every word that counts. A board is only as good as its `familiar` ones:
   it's finished when they run out, and the best of them is the word to beat. `growFor`
   gives a bouquet for each length of game, which is what the cut goes by. */
export function createReferee(
  dict: Dictionary,
  score: (word: string) => number,
  familiar = dict,
  growFor: (minLength: number) => Grow = (n) => gardener(() => familiar, n, score)
) {
  const letters = letterbank.toLowerCase().replace(/[^a-z]/g, "");
  const inRound = (room: Room) => room.seats.filter((s) => !s.waiting);

  function playable(room: Room, board: Board) {
    return !!findAnyWord(board, familiar, room.minLength);
  }

  /* The fewest points that count on this board, or 0 if they all do */
  const cutLine = (room: Room) =>
    room.cutting ? cutFor(growFor(room.minLength)(boardText(room.board)), room.lowered).line : 0;
  const howLow = ({ lowered }: Room) => (lowered ? { lowered } : {});

  /* A new board, or a lower cut, means a new look: forget who was stuck or wanted a change */
  function resetVotes(room: Room) {
    for (let s of room.seats) s.stuck = s.shuffle = s.lower = false;
  }

  /* Swap letters around, and with the bag while it lasts. The gaps stay put.
     False if no arrangement with enough words in it turned up. */
  function stir(room: Room, agreed: boolean, choices = 1) {
    for (let i = 0; i < SHUFFLE_TRIES; i++) {
      let pool = shuffled([...room.board.filter((t): t is Tile => !!t), ...room.bag]);
      let board = room.board.map((t) => t && (pool.pop() as Tile));
      if (!hasWords(board, familiar, room.minLength, choices)) continue;
      room.board = board;
      room.bag = pool;
      room.shuffles++;
      room.lowered = 0;
      room.agreed = agreed;
      resetVotes(room);
      return true;
    }
    return false;
  }

  function end(room: Room, why: Ending) {
    room.phase = "over";
    room.ended = why;
  }

  /* Bring a room up to date before acting on it */
  function refresh(room: Room, { here, now }: Context) {
    room.seats = seatsHeld(room, here);
    room.phase = phaseAt(room, now);
    room.updated = now;
    for (let c of [...room.claims].sort((a, b) => a.due - b.due)) {
      if (c.due <= now) award(room, c);
    }
  }
  const midGame = (room: Room, ctx: Context) =>
    (room.phase == "countdown" || room.phase == "playing") &&
    !deserted(room, ctx.here);

  /* Back to the lobby, with whoever's still here */
  function reset(room: Room, ctx: Context) {
    room.seats = room.seats.filter((s) => ctx.here.has(s.token));
    for (let s of room.seats) s.waiting = true;
    room.phase = "lobby";
    room.ended = null;
    room.board = [];
    room.bag = [];
    room.moves = [];
    room.stops = [];
    room.claims = [];
  }

  const newTiles = (room: Room, count: number): Tile[] =>
    Array.from({ length: count }, () => ({
      id: room.nextId++,
      letter: letters[Math.floor(Math.random() * letters.length)],
    }));

  /* Bring latecomers into the round, with the extra letters a bigger group gets */
  function dealIn(room: Room) {
    let before = tilesFor(inRound(room).length, room.size);
    for (let s of room.seats) s.waiting = false;
    let after = tilesFor(room.seats.length, room.size);
    room.bag.push(...newTiles(room, after - before));
  }

  /* No words left? Stir the board. It's over once that can't give people a choice. */
  function settle(room: Room) {
    if (playable(room, room.board)) return;
    if (!stir(room, false, room.bag.length ? 1 : MIN_CHOICES)) end(room, "words");
  }

  /* Time's up for challengers: hand over the points and clear the letters */
  function award(room: Room, claim: Claim) {
    let { id, tiles, due, ...move } = claim;
    if (move.tied.length) move.points = 0;
    room.claims = room.claims.filter((c) => c != claim);
    room.seats[move.player].score += move.points;
    room.moves.push(move);
    ({ board: room.board, bag: room.bag } = removeTiles(room.board, tiles, room.bag));
    room.lowered = 0;
    resetVotes(room);
    // With another word still to come, it's too soon to call the board dead
    if (!room.claims.length) settle(room);
  }

  /* Award whatever is due. "" means there was nothing to do. */
  function tick(room: Room, ctx: Context): Refusal {
    let before = room.claims.length;
    refresh(room, ctx);
    return room.claims.length < before ? null : "";
  }

  function join(room: Room, ctx: Context, name: string): Refusal {
    let alone = ![...ctx.here].some((token) => token != ctx.token);
    // Strangers have no use for the last lot's round, unless this is one of them reloading
    let theirs = room.open && !room.seats.some((s) => s.token == ctx.token);
    let forgotten = alone && (theirs || ctx.now - room.updated > ABANDONED_MS);
    refresh(room, ctx);
    if (forgotten) {
      reset(room, ctx);
      if (theirs) {
        Object.assign(room, { minLength: DEFAULT_LENGTH, size: DEFAULT_SIZE, cutting: false });
      }
    }
    let cleanName = name.trim().slice(0, MAX_NAME) || "Player";
    let old = room.seats.find((s) => s.token == ctx.token);
    if (!old && !room.open) {
      // Someone back in a new tab or on another device gets their seat back.
      // In a public game, it could be a stranger with the same name.
      old = room.seats.find(
        (s) => !ctx.here.has(s.token) && s.name.toLowerCase() == cleanName.toLowerCase()
      );
      if (old) old.token = ctx.token;
    }
    if (!old && room.seats.length >= MAX_PLAYERS && !midGame(room, ctx)) {
      // Make room by clearing out people who left, and their last results
      if (room.seats.some((s) => !ctx.here.has(s.token))) {
        reset(room, ctx);
      }
    }
    if (!old && room.seats.length >= MAX_PLAYERS) {
      return `All ${MAX_PLAYERS} seats are taken`;
    }
    if (old) {
      old.name = cleanName;
    } else {
      room.seats.push({
        token: ctx.token,
        name: cleanName,
        score: 0,
        stuck: false,
        shuffle: false,
        lower: false,
        waiting: true,
        votes: {},
      });
    }
    if (midGame(room, ctx)) dealIn(room);
    return null;
  }

  function start(room: Room, ctx: Context): Refusal {
    refresh(room, ctx);
    if (midGame(room, ctx)) return null;
    let seats = room.seats.filter((s) => ctx.here.has(s.token));
    if (seats.length < 2) return "You need at least two players";
    let shortest = favored(room, ctx.here, "minLength");
    room.cutting = shortest == CUT;
    room.minLength = room.cutting ? CUT_LENGTH : shortest;
    room.lowered = 0;
    room.size = favored(room, ctx.here, "size");
    for (let s of seats) {
      s.score = 0;
      s.waiting = false;
      // Votes carry over to the next round, but not what else you tried on the way
      for (let vote of Object.values(s.votes)) {
        vote.picked = { [vote.choice]: vote.picked[vote.choice] };
      }
    }
    room.seats = seats;
    resetVotes(room);
    room.ended = null;
    room.moves = [];
    room.stops = [];
    room.claims = [];
    room.shuffles = 0;
    room.phase = "countdown";
    room.startAt = ctx.now + COUNTDOWN_MS;
    do {
      let tiles = newTiles(room, tilesFor(seats.length, room.size));
      room.board = tiles.slice(0, room.size ** 2);
      room.bag = tiles.slice(room.size ** 2);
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
    if (word.length < room.minLength) return `You need ${room.minLength}+ letters`;
    if (!dict.words.has(word)) return `${word.toUpperCase()} isn't a word`;
    let points = score(word);
    let line = cutLine(room);
    if (points < line) return `${word.toUpperCase()} is ${points}. The cut is ${line}`;
    let best = Math.max(points, bestScore(room.board, familiar, room.minLength, score));
    let mine: Claim = {
      id: room.nextId++,
      player,
      word,
      points,
      best,
      tied: [],
      beaten: [],
      board: boardText(room.board),
      path: ids.map((id) => room.board.findIndex((t) => t?.id == id)),
      tiles: ids,
      ...howLow(room),
      due: ctx.now + CLASH_MS,
    };
    let rivals = room.claims.filter((c) => c.tiles.some((id) => ids.includes(id)));
    if (rivals.some((c) => c.player == player || c.tied.includes(player))) {
      return "You already have those letters";
    }
    let same = rivals.find((c) => c.word == word);
    let better = rivals.find((c) => c.points >= points);
    if (same) {
      same.tied.push(player);
    } else if (better) {
      better.beaten.push({ player, word });
    } else {
      for (let c of rivals) {
        for (let p of [c.player, ...c.tied]) mine.beaten.push({ player: p, word: c.word });
        mine.beaten.push(...c.beaten);
        // Stealing doesn't restart the clock, or a chain could go on and on
        mine.due = Math.min(mine.due, c.due);
      }
      room.claims = room.claims.filter((c) => !rivals.includes(c)).concat(mine);
    }
    return null;
  }

  /* Say you're stuck, or that you'd like a shuffle or a lower cut. Anyone who's dropped out
     goes along with the rest. */
  function vote(
    room: Room,
    ctx: Context,
    ballot: Partial<Pick<Seat, "stuck" | "shuffle" | "lower">>
  ): Refusal {
    refresh(room, ctx);
    let seat = room.seats.find((s) => s.token == ctx.token);
    if (!seat || seat.waiting || room.phase != "playing") return null;
    Object.assign(seat, ballot);
    let voters = inRound(room).filter((s) => ctx.here.has(s.token));
    // The board is about to change, which clears the votes anyway
    if (room.claims.length) return null;
    let stop = { after: room.moves.length, board: boardText(room.board), ...howLow(room) };
    const giveUp = (why: Stop["why"]) => {
      room.stops = [...room.stops, { why, ...stop }].slice(-MAX_STOPS);
    };
    // Being stuck counts as a yes, once someone asks: a change can only help
    const agreed = (to: "shuffle" | "lower") =>
      voters.some((s) => s[to]) &&
      voters.filter((s) => s[to] || s.stuck).length >= votesNeeded(voters.length);
    let allStuck = voters.every((s) => s.stuck);
    // It's too soon to call it over while there are words the cut is keeping out
    if ((allStuck || agreed("lower")) && cutLine(room)) {
      room.lowered++;
      resetVotes(room);
      return null;
    }
    if (allStuck) {
      giveUp("stuck");
      end(room, "stuck");
      return null;
    }
    if (agreed("shuffle")) {
      if (stir(room, true)) giveUp("shuffle");
      else resetVotes(room);
    }
    return null;
  }

  /* Ask for a setting. The votes are counted when the round starts. */
  function voteRules(
    room: Room,
    ctx: Context,
    { minLength, size }: Partial<Pick<Room, "minLength" | "size">>
  ): Refusal {
    refresh(room, ctx);
    if (midGame(room, ctx)) return null;
    if (deserted(room, ctx.here)) reset(room, ctx);
    let seat = room.seats.find((s) => s.token == ctx.token);
    if (!seat) return null;
    if (minLength !== undefined && [...WORD_LENGTHS, CUT].includes(minLength)) cast(room, seat, "minLength", minLength);
    if (size && BOARD_SIZES.includes(size)) cast(room, seat, "size", size);
    return null;
  }
  function cast(room: Room, seat: Seat, setting: Setting, choice: number) {
    let picked = seat.votes[setting]?.picked ?? {};
    seat.votes[setting] = { choice, picked: { [choice]: room.nextId++, ...picked } };
  }

  return { join, start, claim, tick, vote, voteRules };
}
