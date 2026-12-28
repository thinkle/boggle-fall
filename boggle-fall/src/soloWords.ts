import review from "./word_review.txt?raw";

/* Reasons that keep a word out of head-to-head and out of the bouquet. Solo still accepts it. */
export const SOLO_ONLY = ["vulgar", "sexual", "violent"];

export const soloOnly = new Set(
  review
    .split("\n")
    .map((line) => line.split("\t"))
    .filter(([, reason]) => SOLO_ONLY.includes(reason))
    .map(([word]) => word)
);
