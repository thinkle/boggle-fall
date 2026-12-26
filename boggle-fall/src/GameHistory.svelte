<script lang="ts">
  import { getDateFromSeed } from "./pseudorandom";
  import {
    gameHistory,
    SEVEN,
    FIFTEEN,
    THIRTY1,
    TWO,
    INFINITE,
  } from "./stores";
  import type { GameHistory } from "./stores";

  let gamesByMode: { [key: string]: GameHistory[] } = {};
  $: {
    gamesByMode = {};
    for (let g of $gameHistory) {
      if (!gamesByMode[g.mode]) {
        gamesByMode[g.mode] = [];
      }
      gamesByMode[g.mode].push(g);
    }
    for (let mode in gamesByMode) {
      let gameList = gamesByMode[mode];
      gameList.sort((a, b) => b.score - a.score);
    }
  }
  let showMode = false;
</script>

<div class="high-scores">
  <button on:click={() => (showMode = !showMode)}>HS</button>
  {#if showMode}
    {#each [SEVEN, FIFTEEN, THIRTY1, TWO, INFINITE].filter((m) => gamesByMode[m]) as mode}
      <div class="col">
        <h2>{mode}</h2>
        <ol>
          {#each gamesByMode[mode] as game}
            <li class="game">
              {game.score}
              {#if game.seedMode == "daily" && game.seed}
                {getDateFromSeed(game.seed).toLocaleDateString()}
              {:else if game.seedMode == "random"}
                (seed was {game.seed})
              {/if}
            </li>
          {/each}
        </ol>
      </div>
    {:else}
      <p>No finished games yet.</p>
    {/each}
  {/if}
</div>

<style>
  .high-scores {
    position: fixed;
    top: 5dvh;
    left: 5vw;
    max-height: 90dvh;
    max-width: 90vw;
    overflow: auto;
    display: flex;
    gap: 16px;
    align-items: start;
    z-index: 10;
    background: Canvas;
  }
  .col {
    display: block;
  }
</style>
