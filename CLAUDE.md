# Letterdrop (formerly Word Fall / boggle-fall)

Falling-letter word game, live at https://letter-drop.web.app. The app is in `boggle-fall/`.

## Shipping
- Merging or pushing to `main` deploys the site and `database.rules.json` through
  `.github/workflows/deploy.yml`. Nobody needs a laptop or Firebase login.
- Every push runs `npm test`, and a failure stops the deploy. The tests cover the head-to-head rules
  (`src/versus/room.test.ts`), solo's supply of letters (`src/stores.test.ts`) and the endgame
  (`src/endgame.test.ts`) and the bouquet (`src/bouquet.test.ts`), not the screens or
  Firebase. When you change a rule, change its test.
- `src/wordList.test.ts` covers the word list.
- Before pushing, run `npm ci && npm test && npm run build` in `boggle-fall/`.
  `npm run check` lists about 34 old type errors; add none in `src/versus`.
- This repo is public: no secrets or personal files.
- Pushing any other branch publishes a preview for 7 days; its address is in the workflow run's summary.
  Previews share the live database, and `database.rules.json` changes only take effect on `main`.
- `word-fall.netlify.app` only redirects here (`boggle-fall/netlify.toml`).

## Code
- Games are limited by letters, always a whole number of boards, never by words. Solo also has endless
  and Two Minutes, where the letters never run out.
- Solo: `src/App.svelte`, `src/stores.ts`, `src/words.ts`; scoring shared with head-to-head in `src/scoring.ts`.
- Solo's board sizes are `SIZES` in `stores.ts`, and a mode is named for its letters at that size (`modesFor`).
  `minLength` is the shortest word allowed (3, 4 or 5). High scores are per size, length and mode; finished boards are per size
  only. Scores from when two letters were allowed are under 2+ if they used any. The board shrinks to fit (`--cell` in `GameGrid.svelte`).
- The Cut (`src/cut.ts`, in both modes) is a choice beside the word lengths: a word has to score at least what the board's
  25th-best familiar word does, or the middle one if there are fewer than 50 (`TOP_WORDS`). At least five words always make it, so there's no cut once five or fewer are left. The `cut` store is null when it's off. Words that miss are kept in `tried`, for the bouquet. Its high scores are separate.
  Lowering the cut (`lowered`) lets in at least five more words, down to no cut at all, until the next word is taken.
  In head-to-head it shares a vote with the lengths (`CUT` in `rules.ts`), and lowering it takes the same agreement as a shuffle. Everyone being
  stuck lowers it too, and only ends the round once there's no cut left. Your misses there stay in your own browser.
- Solo deals today's board (the same for everyone at that size) until you've finished it, then random ones. A finished board
  can be reviewed, so it's never dealt to you again: not by New Game, changing mode or reloading (`newGame` in `stores.ts`).
- The site opens on `Home.svelte`: Solo or Head to Head. Solo goes straight to the daily game, with the board sizes under the
  grid until you've taken a word; once a size's daily is finished, that size deals random boards. Head to Head offers Public or
  Private. `Rules.svelte` (letter points and length bonuses) is in the "?" panel and the head-to-head lobby. Keep all of these to labels: no taglines, tips or explanations. A link to a particular board (`#r…`, `#d…`) skips the
  front page, and the label above the board (Daily Game or Random Board) goes back to it without losing your game.
- Changing any menu in the title bar ends the game, so it asks first once you have a word (`pick` in `TitleBar.svelte`).
- Both modes share their endgame, `src/endgame.ts`: once the letters run out, islands slide together, and
  a board with no familiar words (so no flowers) shuffles itself if that can offer at least two. Otherwise the game is over.
- Both modes share their controls: `src/tracer.ts` (tap or drag to pick letters) and `src/Confirm.svelte`
  (the + and × buttons). Letting go of a drag submits in head-to-head and Two Minutes;
  the rest of solo waits for the +.
- The bouquet (`src/bouquet.ts`, drawn by `Bouquet.svelte`) has a flower for every familiar word on the board. It's
  feedback, not a hint: during play (`LiveBouquet.svelte`) a word lights up, in front of the word list, only once it's been taken.
  `Review.svelte` steps back through a finished game in both modes. Solo keeps its boards in the `steps`
  store, with an empty path for the one you gave up on (`GiveUp.svelte`); head-to-head keeps one in each move, and in `stops` the latest boards people gave up on
  (voted to shuffle, or everyone stuck), which the review shows in their place among the moves. So a game's JSON must stay under the 60,000 the database allows.
- Pinch zoom has to work everywhere, boards included (`touch-action: pinch-zoom`, never `none`), or
  iPhone users who've zoomed in can't get back out. Safari ignores attempts to turn zoom off.
- Head-to-head (`/versus`, up to 16 players) is in `src/versus/`:
  - `rules.ts`: board rules, pure.
  - `room.ts`: what can happen in a game (joining, claims, clashes, votes), pure.
  - `connection.ts`: the only file that knows about Firebase.
  - `Versus.svelte`, `VersusBoard.svelte`: screens.
- Nothing in head-to-head may load `src/stores.ts`, even through another file: it writes solo's board in the address, over the
  game code (`imports.test.ts`). Letter values are in `src/letterValues.ts` for this reason.
- What each letter is worth is in `src/letterScores.json`. Don't edit it by hand: `npm run score-letters` (`src/scoreLetters.ts`)
  deals 3,000 boards and prices each letter by how many familiar words run through it and how common it is in them (`COMMONNESS`). It takes about half a minute and always gives the
  same answer. Run it after changing the familiar words, `letterbank.ts` or the formula.
- There's no game server. Each browser runs `room.ts` inside a Realtime Database transaction, and a
  game is one JSON string at `rooms/<code>/game`. New fields need a default in `readRoom`
  (`room.ts`), or old saved games crash the page to a blank screen.
- Settings are voted on in the lobby (`winningVote` in `rules.ts`), counted when the round starts. A tie
  goes to the last vote, and going back to an earlier pick keeps its old place.
- People can join mid-round and play at once. If everyone in a round has left, the rest see a lobby.
- `rescue.js` is put into both pages: it refetches a page whose files a deploy has replaced.
- A word is held for `CLASH_MS` before it scores, so a better one can steal its letters.
- "Public" sends people to one of the `PUBLIC_CODES` (`codes.ts`), rooms with `open` set.
  `pickPublic` (`room.ts`) chooses which.
- Player names go through `isRude` (`names.ts`) when joining and again when shown.
- To try it locally without touching live games: `firebase emulators:start --only database`, then
  `VITE_EMULATOR=1 npm run dev`.

## Words
- `src/wordsEn.txt` is every word that counts in solo. Head-to-head uses it minus the solo-only words.
  Don't edit it by hand: put the word and a reason in `src/word_review.txt` (tab between them), then
  `npm run review-words`. List every form (plural, -ed, -ing), since only exact words match.
- Reasons:
  - `slur`, `abbreviation`, `not a word`: out of both modes.
  - `vulgar`, `sexual`, `violent`: solo only (`src/soloWords.ts`). Head-to-head answers "Clean mode!",
    and they never get a flower. Head-to-head is prudish because students play it: body parts
    and words with a second, clean meaning (ass, cock) are solo only too.
  - `added`: a real word the original list lacked. These count as familiar.
  - `familiar`, `rare`: overrules the cutoff below, for a word already in the list. Three-letter words were
    sorted by hand, since many double as abbreviations and names, which skews their frequencies.
- `src/familiar.txt` is the words most people know. It decides the flowers, the "best word", and when a
  board is finished; any other word still scores. `npm run review-words` rebuilds it from
  `src/word_familiarity.txt`, using `CUTOFF` in `reviewWords.mjs`. That file goes by a survey of
  which words people know, then how many dictionaries have a word, how common its family is, and Foggle's
  answers; `tools/familiarity.py` makes it and explains why. The survey's own numbers stay out of this repo.
- Words for who people are (gay, lesbian, queer, bisexual) count in both. So do obscure real words.
