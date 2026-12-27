<script lang="ts">
  import { onDestroy } from "svelte";
  import { clockEnds, gameOver, tick, TIME_LIMIT_MS } from "./stores";

  let left = TIME_LIMIT_MS;
  function update() {
    if (!$gameOver) left = tick();
  }
  $: $clockEnds, update(); // a new game puts it back to 2:00
  const interval = setInterval(update, 100);
  onDestroy(() => clearInterval(interval));

  $: seconds = Math.ceil(left / 1000);
</script>

<b role="timer" title="Time left" class:hurry={seconds <= 10}>
  {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}
</b>

<style>
  b { font-variant-numeric: tabular-nums; }
  .hurry { color: #ffb3b3; }
</style>
