import rawWords from "../wordsEn.txt?raw";
import { computeLetterValues, scoreWordWith } from "../scoring";
import { makeDictionary, parseWords } from "./rules";

export const dictionary = makeDictionary(parseWords(rawWords));
const values = computeLetterValues(rawWords);
export const score = (word: string) => scoreWordWith(values, word);
