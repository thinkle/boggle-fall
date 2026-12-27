// Applies word_review.txt to wordsEn.txt. Run `npm run review-words` after editing the review.
import { readFileSync, writeFileSync } from "fs";

const list = new URL("./wordsEn.txt", import.meta.url);
const review = new URL("./word_review.txt", import.meta.url);
const OUT = ["slur", "abbreviation", "not a word"]; // any other reason leaves the word in

const words = new Set(readFileSync(list, "utf8").split("\n").filter(Boolean));
let added = 0;
let removed = 0;
for (const line of readFileSync(review, "utf8").split("\n").filter(Boolean)) {
  const [word, reason] = line.split("\t");
  if (OUT.includes(reason)) {
    if (words.delete(word)) removed++;
  } else if (!words.has(word)) {
    words.add(word);
    added++;
  }
}
writeFileSync(list, [...words].sort().join("\n") + "\n");
console.log(`${added} added, ${removed} removed, ${words.size} words`);
