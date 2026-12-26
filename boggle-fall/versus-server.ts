/* Head-to-head game host for home-wifi play: a Vite plugin that runs one
   shared room inside the dev server. It is the referee: whichever claim
   reaches it first gets the letters. */
import { readFileSync } from "node:fs";
import type { Plugin } from "vite";
import { WebSocketServer, type WebSocket } from "ws";
import { letterbank } from "./src/letterbank";
import { computeLetterValues, scoreWordWith } from "./src/scoring";
import {
  SIZE,
  MAX_PLAYERS,
  bestScore,
  findAnyWord,
  makeDictionary,
  parseWords,
  removeTiles,
  resolvePath,
  tilesFor,
  toWord,
  type Board,
  type ClientMessage,
  type GameState,
  type ServerMessage,
  type Tile,
} from "./src/versus/rules";

const COUNTDOWN_MS = 3000;
const HEARTBEAT_MS = 4000;

function shuffle<T>(items: T[]): T[] {
  let a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    let j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function createRoom(rawWords: string, countdownMs = COUNTDOWN_MS) {
  const dict = makeDictionary(parseWords(rawWords));
  const values = computeLetterValues(rawWords);
  const letters = letterbank.toLowerCase().replace(/[^a-z]/g, "");
  const sockets = new Map<WebSocket, { token: string | null; alive: boolean }>();
  let tokens: string[] = []; // who holds each seat in state.players
  let nextId = 1;
  let bag: Tile[] = [];
  let state: GameState = {
    phase: "lobby",
    board: Array(SIZE * SIZE).fill(null),
    bagCount: 0,
    players: [],
    moves: [],
    shuffles: 0,
  };

  function send(ws: WebSocket, message: ServerMessage) {
    if (ws.readyState == ws.OPEN) ws.send(JSON.stringify(message));
  }
  function seatOf(ws: WebSocket) {
    let token = sockets.get(ws)?.token;
    return token ? tokens.indexOf(token) : -1;
  }
  function sendState(ws: WebSocket) {
    let seat = seatOf(ws);
    // Don't let anyone read the board early
    let shown =
      state.phase == "countdown"
        ? { ...state, board: state.board.map(() => null) }
        : state;
    send(ws, { type: "state", state: shown, you: seat < 0 ? null : seat });
  }
  function broadcast() {
    state.bagCount = bag.length;
    for (let ws of sockets.keys()) {
      sendState(ws);
    }
  }

  const inRound = () => state.players.filter((p) => !p.waiting);
  const midGame = () => state.phase == "countdown" || state.phase == "playing";
  function keepPlayers(keep: (p: GameState["players"][number]) => boolean) {
    tokens = tokens.filter((_, i) => keep(state.players[i]));
    state.players = state.players.filter(keep);
  }

  /* The easiest rule at the table decides whether the board is playable */
  function playable(board: Board) {
    let min = Math.min(...inRound().map((p) => p.minLength));
    return !!findAnyWord(board, dict, min);
  }

  function deal() {
    do {
      let tiles = Array.from({ length: tilesFor(inRound().length) }, () => ({
        id: nextId++,
        letter: letters[Math.floor(Math.random() * letters.length)],
      }));
      state.board = tiles.slice(0, SIZE * SIZE);
      bag = tiles.slice(SIZE * SIZE);
    } while (!playable(state.board));
  }

  /* No words left? Stir the board while the bag lasts, otherwise it's over. */
  function settle() {
    if (playable(state.board)) return;
    if (bag.length) {
      for (let i = 0; i < 50; i++) {
        let mixed = shuffle([...(state.board as Tile[]), ...bag]);
        let board = mixed.slice(0, SIZE * SIZE);
        if (playable(board)) {
          state.board = board;
          bag = mixed.slice(SIZE * SIZE);
          state.shuffles++;
          return;
        }
      }
    }
    state.phase = "over";
  }

  function start() {
    if (midGame() || state.players.filter((p) => p.connected).length < 2) return;
    keepPlayers((p) => p.connected);
    for (let p of state.players) {
      p.score = 0;
      p.stuck = false;
      p.waiting = false;
    }
    state.moves = [];
    state.shuffles = 0;
    state.phase = "countdown";
    deal();
    broadcast();
    setTimeout(() => {
      state.phase = "playing";
      broadcast();
    }, countdownMs);
  }

  function join(ws: WebSocket, m: Extract<ClientMessage, { type: "join" }>) {
    let token = String(m.token);
    let seat = tokens.indexOf(token);
    if (seat < 0 && state.players.length >= MAX_PLAYERS && !midGame()) {
      // Make room by clearing out people who left, and their last results
      if (state.players.some((p) => !p.connected)) {
        keepPlayers((p) => p.connected);
        for (let p of state.players) p.waiting = true;
        state.phase = "lobby";
        state.moves = [];
      }
    }
    if (seat < 0 && state.players.length >= MAX_PLAYERS) {
      let reason = `All ${MAX_PLAYERS} seats are taken`;
      return send(ws, { type: "reject", reason });
    }
    if (seat < 0) {
      seat = state.players.length;
      tokens.push(token);
    }
    sockets.get(ws)!.token = token;
    let old = state.players[seat];
    let locked = old && !old.waiting && midGame();
    let minLength = Math.min(5, Math.max(3, Math.floor(Number(m.minLength)) || 3));
    state.players[seat] = {
      name: String(m.name || "").trim().slice(0, 14) || `Player ${seat + 1}`,
      minLength: locked ? old.minLength : minLength,
      score: old?.score ?? 0,
      stuck: old?.stuck ?? false,
      connected: true,
      waiting: old?.waiting ?? true,
    };
    broadcast();
  }

  function claim(ws: WebSocket, seat: number, ids: number[]) {
    if (state.phase != "playing") return;
    let player = state.players[seat];
    let tiles = resolvePath(state.board, ids);
    if (!tiles) return send(ws, { type: "reject", reason: "Too late!" });
    let word = toWord(tiles);
    if (word.length < player.minLength) {
      let reason = `You need ${player.minLength}+ letters`;
      return send(ws, { type: "reject", reason });
    }
    if (!dict.words.has(word)) {
      let reason = `${word.toUpperCase()} isn't a word`;
      return send(ws, { type: "reject", reason });
    }
    let points = scoreWordWith(values, word);
    player.score += points;
    let best = bestScore(state.board, dict, player.minLength, (w) =>
      scoreWordWith(values, w)
    );
    let cells = tiles.map((t) => state.board.indexOf(t));
    state.moves.push({ player: seat, word, points, best, cells });
    ({ board: state.board, bag } = removeTiles(state.board, ids, bag));
    // New letters: anyone who had given up gets another look
    for (let p of state.players) p.stuck = false;
    settle();
    broadcast();
  }

  function receive(ws: WebSocket, m: ClientMessage) {
    if (m.type == "join") return join(ws, m);
    let seat = seatOf(ws);
    if (seat < 0) return;
    if (m.type == "start") return start();
    if (state.players[seat].waiting) return; // just watching
    if (m.type == "claim" && Array.isArray(m.ids)) {
      claim(ws, seat, m.ids);
    } else if (m.type == "tracing") {
      // Only that they're onto something, never which letters
      for (let other of sockets.keys()) {
        if (other != ws) {
          send(other, { type: "tracing", player: seat, active: !!m.active });
        }
      }
    } else if (m.type == "stuck" && state.phase == "playing") {
      state.players[seat].stuck = !!m.stuck;
      if (inRound().every((p) => p.stuck || !p.connected)) state.phase = "over";
      broadcast();
    }
  }

  function connect(ws: WebSocket) {
    sockets.set(ws, { token: null, alive: true });
    ws.on("pong", () => (sockets.get(ws)!.alive = true));
    ws.on("message", (data) => {
      try {
        receive(ws, JSON.parse(String(data)));
      } catch (err) {
        console.error("[versus] bad message", err);
      }
    });
    ws.on("close", () => {
      let seat = seatOf(ws);
      sockets.delete(ws);
      // They may already be back on a newer connection
      let back = [...sockets.keys()].some((s) => seatOf(s) == seat);
      if (seat >= 0 && !back) {
        state.players[seat].connected = false;
        // Hold a seat only for someone who's part of this round
        keepPlayers((p) => p.connected || !p.waiting);
      }
      broadcast();
    });
    sendState(ws);
  }

  // Phones that go to sleep don't say goodbye, so check on them
  function heartbeat() {
    for (let [ws, info] of sockets) {
      if (!info.alive) {
        ws.terminate();
      } else {
        info.alive = false;
        ws.ping();
      }
    }
  }
  return { connect, heartbeat };
}

export function versusServer(): Plugin {
  return {
    name: "versus-server",
    apply: "serve",
    configureServer(server) {
      let raw = readFileSync(new URL("./src/wordsEn.txt", import.meta.url), "utf8");
      let room = createRoom(raw);
      let wss = new WebSocketServer({ noServer: true, maxPayload: 4096 });
      let timer = setInterval(room.heartbeat, HEARTBEAT_MS);
      server.httpServer?.on("upgrade", (req, socket, head) => {
        // Everything else belongs to Vite's own hot-reload socket
        if (req.url != "/versus-ws") return;
        wss.handleUpgrade(req, socket as any, head, room.connect);
      });
      server.httpServer?.on("close", () => clearInterval(timer));
      server.middlewares.use((req, _res, next) => {
        if (req.url?.replace(/[?#].*/, "") == "/versus") req.url = "/versus.html";
        next();
      });
    },
  };
}
