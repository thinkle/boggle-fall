<script context="module" lang="ts">
  import type { Step } from "./bouquet";
  export type Reviewed = Step & {
    name?: string; // whose word it was, if not yours
    color: string;
    note?: string;
    stop?: string; // why nobody took a word from this board; the path is empty
  };
</script>

<script lang="ts">
  /* Play a finished game back a word at a time. You see what was chosen, then the
     best there was, and can tap any other flower to see its word. Boards that
     people gave up on are in there too, to show what they missed. */
  import { createEventDispatcher, onDestroy } from "svelte";
  import Bouquet from "./Bouquet.svelte";
  import { GAP, samePath, type Grow, type Stem } from "./bouquet";
  import { cutFor } from "./cut";
  import { isRareFind } from "./familiar";
  import LetterBlock from "./lib/LetterBlock.svelte";

  export let steps: Reviewed[];
  export let grow: Grow;
  export let cutting = false; // it was a game of The Cut

  const dispatch = createEventDispatcher<{ close: void }>();
  const BEST_MS = 1500; // how long before the best word shows
  const BEST = "#e08600";
  const PICKED = "#6a3fd0";

  let at = 0;
  let showBest = false;
  let picked: Stem | null = null;
  let looking: "chosen" | "best" | "picked" = "chosen"; // the word drawn on the board
  let timer: ReturnType<typeof setTimeout>;
  onDestroy(() => clearTimeout(timer));

  $: step = steps[at];
  $: size = Math.sqrt(step.board.length);
  $: bouquet = grow(step.board, step.path);
  $: cut = cutting ? cutFor(grow(step.board), step.lowered) : null;
  // Lowering the cut can let in a word that missed it before
  $: missed = (step.tried ?? []).filter((word) => !cut?.words.has(word));
  $: shades = cut && { made: cut.words, tried: new Set(step.tried) };
  $: chosen = bouquet.flowers.find((f) => samePath(f.path, step.path)) ?? null;
  $: best = bouquet.best;
  $: gotBest = !!chosen && !!best && chosen.points >= best.points;
  $: rank = chosen
    ? 1 +
      new Set(
        bouquet.flowers.filter((f) => f.points > (chosen?.points ?? 0)).map((f) => f.word)
      ).size
    : 0;
  $: shown = { chosen, best, picked }[looking];
  $: color = { chosen: step.color, best: BEST, picked: PICKED }[looking];
  $: lit = [
    ...(showBest && best && !gotBest ? [{ path: best.path, color: BEST }] : []),
    { path: step.path, color: step.color },
    ...(picked ? [{ path: picked.path, color: PICKED }] : []),
  ];
  $: line = (shown?.path ?? [])
    .map((i) => `${(i % size) + 0.5},${Math.floor(i / size) + 0.5}`)
    .join(" ");

  function open(n: number) {
    if (n < 0) return;
    if (n >= steps.length) return dispatch("close");
    at = n;
    picked = null;
    showBest = false;
    looking = "chosen";
    clearTimeout(timer);
    timer = setTimeout(() => {
      showBest = true;
      if (!gotBest) looking = "best";
    }, BEST_MS);
  }
  open(0);

  function pick(flower: Stem) {
    clearTimeout(timer);
    showBest = true;
    if (samePath(flower.path, step.path)) {
      looking = "chosen";
    } else if (best && samePath(flower.path, best.path)) {
      looking = "best";
    } else {
      picked = flower;
      looking = "picked";
    }
  }

  function key(e: KeyboardEvent) {
    if (e.key == "ArrowRight") open(at + 1);
    else if (e.key == "ArrowLeft") open(at - 1);
    else if (e.key == "Escape") dispatch("close");
  }
</script>

<svelte:window on:keydown={key} />

<div class="review" role="dialog" aria-label="Review the game">
  <header>
    <span>{at + 1} of {steps.length}</span>
    <button class="close" on:click={() => dispatch("close")} aria-label="Close">×</button>
  </header>

  <div class="sides">
    <div class="board" style:--size={size} style:--line={color}>
      {#each step.board as letter, i}
        <div class="cell">
          {#if letter != GAP}
            <div class:on={shown?.path.includes(i)}><LetterBlock {letter} selected={false} /></div>
          {/if}
        </div>
      {/each}
      <svg viewBox="0 0 {size} {size}" aria-hidden="true"><polyline points={line} /></svg>
    </div>

    <div class="words" aria-live="polite">
      {#if step.stop}<strong>{step.stop}</strong>{/if}
      {#if chosen}
        <button
          class:on={looking == "chosen"}
          style:--line={step.color}
          on:click={() => (looking = "chosen")}
        >
          <small>{step.name ?? "You"}</small>
          <b>{chosen.word}</b>
          {chosen.points}
        </button>
      {/if}
      {#if showBest && best && !gotBest}
        <button
          class:on={looking == "best"}
          style:--line={BEST}
          on:click={() => (looking = "best")}
        >
          <small>Best</small>
          <b>{best.word}</b>
          {best.points}
        </button>
      {/if}
      {#if picked}
        <button
          class:on={looking == "picked"}
          style:--line={PICKED}
          on:click={() => (looking = "picked")}
        >
          <small>Also</small>
          <b>{picked.word}</b>
          {picked.points}
        </button>
      {/if}
    </div>
    <p>
      {#if step.stop}
        {bouquet.words.length} word{bouquet.words.length == 1 ? " was" : "s were"} there
      {:else if gotBest && showBest}
        The best of {bouquet.words.length} words!
      {:else}
        #{rank} of {bouquet.words.length} words
      {/if}
      {#if chosen && isRareFind(chosen.word)}· <b>Rare find!</b>{/if}
      {#if cut}
        · {cut.line ? `The cut was ${cut.line}, and ${cut.words.size} made it` : "There was no cut left"}
        {#if step.lowered}
          · Lowered {step.lowered == 1 ? "once" : `${step.lowered} times`}
        {/if}
      {/if}
      {#if cut && missed.length}· Missed it: {missed.join(", ")}{/if}
      {#if step.note}· {step.note}{/if}
    </p>

    <div class="bouquet">
      <Bouquet {bouquet} cut={shades} {lit} fit on:pick={(e) => pick(e.detail)} />
    </div>
  </div>

  <footer>
    <button disabled={at == 0} on:click={() => open(at - 1)}>Back</button>
    <span>Tap any flower</span>
    <button class="next" on:click={() => open(at + 1)}>
      {at == steps.length - 1 ? "Done" : "Next"}
    </button>
  </footer>
</div>

<style>
  .review {
    position: fixed;
    inset: 0;
    z-index: 200;
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    align-items: center;
    padding: 8px 16px 0;
    overflow-y: auto;
    font-family: "Bild Variable Web", sans-serif;
    background: white;
    color: var(--off-black);
    text-align: center;
  }
  header, footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    width: min(100%, 560px);
  }
  header { font-weight: bold; }
  /* Always in reach, however small the screen */
  footer {
    position: sticky;
    bottom: 0;
    margin-top: auto;
    padding: 6px 0 max(12px, env(safe-area-inset-bottom));
    background: white;
    color: #666;
  }
  .close { padding: 0 12px; border: none; background: none; box-shadow: none; font-size: 2rem; line-height: 1.3; }
  footer button { padding: 12px 24px; border: 1px solid; }
  footer .next { background: var(--off-black); color: white; }
  button:disabled { opacity: 0.35; }
  .sides {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
    width: 100%;
  }
  .board {
    --cell: min(calc(36dvh / var(--size)), calc((100vw - 32px) / var(--size)));
    --block-width: calc(var(--cell) * 0.84);
    --block-height: var(--block-width);
    --block-radius: calc(var(--cell) * 0.14);
    --block-font-size: calc(var(--cell) * 0.45);
    position: relative;
    display: grid;
    grid-template-columns: repeat(var(--size), var(--cell));
    grid-auto-rows: var(--cell);
  }
  .board :global(.letter-score) { font-size: calc(var(--cell) * 0.18); right: 7%; bottom: 7%; }
  .cell { display: grid; place-content: center; }
  .cell .on { border-radius: var(--block-radius); box-shadow: 0 0 0 3px var(--line); }
  svg { position: absolute; inset: 0; pointer-events: none; }
  polyline {
    fill: none;
    stroke: var(--line);
    stroke-width: 0.1;
    stroke-linecap: round;
    stroke-linejoin: round;
    opacity: 0.45;
  }
  .words { display: flex; flex-wrap: wrap; justify-content: center; align-items: center; gap: 6px; min-height: 58px; }
  .words button {
    padding: 4px 10px 6px;
    border: 2px solid transparent;
    background: none;
    box-shadow: none;
    color: var(--line);
    font-size: 1.1rem;
    line-height: 1.15;
  }
  .words button.on { border-color: var(--line); }
  .words small { display: block; max-width: 8em; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .words b { text-transform: uppercase; }
  p { margin: 0; color: #666; }
  .bouquet {
    width: clamp(200px, calc(64dvh - 210px), calc(100vw - 32px));
    aspect-ratio: 1;
    cursor: pointer;
  }
  @media (min-width: 900px) {
    .sides {
      display: grid;
      grid-template-columns: auto auto;
      grid-template-rows: 1fr auto auto 1fr;
      justify-content: center;
      align-items: center;
      column-gap: 48px;
      flex: 1;
    }
    .board { --cell: min(calc(50dvh / var(--size)), 80px); align-self: end; }
    .bouquet { grid-column: 2; grid-row: 1 / -1; width: min(calc(100dvh - 160px), 50vw); }
    p { align-self: start; }
  }
</style>
