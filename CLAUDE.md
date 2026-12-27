# Letterdrop (formerly Word Fall / boggle-fall)

Falling-letter word game, live at https://letter-drop.web.app. The app is in `boggle-fall/`.

## Shipping
- Merging or pushing to `main` deploys the site and `database.rules.json` through
  `.github/workflows/deploy.yml`. Nobody needs a laptop or Firebase login.
- Every push runs `npm test`, and a failure stops the deploy. The tests cover the head-to-head rules
  (`src/versus/room.test.ts`) and solo's supply of letters (`src/stores.test.ts`), not the screens or
  Firebase. When you change a rule, change its test.
- Before pushing, run `npm ci && npm test && npm run build` in `boggle-fall/`.
  `npm run check` lists about 34 old type errors; add none in `src/versus`.
- This repo is public: no secrets or personal files.
- `word-fall.netlify.app` only redirects here (`boggle-fall/netlify.toml`).

## Code
- Games are limited by letters, always a whole number of boards, never by words. Solo also has endless
  and Two Minutes, where the letters never run out.
- Solo: `src/App.svelte`, `src/stores.ts`, `src/words.ts`; scoring shared with head-to-head in `src/scoring.ts`.
- Both modes share their controls: `src/tracer.ts` (tap or drag to pick letters) and `src/Confirm.svelte`
  (the + and × buttons). Letting go of a drag submits in head-to-head and Two Minutes;
  the rest of solo waits for the +.
- Head-to-head (`/versus`, up to 16 players) is in `src/versus/`:
  - `rules.ts`: board rules, pure.
  - `room.ts`: what can happen in a game (joining, claims, clashes, votes), pure.
  - `connection.ts`: the only file that knows about Firebase.
  - `Versus.svelte`, `VersusBoard.svelte`: screens.
- There's no game server. Each browser runs `room.ts` inside a Realtime Database transaction, and a
  game is one JSON string at `rooms/<code>/game`. New fields need a default in `readRoom`
  (`room.ts`), or old saved games crash the page to a blank screen.
- People can join mid-round and play at once. If everyone in a round has left, the rest see a lobby.
- `rescue.js` is put into both pages: it refetches a page whose files a deploy has replaced.
- A word is held for `CLASH_MS` before it scores, so a better one can steal its letters.
- To try it locally without touching live games: `firebase emulators:start --only database`, then
  `VITE_EMULATOR=1 npm run dev`.
