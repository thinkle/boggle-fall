<script lang="ts">
  /* Take or clear the letters picked so far. There from the first letter, so
     you can see where you're headed. */
  import { createEventDispatcher } from "svelte";
  export let shown: boolean;
  export let ready: boolean;
  export let color: string;
  const dispatch = createEventDispatcher<{ take: void; clear: void }>();
</script>

<div class="confirm" class:shown style:--color={color}>
  <button class="clear" on:click={() => dispatch("clear")} aria-label="Clear">×</button>
  <button
    class="take"
    class:ready
    disabled={!ready}
    on:click={() => dispatch("take")}
    aria-label="Take it">+</button
  >
</div>

<style>
  .confirm {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 16px;
    visibility: hidden;
  }
  .confirm.shown { visibility: visible; }
  button {
    display: grid;
    place-content: center;
    padding: 0;
    border-radius: 50%;
    line-height: 1;
    background: none;
    touch-action: manipulation;
  }
  .take { width: 56px; height: 56px; border: 2px solid #bbb; color: #999; font-size: 2.25rem; }
  .take.ready {
    border-color: var(--color);
    background: var(--color);
    color: white;
    box-shadow: 0 3px 8px #0004;
  }
  /* The + stays centered, with this off to its side */
  .clear { width: 40px; height: 40px; border: 1px solid; font-size: 1.5rem; margin-left: -56px; }
</style>
