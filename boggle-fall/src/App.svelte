<script lang="ts">
  import GameOver from "./GameOver.svelte";
  import GameGrid from "./GameGrid.svelte";
  import "./assets/fonts.css";
  import TitleBar from "./TitleBar.svelte";
  import WordList from "./WordList.svelte";
  import WordScore from "./WordScore.svelte";
  import EffectCanvas from "./EffectCanvas.svelte";
  import LetterBlock from "./lib/LetterBlock.svelte";
  import { send, receive } from "./transition";
  import {
    selected,
    letters,
    steps,
    words,
    score,
    toLetters,
    gameHistory,
    mode,
    minLength,
    cutting,
    tried,
    lowered,
    size,
    gameOver,
    prng,
    round,
    SIZES,
    changeSize,
    clockEnds,
  } from "./stores";
  import Home from "./Home.svelte";
  import { linked } from "./pseudorandom";
  import CutLine from "./CutLine.svelte";
  import LiveBouquet from "./LiveBouquet.svelte";
  import { boardText } from "./bouquet";
  import { counts, growBouquet } from "./words";

  function saveGame() {
    $gameHistory = [
      ...$gameHistory,
      {
        words: $words.map(toLetters),
        score: $score,
        date: new Date(),
        mode: $mode,
        size: $size,
        minLength: $minLength,
        cut: $cutting,
        seed: prng.getSeed(),
        seedMode: prng.mode,
      },
    ];
    $selected = [];
  }

  $: if ($gameOver) saveGame();

  // A link to a particular board goes straight to it
  let home = !linked;
  const kindOfBoard = (_round: number) => (prng.mode == "daily" ? "Daily Game" : "Random Board");
  $: kind = kindOfBoard($round);
</script>

{#if home}
<Home on:solo={() => (home = false)} />
{:else}
<div class="wrap" class:over={$gameOver}>
  <TitleBar score={$score} />
  <div class="center" on:click|stopPropagation>
    <button class="home" aria-label="{kind}. Back to all games" on:click={() => (home = true)}>‹ {kind}</button>
    {#if !$gameOver}
      {#key $round}<GameGrid />{/key}
      {#if !$words.length && !$clockEnds}
        <div class="sizes" role="group" aria-label="Board size">
          {#each SIZES as n}
            <button aria-pressed={$size == n} on:click={() => changeSize(n)}>{n}×{n}</button>
          {/each}
        </div>
      {/if}
      <LiveBouquet
        board={boardText($letters)}
        grow={$growBouquet}
        cutting={$cutting}
        tried={$tried}
        lowered={$lowered}
        last={$steps.at(-1) ?? null}
        color="#ff4488"
      />
    {:else}
      <GameOver></GameOver>
    {/if}
    {#if $cutting && !$gameOver}<CutLine />{/if}
    <div class="score-box">
      <WordScore interactive={true} word={toLetters($selected)} counts={$counts($selected)} />
    </div>
  </div>
  <WordList></WordList>
</div>
{/if}

<style>
  :root {
    font-family: "Bild Variable Web", sans-serif;
  }
  .score-box {
    min-width: 80px;
    height: 1.5em;
    display: flex;
    justify-content: start;
  }
  .home {
    display: block;
    padding: 10px 12px;
    border: none;
    background: none;
    box-shadow: none;
    color: #666;
    font-size: 1rem;
  }
  .sizes {
    display: flex;
    justify-content: center;
    gap: 6px;
    margin: 4px 0;
  }
  .sizes button {
    min-height: 40px;
    padding: 0 8px;
    border: 1px solid;
    font-size: 1rem;
  }
  .sizes button[aria-pressed="true"] {
    background: var(--off-black);
    color: white;
  }
  .center {
    -webkit-tap-highlight-color: transparent;
  }

  main {
    margin: auto;
    user-select: none;
    display: grid;
    gap: 8px;
    grid-template-columns: auto auto auto auto auto;
    position: relative;
  }

  /* Mobile */

  .score-box {
    justify-content: center;
  }
  .wrap {
    width: 100vw;
    height: 100dvh;
    position: fixed;
    overflow: hidden;
    top: 0;
    left: 0;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    align-items: center;
  }
  /* The board has to stay put, but the results can be longer than the screen */
  .wrap.over {
    overflow-y: auto;
    justify-content: flex-start;
  }
  .wrap.over > :global(*) {
    flex-shrink: 0;
  }
</style>
