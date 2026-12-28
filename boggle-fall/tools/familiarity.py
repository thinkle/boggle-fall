"""Works out how well known each word in wordsEn.txt is, for src/word_familiarity.txt.

Only needed when many words are added or the method changes. To move the line, change
CUTOFF in src/reviewWords.mjs instead.

    pip install wordfreq
    git clone https://github.com/en-wl/wordlist && (cd wordlist && make && make scowl.txt)
    git clone https://github.com/thinkle/foggle
    pip install openpyxl; download https://osf.io/nbu9e/download in a browser, as prevalence.xlsx
    python3 tools/familiarity.py wordlist/scowl.txt foggle/src/wordlists/answerList.txt prevalence.xlsx

How often a word is written is a poor guide to whether people know it: "doorjamb" is
rarer than "synchrotron". So the first say goes to a survey that asked 220,000 people which
of 62,000 words they knew (Brysbaert et al., 2019, "Word prevalence norms for 62,000 English
lemmas", https://doi.org/10.3758/s13428-018-1077-9). Its numbers aren't ours to share, so
don't add them to this repo: only what we decided from them is in the file.

Words that weren't surveyed, or that the survey is split on, go by:
  level      How many dictionaries have it, from SCOWL: 50 is in ordinary ones, 60 in at
             least one, and 70 only in the big lists made for word games.
  frequency  The most common form of the word counts for all of them, so "fluffiest" is as
             familiar as "fluffy". (At level 70 each form is on its own, and names are
             left out, since "henry" is common only as a name.)
  known      Foggle's answers in all their forms, words built from known ones ("doorjamb",
             "tepidly"), and ones the survey settled. These always get in.
Words the survey found few people know are left out of the file, unless Foggle has them.
"""
import re
import sys
import unicodedata
from collections import defaultdict
from pathlib import Path

from openpyxl import load_workbook
from wordfreq import zipf_frequency

SRC = Path(__file__).parent.parent / "src"
KEEP = 1  # leave rarer words out of the file altogether
SURE = 2  # how familiar the parts of a word have to be
COMMON = 3.5  # and the better known of them
MOST = 0.7  # of the people surveyed knew it, so it's in
FEW = 0.5  # or fewer than this did, so it's out


def plain(text):
    text = unicodedata.normalize("NFD", text)
    return "".join(c for c in text if not unicodedata.combining(c))


def forms(lemma_info):
    """The single words in "fluffy <aj>: fluffier, fluffiest", without the markup"""
    text = re.sub(r"<[^>]*>|\{[^}]*\}", "", lemma_info)
    text = re.sub(r"\([a-z][^|)]*\)(?=$|:| )", "", text)  # usage notes
    for item in re.split(r"[,(|):]", text):
        parts = [p for p in item.split() if not re.fullmatch(r"[_ABZCD][.=?v~V\-@x]?", p)]
        if len(parts) == 1:
            yield plain(re.sub(r"^[-@!]+|[*\-@~!†]+$", "", parts[0]))


def read_scowl(path):
    level, families, names = {}, defaultdict(list), set()
    line_format = re.compile(r"^(\d+)((?: [^:\[]+?)?)(?: \[[^\]]+\]| \d+)*: (.*)$")
    for line in open(path, encoding="utf8"):
        found = line_format.match(line.split("#")[0].strip())
        # Skip special categories (roman numerals, hackers' slang) and Australian slang
        if not found or found[2].strip() not in ("", "US", "GB", "CA") or "<abbr" in found[3]:
            continue
        family = list(forms(found[3]))
        names |= {w.lower() for w in family if re.fullmatch("[A-Z][a-z]+", w)}
        family = [w for w in family if re.fullmatch("[a-z]{3,}", w)]
        for word in family:
            level[word] = min(level.get(word, 99), int(found[1]))
            families[word].append(family)
    return level, families, names


def read_survey(path):
    rows = load_workbook(path, read_only=True)["Prevalence"].iter_rows(min_row=2, values_only=True)
    return {str(word).lower(): share for word, share, *_ in rows if word}


def main(scowl, foggle, survey):
    words = set((SRC / "wordsEn.txt").read_text().split())
    answers = set(re.findall(r"^[a-z]+", Path(foggle).read_text(), re.M)) & words
    sizes, families, names = read_scowl(scowl)
    own = {w: zipf_frequency(w, "en") for w in words}

    def level(word):
        size = sizes.get(word, 99)
        return 50 if size <= 50 else 60 if size <= 65 else 70

    family_best = {
        w: max([own[w]] + [own.get(x, 0) for f in families.get(w, []) for x in f]) for w in words
    }
    frequency = {w: own[w] if level(w) == 70 else family_best[w] for w in words}
    heads = {w: {w} | {f[0] for f in families.get(w, [])} for w in words}
    survey = read_survey(survey)
    share = {w: max(survey[h] for h in heads[w] & survey.keys()) for w in words if heads[w] & survey.keys()}
    known = {w for w in words if heads[w] & answers}
    unknown = {w for w in words - known if share.get(w, 1) < FEW}
    known |= {w for w in words if share.get(w, 0) >= MOST}
    sure = known | {w for w in words - unknown if level(w) < 70 and frequency[w] >= SURE}

    def built(word):
        for head in heads[word]:
            for ending in ("ly", "ness", "less"):
                if head.endswith(ending):
                    root = head[: -len(ending)]
                    if {root, re.sub("i$", "y", root), root + "le"} & sure:
                        return True
            for i in range(3, len(head) - 2):
                parts = {head[:i], head[i:]}
                if parts <= sure and max(frequency[p] for p in parts) >= COMMON:
                    return True
        return False

    known |= {w for w in words - known - unknown if level(w) < 70 and built(w)}
    with open(SRC / "word_familiarity.txt", "w") as out:
        for w in sorted(words):
            if w in unknown or (level(w) == 70 and w in names and w not in known):
                continue
            if w in known or frequency[w] >= KEEP:
                mark = "\tknown" if w in known else ""
                out.write(f"{w}\t{level(w)}\t{frequency[w]:.2f}{mark}\n")


main(*sys.argv[1:])
