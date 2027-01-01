<script lang="ts">
  import Feedback from "./Feedback.svelte";
  import type { Letter } from "./stores";
  import "./assets/fonts.css";
  import EffectCanvas from "./EffectCanvas.svelte";
  import LetterBlock from "./lib/LetterBlock.svelte";
  import { send, receive } from "./transition";
  import {
    letters,
    score,
    selected,
    areTouching,
    words,
    replaceLetter,
    closeGaps,
    recordStep,
    shuffles,
    toLetters,
    bestCurrentScore,
    mode,
    size,
    startClock,
    minLength,
    missedCut,
    missCut,
    cut,
    lowerCut,
    TIMED,
  } from "./stores";
  import { flip } from "svelte/animate";
  import { fly } from "svelte/transition";
  import { derived } from "svelte/store";
  import { counts, isWord, scoreWord } from "./words";
  import Confirm from "./Confirm.svelte";
  import GiveUp from "./GiveUp.svelte";
  import { createTracer } from "./tracer";

  let grid: HTMLDivElement;

  $: if ($selected.length) {
    startClock();
    $missedCut = null;
  }

  let lastScoreGap = -1;
  let lastScore = 0;
  let lastWord = "";
  $: selectedWord = toLetters($selected);
  $: ready = $counts($selected);

  function doFinishWord() {
    let wordString = toLetters($selected);
    recordStep();
    let points = scoreWord(wordString);
    lastScore = points;
    $score += points;
    lastScoreGap = Math.max(0, $bestCurrentScore - points); // a rare word can beat the best
    lastWord = wordString;
    $words = [...$words, $selected];
    for (let i = 0; i < $selected.length; i++) {
      replaceLetter($selected[i]);
    }
    closeGaps();
    resetInput();
  }

  /* Let go of a word that doesn't count, saying why if it's only that it missed the cut */
  function refuse() {
    let word = toLetters($selected);
    let missed = word.length >= $minLength && isWord(word) && !$counts($selected);
    resetInput();
    if (missed) missCut(word, scoreWord(word));
  }

  function lower(e: MouseEvent) {
    lowerCut();
    // Or Enter, for a typed word, would press this again
    (e.currentTarget as HTMLElement).blur();
  }

  function resetInput() {
    keyboardPatterns = [];
    keyboardSelected = [];
    patternIndex = 0;
    $selected = [];
    tracer.stop();
  }

  // A shuffle breaks up whatever was picked
  $: if ($shuffles) resetInput();

  let letterElements: {
    [key: number]: HTMLDivElement;
  } = {};

  let selectedElements = derived([selected], ([$selected]) =>
    $selected.map((letter) => letterElements[letter.id])
  );
  let secondaryPatterns: HTMLDivElement[][] = [];
  $: secondaryPatterns = keyboardPatterns.map((pattern) =>
    pattern.map((letter) => letterElements[letter.id])
  );

  function letterAt(e: PointerEvent, reach: number) {
    // Where letters belong, ignoring any still falling into place
    let boxes = $letters.map((l) => letterElements[l.id]);
    let cell = boxes[1].offsetLeft - boxes[0].offsetLeft;
    let { left, top } = grid.getBoundingClientRect();
    let i = boxes.findIndex(
      (box) =>
        Math.hypot(
          e.clientX - left - box.offsetLeft - box.offsetWidth / 2,
          e.clientY - top - box.offsetTop - box.offsetHeight / 2
        ) <
        cell * Math.min(reach, 0.5)
    );
    return $letters[i]?.letter ? $letters[i] : null;
  }

  // Letting go of a drag takes the word if you're on the clock. Otherwise
  // there's no rush, so it waits for the +
  const tracer = createTracer<Letter>({
    letterAt,
    touching: (a, b) => !!areTouching(a, b),
    get: () => $selected,
    set: (path) => {
      keyboardPatterns = [];
      keyboardSelected = [];
      $selected = path;
    },
    release: () => {
      // Not `ready`, which may not have caught up with the last letter yet
      if (!$counts($selected)) refuse();
      else if ($mode == TIMED) doFinishWord();
    },
  });
  const { sweeping } = tracer;

  let keyboardPatterns: Letter[][] = [];
  let keyboardSelected: Letter[] = [];
  let patternIndex = 0;
  function addLetterToPattern(pattern: Letter[], letter: Letter) {
    let lastLetter = pattern.at(-1);
    if (!lastLetter) {
      throw new Error("addLetterToPattern with empty pattern???");
    }
    // Already in our word? Stop!
    if (pattern.indexOf(letter) > -1) {
      return;
    }
    // Not touching, not a thing
    if (!areTouching(lastLetter, letter)) {
      return;
    }
    // Wait -- we *are* a thing and we *are* touching!
    return [...pattern, letter];
  }

  function handleKeyboardInput(e: KeyboardEvent) {
    /* Typing can match any number of patterns... */
    if (e.key == "Backspace") {
      for (let p of keyboardPatterns) {
        p.pop();
      }
      if (keyboardPatterns.length && keyboardPatterns[0].length == 0) {
        // If we are empty, empty our pattern list.
        keyboardPatterns = [];
      }
    }
    if (e.key == "Escape") {
      keyboardPatterns = [];
    }
    if (e.key == "Return" || e.key == "Enter") {
      if (ready) doFinishWord();
      else refuse();
    }
    if (e.key == "Tab" || e.key == "ArrowRight") {
      if (keyboardPatterns.length > 1) {
        patternIndex++;
        e.preventDefault();
      }
    }
    if (e.key == "ArrowLeft") {
      patternIndex--;
    }
    if (e.key.match(/^[A-Za-z]$/)) {
      let letterString = e.key.toLowerCase();
      // Get all letter blocks that match...
      let matchingLetters = $letters.filter(
        (ltr) => ltr.letter == letterString
      );
      if (matchingLetters.length == 0) {
        return;
      }
      if (keyboardPatterns.length == 0) {
        // When we start, we find all matching letters
        // in our grid and each letter starts a potential
        // pattern
        for (let ltr of matchingLetters) {
          keyboardPatterns.push([ltr]);
        }
      } else {
        // Otherwise, we are trying to add our matchingLetters
        // to our patterns.
        let newPatterns = [];
        for (let pattern of keyboardPatterns) {
          for (let letter of matchingLetters) {
            let resultingPattern = addLetterToPattern(pattern, letter);
            if (resultingPattern) {
              newPatterns.push(resultingPattern);
            }
          }
        }
        keyboardPatterns = newPatterns;
      }
    }
    // Loop through all the letters we have selected
    // and push them
    keyboardSelected = [];
    for (let pattern of keyboardPatterns) {
      for (let l of pattern) {
        if (!keyboardSelected.includes(l)) {
          keyboardSelected.push(l);
        }
      }
    }
    // Make svelte see the change!
    keyboardSelected = keyboardSelected;
    $selected = keyboardPatterns[patternIndex % keyboardPatterns.length] || [];
  }
</script>

<svelte:window
  on:keydown={handleKeyboardInput}
/>

<div class="feedback-holder">
  {#if lastScoreGap >= 0}
    <Feedback word={lastWord} {lastScoreGap} score={lastScore} />
  {/if}
</div>
<main
  bind:this={grid}
  style:--size={$size}
  on:pointerdown={tracer.down}
  on:pointermove={tracer.move}
  on:pointerup={tracer.up}
  on:pointercancel={tracer.cancel}
  on:touchstart|nonpassive={tracer.touch}
>
  <EffectCanvas
    parent={grid}
    selectedElements={$selectedElements}
    {secondaryPatterns}
  />
  {#each $letters as letter (letter.id)}
    <div
      animate:flip
      tabindex={letter.letter ? 0 : -1}
      class="letter-container"
      bind:this={letterElements[letter.id]}
      in:fly|local={{ y: -100, duration: 1000 }}
      out:send={{ key: letter.id, duration: 1000 }}
      style:position="relative"
    >
      {#if letter.letter}
        <LetterBlock
          selected={$selected.includes(letter) ||
            keyboardSelected.includes(letter)}
          letter={letter.letter}
        />
      {/if}
    </div>
  {/each}
</main>
<div class="controls">
  <Confirm
    shown={$selected.length > 0 && !$sweeping}
    {ready}
    color="rgb(216, 0, 83)"
    on:take={doFinishWord}
    on:clear={refuse}
  />
  <!-- Off to the side, so tapping the + twice can't hit it -->
  <div class="give-up"><GiveUp /></div>
  {#if $cut?.line && !$selected.length}
    <button class="lower" on:click={lower}>Lower the cut</button>
  {/if}
</div>

<style>
  :root {
    font-family: "Bild Variable Web", sans-serif;
  }

  main {
    /* As big as fits, with room left below for the word list */
    --cell: min(
      88px,
      calc(15vw + 8px),
      calc((100vw - 16px) / var(--size)),
      calc((100dvh - 230px) / var(--size))
    );
    --block-width: min(64px, 12vw, calc(var(--cell) * 0.82));
    --block-height: var(--block-width);
    --block-radius: min(8px, calc(var(--cell) * 0.14));
    --block-font-size: min(24px, calc(var(--cell) * 0.46));
    margin: auto;
    user-select: none;
    -webkit-user-select: none;
    -webkit-touch-callout: none;
    touch-action: pinch-zoom; /* one finger traces, two zoom */
    cursor: pointer;
    -webkit-tap-highlight-color: transparent; /* or Android tints the whole board */
    display: grid;
    justify-content: center;
    align-items: center;
    grid-template-columns: repeat(var(--size), var(--cell));
    grid-template-rows: repeat(var(--size), var(--cell));
    position: relative;
  }

  .letter-container {
    position: relative;
    z-index: 2;
    justify-self: center;
    align-self: center;
  }
  .letter-container :global(.letter-score) {
    font-size: min(10px, calc(var(--cell) * 0.2));
    right: min(4px, 7%);
    bottom: min(4px, 7%);
  }
  .controls {
    position: relative;
  }
  .give-up {
    position: absolute;
    right: 0;
    inset-block: 0;
    display: grid;
    align-items: center; /* not a transform, which would trap the dialog in here */
  }
  .lower {
    position: absolute;
    left: 0;
    top: 50%;
    transform: translateY(-50%);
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
  .feedback-holder {
    height: 2em;
    display: flex;
    justify-content: center;
  }
</style>
