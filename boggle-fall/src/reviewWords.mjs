// Applies word_review.txt to wordsEn.txt, and works out which words are familiar.
// Run `npm run review-words` after editing the review or the cutoff.
import { readFileSync, writeFileSync } from "fs";

// How common a word has to be to get a flower. 3 is strict, 1.5 lets in a lot of rare
// ones. See word_frequencies.txt for where each word falls.
const CUTOFF = 2;

const file = (name) => new URL(name, import.meta.url);
const lines = (name) => readFileSync(file(name), "utf8").split("\n").filter(Boolean);
const save = (name, words) => writeFileSync(file(name), [...words].sort().join("\n") + "\n");
const OUT = ["slur", "abbreviation", "not a word"]; // any other reason leaves the word in
const SOLO_ONLY = ["vulgar", "sexual", "violent"]; // counted in solo, but never shown

const review = lines("./word_review.txt").map((line) => line.split("\t"));
const words = new Set(lines("./wordsEn.txt"));
let added = 0;
let removed = 0;
for (const [word, reason] of review) {
  if (OUT.includes(reason)) {
    if (words.delete(word)) removed++;
  } else if (!words.has(word)) {
    words.add(word);
    added++;
  }
}
save("./wordsEn.txt", words);
console.log(`${added} added, ${removed} removed, ${words.size} words`);

const familiar = new Set();
for (const line of lines("./word_frequencies.txt")) {
  const [word, frequency, foggle] = line.split("\t");
  if (words.has(word) && (foggle || Number(frequency) >= CUTOFF)) familiar.add(word);
}
for (const [word, reason] of review) {
  if (reason == "added" || reason == "familiar") familiar.add(word);
  if (reason == "rare" || SOLO_ONLY.includes(reason)) familiar.delete(word);
}
save("./familiar.txt", familiar);
console.log(`${familiar.size} of them familiar`);
