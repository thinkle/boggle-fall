import { describe, expect, it } from "vitest";
import rawWords from "./wordsEn.txt?raw";
import rawReview from "./word_review.txt?raw";
import { letterValues } from "./letterValues";
import { familiar, isRareFind } from "./familiar";
import { SOLO_ONLY, soloOnly } from "./soloWords";
import { dictionary, whyNot } from "./versus/dictionary";

const words = new Set(rawWords.split("\n").filter(Boolean));
const review = rawReview
  .split("\n")
  .filter(Boolean)
  .map((line) => line.split("\t"));
const OUT = ["slur", "abbreviation", "not a word"];
const REASONS = [...OUT, ...SOLO_ONLY, "added", "familiar", "rare"];

describe("the word list", () => {
  it("matches the review (if not, npm run review-words)", () => {
    const wrong = review.filter(([word, reason]) => words.has(word) == OUT.includes(reason));
    expect(wrong).toEqual([]);
  });

  it("gives every reviewed word one known reason", () => {
    expect(review.filter(([, reason]) => !REASONS.includes(reason))).toEqual([]);
    expect(new Set(review.map(([word]) => word)).size).toBe(review.length);
  });

  it("is plain lowercase words of 3 letters or more", () => {
    expect([...words].filter((w) => !/^[a-z]{3,}$/.test(w))).toEqual([]);
  });

  it("never allows slurs", () => {
    for (const w of ["niggers", "kikes", "wogs"]) {
      expect(words.has(w), w).toBe(false);
      expect(dictionary.words.has(w), w).toBe(false);
    }
  });

  it("allows rude and grim words in solo but not head-to-head", () => {
    const rude = "cunts fucking penis vagina masturbate cum cock ass lynch rapists";
    for (const w of rude.split(" ")) {
      expect(words.has(w), w).toBe(true);
      expect(dictionary.words.has(w), w).toBe(false);
      expect(whyNot(w)).toBe("Clean mode!");
    }
    expect(whyNot("zzxq")).toBe("ZZXQ isn't a word");
  });

  it("keeps clean words that merely contain or resemble them", () => {
    const fine = "cockpit peacock snigger pussycat analyst raccoon grape therapist gay queer lesbian bisexual sexism";
    for (const w of fine.split(" ")) {
      expect(dictionary.words.has(w), w).toBe(true);
    }
  });

  it("shows only words that count and aren't rude", () => {
    expect([...familiar.words].filter((w) => !words.has(w) || soloOnly.has(w))).toEqual([]);
    for (const [word, reason] of review) {
      if (["added", "familiar"].includes(reason)) expect(familiar.words.has(word), word).toBe(true);
      if (reason == "rare") expect(familiar.words.has(word), word).toBe(false);
    }
  });

  it("knows rare words from familiar ones, plurals and all", () => {
    const known = "cats walked crowned thrush fjords trivet fluffiest doorjamb regalia tepidly uploaded etymologists fad";
    for (const w of known.split(" ")) {
      expect(familiar.words.has(w), w).toBe(true);
    }
    for (const w of ["throstles", "deponents", "trunnel", "orcein", "kloof", "synchrotron", "york", "dolmens"]) {
      expect(isRareFind(w), w).toBe(true);
      expect(dictionary.words.has(w), w).toBe(true);
    }
    expect(isRareFind("ass")).toBe(false);
  });

  it("gives every letter a sensible value", () => {
    expect(Object.keys(letterValues).join("")).toBe("abcdefghijklmnopqrstuvwxyz");
    for (const points of Object.values(letterValues)) {
      expect(points).toBeGreaterThanOrEqual(1);
      expect(points).toBeLessThanOrEqual(10);
    }
    expect(letterValues.e).toBe(1);
    expect(letterValues.q).toBe(10);
  });
});
