<script lang="ts">
  /* End the game with words still on the board. Asks first, and says how much is left. */
  import { cutLine, giveUp, letterLimit, letters, mode } from "./stores";
  import { boardText } from "./bouquet";
  import { countMakers } from "./cut";
  import { growBouquet } from "./words";

  let asking = false;
  $: bouquet = $growBouquet(boardText($letters));
  $: words = bouquet.words;
  $: makers = countMakers(bouquet, $cutLine);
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
    <div class="shade">
      <div class="dialog" role="dialog" aria-label="{action}?">
        <h2>{action}?</h2>
        <p>
          There {words.length == 1 ? "is" : "are"} still {words.length}
          {words.length == 1 ? "word" : "words"} on the board{#if long}, {long} of
            them with 6 letters or more{/if}{#if $cutLine}, and {makers} that
            {makers == 1 ? "makes" : "make"} the cut{/if}. You can see what you missed in the review.
        </p>
        <div class="choices">
          <button on:click={() => (asking = false)}>Keep looking</button>
          <button class="end" on:click={giveUp}>{action}</button>
        </div>
      </div>
    </div>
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
  .shade {
    position: fixed;
    inset: 0;
    z-index: 999;
    display: grid;
    place-items: center;
    background: #0006;
  }
  .dialog {
    box-sizing: border-box;
    width: min(360px, calc(100vw - 32px));
    padding: 24px;
    border-radius: 12px;
    background: white;
    color: var(--off-black);
    text-align: center;
  }
  h2 { margin: 0; }
  p { line-height: 1.4; }
  .choices { display: flex; justify-content: center; gap: 12px; }
  .choices button { padding: 12px 16px; border: 1px solid; }
  .choices .end { background: var(--off-black); color: white; }
</style>
