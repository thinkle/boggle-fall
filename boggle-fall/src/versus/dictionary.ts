import rawWords from "../wordsEn.txt?raw";
import { computeLetterValues, scoreWordWith } from "../scoring";
import { soloOnly } from "../soloWords";
import { gardener, type Grow } from "../bouquet";
import { familiar } from "../familiar";
import { WORD_LENGTHS, makeDictionary, parseWords } from "./rules";

/* Head-to-head is always in clean mode: students play it, and everyone sees every word */
export const dictionary = makeDictionary(parseWords(rawWords).filter((w) => !soloOnly.has(w)));
const values = computeLetterValues(rawWords);
export const score = (word: string) => scoreWordWith(values, word);

export function whyNot(word: string) {
  return soloOnly.has(word)
    ? "Clean mode!"
    : `${word.toUpperCase()} isn't a word`;
}

/* A bouquet grower for each length of game */
const growers = new Map<number, Grow>(
  WORD_LENGTHS.map((n) => [n, gardener(() => familiar, n, score)])
);
export const growFor = (minLength: number) =>
  growers.get(minLength) ?? (growers.values().next().value as Grow);
