<script lang="ts">
  /* What a word has to score to count, and how the one you're making compares */
  import { cut, letters, missedCut, selected } from "./stores";
  import { boardText } from "./bouquet";
  import { rankOf } from "./cut";
  import { counts, growBouquet } from "./words";

  $: made = $counts($selected);
  $: makers = $cut?.words.size ?? 0;
  $: missed = !$selected.length && $missedCut;
  $: rank = missed && rankOf($growBouquet(boardText($letters)), missed.points);
</script>

{#if $cut}
  <div class="cut" class:made class:missed role="status">
    {#if made}
      Makes the cut!
    {:else if missed}
      {missed.word.toUpperCase()} is #{rank}: {missed.points}, and the cut is {$cut.line}
    {:else if !$cut.line}
      No cut. Any word counts
    {:else}
      The cut is <b>{$cut.line}</b>. {makers} word{makers == 1 ? " makes" : "s make"} it
    {/if}
  </div>
{/if}

<style>
  .cut {
    width: max-content;
    margin: auto;
    padding: 0 8px;
    border-radius: 8px;
    background: #fffd; /* the bouquet reaches up here on small screens */
    color: #666;
    text-align: center;
    white-space: nowrap;
  }
  .cut b { color: var(--off-black); font-size: 1.2em; }
  .made { color: #007730; font-weight: bold; }
  .missed { color: #a04468; }
</style>
