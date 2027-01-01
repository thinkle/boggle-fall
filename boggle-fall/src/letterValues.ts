/* What letters and words are worth. Apart from words.ts because head-to-head's screens
   need it too, and they can't load solo's stores (see versus/imports.test.ts). */
import wordList from "./wordsEn.txt?raw";
import { computeLetterValues, scoreWordWith } from "./scoring";

export const letterValues = computeLetterValues(wordList);
export const scoreWord = (word: string) => scoreWordWith(letterValues, word);
