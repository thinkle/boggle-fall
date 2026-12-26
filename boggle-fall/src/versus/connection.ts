/* Everything that knows about Firebase lives here. A game is one JSON string
   at rooms/<code>/game, next to who's connected and who's mid-word. */
import { initializeApp } from "firebase/app";
import {
  connectDatabaseEmulator,
  get,
  getDatabase,
  onDisconnect,
  onValue,
  ref,
  remove,
  runTransaction,
  set,
  type DatabaseReference,
} from "firebase/database";
import { writable } from "svelte/store";
import { ALL_CODES, parseCode } from "./codes";
import { dictionary, score } from "./dictionary";
import { isRude } from "./names";
import { createReferee, newRoom, view, type Context, type Room } from "./room";
import { DEFAULT_LENGTH, DEFAULT_SIZE, type GameState } from "./rules";

const app = initializeApp({
  // Not secrets: these only say which project to talk to
  projectId: "word-fall-game",
  appId: "1:638824630762:web:62fcda95187333d128ca93",
  apiKey: "AIzaSyD4iR_z1ag2ba-2P0EQOWoxskSBHxHpIGI",
  authDomain: "word-fall-game.firebaseapp.com",
  databaseURL: "https://word-fall-game-default-rtdb.firebaseio.com",
});
const db = getDatabase(app);
if (import.meta.env.VITE_EMULATOR) {
  connectDatabaseEmulator(db, location.hostname, 9000);
}

const MAX_ATTEMPTS = 8;
// Nobody connected and nothing happening for this long: the code can be reused
const ABANDONED_MS = 30 * 60 * 1000;

export const code = writable<string | null>(null);
export const game = writable<GameState | null>(null);
export const you = writable<number | null>(null);
export const online = writable(false);
// Which players are partway through a word, by seat
export const tracing = writable<Record<number, boolean>>({});
export const rejection = writable<{ reason: string } | null>(null);

// Survives a reload, but lets two tabs be two players
const token =
  sessionStorage.getItem("versus-token") ||
  Math.random().toString(36).slice(2) + Date.now().toString(36);
sessionStorage.setItem("versus-token", token);

const referee = createReferee(dictionary, score);
const reject = (reason: string) => rejection.set({ reason });

let clockOffset = 0;
onValue(ref(db, ".info/serverTimeOffset"), (s) => (clockOffset = s.val() || 0));
const now = () => Date.now() + clockOffset;

let connected = false;
let current: string | null = null; // the open game's code
let joined: { name: string } | null = null;
let room: Room | null = null;
let here = new Set<string>();
let tracingTokens: Record<string, boolean> = {};
let stopListening: (() => void)[] = [];
let countdownTimer: ReturnType<typeof setTimeout>;
let claimTimer: ReturnType<typeof setTimeout>;

const at = (path: string) => ref(db, `rooms/${current}/${path}`);
const context = (): Context => ({ token, here, now: now() });

function show() {
  clearTimeout(countdownTimer);
  clearTimeout(claimTimer);
  if (!room) return;
  let { state, you: seat, tokens } = view(room, context());
  // Checked here too, because the database can't check names itself
  state.players.forEach((p, i) => {
    if (isRude(p.name)) p.name = `Player ${i + 1}`;
  });
  you.set(seat);
  game.set(state);
  tracing.set(
    Object.fromEntries(tokens.map((t, i) => [i, t != token && !!tracingTokens[t]]))
  );
  if (state.phase == "countdown") {
    countdownTimer = setTimeout(show, Math.max(0, room.startAt - now()) + 10);
  }
  if (state.claims.length && seat !== null) {
    // Whoever made the word settles it. The rest step in if they've vanished.
    let next = state.claims.reduce((a, b) => (b.due < a.due ? b : a));
    let grace = next.player == seat ? 10 : 400 + Math.random() * 600;
    claimTimer = setTimeout(settleClaims, Math.max(0, next.due - now()) + grace);
  }
}

async function settleClaims() {
  await act((r) => referee.tick(r, context()));
  show(); // sets the next timer if there's still something to settle
}

/* Games saved by an older version may lack the newer settings */
function readRoom(saved: string): Room {
  let read: Room = JSON.parse(saved);
  read.minLength ??= DEFAULT_LENGTH;
  read.size ??= DEFAULT_SIZE;
  read.claims ??= [];
  return read;
}

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

/* Apply a change to the game, retrying on fresh data if someone beat us to it.
   Gives back the reason if the answer was no. */
async function act(change: (room: Room) => string | null) {
  let refused: string | null = null;
  let target = at("game");
  for (let attempt = 1; ; attempt++) {
    try {
      await runTransaction(
        target,
        (saved: string | null) => {
          refused = null;
          if (saved === null) return null; // not loaded yet: Firebase will retry
          let next = readRoom(saved);
          refused = change(next);
          return refused !== null ? undefined : JSON.stringify(next);
        },
        { applyLocally: false }
      );
      break;
    } catch (err) {
      // Firebase gives up after losing many races in a row, as when a whole
      // class joins at once. Spread out and go again.
      if (attempt == MAX_ATTEMPTS) {
        console.error(err);
        refused = "The game is too busy. Try again";
        break;
      }
      await wait(Math.random() * 200 * attempt);
    }
  }
  if (refused) reject(refused);
  return refused;
}

function markPresent(where: DatabaseReference) {
  onDisconnect(where).remove();
  return set(where, true);
}

let seating = false;
async function takeSeat() {
  if (!joined || !current || seating) return;
  let asked = joined;
  seating = true;
  try {
    onDisconnect(at(`tracing/${token}`)).remove();
    await markPresent(at(`here/${token}`));
    if (joined != asked) return; // they've since left or moved to another game
    here = new Set(here).add(token);
    let refused = await act((r) => referee.join(r, context(), asked.name));
    if (refused && joined == asked) joined = null;
  } finally {
    seating = false;
    keepSeat();
  }
}

/* Someone whose news of us was out of date may have given our seat away */
function keepSeat() {
  if (!joined || !room || !connected || seating) return;
  if (!room.seats.some((s) => s.token == token)) takeSeat();
}

onValue(ref(db, ".info/connected"), (s) => {
  connected = s.val() === true;
  online.set(connected);
  if (connected && joined) {
    // Dropping out cleared this, even if we were halfway through joining
    markPresent(at(`here/${token}`));
    takeSeat();
  }
});

function forget() {
  stopListening.forEach((stop) => stop());
  stopListening = [];
  clearTimeout(countdownTimer);
  clearTimeout(claimTimer);
  if (current && joined) {
    remove(at(`here/${token}`));
    remove(at(`tracing/${token}`));
  }
  current = joined = room = null;
  here = new Set();
  tracingTokens = {};
  code.set(null);
  game.set(null);
  you.set(null);
}

/* Look in on a game. You aren't in it until you join. */
export function openGame(wanted: string) {
  if (wanted == current) return;
  forget();
  rejection.set(null);
  current = wanted;
  code.set(wanted);
  let remembered = JSON.parse(sessionStorage.getItem("versus-join") || "null");
  if (remembered?.code == wanted) {
    joined = remembered;
    if (connected) takeSeat();
  }
  stopListening = [
    onValue(at("here"), (s) => {
      here = new Set(Object.keys(s.val() || {}));
      show();
    }),
    onValue(at("tracing"), (s) => {
      tracingTokens = s.val() || {};
      show();
    }),
    onValue(at("game"), (s) => {
      if (s.val() === null) {
        closeGame();
        reject(`There's no game called ${wanted}`);
        return;
      }
      room = readRoom(s.val());
      show();
      keepSeat();
    }),
  ];
}

export function closeGame() {
  forget();
  sessionStorage.removeItem("versus-join");
  history.replaceState(null, "", location.pathname);
}

/* Start a game under a code nobody is using */
export async function newGame() {
  let codes = [...ALL_CODES].sort(() => Math.random() - 0.5);
  for (let candidate of codes) {
    let where = ref(db, `rooms/${candidate}`);
    let occupied = (await get(where)).child("here").exists();
    if (occupied) continue;
    let result = await runTransaction(
      ref(db, `rooms/${candidate}/game`),
      (saved: string | null) => {
        let quiet = !saved || now() - JSON.parse(saved).updated > ABANDONED_MS;
        return quiet ? JSON.stringify(newRoom(now())) : undefined;
      },
      { applyLocally: false }
    );
    if (result.committed) {
      location.hash = candidate;
      openGame(candidate);
      return;
    }
  }
  reject("Every game code is in use. Try again in a while.");
}

export function join(name: string) {
  if (isRude(name)) return reject("Please pick a different name");
  rejection.set(null);
  joined = { name };
  sessionStorage.setItem("versus-join", JSON.stringify({ ...joined, code: current }));
  takeSeat();
}

export const start = () => act((r) => referee.start(r, context()));
export const claim = (ids: number[]) =>
  act((r) => referee.claim(r, context(), ids));
export const setStuck = (stuck: boolean) =>
  act((r) => referee.vote(r, context(), { stuck }));
export const setShuffle = (shuffle: boolean) =>
  act((r) => referee.vote(r, context(), { shuffle }));
export const setRules = (rules: { minLength?: number; size?: number }) =>
  act((r) => referee.setRules(r, context(), rules));

/* Say that we're onto something, never which letters */
export function setTracing(active: boolean) {
  if (!current) return;
  if (active) set(at(`tracing/${token}`), true);
  else remove(at(`tracing/${token}`));
}

function followAddress() {
  let wanted = parseCode(location.hash);
  if (wanted) openGame(wanted);
  else if (current) closeGame();
}
export function connect() {
  followAddress();
  window.addEventListener("hashchange", followAddress);
}
