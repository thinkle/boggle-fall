/* Pure scoring helpers, shared by the solo game and the versus server. */

export type LetterValues = { [key: string]: number };

// Minimum % of all letters in the word list => points for that letter
const VALUE_THRESHOLDS: [number, number][] = [
  [6, 1],
  [4, 2],
  [2.5, 3],
  [1.5, 4],
  [1, 5],
  [0.8, 6],
  [0.6, 7],
  [0.25, 8],
  [0.16, 9],
];

export function computeLetterValues(wordList: string): LetterValues {
  let total = 0;
  let frequencies: { [key: string]: number } = {};
  for (let letter of wordList.replace(/[^A-Za-z]/g, "")) {
    total++;
    frequencies[letter] = (frequencies[letter] || 0) + 1;
  }
  let values: LetterValues = {};
  for (let l in frequencies) {
    let pct = (100 * frequencies[l]) / total;
    let match = VALUE_THRESHOLDS.find(([min]) => pct > min);
    values[l] = match ? match[1] : 10;
  }
  return values;
}

export function getMultiplier(word: string) {
  let lengthMultiplier = 1;
  if (word.length === 1 || word.length === 2) {
    lengthMultiplier = 0.5; // Punish 1 and 2-letter words
  } else if (word.length === 3) {
    lengthMultiplier = 1; // Normal multiplier for 3-letter words
  } else if (word.length === 4) {
    lengthMultiplier = 1.25; // Slight bonus for 4-letter words (25%)
  } else if (word.length === 5) {
    lengthMultiplier = 1.5; // Good multiplier for 5-letter words
  } else {
    // Bigger bonuses for words longer than 5
    lengthMultiplier = 1.5 + (word.length - 5) * 0.5;
  }
  if (lengthMultiplier > 2) {
    // No fractions bigger...
    lengthMultiplier = Math.ceil(lengthMultiplier);
  }
  return lengthMultiplier;
}

/* How a word's length changes its score, or nothing if it doesn't */
export function bonusText(word: string) {
  let multiplier = getMultiplier(word);
  if (multiplier == 1) return "";
  if (multiplier == 0.5) return "½";
  return multiplier < 2 ? `+${(multiplier - 1) * 100}%` : `×${multiplier}`;
}

/* What to say about a word, given the best that was on the board */
export function praise(score: number, best: number) {
  let share = score / best;
  if (score >= best) return "Best Word!";
  if (share > 0.85) return "Not bad!";
  if (score > 31 && share > 0.51) return "Nice one!";
  if (score > 15 && share > 0.34) return "Alright!";
  return "";
}

export function scoreWordWith(values: LetterValues, word: string) {
  let value = 0;
  for (let ltr of word) {
    value += values[ltr] || 0;
  }
  return Math.ceil(value * getMultiplier(word));
}
