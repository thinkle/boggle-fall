<script lang="ts">
  import GameHistory from "./GameHistory.svelte";
  import WordTree from "./WordTree.svelte";

  import {
    words,
    score,
    toLetters,
    bestGame,
    letterLimit,
    cutting,
    mode,
    letters,
    newGame,
    steps,
  } from "./stores";
  import Review from "./Review.svelte";
  import { growBouquet, scoreWord } from "./words";


  let reviewing = false;
  $: limited = letterLimit($mode) < Infinity;
  $: leftOver = $letters.filter((l) => l.letter).length;

  let scores: { [key: string]: number } = {};
  let bestScore: number;
  $: {
    let bestWord = "";
    bestScore = -1;
    for (let w of $words) {
      let word = toLetters(w);
      scores[word] = scoreWord(word);
      if (scores[word] > bestScore) {
        bestWord = word;
        bestScore = scores[word];
      }
    }
  }
</script>

<div>
  <h1>You scored {$score}</h1>
  <p>
    {$words.length} word{$words.length == 1 ? "" : "s"}{#if limited}, {leftOver ||
        "no"} letter{leftOver == 1 ? "" : "s"} left on the board{/if}
  </p>
  {#if $bestGame}<h2>Your high score is {$bestGame.score}</h2>{/if}
  <button on:click={newGame}>New Game</button>
  {#if $steps.length}
    <button on:click={() => (reviewing = true)}>Review my choices</button>
  {/if}
  <GameHistory />
  {#if $words.length > 2}
    <WordTree min={1} max={$words.length} {scores} {bestScore}></WordTree>
  {/if}
</div>
{#if reviewing}
  <Review
    steps={$steps.map((step) => ({
      ...step,
      color: "#ff4488",
      stop: step.path.length ? undefined : limited ? "You gave up" : "You stopped",
    }))}
    grow={$growBouquet}
    cutting={$cutting}
    on:close={() => (reviewing = false)}
  />
{/if}

<style>
  div {
    text-align: center;
  }
  .tree {
    display: grid;
    grid-template-areas:
      "parent parent"
      "child1 child2";
  }
  .tree *:nth-child(1) {
    grid-area: parent;
  }
  .tree *:nth-child(2) {
    grid-area: child1;
  }
  .tree *:nth-child(3) {
    grid-area: child2;
  }
</style>
