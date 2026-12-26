# Letterdrop (formerly Word Fall / boggle-fall)

Falling-letter word game, live at https://letter-drop.web.app. The app is in `boggle-fall/`.

## Shipping
- Merging or pushing to `main` deploys the site and `database.rules.json` through
  `.github/workflows/deploy.yml`. Nobody needs a laptop or Firebase login.
- Nothing tests the code before it goes live, so run `npm ci && npm run build` in `boggle-fall/` first.
  `npm run check` lists about 46 old type errors; add none in `src/versus`.
- This repo is public: no secrets or personal files.
- `word-fall.netlify.app` only redirects here (`boggle-fall/netlify.toml`).

## Code
- Solo: `src/App.svelte`, `src/stores.ts`, `src/words.ts`; scoring shared with head-to-head in `src/scoring.ts`.
- Head-to-head (`/versus`, up to 16 players) is in `src/versus/`:
  - `rules.ts`: board rules, pure.
  - `room.ts`: what can happen in a game (joining, claims, clashes, votes), pure.
  - `connection.ts`: the only file that knows about Firebase.
  - `Versus.svelte`, `VersusBoard.svelte`: screens.
- There's no game server. Each browser runs `room.ts` inside a Realtime Database transaction, and a
  game is one JSON string at `rooms/<code>/game`. New fields need a default in `readRoom`.
- A word is held for `CLASH_MS` before it scores, so a better one can steal its letters.
- To try it locally without touching live games: `firebase emulators:start --only database`, then
  `VITE_EMULATOR=1 npm run dev`.
