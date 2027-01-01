<script lang="ts">
  /* Check before ending a game. What it'll cost goes in the slot. */
  import { createEventDispatcher } from "svelte";
  export let title: string;
  export let stay: string;
  export let go: string;
  const dispatch = createEventDispatcher<{ stay: void; go: void }>();
</script>

<div class="shade">
  <div class="dialog" role="dialog" aria-label={title}>
    <h2>{title}</h2>
    <p><slot /></p>
    <div class="choices">
      <button on:click={() => dispatch("stay")}>{stay}</button>
      <button class="end" on:click={() => dispatch("go")}>{go}</button>
    </div>
  </div>
</div>

<style>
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
