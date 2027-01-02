<script lang="ts">
  import { onMount } from "svelte";
  import {
    closeGame,
    code,
    connect,
    game,
    join,
    newGame,
    online,
    playAnyone,
    publicCount,
    rejection,
    setLower,
    setShuffle,
    setStuck,
    start,
    tracing,
    voteRules,
    you,
  } from "./connection";
  import { CLASH_MS } from "./room";
  import { parseCode } from "./codes";
  import { PLAYER_COLORS, colorVariables } from "./colors";
  import { boardText } from "../bouquet";
  import { cutFor } from "../cut";
  import LiveBouquet from "../LiveBouquet.svelte";
  import Review, { type Reviewed } from "../Review.svelte";
  import { growFor } from "./dictionary";
  import {
    BOARD_SIZES,
    CUT,
    WORD_LENGTHS,
    votesNeeded,
    type GameState,
    type Move,
  } from "./rules";
  import Rules from "../Rules.svelte";
  import VersusBoard from "./VersusBoard.svelte";
  import VoteDots from "./VoteDots.svelte";
  import WordHistory from "./WordHistory.svelte";

  let name = localStorage.getItem("versus-name") || "";

  onMount(connect);

  let typedCode = "";
  let badCode = false;
  let choosingPrivate = false;
  let starting = false;
  function submitCode() {
    let wanted = parseCode(typedCode);
    badCode = !wanted;
    if (wanted) location.hash = wanted;
  }
  async function submitNew() {
    badCode = false;
    starting = true;
    await newGame();
    starting = false;
  }

  async function submitAnyone() {
    badCode = false;
    starting = true;
    try {
      await playAnyone();
    } finally {
      starting = false;
    }
  }

  let copied = false;
  async function share() {
    let link = { title: "Letterdrop", text: $game?.open ? "Come and play" : `Join my game: ${$code}`, url: location.href };
    try {
      if (navigator.share) {
        await navigator.share(link);
      } else {
        await navigator.clipboard.writeText(link.url);
        copied = true;
        setTimeout(() => (copied = false), 2000);
      }
    } catch {
      // They closed the share sheet; the code is on screen anyway
    }
  }

  function submitJoin() {
    localStorage.setItem("versus-name", name);
    join(name);
  }

  // Leave the final board up long enough to see the last word and why it ended
  const ENDING_MS = 3000;
  let ending = false;
  let endingTimer: ReturnType<typeof setTimeout>;
  let lastPhase: string | undefined;
  function noticeEnding(state: GameState | null) {
    let phase = state?.phase;
    if (phase == lastPhase) return;
    clearTimeout(endingTimer);
    ending = lastPhase == "playing" && phase == "over";
    if (ending) endingTimer = setTimeout(() => (ending = false), ENDING_MS);
    lastPhase = phase;
  }
  $: noticeEnding($game); // first, so everything below sees `ending`

  $: players = $game?.players ?? [];
  $: me = $you === null ? null : players[$you];
  $: seated = players.map((player, seat) => ({ player, seat }));
  $: inRound = seated.filter((s) => !s.player.waiting);
  // On your own screen you come first. In a crowd, the leaders come next.
  $: crowded = inRound.length > 4;
  $: scoreboard = [...inRound].sort(
    (a, b) =>
      Number(b.seat == $you) - Number(a.seat == $you) ||
      (crowded ? b.player.score - a.player.score : 0)
  );
  $: ranked = [...inRound].sort((a, b) => b.player.score - a.player.score);
  $: arriving = seated.filter((s) => s.player.waiting);
  $: enough = players.filter((p) => p.connected).length > 1;
  $: inPlay = $game?.phase == "playing" || $game?.phase == "countdown" || ending;
  $: voters = inRound.filter((s) => s.player.connected);
  $: someoneWantsShuffle = voters.some((s) => s.player.shuffle);
  $: someoneWantsLower = voters.some((s) => s.player.lower);
  // In a crowd, how close a vote is to passing
  $: tally = (to: "shuffle" | "lower") =>
    crowded && voters.some((s) => s.player[to])
      ? ` (${voters.filter((s) => s.player[to] || s.player.stuck).length} of ${votesNeeded(voters.length)})`
      : "";
  $: winners = ranked.filter((s) => s.player.score == ranked[0].player.score);
  $: result =
    winners.length != 1
      ? "It's a tie!"
      : winners[0].seat == $you
        ? "You win!"
        : `${winners[0].player.name} wins!`;

  // You might be off in another tab while you wait
  $: document.title =
    $game?.open && me && !inPlay && enough
      ? "Someone's here! · Letterdrop"
      : "Letterdrop: Head to Head";

  // Rounds saved before we kept the boards can't be looked back over
  $: kept = ($game?.moves ?? []).filter((m) => m.board);
  $: mine = kept.filter((m) => m.player == $you || m.tied.includes($you ?? -1));
  $: stops = $game?.stops ?? [];
  $: lastMove = kept[kept.length - 1] ?? null;
  $: grow = growFor($game?.playedLength ?? 0);
  $: board = boardText($game?.board ?? []);
  $: cut = $game?.cutting && inPlay ? cutFor(grow(board), $game.lowered) : null;
  /* Your own words that missed the cut, by the board you tried them on. Nobody else
     gets to see them. */
  let misses: Record<string, string[]> = {};
  $: if ($game?.phase == "countdown") misses = {};
  function noteMiss(word: string) {
    let before = misses[board] ?? [];
    if (!before.includes(word)) misses = { ...misses, [board]: [...before, word] };
  }

  let reviewing: Reviewed[] | null = null;
  $: if ($game?.phase != "over") reviewing = null; // the next round has begun
  const STOPS = { shuffle: "You voted to shuffle", stuck: "Everyone was stuck" };
  /* These moves, and in among them the boards that everyone gave up on */
  function review(moves: Move[]) {
    let all = $game?.moves ?? [];
    let stopsAfter = (count: number): Reviewed[] =>
      stops
        .filter((s) => s.after == count)
        .map((s) => ({
          board: s.board,
          path: [],
          color: "",
          stop: STOPS[s.why],
          lowered: s.lowered,
          tried: misses[s.board],
        }));
    reviewing = [
      ...stopsAfter(0),
      ...all.flatMap((m, i) => [
        ...(moves.includes(m) ? [reviewed(m)] : []),
        ...stopsAfter(i + 1),
      ]),
    ];
  }
  function reviewed(m: Move): Reviewed {
    return {
      board: m.board,
      path: m.path,
      lowered: m.lowered,
      tried: misses[m.board],
      color: PLAYER_COLORS[m.player],
      name: [m.player, ...m.tied].map((p) => (p == $you ? "You" : players[p]?.name)).join(" = "),
      note: m.tied.length ? "same word, so nobody scored" : undefined,
    };
  }

  let count = 3;
  let ticker: ReturnType<typeof setInterval> | undefined;
  function runCountdown(phase: string | undefined) {
    clearInterval(ticker);
    if (phase == "countdown") {
      count = 3;
      ticker = setInterval(() => (count = Math.max(1, count - 1)), 1000);
    }
  }
  $: runCountdown($game?.phase);
</script>

<div class="wrap" style={colorVariables}>
  {#if !$online}
    <p class="banner" role="status">Connecting…</p>
  {/if}

  {#if !$code}
    <h1>Head to Head</h1>
    {#if !choosingPrivate}
      <button class="big public" disabled={!$online || starting} on:click={submitAnyone}>
        Public{#if $publicCount}<small>{$publicCount} there now</small>{/if}
      </button>
      <button class="big private" on:click={() => (choosingPrivate = true)}>Private</button>
      {#if $rejection}<p role="alert">{$rejection.reason}</p>{/if}
      <a href="/">Back</a>
    {:else}
      <button class="big private" disabled={!$online || starting} on:click={submitNew}>New game</button>
      <form class="code" on:submit|preventDefault={submitCode}>
        <label for="code">Join with a code</label>
        <div>
          <input
            id="code"
            bind:value={typedCode}
            placeholder="7B"
            maxlength="4"
            autocomplete="off"
            autocapitalize="characters"
            spellcheck="false"
            required
          />
          <button disabled={!$online}>Go</button>
        </div>
      </form>
      {#if badCode}
        <p role="alert">Codes look like 7B</p>
      {:else if $rejection}
        <p role="alert">{$rejection.reason}</p>
      {/if}
      <button class="link" on:click={() => (choosingPrivate = false)}>Back</button>
    {/if}
  {:else if !$game}
    <h1>Letterdrop</h1>
    <p>Looking for game {$code}…</p>
  {:else if !me}
    <h1>{$game.open ? "Public game" : `Join game ${$code}`}</h1>
    <form on:submit|preventDefault={submitJoin}>
      <label for="name">Your name</label>
      <input id="name" bind:value={name} maxlength="14" autocomplete="off" required />
      <button disabled={!$online}>Join</button>
      {#if $rejection}<p role="alert">{$rejection.reason}</p>{/if}
    </form>
    <button class="link" on:click={closeGame}>{$game.open ? "Back" : "Use a different code"}</button>
  {:else if inPlay}
    <header class:crowded>
      {#each scoreboard as { player, seat } (seat)}
        <div class="player" style:--player="var(--p{seat})">
          <span class="name">{player.name}</span>
          <strong>{player.score}</strong>
          <span class="status">
            {#if !player.connected}
              offline
            {:else if player.stuck}
              stuck
            {:else if player.shuffle}
              shuffle?
            {:else if player.lower}
              lower cut?
            {:else if $tracing[seat]}
              <span class="dots" role="img" aria-label="{player.name} is making a word"
                ><i /><i /><i /></span
              >
            {/if}
          </span>
        </div>
      {/each}
    </header>
    <p>
      <strong>{$game.bagCount}</strong> left to fall ·
      {#if !cut}{$game.minLength}+ letters{:else if cut.line}the cut is <strong>{cut.line}</strong>{:else}no cut{/if} ·
      <button class="link" on:click={share} title="Invite someone">
        {copied ? "Link copied" : $game.open ? "Public game" : `Game ${$code}`}
      </button>
    </p>
    {#if $game.phase == "countdown"}
      <div class="count" aria-live="assertive">{count}</div>
    {:else}
      <LiveBouquet
        {board}
        {grow}
        last={lastMove}
        color={PLAYER_COLORS[lastMove?.player ?? 0]}
        cutting={$game.cutting}
        tried={misses[board]}
        lowered={$game.lowered}
      />
      <VersusBoard
        state={$game}
        seat={$you ?? 0}
        watching={me.waiting || ending}
        cutLine={cut?.line ?? 0}
        on:miss={(e) => noteMiss(e.detail)}
      />
      {#if ending}
        <p class="ended" role="status">
          {$game.ended == "words" ? "No flowers left!" : "Everyone's stuck!"}
        </p>
      {:else if !me.waiting}
        <div class="votes">
          <button
            class="quiet"
            aria-pressed={me.shuffle}
            on:click={() => setShuffle(!me?.shuffle)}
          >
            {me.shuffle ? "Don't shuffle" : someoneWantsShuffle ? "Agree to shuffle" : "Shuffle?"}{tally("shuffle")}
          </button>
          {#if cut?.line}
            <button
              class="quiet"
              aria-pressed={me.lower}
              on:click={() => setLower(!me?.lower)}
            >
              {me.lower ? "Keep the cut" : someoneWantsLower ? "Agree to lower" : "Lower the cut?"}{tally("lower")}
            </button>
          {/if}
          <button
            class="quiet"
            aria-pressed={me.stuck}
            on:click={() => setStuck(!me?.stuck)}
          >
            {me.stuck ? "Keep looking" : "I'm stuck"}
          </button>
        </div>
      {/if}
    {/if}
    {#if $game.phase != "countdown"}
      <WordHistory moves={[...$game.moves].reverse()} {players} />
      <button class="link" on:click={closeGame}>Leave game</button>
    {/if}
  {:else}
    {#if $game.phase == "over"}
      <h1>{result}</h1>
      <div class="columns" class:many={players.length > 4}>
        {#each ranked as { player, seat } (seat)}
          <section style:--player="var(--p{seat})">
            <h2>{player.name}</h2>
            <strong class="total">{player.score}</strong>
            <WordHistory moves={$game.moves.filter(
                (m) => m.player == seat || m.tied.includes(seat)
              )} />
            {#if !player.connected}<p>Not connected</p>{/if}
          </section>
        {/each}
      </div>
      {#if kept.length || stops.length}
        <div class="votes">
          {#if mine.length || stops.length}
            <button on:click={() => review(mine)}>Review my choices</button>
          {/if}
          {#if mine.length < kept.length}
            <button on:click={() => review(kept)}>Review everyone's</button>
          {/if}
        </div>
      {/if}
      {#if arriving.length}
        <p>In the next round: {arriving.map((s) => s.player.name).join(", ")}</p>
      {/if}
      <button class="quiet" on:click={share}>
        {copied ? "Link copied" : $game.open ? "Invite a friend" : `Invite someone to game ${$code}`}
      </button>
    {:else}
      {#if $game.open}
        <h1>Public game</h1>
      {:else}
        <p>Game code</p>
        <h1 class="big-code">{$code}</h1>
      {/if}
      <button class="quiet" on:click={share}>
        {copied ? "Link copied" : $game.open ? "Invite a friend" : "Share link"}
      </button>
      <div class="columns" class:many={players.length > 4}>
        {#each seated.filter((s) => s.player.connected) as { player, seat } (seat)}
          <section style:--player="var(--p{seat})">
            <h2>{player.name}</h2>
          </section>
        {/each}
      </div>
    {/if}
    <fieldset>
      <legend>Minimum word length</legend>
      {#each WORD_LENGTHS as n}
        <label class="choice" class:chosen={$game.minLength == n}>
          <input
            type="radio"
            name="min"
            checked={me?.votes.minLength?.choice == n}
            on:change={() => voteRules({ minLength: n })}
          />
          {n}+
          <VoteDots {players} setting="minLength" choice={n} />
        </label>
      {/each}
      <label class="choice cut" class:chosen={$game.minLength == CUT}>
        <input
          type="radio"
          name="min"
          checked={me?.votes.minLength?.choice == CUT}
          on:change={() => voteRules({ minLength: CUT })}
        />
        The Cut
        <small>dynamic score cutoff</small>
        <VoteDots {players} setting="minLength" choice={CUT} />
      </label>
    </fieldset>
    <fieldset>
      <legend>Board size</legend>
      {#each BOARD_SIZES as n}
        <label class="choice" class:chosen={$game.size == n}>
          <input
            type="radio"
            name="size"
            checked={me?.votes.size?.choice == n}
            on:change={() => voteRules({ size: n })}
          />
          {n}×{n}
          <VoteDots {players} setting="size" choice={n} />
        </label>
      {/each}
    </fieldset>
    <button disabled={!enough} on:click={() => start()}>
      {$game.phase == "over" ? "Play again" : "Start"}
    </button>
    {#if !enough}
      <p>Waiting for someone to join…</p>
    {/if}
    <Rules>
      <p>If two players swipe the same word at the same time, neither gets it.</p>
      <p>
        If two players use the same letters within {CLASH_MS / 1000} seconds of each other, the
        higher scoring word gets the letters.
      </p>
    </Rules>
    <button class="link" on:click={closeGame}>{$game.open ? "Leave game" : `Leave game ${$code}`}</button>
  {/if}
</div>
{#if reviewing}
  <Review steps={reviewing} {grow} cutting={$game?.cutting} on:close={() => (reviewing = null)} />
{/if}

<style>
  :global(body) {
    margin: 0;
    overscroll-behavior: none;
  }
  .wrap {
    font-family: "Bild Variable Web", sans-serif;
    color: var(--off-black);
    box-sizing: border-box;
    min-height: 100dvh;
    padding: 12px 16px;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 12px;
  }
  h1 { font-size: 2.5rem; margin: 24px 0 8px; text-align: center; }
  h2 { font-size: 1.25rem; margin: 0; color: var(--player); overflow-wrap: anywhere; }
  p { margin: 0 auto; text-align: center; max-width: 32ch; }
  .banner { font-weight: bold; }
  form { display: grid; gap: 12px; width: min(100%, 340px); }
  .big { width: min(100%, 320px); padding: 24px; border: 1px solid; font-size: 1.75rem; font-weight: bold; }
  .big small { display: block; font-size: 1rem; font-weight: normal; }
  .public { background: var(--v4-bg); }
  .private { background: var(--v3-bg); }
  .code { justify-items: center; margin: 16px 0; }
  .code div { display: flex; gap: 8px; }
  #code { font: inherit; font-size: 1.75rem; width: 3.5em; text-align: center; text-transform: uppercase; padding: 8px; border: 1px solid; border-radius: 8px; }
  .big-code { font-size: 5rem; line-height: 1; margin: 0; }
  .link { background: none; border: none; box-shadow: none; text-decoration: underline; font-size: 1rem; }
  p .link { padding: 0; font: inherit; }
  #name { font: inherit; font-size: 1.25rem; padding: 12px; border: 1px solid; border-radius: 8px; }
  fieldset { border: 0; padding: 0; margin: 0; display: flex; gap: 8px; width: min(100%, 340px); }
  legend { margin: 0 auto 8px; }
  .votes { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; }
  .votes .quiet { padding-inline: 12px; }
  .ended { font-size: 1.75rem; font-weight: bold; }
  .choice { flex: 1; text-align: center; padding: 14px 4px; border: 1px solid; border-radius: 8px; }
  .choice.cut { flex: 1.5; }
  .choice small { display: block; font-size: 0.8rem; line-height: 1.1; }
  .choice input { position: absolute; opacity: 0; }
  .choice.chosen { background: var(--off-black); color: white; }
  .choice:focus-within { outline: 3px solid var(--p0); outline-offset: 2px; }
  a { color: inherit; padding: 12px; }
  button { cursor: pointer; }
  button:disabled { opacity: 0.45; cursor: default; }
  header { width: min(100%, 480px); display: flex; gap: 12px; }
  .player { display: grid; flex: 1; min-width: 0; color: var(--player); }
  .crowded { width: 100%; overflow-x: auto; justify-content: safe center; }
  .crowded .player { flex: 0 0 72px; }
  .name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .status { height: 1.2em; font-size: 0.9rem; }
  .player strong { font-size: 2.25rem; line-height: 1; font-variant-numeric: tabular-nums; }
  .crowded .player strong { font-size: 1.5rem; }
  .dots { display: inline-flex; gap: 4px; }
  .dots i {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: currentColor;
    animation: dot 1s infinite;
  }
  .dots i:nth-child(2) { animation-delay: 0.15s; }
  .dots i:nth-child(3) { animation-delay: 0.3s; }
  @keyframes dot {
    0%, 60%, 100% { opacity: 0.25; }
    30% { opacity: 1; }
  }
  .count { font-size: 8rem; font-weight: bold; margin: auto; }
  .quiet { padding: 10px 16px; font-size: 1rem; background: #fffd; border: 1px solid; }
  .columns { display: grid; grid-template-columns: repeat(auto-fit, minmax(130px, 1fr)); gap: 24px; width: min(100%, 480px); }
  .columns.many { width: min(100%, 960px); }
  .total { font-size: 2.5rem; }
</style>
