"""Times every word of a station's recitation by aligning it with the recording.

The published word timings run early and are wrong in places, so the light on the mushaf page would
drift from the voice. This aligns the words with the audio the site itself serves (torchaudio MMS_FA).

Usage: python tools/mushaf/align.py <station id> <surah,surah,…> <output dir>
Writes <output dir>/<station id>/NNN.json: {"surah", "reciter", "ayahs": [[start, end, [[word, start, end], …]], …]}
in ms. A word that the reciter repeats appears again, in the order it is heard. Also writes NNN.report beside it, for
repeats.py, which should run next.
"""
import json
import re
import subprocess
import sys
import time
import unicodedata
import urllib.request
from pathlib import Path

import numpy as np
import torch
import torchaudio
from torchaudio.pipelines import MMS_FA

ROOT = Path(__file__).resolve().parents[2]
WEB = ROOT / "apps/web/public"
API = "https://api.quran.com/api/v4"
RECITATIONS = {"alafasy": 7, "shuraim": 10}
RATE = 16000
HOP = 320  # samples per frame
FRAME = HOP / RATE * 1000
BIAS = 35  # the model marks a word this long after its sound starts, measured on words that follow silence
DICT = MMS_FA.get_dict()
NAMES = {i: c for c, i in DICT.items()}
STAR = DICT["*"]
TAIL = STAR + 1  # a second, cheaper star that takes whatever follows the last ayah of a block


def fetch(url):
    for attempt in range(6):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "tilawah-align"})
            return json.load(urllib.request.urlopen(req, timeout=60))
        except OSError:
            time.sleep(2**attempt)
    raise RuntimeError(f"cannot fetch {url}")


def spoken(surah):
    """How each word sounds, in Latin letters."""
    out, page = [], 1
    while page:
        d = fetch(f"{API}/verses/by_chapter/{surah}?words=true&per_page=50&page={page}")
        for v in d["verses"]:
            out.append([(w.get("transliteration") or {}).get("text") or "" for w in v["words"] if w["char_type_name"] == "word"])
        page = d["pagination"]["next_page"]
    return out


def letters(word, last):
    t = unicodedata.normalize("NFD", word.lower())
    t = "".join(c for c in t if "a" <= c <= "z")
    if last and len(t) > 3:  # the final vowel is dropped at a stop
        t = t[:-1] if t.endswith("an") else re.sub(r"(un|in|u|i)$", "", t)
    return t or "a"


def decode(url):
    p = subprocess.run(["ffmpeg", "-v", "error", "-i", url, "-ac", "1", "-ar", str(RATE), "-f", "f32le", "-"], capture_output=True, check=True)
    return np.frombuffer(p.stdout, np.float32)


def emissions(model, audio):
    chunk, pad, out = 20 * RATE, 2 * RATE, []
    for at in range(0, len(audio), chunk):
        lo, hi = max(0, at - pad), min(len(audio), at + chunk + pad)
        if hi - lo < 4000:
            break
        with torch.inference_mode():
            em, _ = model(torch.from_numpy(audio[lo:hi].copy())[None])
        k = (at - lo) // HOP
        out.append(em[0, k : k + chunk // HOP])
    em = torch.cat(out)
    em = torch.cat([em, torch.full((len(em), 1), -0.05)], 1)
    em[:, STAR] = -0.6
    return em


def align(em, tokens):
    need = len(tokens) + sum(a == b for a, b in zip(tokens, tokens[1:]))
    if need > len(em):
        return None
    path, score = torchaudio.functional.forced_align(em[None], torch.tensor([tokens]), blank=0)
    return torchaudio.functional.merge_tokens(path[0], score[0].exp()), score[0].sum().item()


def tokens_of(words, seq):
    """Tokens of the words in seq (1-based), and which place in seq each belongs to."""
    tok, own = [], []
    for j, p in enumerate(seq):
        stop = j == len(seq) - 1 or seq[j + 1] <= p
        for c in letters(words[p - 1], stop):
            tok.append(DICT[c])
            own.append(j)
    return tok, own


def collect(spans, own, seq, offset):
    by = {}
    for span, o in zip(spans, own):
        if o is not None:
            by.setdefault(o, []).append(span)
    return [
        [
            seq[j],
            offset + by[j][0].start,
            offset + by[j][-1].end,
            sum(t.score * (t.end - t.start) for t in by[j]) / sum(t.end - t.start for t in by[j]),
        ]
        for j in range(len(seq))
    ]


def place(em, texts, expected):
    """Aligns block by block, keeping only the ayat that are followed by another one in the block."""
    out, i, at, n = [], 0, 0, len(texts)
    while i < n:
        j, est = i, 0.0
        while j < n and (est < 90 or j < i + 2) and j < i + 40:
            est += expected[j]
            j += 1
        window = len(em) - at if j == n else min(len(em) - at, int((est * 1.25 + 30) * 1000 / FRAME))
        tok, own = [STAR], [None]
        for k in range(i, j):
            t, o = tokens_of(texts[k], range(1, len(texts[k]) + 1))
            tok += t + [TAIL if k == j - 1 else STAR]
            own += [(k, x) for x in o] + [None]
        spans, _ = align(em[at : at + window], tok)
        keep = j if j == n else j - 1
        for k in range(i, keep):
            pick = [(s, o[1]) for s, o in zip(spans, own) if o and o[0] == k]
            out.append(collect([s for s, _ in pick], [o for _, o in pick], range(1, len(texts[k]) + 1), at))
        at = out[-1][-1][2]
        i = keep
    return out


def heard(em):
    """The consonants the model hears, with nothing expected of it."""
    best = em[:, :STAR].argmax(1).tolist()
    return consonants("".join(NAMES[x] for i, x in enumerate(best) if x and (i == 0 or best[i - 1] != x)))


def consonants(text):
    return re.sub(r"[^b-hj-tv-z]", "", text)


BACK = 3  # consonants of evidence it takes to believe that the reciter went back
CLEAR = 0.4  # and how sure the model has to be of the words said again


def spoken_order(sound, words):
    """Which words explain the sound: 1..n in order, going back wherever part of the ayah is said again."""
    text, starts, ends = "", [], {}
    for p, w in enumerate(words):
        starts.append(len(text))
        text += consonants(w)
        ends[len(text)] = p + 1
    size = len(text)

    def skip(row, step):
        for j in range(1, size + 1):
            if row[j - 1] + 1 < row[j]:
                row[j], step[j] = row[j - 1] + 1, (j - 1, "skip")

    row, came = list(range(size + 1)), []
    for x in sound:
        new = [row[0] + 1] + [min(row[j - 1] + (text[j - 1] != x), row[j] + 1) for j in range(1, size + 1)]
        step = [(0, "in")] + [(j, "in") if row[j] + 1 == new[j] else (j - 1, "eat") for j in range(1, size + 1)]
        skip(new, step)
        # Going back: from the end of a word to the start of that word or an earlier one.
        end, best = None, None
        for q in range(len(words) - 1, -1, -1):
            for j, p in ends.items():
                if p > q and (best is None or new[j] < best):
                    end, best = j, new[j]
            if best + BACK < new[starts[q]]:
                new[starts[q]], step[starts[q]] = best + BACK, (end, "back")
        skip(new, step)
        came.append(step)
        row = new
    jumps, i, j = [], len(sound), size
    while i > 0:
        k, how = came[i - 1][j]
        if how == "back":
            jumps.append((ends[k], starts.index(j) + 1))
        elif how != "skip":
            i -= 1
        j = k
    order, at = [], 1
    for p, q in reversed(jumps):
        order += range(at, p + 1)
        at = q
    return order + list(range(at, len(words) + 1)), row[size] / max(1, len(sound), size)


mean = lambda o: sum(x[3] for x in o) / len(o)  # noqa: E731


def refine(em, texts, placed):
    """Looks inside each ayah for words said again."""
    out, off = [], []
    for k, o in enumerate(placed):
        n = len(texts[k])
        lo = out[k - 1][-1][2] if k else 0
        hi = placed[k + 1][0][1] if k + 1 < len(placed) else len(em)
        order, distance = spoken_order(heard(em[lo:hi]), [letters(w, i == n - 1) for i, w in enumerate(texts[k])])
        if len(order) > n:
            tok, own = tokens_of(texts[k], order)
            got = align(em[lo:hi], [STAR] + tok + [STAR])
            if got:
                found = collect(got[0], [None] + own + [None], order, lo)
                again = [w for i, w in enumerate(found) if w[0] in order[:i]]
                if mean(again) >= CLEAR:
                    o = found
        out.append(o)
        off.append(round(distance, 2))
    return out, off


def finish(audio, aligned):
    """Frames to ms, and word ends from the sound itself: the last voiced moment before the next word."""
    h = RATE // 100
    db = 20 * np.log10(np.sqrt((audio[: len(audio) // h * h].reshape(-1, h) ** 2).mean(1)) + 1e-6)
    voiced = db > np.percentile(db, 95) - 34
    total = len(voiced) * 10
    flat = [[k, w[0], w[1] * FRAME - BIAS] for k, o in enumerate(aligned) for w in o]
    flat[0][2] = max(0, flat[0][2])
    for a, b in zip(flat, flat[1:]):
        b[2] = max(b[2], a[2] + 60)
    words = [[] for _ in aligned]
    for i, (k, p, start) in enumerate(flat):
        nxt = flat[i + 1][2] if i + 1 < len(flat) else total
        v = np.nonzero(voiced[int(start) // 10 : max(int(start) // 10 + 1, int(nxt) // 10)])[0]
        end = start + (int(v[-1]) + 1) * 10 if len(v) else nxt
        words[k].append([p, round(start), round(min(max(end, start + 50), nxt))])
    starts = [0 if k == 0 else max(words[k - 1][-1][2], w[0][1] - 160) for k, w in enumerate(words)]
    return [[starts[k], starts[k + 1] if k + 1 < len(words) else total, w] for k, w in enumerate(words)]


def main():
    station, surahs, target = sys.argv[1], [int(x) for x in sys.argv[2].split(",")], Path(sys.argv[3])
    listed = next(s for s in json.loads((WEB / "data/stations.json").read_text())["stations"] if s["id"] == station)
    tracks = {t["surah"]: t for t in json.loads((WEB / listed["programme"].lstrip("/")).read_text())["tracks"]}
    model = MMS_FA.get_model(with_star=True).eval()
    (target / station).mkdir(parents=True, exist_ok=True)
    for s in surahs:
        t0 = time.time()
        texts = spoken(s)
        pub = fetch(f"{API}/chapter_recitations/{RECITATIONS[station]}/{s}?segments=true")["audio_file"]["timestamps"]
        assert len(pub) == len(texts), (s, len(pub), len(texts))
        audio = decode(tracks[s]["audio"])
        assert abs(len(audio) / RATE * 1000 - tracks[s]["durationMs"]) < 500, (s, len(audio) / RATE)
        em = emissions(model, audio)
        expected = [max(1.0, (t["timestamp_to"] - t["timestamp_from"]) / 1000) for t in pub]
        placed = place(em, texts, expected)
        done, off = refine(em, texts, placed)
        doc = {"surah": s, "reciter": station, "ayahs": finish(audio, done)}
        (target / station / f"{s:03d}.json").write_text(json.dumps(doc, separators=(",", ":")) + "\n")
        low = [(k + 1, round(mean(o), 2)) for k, o in enumerate(done) if mean(o) < 0.42]
        again = [(k + 1, [w[0] for w in o]) for k, o in enumerate(done) if len(o) > len(texts[k])]
        late = [k + 1 for k, (a, p) in enumerate(zip(doc["ayahs"], pub)) if abs(a[2][0][1] - p["timestamp_from"]) > 2500]
        held = [(k + 1, w[0], round((w[2] - w[1]) / 1000, 1)) for k, a in enumerate(doc["ayahs"]) for w in a[2] if w[2] - w[1] > 8000]
        report = {"station": station, "surah": s, "audio_s": round(len(audio) / RATE), "took_s": round(time.time() - t0), "score": round(float(np.mean([mean(o) for o in done])), 3), "low": low, "unlike": [(k + 1, d) for k, d in enumerate(off) if d > 0.35], "repeats": again, "far_from_published": late, "held": held}
        (target / station / f"{s:03d}.report").write_text(json.dumps(report) + "\n")
        print(json.dumps(report), flush=True)


if __name__ == "__main__":
    main()
