<script lang="ts">
  /* Everything there is to play, laid out. The menus in the title bar are the same choices. */
  import { createEventDispatcher } from "svelte";
  import LetterBlock from "./lib/LetterBlock.svelte";
  import Ask from "./Ask.svelte";
  import {
    LENGTHS,
    SIZES,
    cutting,
    finishedDaily,
    gameHistory,
    gameOver,
    minLength,
    mode,
    modesFor,
    play,
    score,
    size,
    words,
  } from "./stores";

  const dispatch = createEventDispatcher<{ close: void }>();

  // Nothing changes until a game starts, since there may be one to go back to
  let newSize = $size;
  let newLength = $minLength;
  let newCut = $cutting;
  let kind = Math.max(0, modesFor($size).indexOf($mode));
  $: modes = modesFor(newSize);
  $: done = finishedDaily($gameHistory, newSize);
  $: playing = $words.length > 0 && !$gameOver;

  let asking: (() => void) | null = null;
  function check(go: () => void) {
    if (playing) asking = go;
    else go();
  }
  const start = (daily: boolean) =>
    check(() => {
      play({ size: newSize, minLength: newLength, cut: newCut, mode: modes[kind], daily });
      dispatch("close");
    });
  const versus = () => check(() => (window.location.href = "/versus"));
</script>

<main>
  <h1 aria-label="Letterdrop">
    {#each ["letter", "drop"] as row}
      <span aria-hidden="true">
        {#each row as letter}<LetterBlock {letter} selected={false} />{/each}
      </span>
    {/each}
  </h1>

  {#if playing}
    <button class="go" on:click={() => dispatch("close")}>Keep playing</button>
  {/if}

  <div class="options">
    <div role="group" aria-label="Board size">
      {#each SIZES as n}
        <button aria-pressed={newSize == n} on:click={() => (newSize = n)}>{n}×{n}</button>
      {/each}
    </div>
    <div role="group" aria-label="Which words count">
      {#each LENGTHS as n}
        <button
          aria-pressed={!newCut && newLength == n}
          on:click={() => ((newLength = n), (newCut = false))}>{n}+</button
        >
      {/each}
      <button
        aria-pressed={newCut}
        on:click={() => ((newLength = LENGTHS[0]), (newCut = true))}>The Cut</button
      >
    </div>
    <div role="group" aria-label="Game mode" class="modes">
      {#each modes as m, i}
        <button aria-pressed={kind == i} on:click={() => (kind = i)}>{m}</button>
      {/each}
    </div>
  </div>

  <button class="go daily" disabled={!!done} on:click={() => start(true)}>
    Daily Game{#if done}: {done.score}{/if}
  </button>
  <button class="go random" on:click={() => start(false)}>Random Board</button>
  <button class="go versus" on:click={versus}>Head to Head</button>
</main>

{#if asking}
  <Ask
    title="Leave this game?"
    stay="Keep playing"
    go="Leave"
    on:stay={() => {
      asking = null;
      dispatch("close");
    }}
    on:go={asking}
  >
    You'll lose the {$words.length == 1 ? "word" : `${$words.length} words`} and {$score} points
    you have so far.
  </Ask>
{/if}

<style>
  main {
    position: fixed;
    inset: 0;
    overflow-y: auto;
    box-sizing: border-box;
    padding: 24px 16px;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 12px;
    color: var(--off-black);
  }
  main > * {
    flex-shrink: 0;
  }
  h1 {
    margin: 0 0 12px;
    display: grid;
    gap: 6px;
    justify-items: center;
    --block-width: 44px;
    --block-height: 44px;
  }
  h1 span {
    display: flex;
    gap: 6px;
  }
  .options {
    width: min(100%, 360px);
    display: grid;
    gap: 10px;
    margin-bottom: 12px;
  }
  .options div {
    display: flex;
    gap: 6px;
  }
  .options .modes {
    flex-wrap: wrap;
  }
  .options button {
    flex: 1 0 auto;
    min-height: 44px;
    padding: 0 6px;
    border: 1px solid;
    font-size: 1rem;
  }
  .modes button {
    flex-basis: 30%;
  }
  .options button[aria-pressed="true"] {
    background: var(--off-black);
    color: white;
  }
  .go {
    width: min(100%, 360px);
    border: 1px solid;
    font-size: 1.4rem;
    font-weight: bold;
  }
  .daily {
    background: #ffd4e1;
  }
  .daily:disabled {
    background: none;
    color: #666;
  }
  .random {
    background: var(--v2-bg);
  }
  .versus {
    background: var(--v3-bg);
  }
</style>
