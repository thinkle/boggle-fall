<script lang="ts">
  import { createEventDispatcher, onDestroy } from "svelte";
  import { fly, scale } from "svelte/transition";
  import LetterBlock from "../lib/LetterBlock.svelte";
  import Confirm from "../Confirm.svelte";
  import { praise } from "../scoring";
  import { createTracer } from "../tracer";
  import WordScore from "../WordScore.svelte";
  import { claim as submitClaim, rejection, setTracing } from "./connection";
  import { soloOnly } from "../soloWords";
  import { dictionary, score, whyNot } from "./dictionary";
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
  export let cutLine = 0; // the fewest points that count, in The Cut

  const dispatch = createEventDispatcher<{ miss: string }>();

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
  $: real = word.length >= minLength && dictionary.words.has(word);
  $: ready = real && score(word) >= cutLine;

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
    tracer.stop();
    if (path.length) setPath([]);
  }

  /* The board changed under us: announce it, and drop a path that broke */
  let seenMoves = state.moves.length;
  let seenShuffles = state.shuffles;
  let seenLowered = state.lowered;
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
      say(s.agreed ? "Shuffled!" : "No flowers left. Shuffled!");
    }
    if (s.lowered > seenLowered) say("The cut is lower!");
    seenLowered = s.lowered;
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
      say(whyNot(attempt));
    } else if (score(attempt) < cutLine) {
      say(`${attempt.toUpperCase()} is ${score(attempt)}. The cut is ${cutLine}`);
      dispatch("miss", attempt);
    } else {
      submitClaim(path);
    }
    clear();
  }

  /* Tapped out and then dropped: it still shows where a near miss came */
  function drop() {
    if (real && !ready) dispatch("miss", word);
    clear();
  }

  // Letting go of a drag submits at once: this is a race
  const cellOf = (id: number) => board.findIndex((t) => t?.id == id);
  const tracer = createTracer<number>({
    letterAt: (e, reach) => tileAt(e, reach)?.id ?? null,
    touching: (a, b) => touching(cellOf(a), cellOf(b), size),
    get: () => path,
    set: setPath,
    release: submit,
  });
  const { sweeping } = tracer;

  function tileAt(e: PointerEvent, reach: number) {
    let box = grid.getBoundingClientRect();
    let cell = box.width / size;
    let x = (e.clientX - box.left) / cell;
    let y = (e.clientY - box.top) / cell;
    let col = Math.floor(x);
    let row = Math.floor(y);
    if (col < 0 || row < 0 || col >= size || row >= size) return null;
    if (Math.hypot(x - col - 0.5, y - row - 0.5) > reach) return null;
    return board[row * size + col];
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
    {#if soloOnly.has(word) && !$sweeping}
      <!-- Tapped out: the + stays off, so say why. A drag gets a notice when it's let go. -->
      <span class="clean">Clean mode</span>
    {:else}
      <WordScore {word} />
      {#if real && !ready && !$sweeping}<span class="clean under">Under the cut</span>{/if}
    {/if}
  {/if}
</div>

<!-- svelte-ignore a11y-no-static-element-interactions -->
<div
  class="grid"
  style:--size={size}
  bind:this={grid}
  style:--mine="var(--p{seat})"
  on:pointerdown={(e) => watching || tracer.down(e)}
  on:pointermove={tracer.move}
  on:pointerup={tracer.up}
  on:pointercancel={tracer.cancel}
  on:touchstart|nonpassive={tracer.touch}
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
  <Confirm
    shown={path.length > 0 && !$sweeping}
    {ready}
    color="var(--p{seat})"
    on:take={submit}
    on:clear={drop}
  />
{/if}

<style>
  .clean { font-size: 1rem; padding: 2px 10px; border: 1px solid; border-radius: 99px; }
  .under { margin-left: 40px; } /* clear of the bonus */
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
    z-index: 2; /* in front of the flower just picked */
    flex: none;
    width: calc(var(--cell) * var(--size));
    height: calc(var(--cell) * var(--size));
    touch-action: pinch-zoom; /* one finger traces, two zoom */
    user-select: none;
    -webkit-user-select: none;
    -webkit-touch-callout: none;
    cursor: pointer;
    -webkit-tap-highlight-color: transparent; /* or Android tints the whole board */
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
  @media (prefers-reduced-motion: reduce) {
    .cell { transition: none; }
    .claim-line { animation: none; }
  }
</style>
