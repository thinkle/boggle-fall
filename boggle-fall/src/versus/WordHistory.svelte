<script lang="ts">
  import { fly } from "svelte/transition";
  import WordScore from "../WordScore.svelte";
  import type { Move, Player } from "./rules";

  export let moves: Move[];
  // Pass players to say whose word each one was
  export let players: Player[] | null = null;
</script>

<ul>
  {#each moves as move (move)}
    <li style:--player="var(--p{move.player})" in:fly={{ y: -20, duration: 300 }}>
      <span
        class="rated"
        style:--share="{(100 * move.points) / move.best}%"
        title="{Math.round((100 * move.points) / move.best)}% of the best word's score"
        >{move.word}</span
      >
      {#if players}<small>{players[move.player]?.name}</small>{/if}
      <span class="score"><WordScore word={move.word} /></span>
    </li>
  {/each}
</ul>

<style>
  ul { list-style: none; margin: 0; padding: 0; width: 100%; max-width: 340px; }
  li { display: flex; align-items: center; gap: 10px; padding: 5px 0; }
  /* Fills up the closer the word came to the best one available */
  .rated {
    font-weight: 500;
    padding-bottom: 3px;
    background: linear-gradient(var(--player), var(--player)) 0 100% / var(--share) 3px no-repeat,
      linear-gradient(#ddd, #ddd) 0 100% / 100% 3px no-repeat;
  }
  small { color: var(--player); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  /* The bonus sits just outside the score's circle, so leave it room */
  .score { margin-left: auto; padding-right: 48px; }
  .score :global(.word-score) { width: 28px; height: 28px; }
  .score :global(.multiplier) { left: 100%; top: 0; margin-left: 4px; font-size: 1rem; }
</style>
