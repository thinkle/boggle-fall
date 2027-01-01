<script lang="ts">
  /* What a word has to score to count, and how the one you're making compares */
  import { cutLine, letters, missedCut, selected, toLetters } from "./stores";
  import { boardText } from "./bouquet";
  import { countMakers } from "./cut";
  import { counts, growBouquet } from "./words";

  $: made = $counts(toLetters($selected));
  $: makers = countMakers($growBouquet(boardText($letters)), $cutLine);
  $: missed = !$selected.length && $missedCut;
</script>

<div class="cut" class:made class:missed role="status">
  {#if made}
    Makes the cut!
  {:else if missed}
    {missed.word.toUpperCase()} is {missed.points}, the cut is {$cutLine}
  {:else}
    The cut is <b>{$cutLine}</b>. {makers} word{makers == 1 ? " makes" : "s make"} it
  {/if}
</div>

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
  .missed { color: #b3003f; }
</style>
