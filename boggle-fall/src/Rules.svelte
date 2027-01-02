<script lang="ts">
  /* What letters and lengths are worth, in both modes */
  import LetterBlock from "./lib/LetterBlock.svelte";
  import { letterValues } from "./letterValues";
  import { bonusText } from "./scoring";

  const letters = Object.keys(letterValues).sort(
    (a, b) => letterValues[a] - letterValues[b] || a.localeCompare(b)
  );
  const lengths = [3, 4, 5, 6, 7, 8, 9, 10];
</script>

<details>
  <summary>Rules</summary>
  <h3>Letter points</h3>
  <div class="letters">
    {#each letters as letter}<LetterBlock {letter} selected={false} />{/each}
  </div>
  <h3>Length bonus</h3>
  <table>
    {#each lengths as n}
      <tr><th scope="row">{n} letters</th><td>{bonusText("x".repeat(n)) || "none"}</td></tr>
    {/each}
  </table>
  <div class="more"><slot /></div>
</details>

<style>
  details {
    width: min(100%, 340px);
    margin: 0 auto;
    text-align: center;
  }
  .more {
    display: grid;
    gap: 12px;
  }
  summary {
    padding: 12px;
    cursor: pointer;
    text-decoration: underline;
  }
  h3 {
    margin: 8px 0;
    font-size: 1rem;
  }
  .letters {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 5px;
    --block-width: 36px;
    --block-height: 36px;
    --block-font-size: 20px;
  }
  table {
    margin: 0 auto 12px;
    border-spacing: 16px 4px;
  }
  th {
    font-weight: normal;
    text-align: right;
  }
  td {
    font-weight: bold;
    text-align: left;
  }
</style>
