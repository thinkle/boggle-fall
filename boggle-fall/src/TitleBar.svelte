<script lang="ts">
  import { fade, fly } from "svelte/transition";
  import Score from "./Score.svelte";

  import {
    mode,
    modesFor,
    size,
    SIZES,
    TIMED,
    letterLimit,
    LENGTHS,
    cutting,
    minLength,
    changeLength,
    changeMode,
    changeSize,
    supply,
  } from "./stores";
  import GameHistory from "./GameHistory.svelte";
  import Countdown from "./Countdown.svelte";
  import Hints from "./Hints.svelte";
  import { shorten } from "./util";
  export let score: number;
  $: limited = letterLimit($mode) < Infinity;
  let info = false;

  const CUT = "cut";
  const pickWords = (e: Event) => {
    let { value } = e.currentTarget as HTMLSelectElement;
    if (value == CUT) changeLength(LENGTHS[0], true);
    else changeLength(Number(value));
  };

  // Head to head is its own page, but this is where people look for it
  const VERSUS = "versus";
  function pickMode(e: Event) {
    let select = e.currentTarget as HTMLSelectElement;
    if (select.value == VERSUS) {
      select.value = $mode;
      window.location.href = "/versus";
    } else {
      changeMode(select.value);
    }
  }

  let innerWidth = 0;

  function maybeShorten(word: string, innerWidth: number) {
    if (innerWidth < 600) {
      return shorten(word, 8);
    } else {
      return word;
    }
  }
</script>

<div
  class="bar"
  bind:clientWidth={innerWidth}
  on:mouseup|stopPropagation
  on:click|stopPropagation
  on:keydown|stopPropagation
>
  <button on:click={() => (info = !info)}>?</button>
  <select
    value={$size}
    on:change={(e) => changeSize(Number(e.currentTarget.value))}
    aria-label="Board size"
  >
    {#each SIZES as n}
      <option value={n}>{n}×{n}</option>
    {/each}
  </select>
  <select
    value={$cutting ? CUT : $minLength}
    on:change={pickWords}
    aria-label="Which words count"
  >
    {#each LENGTHS as n}
      <option value={n}>{n}+</option>
    {/each}
    <option value={CUT}>Cut</option>
  </select>
  <select value={$mode} on:change={pickMode} aria-label="Game mode">
    {#each modesFor($size) as m (m)}
      <option value={m}>{maybeShorten(m, innerWidth)}</option>
    {/each}
    <option value={VERSUS}>Head to Head</option>
  </select>
  <div class="horiz">
    <Hints />
    {#if limited}
      <span class="supply" title="Letters still to fall"><b>{$supply}</b><i> left</i></span>
    {:else if $mode == TIMED}
      <Countdown />
    {/if}
    <Score {score}></Score>
  </div>
</div>
{#if info}
  <div class="info" in:fly={{ x: -300 }} out:fade>
    <h2>
      How many points
      <br />can you rack up
      {#if limited}
        <br />with just {letterLimit($mode)} letters?
      {:else if $mode == TIMED}
        <br />in two minutes?
      {:else}
        <br />before you stop?
      {/if}
    </h2>
    <p>Swipe to make words by connecting adjacent letters. They need at least {$minLength} letters.</p>
    <p>Longer words and rarer letters get you more points.</p>
    <p>
      After you use letters, they fall into your word list and new letters fall
      into their place.
    </p>
    {#if limited}
      <p>
        When the letters run out, nothing new falls, and islands slide together.
        If there are no flowers left, the board shuffles itself. The game ends
        when shuffling can't make at least two, or when you give up.
      </p>
    {:else if $mode == TIMED}
      <p>
        The clock starts when you pick your first letter, and the letters never
        run out. Letting go of a swipe takes the word right away.
      </p>
    {/if}
    {#if $cutting}
      <h2>The Cut</h2>
      <p>
        Only the best words count. Each board has a cut: what its fifteenth-best word
        is worth, or the average if that's more. Gold flowers
        make it, and gray ones don't. Try one that misses and its flower turns dusky pink. The
        cut moves every time you take a word.
      </p>
      <p>
        Stuck? Lower the cut to let in at least five more words, as often as you like.
        It goes back up once you take one.
      </p>
    {/if}
    <h2>The bouquet</h2>
    <p>
      Every flower is a word on the board that most people know. The bigger the
      flower, the higher scoring the word. The longer the stem, the longer the
      word. Rarer words don't get a flower until you find them, but they count.
    </p>
    <p>
      When you take a word, its flower lights up. Once the game is over, you can
      go back through it and see what else was there.
    </p>
    <button on:click={() => (info = false)}>Got it!</button>
    <GameHistory />
  </div>
{/if}

<style>
  .bar {
    height: 32px;
    display: flex;
    justify-content: space-around;
    align-items: center;
    background-color: var(--theme-color, #0c8405);
    color: var(--theme-bg, white);
    width: 100%;
  }
  h1 {
    margin-block-start: 0;
    margin-block-end: 0;
    margin-inline-start: auto;
    margin-inline-end: auto;
    font-size: 28px;
    font-weight: 300;
    font-variation-settings: "XHGT" 60;
  }

  button {
    background: transparent;
    border: none;
    box-shadow: none;
    color: inherit;
    display: grid;
    place-content: center;
    height: 28px;
    width: 28px;
  }

  .info {
    text-align: left;
    margin-left: auto;
    margin-right: auto;
    background-color: white;
    top: 32px;
    left: 0;
    width: 100%;
    box-sizing: border-box;
    max-height: calc(100dvh - 32px);
    overflow-y: auto;
    position: absolute;
    z-index: 99;
    padding: 2em;
  }
  .info p {
    max-width: 15em;
    margin: auto;
    line-height: 1.4;
    margin-bottom: 1em;
  }
  h2 {
    text-align: center;
    line-height: 1.1;
  }

  .info button {
    background-color: var(--theme-color, #0c8405);
    color: white;
    padding: 8px;
    width: auto;
    margin: auto;
  }
  button:hover {
    border: 2px solid white;
  }

  .supply {
    white-space: nowrap;
  }
  .supply i {
    font-style: normal;
  }
  @media (max-width: 350px) {
    .supply i {
      display: none;
    }
  }

  .horiz {
    display: flex;
    align-items: center;
    gap: 4px;
  }

  select {
    border: none;
    background-color: inherit;
    color: inherit;
    line-height: 1.2;
    text-align: center;
    font-size: 1.2rem;
    font-weight: bold;
  }
  @media (max-width: 440px) {
    /* Room for two menus and a big score */
    select {
      appearance: none;
      -webkit-appearance: none;
      padding: 4px 2px;
      font-size: 1rem;
      text-decoration: underline;
      text-decoration-style: dotted;
      text-underline-offset: 4px;
    }
    .horiz {
      gap: 2px;
    }
  }
</style>
