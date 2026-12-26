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
    rejection,
    setStuck,
    start,
    tracing,
    you,
  } from "./connection";
  import { parseCode } from "./codes";
  import { MAX_PLAYERS } from "./rules";
  import VersusBoard from "./VersusBoard.svelte";
  import WordHistory from "./WordHistory.svelte";

  let name = localStorage.getItem("versus-name") || "";
  let minLength = Number(localStorage.getItem("versus-min")) || 3;

  onMount(connect);

  let typedCode = "";
  let badCode = false;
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

  let copied = false;
  async function share() {
    let link = { title: "Letterdrop", text: `Join my game: ${$code}`, url: location.href };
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
    localStorage.setItem("versus-min", String(minLength));
    join(name, minLength);
  }

  $: players = $game?.players ?? [];
  $: me = $you === null ? null : players[$you];
  $: seated = players.map((player, seat) => ({ player, seat }));
  $: inRound = seated.filter((s) => !s.player.waiting);
  // On your own screen you come first
  $: scoreboard = [...inRound].sort(
    (a, b) => Number(b.seat == $you) - Number(a.seat == $you)
  );
  $: ranked = [...inRound].sort((a, b) => b.player.score - a.player.score);
  $: arriving = seated.filter((s) => s.player.waiting);
  $: enough = players.filter((p) => p.connected).length > 1;
  $: inPlay = $game?.phase == "playing" || $game?.phase == "countdown";
  $: winners = ranked.filter((s) => s.player.score == ranked[0].player.score);
  $: result =
    winners.length != 1
      ? "It's a tie!"
      : winners[0].seat == $you
        ? "You win!"
        : `${winners[0].player.name} wins!`;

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

<div class="wrap">
  {#if !$online}
    <p class="banner" role="status">Connecting…</p>
  {/if}

  {#if !$code}
    <h1>Letterdrop</h1>
    <button disabled={!$online || starting} on:click={submitNew}>Start a new game</button>
    <form class="code" on:submit|preventDefault={submitCode}>
      <label for="code">Or join one with its code</label>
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
      <p role="alert">Codes are a number then a letter, like 7B</p>
    {:else if $rejection}
      <p role="alert">{$rejection.reason}</p>
    {/if}
    <a href="/">Play solo instead</a>
  {:else if !$game}
    <h1>Letterdrop</h1>
    <p>Looking for game {$code}…</p>
  {:else if !me}
    <h1>Join game {$code}</h1>
    <form on:submit|preventDefault={submitJoin}>
      <label for="name">Your name</label>
      <input id="name" bind:value={name} maxlength="14" autocomplete="off" required />
      <fieldset>
        <legend>Shortest word you can play</legend>
        {#each [3, 4, 5] as n}
          <label class="choice" class:chosen={minLength == n}>
            <input type="radio" name="min" bind:group={minLength} value={n} />
            {n} letters
          </label>
        {/each}
      </fieldset>
      <button disabled={!$online}>Join</button>
      {#if $rejection}<p role="alert">{$rejection.reason}</p>{/if}
    </form>
    <button class="link" on:click={closeGame}>Use a different code</button>
  {:else if inPlay}
    <header>
      {#each scoreboard as { player, seat } (seat)}
        <div class="player p{seat}">
          <span class="name">{player.name} <small>{player.minLength}+</small></span>
          <strong>{player.score}</strong>
          <span class="status">
            {#if !player.connected}
              offline
            {:else if player.stuck}
              stuck
            {:else if $tracing[seat]}
              <span class="dots" role="img" aria-label="{player.name} is making a word"
                ><i /><i /><i /></span
              >
            {/if}
          </span>
        </div>
      {/each}
    </header>
    <p><strong>{$game.bagCount}</strong> left to fall</p>
    {#if $game.phase == "countdown"}
      <div class="count" aria-live="assertive">{count}</div>
    {:else}
      <VersusBoard state={$game} seat={$you ?? 0} watching={me.waiting} />
      {#if !me.waiting}
        <button
          class="quiet"
          aria-pressed={me.stuck}
          on:click={() => setStuck(!me?.stuck)}
        >
          {me.stuck ? "Keep looking" : "I'm stuck"}
        </button>
      {/if}
    {/if}
    {#if me.waiting}<p>You're watching. You'll be in the next round.</p>{/if}
    {#if $game.phase == "playing"}
      <WordHistory moves={[...$game.moves].reverse()} {players} />
    {/if}
  {:else}
    {#if $game.phase == "over"}
      <h1>{result}</h1>
      <div class="columns">
        {#each ranked as { player, seat } (seat)}
          <section class="p{seat}">
            <h2>{player.name}</h2>
            <strong class="total">{player.score}</strong>
            <WordHistory moves={$game.moves.filter((m) => m.player == seat)} />
            {#if !player.connected}<p>Not connected</p>{/if}
          </section>
        {/each}
      </div>
      {#if arriving.length}
        <p>In the next round: {arriving.map((s) => s.player.name).join(", ")}</p>
      {/if}
    {:else}
      <p>Game code</p>
      <h1 class="big-code">{$code}</h1>
      <button class="quiet" on:click={share}>
        {copied ? "Link copied" : "Share link"}
      </button>
      <div class="columns">
        {#each seated as { player, seat } (seat)}
          <section class="p{seat}">
            <h2>{player.name}</h2>
            <span>{player.minLength}+ letter words</span>
          </section>
        {/each}
      </div>
      <p>
        Everyone shares one board. The first to finish a word takes its letters.
      </p>
    {/if}
    <button disabled={!enough} on:click={() => start()}>
      {$game.phase == "over" ? "Play again" : "Start"}
    </button>
    {#if !enough}
      <p>Waiting for someone else to join. Up to {MAX_PLAYERS} can play.</p>
    {/if}
    <button class="link" on:click={closeGame}>Leave game {$code}</button>
  {/if}
</div>

<style>
  :global(body) {
    margin: 0;
    overscroll-behavior: none;
  }
  .wrap {
    --p0: #076b78;
    --p1: #b3134f;
    --p2: #5b3cc4;
    --p3: #8a5a00;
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
  .p0 { --player: var(--p0); }
  .p1 { --player: var(--p1); }
  .p2 { --player: var(--p2); }
  .p3 { --player: var(--p3); }
  h1 { font-size: 2.5rem; margin: 24px 0 8px; text-align: center; }
  h2 { font-size: 1.25rem; margin: 0; color: var(--player); overflow-wrap: anywhere; }
  p { margin: 0; text-align: center; max-width: 32ch; }
  .banner { font-weight: bold; }
  form { display: grid; gap: 12px; width: min(100%, 340px); }
  .code { justify-items: center; margin: 16px 0; }
  .code div { display: flex; gap: 8px; }
  #code { font: inherit; font-size: 1.75rem; width: 3.5em; text-align: center; text-transform: uppercase; padding: 8px; border: 1px solid; border-radius: 8px; }
  .big-code { font-size: 5rem; line-height: 1; margin: 0; }
  .link { background: none; border: none; text-decoration: underline; font-size: 1rem; }
  #name { font: inherit; font-size: 1.25rem; padding: 12px; border: 1px solid; border-radius: 8px; }
  fieldset { border: 0; padding: 0; margin: 0; display: flex; gap: 8px; }
  legend { margin-bottom: 8px; }
  .choice { flex: 1; text-align: center; padding: 14px 4px; border: 1px solid; border-radius: 8px; }
  .choice input { position: absolute; opacity: 0; }
  .choice.chosen { background: var(--off-black); color: white; }
  .choice:focus-within { outline: 3px solid var(--p0); outline-offset: 2px; }
  a { color: inherit; padding: 12px; }
  button { cursor: pointer; }
  button:disabled { opacity: 0.45; cursor: default; }
  header { width: min(100%, 480px); display: flex; gap: 12px; }
  .player { display: grid; flex: 1; min-width: 0; color: var(--player); }
  .name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .status { height: 1.2em; font-size: 0.9rem; }
  .player strong { font-size: 2.25rem; line-height: 1; font-variant-numeric: tabular-nums; }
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
  .quiet { padding: 10px 16px; font-size: 1rem; background: none; border: 1px solid; }
  .columns { display: grid; grid-template-columns: repeat(auto-fit, minmax(130px, 1fr)); gap: 24px; width: min(100%, 480px); }
  .total { font-size: 2.5rem; }
</style>
