<script lang="ts">
  import { onDestroy } from "svelte";
  import {
    applyShuffle,
    bestCurrentScore,
    cut,
    cutting,
    findShuffle,
    gameOver,
    letters,
    lowered,
    redeal,
    supply,
  } from "./stores";
  import type { Letter } from "./stores";
  import { boardText, type Grow } from "./bouquet";
  import { cutFor } from "./cut";
  import { growBouquet, hasChoice } from "./words";
  let words: string[] = [];

  function findWords($letters: Letter[], grow: Grow, cutting: boolean, lowered: number) {
    let bouquet = grow(boardText($letters));
    words = bouquet.words;
    $bestCurrentScore = bouquet.best?.points ?? 0;
    $cut = cutting ? cutFor(bouquet, lowered) : null;
  }

  $: findWords($letters, $growBouquet, $cutting, $lowered);

  // No flowers means no words most people know. A rare one might be left, but nobody
  // should have to hunt for it.
  // Leave the board up for a moment, so a shuffle or the end isn't a surprise
  const SHUFFLING_MS = 1500;
  const ENDING_MS = 2500;
  let shuffling = false;
  let ending: ReturnType<typeof setTimeout>;
  $: noticeDeadBoard(words);
  function noticeDeadBoard(words: string[]) {
    clearTimeout(ending);
    shuffling = false;
    if (words.length || $gameOver) return;
    if ($supply > 0) {
      redeal((board) => hasChoice(board, 1));
      // Svelte won't rerun the line above for a change made down here
      return findWords($letters, $growBouquet, $cutting, $lowered);
    }
    let next = findShuffle(hasChoice);
    shuffling = !!next;
    ending = next
      ? setTimeout(() => applyShuffle(next as Letter[]), SHUFFLING_MS)
      : setTimeout(() => ($gameOver = true), ENDING_MS);
  }
  onDestroy(() => clearTimeout(ending));
</script>

{#if !$gameOver && words.length == 0}
  <div class="ending" role="status">
    {shuffling ? "No flowers left. Shuffling!" : "No flowers left!"}
  </div>
{/if}

<style>
  /* Clear of the board, so you can see what was left */
  .ending {
    position: fixed;
    top: 40px;
    left: 50%;
    transform: translateX(-50%);
    padding: 8px 16px;
    border-radius: 8px;
    background-color: var(--theme-color);
    font-size: 1.25rem;
    white-space: nowrap;
    z-index: 999;
  }
</style>
