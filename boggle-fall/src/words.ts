import wordList from "./wordsEn.txt?raw";
import { MIN_CHOICES } from "./endgame";
import { soloOnly } from "./soloWords";
import { hasWords, makeDictionary, type Dictionary } from "./versus/rules";
import type { Letter } from "./stores";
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

let deadEnds = new Set();

export function findMatchingWords(stem: string, wordlist = null) {
  let ww = wordlist || words;
  if (deadEnds.has(stem)) {
    return null;
  } else {
    let matches = ww.filter((w) => w.substring(0, stem.length) == stem);
    if (matches.length == 0) {
      deadEnds.add(stem);
      return null;
    } else {
      return matches;
    }
  }
}

/* Only needed at the end of a game, so it isn't built until then */
let dictionary: Dictionary;

/* Whether a shuffled board is worth playing. Like hints, it ignores rude words. */
export function hasChoice(letters: Letter[]) {
  dictionary ??= makeDictionary(words.filter((w) => w && !soloOnly.has(w)));
  let board = letters.map((l) => (l.letter ? l : null));
  return hasWords(board, dictionary, 2, MIN_CHOICES);
}
