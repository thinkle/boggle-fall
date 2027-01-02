/* What letters and words are worth, in both modes. letterScores.json comes from
   scoreLetters.ts. This is apart from words.ts because head-to-head can't load solo's
   stores (see versus/imports.test.ts). */
import letterScores from "./letterScores.json";
import { scoreWordWith, type LetterValues } from "./scoring";

export const letterValues: LetterValues = letterScores;
export const scoreWord = (word: string) => scoreWordWith(letterValues, word);
