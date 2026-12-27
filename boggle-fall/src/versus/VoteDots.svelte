<script lang="ts">
  /* A dot in each voter's color */
  import type { Player, Setting } from "./rules";
  export let players: Player[];
  export let setting: Setting;
  export let choice: number;
  $: voters = players
    .map((player, seat) => ({ player, seat }))
    .filter((v) => v.player.connected && v.player.votes[setting]?.choice == choice);
</script>

<span class="dots" role="img" aria-label="{voters.length} vote{voters.length == 1 ? '' : 's'}">
  {#each voters as { seat } (seat)}<i style:background="var(--p{seat})" />{/each}
</span>

<style>
  .dots { display: flex; flex-wrap: wrap; justify-content: center; gap: 3px; min-height: 12px; margin-top: 6px; }
  i { width: 10px; height: 10px; border: 1px solid white; border-radius: 50%; }
</style>
