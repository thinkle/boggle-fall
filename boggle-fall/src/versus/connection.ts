import { writable } from "svelte/store";
import type { ClientMessage, GameState, ServerMessage } from "./rules";

/* Everything that knows how we reach the game host lives here, so moving to
   Firebase later means replacing this file rather than the screen. */

const RETRY_MS = 1000;

export const game = writable<GameState | null>(null);
export const you = writable<number | null>(null);
export const online = writable(false);
// Which players are partway through a word, by seat
export const tracing = writable<Record<number, boolean>>({});
export const rejection = writable<{ reason: string } | null>(null);

// Survives a reload, but lets two tabs be two players
let token = sessionStorage.getItem("versus-token");
if (!token) {
  token = Math.random().toString(36).slice(2) + Date.now().toString(36);
  sessionStorage.setItem("versus-token", token);
}

let socket: WebSocket;
let joined: ClientMessage | null = JSON.parse(
  sessionStorage.getItem("versus-join") || "null"
);

export function send(message: ClientMessage) {
  if (socket?.readyState == WebSocket.OPEN) {
    socket.send(JSON.stringify(message));
  }
}

export function join(name: string, minLength: number) {
  joined = { type: "join", token: token!, name, minLength };
  sessionStorage.setItem("versus-join", JSON.stringify(joined));
  send(joined);
}

export function connect() {
  let scheme = location.protocol == "https:" ? "wss" : "ws";
  socket = new WebSocket(`${scheme}://${location.host}/versus-ws`);
  socket.onopen = () => {
    online.set(true);
    if (joined) send(joined);
  };
  socket.onclose = () => {
    online.set(false);
    tracing.set({});
    setTimeout(connect, RETRY_MS);
  };
  socket.onmessage = (e) => {
    let message: ServerMessage = JSON.parse(e.data);
    if (message.type == "state") {
      you.set(message.you);
      game.set(message.state);
      if (message.state.phase != "playing") tracing.set({});
    } else if (message.type == "tracing") {
      let { player, active } = message;
      tracing.update((t) => ({ ...t, [player]: active }));
    } else {
      rejection.set({ reason: message.reason });
    }
  };
}
