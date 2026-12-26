/* Short enough to call across a room: a digit then a letter, like 7B.
   Look-alikes (0, 1, I, L, O) are left out. Keep in step with
   database.rules.json, which only allows these codes. */
const DIGITS = "23456789";
const LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ";

export const ALL_CODES = [...DIGITS].flatMap((d) => [...LETTERS].map((l) => d + l));

/* Tidy up what someone typed, or null if it can't be a code */
export function parseCode(text: string) {
  let code = text.replace(/[^a-z0-9]/gi, "").toUpperCase();
  return ALL_CODES.includes(code) ? code : null;
}
