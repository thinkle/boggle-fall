<script lang="ts">
  import { createEventDispatcher } from "svelte";
  import LetterBlock from "./lib/LetterBlock.svelte";
  import Ask from "./Ask.svelte";
  import { gameOver, newGame, score, words } from "./stores";

  const dispatch = createEventDispatcher<{ solo: void }>();
  $: playing = $words.length > 0 && !$gameOver;
  let asking = false;

  // Back to the game you're in, if there is one
  function solo() {
    if ($gameOver) newGame();
    dispatch("solo");
  }
  const versus = () => (window.location.href = "/versus");
</script>

<main>
  <h1 aria-label="Letterdrop">
    {#each ["letter", "drop"] as row}
      <span aria-hidden="true">
        {#each row as letter}<LetterBlock {letter} selected={false} />{/each}
      </span>
    {/each}
  </h1>
  <button class="solo" on:click={solo}>Solo</button>
  <button class="versus" on:click={() => (playing ? (asking = true) : versus())}>Head to Head</button>
</main>

{#if asking}
  <Ask
    title="Leave this game?"
    stay="Keep playing"
    go="Leave"
    on:stay={solo}
    on:go={versus}
  >
    You'll lose your {$words.length == 1 ? "word" : `${$words.length} words`} and {$score} points.
  </Ask>
{/if}

<style>
  main {
    position: fixed;
    inset: 0;
    overflow-y: auto;
    box-sizing: border-box;
    padding: 12vh 16px 24px;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 16px;
    color: var(--off-black);
  }
  h1 {
    margin: 0 0 8vh;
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
  button {
    flex-shrink: 0;
    width: min(100%, 320px);
    padding: 24px;
    border: 1px solid;
    font-size: 1.75rem;
    font-weight: bold;
  }
  .solo {
    background: var(--v2-bg);
  }
  .versus {
    background: var(--v3-bg);
  }
</style>
