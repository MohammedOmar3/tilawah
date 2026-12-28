# Duas

`duas.json` is the curated list behind the duas section: 330 duas, one per line. Collected 2026-12-28.

| Part | From | Terms |
|---|---|---|
| Arabic of the Quran duas | Not in the file. Each one names its ayat and words, and `pnpm data:build` takes them from the Tanzil text | See `../tanzil/SOURCES.md` |
| Meaning of the Quran duas | Rowwad Translation Center, English, version 1.0.22, from [QuranEnc.com](https://quranenc.com) | Reuse with credit and the version number, wording unchanged. A dua that is part of an ayah quotes that part |
| Arabic of the hadith duas | [fawazahmed0/hadith-api](https://github.com/fawazahmed0/hadith-api), cut to the words of the dua. Remarks by narrators inside a dua are left out | Unlicense |
| Hadith grades | The same collection: al-Albani unless the entry names someone else. Bukhari and Muslim are "Sahih". Narrations graded weak are not included | |
| Meaning of the hadith duas, transliteration, title and when to say it | Written for Tilawah | |

Two entries are words of the early Muslims and say so in `grade`: "Not from the Prophet ﷺ".

In `quran.ayat`, `[ayah, from, to]` counts the words of the ayah from 1, without the waqf signs, and without the
basmala that Tanzil puts before the first ayah of a surah. It is the count that the word timings use.
