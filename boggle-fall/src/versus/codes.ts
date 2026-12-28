/* Short enough to call across a room: a digit then a letter, like 7B.
   Look-alikes (0, 1, I, L, O) are left out. Keep in step with
   database.rules.json, which only allows these codes. */
const DIGITS = "23456789";
const LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ";

export const ALL_CODES = [...DIGITS].flatMap((d) => [...LETTERS].map((l) => d + l));
/* Kept for games with strangers. The rest are handed out to people starting their own. */
export const PUBLIC_CODES = ["9W", "9X", "9Y", "9Z"];
export const PRIVATE_CODES = ALL_CODES.filter((c) => !PUBLIC_CODES.includes(c));

/* Tidy up what someone typed, or null if it can't be a code */
export function parseCode(text: string) {
  let code = text.replace(/[^a-z0-9]/gi, "").toUpperCase();
  return ALL_CODES.includes(code) ? code : null;
}
