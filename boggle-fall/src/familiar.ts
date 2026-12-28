import rawFamiliar from "./familiar.txt?raw";
import { soloOnly } from "./soloWords";
import { makeDictionary, parseWords } from "./versus/rules";

/* The words most people know. These get flowers, and a board without any is
   finished. Any word in wordsEn.txt still counts if you find it. */
export const familiar = makeDictionary(parseWords(rawFamiliar));

export const isRareFind = (word: string) => !familiar.words.has(word) && !soloOnly.has(word);
