<script lang="ts">
  import { onDestroy } from "svelte";
  import {
    applyShuffle,
    bestCurrentScore,
    findShuffle,
    gameOver,
    letters,
    redeal,
    supply,
  } from "./stores";
  import type { Letter } from "./stores";
  import { boardText } from "./bouquet";
  import { growBouquet, hasChoice, scoreWord } from "./words";
  let words: string[] = [];

  function findWords($letters: Letter[]) {
    let bouquet = growBouquet(boardText($letters));
    words = bouquet.words;
    highest = bouquet.best?.points ?? 0;
    $bestCurrentScore = highest;
    hint = "";
  }

  $: findWords($letters);

  let bigWords: string[];
  $: bigWords = words.filter((w) => w.length > 5);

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
    if ($supply > 0) return redeal();
    let next = findShuffle(hasChoice);
    shuffling = !!next;
    ending = next
      ? setTimeout(() => applyShuffle(next as Letter[]), SHUFFLING_MS)
      : setTimeout(() => ($gameOver = true), ENDING_MS);
  }
  onDestroy(() => clearTimeout(ending));

  let allDone = false;
  let reallyDone = false;
  let highest: number;
  let hint = "";

  function getHint() {
    let scores = words.map(scoreWord);
    highest = Math.max(...scores);
    let highestWord = words[scores.indexOf(highest)];
    let idx = Math.floor(Math.random() * words.length);
    hint = words[idx];
  }

  function doDoneReally() {
    allDone = false;

    $gameOver = true;
  }
  /* $: {
    console.log("Words:", words);
    console.log("Big words:", bigWords);
  } */
</script>

<div>
  {#if $gameOver}
    <!-- nothing left to say -->
  {:else if words.length == 0}
    <div class="ending" role="status">
      {shuffling ? "No flowers left. Shuffling!" : "No flowers left!"}
    </div>
  {:else if allDone}
    <div class="pop-up">
      <button class="close" on:click={() => (allDone = false)}>&times;</button>
      <h2>Done Playing?</h2>
      <div>There are {words.length} words on this grid!</div>
      {#if bigWords.length}
        <div>And {bigWords.length} of them are 6 letters or longer!</div>
      {/if}
      {#if hint}
        <div on:click={() => (hint = "")}>
          One word is {hint.length} letters long, starts with a "{hint[0]}," and
          is worth {scoreWord(hint)} points.
        </div>
        <div>
          The highest-scoring word on the board is worth
          <b>{highest}</b> points.
        </div>
      {:else}
        <button on:click={getHint}>Show me a hint</button>
      {/if}
      <div style="display:flex;gap:32px">
        <button on:click={doDoneReally}>End Game</button>
        <button
          on:click={() => {
            allDone = false;
          }}>Keep Playing</button
        >
      </div>
    </div>
  {:else}
    <button on:click={() => (allDone = true)} class="small"> ✓ </button>
  {/if}
</div>

<style>
  .close {
    position: absolute;
    top: 16px;
    right: 16px;
    width: 1em;
    height: 1em;
    display: grid;
    place-content: center;
    border-radius: 50%;
  }
  .pop-up > div {
    width: 100%;
  }
  .pop-up {
    --width: calc(min(400px, 90vw));
    font-size: large;
    position: fixed;
    left: 50%;
    top: 50%;
    box-sizing: border-box;
    margin-top: calc(var(--width) / -2);
    margin-left: calc(var(--width) / -2);
    padding: 42px;
    width: var(--width);
    min-height: var(--width);
    gap: 8px;
    background-color: green;
    overflow: auto;
    z-index: 999;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    align-items: center;
    text-align: left;
  }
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
  .small {
    font-size: small;
    background-color: inherit;
    border: 2px solid white;
    color: white;
    display: grid;
    place-content: center;
    margin: 4px;
    padding: 4px;
    height: 18px;
    width: 18px;
    border-radius: 50%;
  }
  ul {
    max-height: 50px;
    overflow-y: auto;
    display: flex;
    flex-direction: row;
    flex-wrap: wrap;
  }
  li {
    list-style: none;
    margin: 4px;
  }
</style>
