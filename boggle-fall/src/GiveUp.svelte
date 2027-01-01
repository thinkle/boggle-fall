<script lang="ts">
  /* End the game with words still on the board. Asks first, and says how much is left. */
  import { cut, giveUp, letterLimit, letters, mode } from "./stores";
  import Ask from "./Ask.svelte";
  import { boardText } from "./bouquet";
  import { growBouquet } from "./words";

  let asking = false;
  $: bouquet = $growBouquet(boardText($letters));
  $: words = bouquet.words;
  $: makers = $cut?.words.size;
  $: long = words.filter((w) => w.length > 5).length;
  // Where the letters never run out, stopping isn't giving up
  $: action = letterLimit($mode) < Infinity ? "Give up" : "End game";

  function ask(e: MouseEvent) {
    asking = true;
    // Or Enter, for a typed word, would press this again
    (e.currentTarget as HTMLElement).blur();
  }
</script>

<!-- With no words left, the game ends or shuffles by itself -->
{#if words.length}
  <button class="open" on:click={ask}>{action}</button>
  {#if asking}
    <Ask
      title="{action}?"
      stay="Keep looking"
      go={action}
      on:stay={() => (asking = false)}
      on:go={giveUp}
    >
      There {words.length == 1 ? "is" : "are"} still {words.length}
      {words.length == 1 ? "word" : "words"} on the board{#if long}, {long} of
        them with 6 letters or more{/if}{#if $cut?.line}, and {makers} that
        {makers == 1 ? "makes" : "make"} the cut{/if}. You can see what you missed in the review.
    </Ask>
  {/if}
{/if}

<style>
  .open {
    padding: 10px 12px;
    border: none;
    background: none;
    box-shadow: none;
    color: #666;
    font-size: 1rem;
    text-decoration: underline;
    text-underline-offset: 3px;
    white-space: nowrap;
  }
</style>
