import wordList from "./wordsEn.txt?raw";
import { gardener, type Grow } from "./bouquet";
import { makesCut } from "./cut";
import { MIN_CHOICES } from "./endgame";
import { familiar } from "./familiar";
import { hasWords } from "./versus/rules";
import { derived, get } from "svelte/store";
import { LENGTHS, cut, letters, minLength, toLetters, type Letter } from "./stores";
import { computeLetterValues, getMultiplier, scoreWordWith } from "./scoring";
let words = wordList.split("\n").map((line) => line.replace(/\s/g, ""));

export function isWord(word: string) {
  if (words.find((w) => w == word)) {
    return true;
  } else {
    return false;
  }
}

export let letterValues = computeLetterValues(wordList);

//letters.sort((a,b)=>frequencies[a]-frequencies[b]);
/* 
for (let idx=0; idx<letters.length; idx++) {
  let score = 1;
  // Rank our 26 letters and distribute them as follows...
  if (idx < 2) { // 2 10-pointers
    score = 10;  
  } else if (idx < 3) {
    score = 9;
  } 
  else if (idx < 5) {
    score = 8;
  } else if (idx < 9) {
    score = 6
  } else if (idx < 11) {
    score = 5
  } else if (idx < 14) {
    score = 4
  } else if (idx < 18) {
    score = 3
  } else if (idx < 20) {
    score = 2
  } else {
    score = 1
  }
  console.log(letters[idx],'=>',score, '(',100*frequencies[letters[idx]]/letterCount,')')
  letterValues[letters[idx]] = score;
} */

export function scoreWord(word: string) {
  return scoreWordWith(letterValues, word);
}

export { getMultiplier };

let word = "h";
for (let i = 1; i < 25; i++) {
  word += "i";
  console.log("Word of length", i, "multiplier=", getMultiplier(word));
}

/* Whether a word counts in the game being played */
export const counts = derived(
  [minLength, cut, letters],
  ([$minLength, $cut, $letters]) =>
    (picked: Letter[]) => {
      let word = toLetters(picked);
      if (word.length < $minLength || !isWord(word)) return false;
      let path = picked.map((l) => $letters.indexOf(l));
      return !$cut || makesCut($cut, word, path, scoreWord(word));
    }
);

const gardeners = new Map(LENGTHS.map((n) => [n, gardener(() => familiar, n, scoreWord)]));
/* Grows a bouquet of the words long enough to count */
export const growBouquet = derived(minLength, ($minLength) => gardeners.get($minLength) as Grow);

/* Whether a shuffled board is worth playing */
export function hasChoice(letters: Letter[], choices = MIN_CHOICES) {
  let board = letters.map((l) => (l.letter ? l : null));
  return hasWords(board, familiar, get(minLength), choices);
}
