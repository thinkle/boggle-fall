import {
  RegExpMatcher,
  englishDataset,
  englishRecommendedTransformers,
} from "obscenity";

const matcher = new RegExpMatcher({
  ...englishDataset.build(),
  ...englishRecommendedTransformers,
});

// Real names the matcher trips over
const FINE = /\b(dickson|dickinson|cummings|cumming|analise|shital)\b/gi;

export function isRude(name: string) {
  return matcher.hasMatch(name.replace(FINE, ""));
}
