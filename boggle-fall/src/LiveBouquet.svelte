<script lang="ts">
  /* The bouquet behind a game in progress. It says how much there is to find but
     never where: a word lights up only once it's been taken, and comes to the front
     for a moment, over the word list. */
  import { onDestroy } from "svelte";
  import { fade } from "svelte/transition";
  import Bouquet from "./Bouquet.svelte";
  import { cutFor } from "./cut";
  import type { Grow, Step } from "./bouquet";

  export let board: string;
  export let grow: Grow;
  export let last: Step | null; // the latest word taken
  export let color: string;
  export let cutting = false; // fade the words that miss the cut (cut.ts)
  export let tried: string[] = []; // the ones that missed it
  export let lowered = 0; // how many times it's been lowered

  const LIT_MS = 1800;
  let lit: Step | null = null;
  // By what's in it: in head-to-head, each update from the database is a new object
  const key = (step: Step | null) => step && `${step.board} ${step.path}`;
  let seen = key(last);
  let timer: ReturnType<typeof setTimeout>;
  $: notice(last);
  function notice(step: Step | null) {
    if (key(step) == seen) return;
    seen = key(step);
    lit = step;
    clearTimeout(timer);
    timer = setTimeout(() => (lit = null), LIT_MS);
  }
  onDestroy(() => clearTimeout(timer));

  $: bouquet = lit ? grow(lit.board, lit.path) : grow(board);
  $: cut = cutting ? {
    made: (lit ? cutFor(grow(lit.board), lit.lowered) : cutFor(grow(board), lowered)).words,
    tried: new Set(lit ? lit.tried : tried),
  } : null;
</script>

<div class="live">
  <Bouquet {bouquet} {cut} lit={lit ? [{ path: lit.path, color }] : []} />
</div>
{#if lit}
  {#key lit}
    <div class="live front" aria-hidden="true" out:fade|local={{ duration: 400 }}>
      <Bouquet bouquet={grow(lit.board, lit.path)} lit={[{ path: lit.path, color }]} litOnly />
    </div>
  {/key}
{/if}

<style>
  .live {
    --side: min(calc(100vw - 64px), 500px);
    position: fixed;
    bottom: 0;
    left: 0;
    width: var(--side);
    height: var(--side);
    pointer-events: none;
    z-index: -1;
    filter: drop-shadow(-4px 8px 8px rgba(212, 212, 212, 0.5));
  }
  /* Over the word list, but behind the letters, so it never gets in the way of play */
  .front {
    z-index: 1;
    filter: drop-shadow(0 2px 4px rgba(0, 0, 0, 0.4));
  }
</style>
