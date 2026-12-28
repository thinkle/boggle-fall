import {
  DataSet,
  RegExpMatcher,
  englishDataset,
  englishRecommendedTransformers,
  parseRawPattern,
} from "obscenity";

// What the library's list leaves out. | is the edge of a word.
const ALSO = [
  "hitler", "|nazi|", "|nazis|", "|heil|", "|kys|", "kill yourself", "killyourself",
  "|spic|", "|spics|", "wetback", "|coon|", "|coons|", "|paki|", "|gook|", "|gooks|",
  "phuck", "motherf", "|stfu|", "|milf|", "|thot|", "|jizz", "|nudes|", "|crap|", "|poop",
];
const dataset = new DataSet<{ originalWord: string }>().addAll(englishDataset);
for (let word of ALSO) {
  dataset.addPhrase((phrase) =>
    phrase.setMetadata({ originalWord: word }).addPattern(parseRawPattern(word))
  );
}
const matcher = new RegExpMatcher({
  ...dataset.build(),
  ...englishRecommendedTransformers,
});

// Real names the matcher trips over
const FINE =
  /\b(dickson|dickinson|dickon|cummings|cumming|analise|shital|fukuda|fukui|fukushima|nishit|ashit|dikshit|shitanshu|fagan|fagin|van dyke|peniston|pornchai)\b/gi;

/* f u c k and f.u.c.k become fuck. (No lookbehind here: iOS before 16.4 can't read it) */
function joinInitials(name: string) {
  let joined = "";
  let last = "";
  for (let word of name.split(/[^\p{L}\p{N}]+/u)) {
    joined += last.length == 1 && word.length == 1 ? word : ` ${word}`;
    last = word;
  }
  return joined;
}

export function isRude(name: string) {
  let plain = name
    .normalize("NFKC")
    .replace(/\p{Cf}/gu, "") // invisible characters
    .replace(FINE, "");
  let joined = joinInitials(plain);
  // The matcher reads kkk as a single k
  return /k\W*k\W*k/i.test(plain) || [plain, joined].some((text) => matcher.hasMatch(text));
}
