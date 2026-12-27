<script lang="ts">
  import { onDestroy } from "svelte";
  import { fly, scale } from "svelte/transition";
  import LetterBlock from "../lib/LetterBlock.svelte";
  import { praise } from "../scoring";
  import WordScore from "../WordScore.svelte";
  import { claim as submitClaim, rejection, setTracing } from "./connection";
  import { dictionary } from "./dictionary";
  import {
    findPath,
    resolvePath,
    sizeOf,
    toWord,
    touching,
    type Claim,
    type GameState,
    type Move,
  } from "./rules";

  export let state: GameState;
  export let seat: number;
  export let watching = false;

  const NOTICE_MS = 1800;
  const SWEEP_MS = 400;

  let grid: HTMLDivElement;
  let path: number[] = [];
  let notice = "";
  let noticeSeat: number | null = null;
  let noticeShare = 0; // how close that word came to the best one
  let noticeTimer: ReturnType<typeof setTimeout>;

  $: board = state.board;
  $: onState(state);
  $: size = sizeOf(board);
  $: minLength = state.minLength;
  $: word = toWord(resolvePath(board, path) ?? []);
  $: ready = word.length >= minLength && dictionary.words.has(word);

  function say(text: string, who: number | null = null, share = 0) {
    notice = text;
    noticeSeat = who;
    noticeShare = share;
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => (notice = ""), NOTICE_MS);
  }
  onDestroy(() => {
    clearTimeout(noticeTimer);
    if (path.length) setTracing(false);
  });

  function setPath(next: number[]) {
    if (!path.length != !next.length) {
      setTracing(next.length > 0);
    }
    path = next;
  }
  function clear() {
    dragging = false;
    if (path.length) setPath([]);
  }

  /* The board changed under us: announce it, and drop a path that broke */
  let seenMoves = state.moves.length;
  let seenShuffles = state.shuffles;
  function onState(s: GameState) {
    let broken = path.length > 0 && !resolvePath(s.board, path);
    if (s.moves.length > seenMoves) {
      let move = s.moves[s.moves.length - 1];
      let sniped = broken && move.player != seat ? "Sniped! " : "";
      say(
        sniped + describe(move),
        move.tied.length ? null : move.player,
        move.points / move.best
      );
    }
    if (s.shuffles > seenShuffles) {
      say(s.agreed ? "Shuffled!" : "No words left. Shuffled!");
    }
    seenMoves = s.moves.length;
    seenShuffles = s.shuffles;
    if (broken) clear();
  }
  function describe({ word, points, best, tied, beaten }: Move) {
    let made = word.toUpperCase();
    if (tied.length) return `Same word! Nobody gets ${made}`;
    if (beaten.length) return `${made} +${points} beats ${beaten[0].word.toUpperCase()}!`;
    return `${made} +${points} ${praise(points, best)}`;
  }

  // Ignore a rejection left over from before this board appeared
  let staleRejection = $rejection;
  $: if ($rejection && $rejection != staleRejection) say($rejection.reason);

  function submit() {
    if (watching) return clear(); // the round ended mid-drag
    let attempt = toWord(resolvePath(board, path) ?? []);
    if (attempt.length < minLength) {
      say(`You need ${minLength}+ letters`);
    } else if (!dictionary.words.has(attempt)) {
      say(`${attempt.toUpperCase()} isn't a word`);
    } else {
      submitClaim(path);
    }
    clear();
  }

  /* Drag through letters and let go, or tap them one at a time */
  let dragging = false;
  let moved = false;
  let tappedLast = false;

  function tileAt(e: PointerEvent, reach: number) {
    let box = grid.getBoundingClientRect();
    let cell = box.width / size;
    let x = (e.clientX - box.left) / cell;
    let y = (e.clientY - box.top) / cell;
    let col = Math.floor(x);
    let row = Math.floor(y);
    if (col < 0 || row < 0 || col >= size || row >= size) return null;
    // A circle, so diagonal drags don't clip the neighbours
    if (Math.hypot(x - col - 0.5, y - row - 0.5) > reach) return null;
    return board[row * size + col];
  }
  function canFollow(id: number) {
    if (!path.length) return true;
    let last = path[path.length - 1];
    return touching(
      board.findIndex((t) => t?.id == last),
      board.findIndex((t) => t?.id == id),
      size
    );
  }
  function down(e: PointerEvent) {
    if (!e.isPrimary || watching) return;
    let tile = tileAt(e, 0.7);
    if (!tile) return;
    grid.setPointerCapture(e.pointerId);
    dragging = true;
    moved = false;
    tappedLast = path[path.length - 1] == tile.id;
    let at = path.indexOf(tile.id);
    if (at >= 0) setPath(path.slice(0, at + 1));
    else setPath(canFollow(tile.id) ? [...path, tile.id] : [tile.id]);
  }
  function move(e: PointerEvent) {
    if (!dragging || !e.isPrimary) return;
    let tile = tileAt(e, 0.38);
    if (!tile || tile.id == path[path.length - 1]) return;
    let at = path.indexOf(tile.id);
    if (at >= 0) setPath(path.slice(0, at + 1));
    else if (canFollow(tile.id)) setPath([...path, tile.id]);
    else return;
    moved = true;
  }
  function up(e: PointerEvent) {
    if (!dragging || !e.isPrimary) return;
    dragging = false;
    if (moved) {
      if (path.length > 1) submit();
    } else if (tappedLast) {
      // Tapping the last letter again takes it back
      setPath(path.slice(0, -1));
    }
  }

  function key(e: KeyboardEvent) {
    if (watching || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key == "Escape") {
      clear();
    } else if (e.key == "Enter" && path.length) {
      e.preventDefault();
      submit();
    } else if (e.key == "Backspace") {
      setPath(path.slice(0, -1));
    } else if (/^[a-z]$/i.test(e.key)) {
      let found = findPath(board, word + e.key.toLowerCase());
      if (found) setPath(found);
    }
  }

  // In a tie nobody's color wins
  const claimColor = (c: Claim) => (c.tied.length ? "#777" : `var(--p${c.player})`);
  // Your own word is already drawn, so only other people's sweep in
  const sweepDelay = (c: Claim, id: number) =>
    c.player == seat ? "0ms" : `${(c.tiles.indexOf(id) / c.tiles.length) * SWEEP_MS}ms`;
  $: cellsOf = (ids: number[]) => ids.map((id) => board.findIndex((t) => t?.id == id));

  function line(cells: number[]) {
    return cells
      .map((i) => `${(i % size) + 0.5},${Math.floor(i / size) + 0.5}`)
      .join(" ");
  }
</script>

<svelte:window on:keydown={key} />

<div class="notices" aria-live="polite">
  {#key state.moves.length}
    {#if notice}
      <div
        class="notice"
        style:color={noticeSeat === null ? null : `var(--p${noticeSeat})`}
        in:scale={{ duration: 200, start: 0.7 }}
      >
        {notice}
        {#if noticeShare}
          <div
            class="share"
            role="img"
            aria-label="{Math.round(noticeShare * 100)}% of the best word's score"
          >
            <i style:width="{noticeShare * 100}%" />
          </div>
        {/if}
      </div>
    {/if}
  {/key}
</div>
<div class="word">
  {#if word}
    <span class:ready>{word.toUpperCase()}</span>
    <WordScore {word} />
  {/if}
</div>

<!-- svelte-ignore a11y-no-static-element-interactions -->
<div
  class="grid"
  style:--size={size}
  bind:this={grid}
  style:--mine="var(--p{seat})"
  on:pointerdown={down}
  on:pointermove={move}
  on:pointerup={up}
  on:pointercancel={clear}
>
  {#each board.map((tile, i) => ({ tile, i })).filter((c) => c.tile) as { tile, i } (tile?.id)}
    {@const claim = state.claims.find((c) => c.tiles.includes(tile?.id ?? -1))}
    <div
      class="cell"
      style:left="{((i % size) * 100) / size}%"
      style:top="{(Math.floor(i / size) * 100) / size}%"
      in:fly={{ y: -160, duration: 450 }}
      out:scale={{ duration: 180, start: 1.4 }}
    >
      <div
        class="ring"
        class:mine={path.includes(tile?.id ?? -1)}
        class:claimed={claim}
        style:--claimer={claim && claimColor(claim)}
        style:animation-delay={claim && sweepDelay(claim, tile?.id ?? -1)}
      >
        <LetterBlock letter={tile?.letter ?? ""} selected={false} />
      </div>
    </div>
  {/each}
  <svg viewBox="0 0 {size} {size}" aria-hidden="true">
    {#each state.claims as claim (claim.id)}
      <polyline
        class="claim-line"
        pathLength="1"
        points={line(cellsOf(claim.tiles))}
        style:--claimer={claimColor(claim)}
        style:animation-duration="{claim.player == seat ? 0 : SWEEP_MS}ms"
      />
    {/each}
    <polyline
      class="my-line"
      points={line(cellsOf(path))}
    />
  </svg>
</div>

{#if !watching}
  <!-- For words made by tapping or typing; letting go of a drag submits it.
       There from the first letter, so you can see where you're headed. -->
  <div class="confirm" style:--mine="var(--p{seat})" class:shown={path.length && !(dragging && moved)}>
    <button class="clear" on:click={clear} aria-label="Clear">×</button>
    <button class="take" class:lit={ready} disabled={!ready} on:click={submit} aria-label="Take it">+</button>
  </div>
{/if}

<style>
  .word {
    height: 2.5rem;
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 1.6rem;
    font-weight: 500;
    white-space: nowrap;
  }
  .ready { text-decoration: underline; text-decoration-thickness: 3px; }
  .word :global(.word-score) { width: 40px; height: 40px; }
  .word :global(.multiplier) { left: 100%; top: 0; margin-left: 4px; font-size: 1.1rem; }
  .notices { height: 2.25rem; }
  .notice { font-size: 1.3rem; font-weight: 500; white-space: nowrap; }
  .share { height: 5px; margin-top: 3px; border-radius: 3px; background: #ddd; }
  .share i { display: block; height: 100%; border-radius: 3px; background: currentColor; }
  .grid {
    --cell: min(calc((100vw - 32px) / var(--size)), calc((100dvh - 390px) / var(--size)), 92px);
    --block-width: calc(var(--cell) * 0.82);
    --block-height: var(--block-width);
    --block-radius: calc(var(--cell) * 0.12);
    --block-font-size: calc(var(--cell) * 0.42);
    position: relative;
    flex: none;
    width: calc(var(--cell) * var(--size));
    height: calc(var(--cell) * var(--size));
    touch-action: none;
    user-select: none;
    -webkit-user-select: none;
    -webkit-touch-callout: none;
    cursor: pointer;
  }
  .cell {
    position: absolute;
    width: var(--cell);
    height: var(--cell);
    display: grid;
    place-content: center;
    transition: top 350ms cubic-bezier(0.5, 0, 0.75, 1), left 350ms;
  }
  .ring { border-radius: calc(var(--cell) * 0.14); }
  .ring :global(.letter-score) { font-size: calc(var(--cell) * 0.17); right: 7%; bottom: 7%; }
  .claimed { animation: ring 80ms both; }
  @keyframes ring {
    to { box-shadow: 0 0 0 4px var(--claimer); }
  }
  .mine { box-shadow: 0 0 0 4px var(--mine); }
  svg { position: absolute; inset: 0; pointer-events: none; }
  polyline {
    fill: none;
    stroke-width: 0.1;
    stroke-linecap: round;
    stroke-linejoin: round;
    opacity: 0.45;
  }
  .my-line { stroke: var(--mine); }
  .claim-line { stroke: var(--claimer); stroke-dasharray: 1; animation: sweep linear both; }
  @keyframes sweep {
    from { stroke-dashoffset: 1; }
    to { stroke-dashoffset: 0; }
  }
  .confirm { display: flex; align-items: center; gap: 16px; visibility: hidden; }
  .confirm.shown { visibility: visible; }
  .confirm button {
    display: grid;
    place-content: center;
    padding: 0;
    border-radius: 50%;
    line-height: 1;
    touch-action: manipulation;
  }
  .take { width: 56px; height: 56px; border: 2px solid #bbb; background: none; color: #999; font-size: 2.25rem; }
  .take.lit { border-color: var(--mine); background: var(--mine); color: white; box-shadow: 0 3px 8px #0004; }
  .clear { width: 40px; height: 40px; border: 1px solid; background: none; font-size: 1.5rem; margin-left: -56px; }
  @media (prefers-reduced-motion: reduce) {
    .cell { transition: none; }
    .claim-line { animation: none; }
  }
</style>
