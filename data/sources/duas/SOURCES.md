# Duas

`duas.json` is the curated list behind the duas section: 330 duas, one per line. Collected 2026-12-28.

| Part | From | Terms |
|---|---|---|
| Arabic of the Quran duas | Not in the file. Each one names its ayat and words, and `pnpm data:build` takes them from the Tanzil text | See `../tanzil/SOURCES.md` |
| Meaning of the Quran duas | Rowwad Translation Center, English, version 1.0.22, from [QuranEnc.com](https://quranenc.com) | Reuse with credit and the version number, wording unchanged. A dua that is part of an ayah quotes that part |
| Arabic of the hadith duas | [fawazahmed0/hadith-api](https://github.com/fawazahmed0/hadith-api), cut to the words of the dua. Remarks by narrators inside a dua are left out | Unlicense |
| Hadith grades | The same collection: al-Albani unless the entry names someone else. Bukhari and Muslim are "Sahih". Where a well-known scholar disagrees, the entry names both. Narrations that al-Albani graded weak are not included | |
| Meaning of the hadith duas, transliteration, title and when to say it | Written for Tilawah, then compared with published translations (see below) | |

Two entries are words of the early Muslims and say so in `grade`: "Not from the Prophet ﷺ".

In `quran.ayat`, `[ayah, from, to]` counts the words of the ayah from 1, without the waqf signs, and without the
basmala that Tanzil puts before the first ayah of a surah. It is the count that the word timings use.

## Comparison with published sources, 2026-12-31

Every hadith dua was compared with the source it names: the Arabic, the number and the listed gradings. Every meaning was
read beside a published English translation of the same narration (the translations in fawazahmed0/hadith-api,
[HadeethEnc.com](https://hadeethenc.com), or Hisn al-Muslim). 29 entries were changed. This was a comparison with
published work, not a review by a scholar.

- `laylatul-qadr` follows Ibn Majah 3850. The word "karim" in some printed copies of Tirmidhi 3513 is an addition
  ([IslamQA 260806](https://islamqa.info/en/answers/260806)).
- `market`, `distress-servant` and `devils-plots` are graded differently by different scholars, and `grade` shows both.
- Zubair Ali Zai graded about 30 of the entries weak that al-Albani accepted. `grade` follows al-Albani and does not list these.
- The wording and grades of `qunut-umar`, `thunder`, `newborn` and `funeral-child` were compared with Hisn al-Muslim only.
