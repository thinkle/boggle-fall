<script lang="ts">
  import { fade } from "svelte/transition";
  import { getDateFromSeed } from "./pseudorandom";
  import {
    LENGTHS,
    cutting,
    SIZES,
    gameHistory,
    lengthOfGame,
    minLength,
    mode,
    modesFor,
    size,
    sizeOfGame,
  } from "./stores";
  import type { GameHistory } from "./stores";

  const SHOWN = 10; // of each kind

  const CUT = "The Cut";
  const title = (size: number, words: number | typeof CUT, mode: string) =>
    `${size}×${size}, ${words == CUT ? CUT : `${words}+`}, ${mode}`;
  const ALL = SIZES.flatMap((n) =>
    [...LENGTHS, CUT as typeof CUT].flatMap((words) => modesFor(n).map((m) => title(n, words, m)))
  );

  let gamesByMode: { [key: string]: GameHistory[] } = {};
  $: {
    gamesByMode = {};
    for (let g of $gameHistory) {
      if (g.score) (gamesByMode[title(sizeOfGame(g), g.cut ? CUT : lengthOfGame(g), g.mode)] ||= []).push(g);
    }
    for (let games of Object.values(gamesByMode)) {
      games.sort((a, b) => b.score - a.score);
    }
  }
  // The mode you're playing, then the rest. Modes we used to have come last,
  // so nobody loses their old scores.
  $: modes = [...new Set([title($size, $cutting ? CUT : $minLength, $mode), ...ALL, ...Object.keys(gamesByMode)])].filter(
    (m) => gamesByMode[m]
  );

  function describeDate(game: GameHistory) {
    let daily = game.seedMode == "daily" && game.seed;
    let date = daily ? getDateFromSeed(game.seed as number) : new Date(game.date);
    let text = date.toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
    return daily ? `${text}, daily board` : text;
  }

  let open = false;
</script>

<svelte:window on:keydown={(e) => e.key == "Escape" && (open = false)} />

<button class="link" on:click={() => (open = true)}>High scores</button>
{#if open}
  <div class="panel" role="dialog" aria-label="High scores" transition:fade={{ duration: 150 }}>
    <h2>High scores</h2>
    <div class="modes">
      {#each modes as m}
        <section>
          <h3>{m}</h3>
          <ol>
            {#each gamesByMode[m].slice(0, SHOWN) as game}
              <li><b>{game.score}</b> <span>{describeDate(game)}</span></li>
            {/each}
          </ol>
        </section>
      {:else}
        <p>Finish a game and your score will show up here.</p>
      {/each}
    </div>
    <button class="close" on:click={() => (open = false)}>Close</button>
  </div>
{/if}

<style>
  .link {
    display: block;
    margin: 8px auto;
    padding: 8px;
    border: none;
    background: none;
    box-shadow: none;
    text-decoration: underline;
  }
  .panel {
    position: fixed;
    inset: 32px 0 0;
    z-index: 100;
    box-sizing: border-box;
    padding: 24px;
    overflow-y: auto;
    background: white;
    color: var(--off-black);
    text-align: center;
  }
  h2 { margin: 0 0 16px; }
  h3 { margin: 0 0 4px; }
  .modes {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 24px 48px;
  }
  section { width: 230px; }
  ol { list-style: none; margin: 0; padding: 0; }
  li {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    padding: 4px 0;
    border-bottom: 1px solid #ddd;
  }
  li b { font-size: 1.25rem; }
  li span { color: #666; font-size: 0.9rem; }
  .close {
    margin-top: 24px;
    padding: 8px 24px;
    border: none;
    background: var(--theme-color);
    color: white;
  }
</style>
