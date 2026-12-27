<script lang="ts">
  export let n : number;
  export let scores : {[key:string]:number};
  export let bestScore : number;
  let word : string;
  $: word = toLetters($words[n-1]);
  import { words, toLetters } from "./stores";
  let jauntyAngle = `${Math.random() * 10 - 5}deg`

</script>
<div class="word-wrap">
  <div style:--angle={jauntyAngle}  
    class="word"
    class:good={scores[word]>15}
    class:great={scores[word]>30}
    class:best={scores[word]==bestScore}
  >
    {word.toLocaleUpperCase()}
    {#if scores[word]==bestScore || scores[word]>15}
    <div class="score-badge">
      {scores[word]}
    </div>
    {/if}
  </div>
</div>
<style>

.word-wrap {
  display: grid;
  place-content: center;
  padding: 10px 12px 2px; /* room for the badge */
}  
 .word {  
  --size : 22px;
  --pad: 8px;
  font-size: var(--size);
  white-space: nowrap;
  padding: var(--pad);
  border: 1px solid var(--score-color);
  border-radius: var(--pad);
  align-self: center;
  justify-self: center;
  transform: rotate(var(--angle));
  position: relative;  
 }
 .good {
  --score-color: green;
  --score-text: white;
 }
 .great {
  --score-color: orange;
  --score-text: black;
 }

  .best {
    --score-color: orange;
    --score-text: black;
    background-color: var(--gold,#ffcf8a);
  }
  /* Upright and never smaller than this, so it's readable on a phone */
  .score-badge {
    position: absolute;
    transform: rotate(calc(-1 * var(--angle)));
    top: -14px;
    right: -16px;
    box-sizing: border-box;
    min-width: 24px;
    height: 22px;
    padding: 0 5px;
    border-radius: 11px;
    font-size: 15px;
    font-weight: bold;
    line-height: 1;
    display: grid;
    place-content: center;
    background-color: var(--score-color);
    color: var(--score-text);
  }

  @media screen and (width < 1000px) {
    div {
      --size: 18px;
      --pad: 4px;
    }
  }
  @media screen and (width < 600px) {
    div {
      --size: 16px;
      --pad: 3px;
    }
  }
</style>

