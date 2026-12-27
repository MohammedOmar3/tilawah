"""Works out where every word sits in the 15-line Madinah mushaf (1441H, QCF v4 page fonts).

The words come from the Tanzil text and the lines from QUL's "KFGQPC V4 layout (1441H print)"
(data/sources/qul). Each page font draws the page's words, ayah markers and signs with consecutive code
points from U+FC41, so a page only needs its line lengths and the words that take more than one glyph:
  - A waqf sign is a zero-width glyph that belongs to the word before it.
  - Rub and sajdah signs have a width, and the Tanzil text says where they are.

Usage: python tools/mushaf/layout.py <dir with p1.woff2 … p604.woff2>
Writes apps/web/public/data/mushaf/layout.json. The fonts are not kept in this repository.
"""
import json
import re
import sys
from pathlib import Path

from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parents[2]
PAGES = 604
FIRST = 0xFC41
SIGNS = set("ۖۗۘۙۚۛۜ۩")
# Words that the Tanzil text spaces in two and the mushaf counts as one (still two glyphs): ayah → word.
JOINED = {(2, 181): 3, (8, 6): 4, (13, 37): 8, (37, 130): 3}


def words():
    """(surah, ayah, words, {word: glyphs with a width besides its own}) for every ayah."""
    for line in (ROOT / "data/sources/tanzil/quran-uthmani.txt").read_text("utf-8").splitlines():
        m = re.match(r"(\d+)\|(\d+)\|(.*)", line.strip())
        if not m:
            continue
        s, a, tokens = int(m[1]), int(m[2]), m[3].split()
        if a == 1 and s not in (1, 9):
            tokens = tokens[4:]  # the basmala has its own line
        n, extra = 0, {}
        for t in tokens:
            if t == "۞":
                extra[1] = 1
            elif not set(t) <= SIGNS:
                n += 1
                if n == JOINED.get((s, a), 0) + 1 and (s, a) in JOINED and n - 1 not in extra:
                    n -= 1
                    extra[n] = 1
            if "۩" in t:
                extra[n] = extra.get(n, 0) + 1
        yield s, a, n, extra


def glyph_widths(font_path):
    font = TTFont(font_path)
    cmap, hmtx, em = font.getBestCmap(), font["hmtx"], font["head"].unitsPerEm
    codes = sorted(c for c in cmap if FIRST <= c < 0xFE00)
    assert codes == list(range(FIRST, FIRST + len(codes))), font_path
    return [hmtx[cmap[c]][0] / em for c in codes]


def main():
    fonts = Path(sys.argv[1])
    ayat = list(words())
    # One entry per word or ayah marker, in reading order: its extra glyphs with a width.
    extras = [extra.get(i + 1, 0) if i < n else 0 for _, _, n, extra in ayat for i in range(n + 1)]
    first, total = {}, 0
    for s, a, n, _ in ayat:
        first[s, a] = total
        total += n + 1

    def place(ref):
        """QUL counts a joined word as two, so whatever follows one moves back by a place."""
        s, a, i = map(int, ref.split(":"))
        return first[s, a] + i - 1 - (i > JOINED.get((s, a), 1000))

    lines, signs, at = [], [], 0
    for p, rows in enumerate(json.loads((ROOT / "data/sources/qul/kfgqpc-v4-lines.json").read_text()), 1):
        start, line = at, []
        for row in rows:
            if isinstance(row, int):
                line.append(row)
            else:
                end = place(row) + 1
                assert end > at, (p, row)
                line.append(end - at)
                at = end
        lines.append(line)
        glyphs = glyph_widths(fonts / f"p{p}.woff2")
        more, g = [], 0
        for i in range(start, at):
            extra = extras[i]
            g += 1
            while g < len(glyphs) and (glyphs[g] < 0.02 or extra):
                extra -= glyphs[g] >= 0.02
                more.append(i - start)
                g += 1
        assert g == len(glyphs), (p, g, len(glyphs))
        signs.append(more)
    assert at == total and len(lines) == PAGES

    counts = [[] for _ in range(114)]
    for s, _, n, _ in ayat:
        counts[s - 1].append(n)
    juz = re.findall(r'<juz index="\d+" sura="(\d+)" aya="(\d+)"', (ROOT / "data/sources/tanzil/quran-data.xml").read_text("utf-8"))
    assert len(juz) == 30
    doc = {
        # Words in each ayah, without its marker.
        "words": counts,
        # Per page, top to bottom: -s = name of surah s, 0 = basmala, n = a line of n words and markers.
        "lines": lines,
        # Per page: the word on the page that each extra glyph belongs to.
        "signs": signs,
        # Where each juz starts, as [surah, ayah].
        "juz": [[int(s), int(a)] for s, a in juz],
    }
    target = ROOT / "apps/web/public/data/mushaf/layout.json"
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(json.dumps(doc, separators=(",", ":")) + "\n")
    print(f"{target.relative_to(ROOT)}: {target.stat().st_size} bytes")


if __name__ == "__main__":
    main()
