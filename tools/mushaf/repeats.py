"""Second pass over the word timings: finds what a reciter says again.

align.py looks for repeats inside one ayah at a time. This listens again around every ayah that looks
doubtful, with its neighbours, so it also catches a reciter going back over one or more whole ayat, and it
weighs what it hears against the published order of words.

Usage: python tools/mushaf/repeats.py <station id> <surah,surah,…> <dir written by align.py>
Rewrites <dir>/<station id>/NNN.json. A word of an earlier ayah is counted down from 0, the last word before
the ayah being recited. Prints a line per change.
"""
import json
import re
import subprocess
import sys
from pathlib import Path

import numpy as np
import torch

import align as A

BACK = 3  # consonants of evidence it takes to believe that the reciter went back
SLOW = 3500  # ms on one word that may hide something said again
FAR = 2500  # ms from the published time of the word
LAG = 90  # ms that the published times usually run early
AROUND = 20_000  # ms listened to on each side of the ayah


def skeleton(text):
    """Consonants only, with one letter per sound."""
    text = re.sub("[^a-z]", "", text.lower())
    for a, b in (("dh", "T"), ("th", "T"), ("sh", "X"), ("kh", "K"), ("gh", "G")):
        text = text.replace(a, b)
    text = re.sub("[aeiou]", "", text).replace("p", "b").replace("v", "w")
    return re.sub(r"(.)\1+", r"\1", text)


def hear(em):
    best = em[:, : A.STAR].argmax(1).tolist()
    return skeleton("".join(A.NAMES[x] for i, x in enumerate(best) if x and (i == 0 or best[i - 1] != x)))


def published_order(segments, n):
    order = []
    for x in segments or []:
        if len(x) >= 3 and 1 <= x[0] <= n and (not order or order[-1] != x[0]):
            order.append(x[0])
    fits = order and order[0] == 1 and order[-1] == n and steps_ok(order)
    return order if fits else list(range(1, n + 1))


def steps_ok(order):
    return all(b <= a + 1 for a, b in zip(order, order[1:]))


def spoken_order(sound, words, ayat):
    """The order of words that explains the sound best. Going back to another ayah means going back to its start."""
    text, starts, ends = "", [], []
    for w in words:
        starts.append(len(text))
        text += w
        ends.append(len(text))
    size, n = len(text), len(words)
    lead = [i == 0 or ayat[i] != ayat[i - 1] for i in range(n)]

    def skip(row, step):
        for j in range(1, size + 1):
            if row[j - 1] + 1 < row[j]:
                row[j], step[j] = row[j - 1] + 1, ("skip", j - 1)

    row, came = list(range(size + 1)), []
    for x in sound:
        new, step = [row[0] + 1], [("in", 0)]
        for j in range(1, size + 1):
            eat, extra = row[j - 1] + (text[j - 1] != x), row[j] + 1
            new.append(min(eat, extra))
            step.append(("in", j) if extra <= eat else ("eat", j - 1))
        skip(new, step)
        for q in range(n - 1, -1, -1):
            cost, p = min(((new[ends[p]], p) for p in range(q, n) if ayat[p] == ayat[q] or lead[q]))
            if cost + BACK < new[starts[q]]:
                new[starts[q]], step[starts[q]] = cost + BACK, ("back", p, q)
        skip(new, step)
        came.append(step)
        row = new
    jumps, i, j = [], len(sound), size
    while i > 0:
        how, *to = came[i - 1][j]
        if how == "back":
            jumps.append(to)
            j = ends[to[0]]
            continue
        if how != "skip":
            i -= 1
        j = to[0]
    order, at = [], 0
    for p, q in reversed(jumps):
        order += range(at, p + 1)
        at = q
    return order + list(range(at, n))


def cost(sound, words, order):
    """How far the sound is from these words in this order."""
    text = "".join(words[i] for i in order)
    row = list(range(len(text) + 1))
    for x in sound:
        new = [row[0] + 1]
        for j, y in enumerate(text, 1):
            new.append(min(row[j - 1] + (x != y), row[j] + 1, new[j - 1] + 1))
        row = new
    return row[-1] + BACK * backs(order)


def backs(order):
    """How often the order goes back."""
    return sum(b <= a for a, b in zip(order, order[1:]))


def flatten(ayat, counts):
    """[ayah, word, start, end] as heard, with every word under its own ayah."""
    out = []
    for k, (_, _, words) in enumerate(ayat):
        for n, start, end in words:
            j = k
            while n < 1:
                j -= 1
                n += counts[j]
            out.append([j, n, start, end])
    return out


def regroup(words, counts):
    """The other way: each word under the furthest ayah reached when it is said."""
    out, reached = [[] for _ in counts], 0
    for k, n, start, end in words:
        reached = max(reached, k)
        out[reached].append([n - sum(counts[k:reached]), start, end])
    return out


def in_line(said, total):
    """The ayat with their starts and ends, and no word overlapping the next."""
    words = [w for ayah in said for w in ayah]
    for a, b in zip(words, words[1:]):
        b[1] = max(b[1], a[1] + 50)
        a[2] = min(max(a[2], a[1] + 50), b[1])
    words[-1][2] = min(max(words[-1][2], words[-1][1] + 50), total)
    starts = [0 if i == 0 else max(said[i - 1][-1][2], w[0][1] - 160) for i, w in enumerate(said)]
    return [[start, end, w] for start, end, w in zip(starts, [*starts[1:], total], said)]


def doubtful(ayat, published, report):
    """The ayat worth listening to again."""
    odd = {k - 1 for k, _ in report["low"] + report["unlike"]} | {k - 1 for k in report["far_from_published"]}
    out = []
    for k, ((_, end, words), p) in enumerate(zip(ayat, published)):
        order = [w[0] for w in words]
        times = {}
        for x in p.get("segments") or []:
            if len(x) >= 3:
                times.setdefault(x[0], []).append(x[1])
        slow = max(b - a for a, b in zip([w[1] for w in words], [w[1] for w in words[1:]] + [end])) > SLOW
        far = any(min(abs(w[1] - t) for t in times[w[0]]) > FAR for w in words if w[0] in times)
        if k in odd or slow or far or published_order(p.get("segments"), max(order)) != order:
            out.append(k)
    return out


def retime(em, texts, units, order, base, level, at, until):
    """Times the words in this order. Word ends come from the sound: the last voiced moment before the next word."""
    tokens, own = [A.STAR], [None]
    for j, i in enumerate(order):
        k, p = units[i]
        stop = j == len(order) - 1 or order[j + 1] != i + 1 or units[order[j + 1]][0] != k
        if j and units[order[j - 1]][0] != k:
            tokens.append(A.STAR)
            own.append(None)
        for c in A.letters(texts[k][p - 1], stop):
            tokens.append(A.DICT[c])
            own.append(j)
    got = A.align(em, tokens + [A.STAR])
    if not got:
        return None
    found = A.collect(got[0], own + [None], [0] * len(order), 0)
    voiced = level > np.percentile(level, 95) - 34
    starts = [base + w[1] * A.FRAME - A.BIAS for w in found]
    starts[0] = max(starts[0], base)
    for i in range(1, len(starts)):
        starts[i] = max(starts[i], starts[i - 1] + 60)
    out = []
    for i, (j, start) in enumerate(zip(order, starts)):
        nxt = starts[i + 1] if i + 1 < len(starts) else until
        a = int((start - at) // 10)
        v = np.nonzero(voiced[a : max(a + 1, int((nxt - at) // 10))])[0]
        end = start + (int(v[-1]) + 1) * 10 if len(v) else nxt
        out.append([*units[j], round(start), round(min(max(end, start + 50), max(nxt, start + 50)))])
    return out


def listen(model, url, lo, hi):
    """The model's output between two moments, with sound on both sides for context, and the level per 10 ms."""
    at = max(0, lo - 2000)
    cut = ["ffmpeg", "-v", "error", "-ss", str(at / 1000), "-t", str((hi + 2000 - at) / 1000), "-i", url]
    raw = subprocess.run([*cut, "-ac", "1", "-ar", str(A.RATE), "-f", "f32le", "-"], capture_output=True, check=True)
    audio = np.frombuffer(raw.stdout, np.float32)
    h = A.RATE // 100
    level = 20 * np.log10(np.sqrt((audio[: len(audio) // h * h].reshape(-1, h) ** 2).mean(1)) + 1e-6)
    em = A.emissions(model, audio)
    a, b = int((lo - at) / A.FRAME), int((hi - at) / A.FRAME)
    return em[a:b], level, at, at + a * A.FRAME


def second_pass(ayat, texts, published, report, sound_of):
    """The words of each ayah, in better orders where there are any, and what changed."""
    counts = [len(t) for t in texts]
    total, words, changes = ayat[-1][1], flatten(ayat, counts), []

    def reach(k):
        mine = [w for w in words if w[0] == k]
        return mine[0][2], mine[-1][3]

    for k in doubtful(ayat, published, report):
        start, end = reach(k)
        lo = max(reach(max(0, k - 1))[0], start - AROUND)
        hi = min(reach(min(len(counts) - 1, k + 1))[1], end + AROUND)
        near = [i for i, w in enumerate(words) if lo <= w[2] < hi]
        i, j = near[0], near[-1]
        said = [(w[0], w[1]) for w in words[i : j + 1]]
        while said and min(said) != said[0]:
            said.pop(0)
            i += 1
        while said and max(said) != said[-1]:
            said.pop()
            j -= 1
        if not said:
            continue
        units = [(x, p) for x in range(said[0][0], said[-1][0] + 1) for p in range(1, counts[x] + 1) if said[0] <= (x, p) <= said[-1]]
        place = {u: n for n, u in enumerate(units)}
        before = max(words[i - 1][3] - 20 if i else 0, words[i][2] - 400)
        after = words[j + 1][2] if j + 1 < len(words) else total
        em, level, at, base = sound_of(before, min(after, words[j][3] + 400))
        sound = hear(em)
        shapes = [skeleton(A.letters(texts[x][p - 1], p == counts[x])) or "y" for x, p in units]
        now = [place[u] for u in said]
        listed = [place[(x, p)] for x in range(units[0][0], units[-1][0] + 1) for p in published_order(published[x].get("segments"), counts[x]) if (x, p) in place]
        orders = [now, list(range(len(units))), spoken_order(sound, shapes, [x for x, _ in units])]
        if listed[0] == 0 and listed[-1] == len(units) - 1 and steps_ok(listed):
            orders.insert(0, listed)
        # Any order but the present one has to be clearly better, unless it is published and drops no repeat.
        trusted = lambda o: o is now or (o is listed and backs(o) >= backs(now))  # noqa: E731
        best = min(orders, key=lambda o: cost(sound, shapes, o) + (0 if trusted(o) else 2))
        timed = best != now and retime(em, texts, units, best, base, level, at, after)
        if timed:
            words[i : j + 1] = timed
            goes_back = [f"{units[a][0] + 1}:{units[a][1]} to {units[b][0] + 1}:{units[b][1]}" for a, b in zip(best, best[1:]) if b <= a]
            changes.append((k + 1, goes_back))
    return regroup(words, counts), changes


def steady(ayat, published):
    """Holds back a word that was put on a stray sound long before it: its neighbours agree with the published
    times and it does not."""
    times = [{} for _ in ayat]
    for seen, p in zip(times, published):
        for x in p.get("segments") or []:
            if len(x) >= 3:
                seen.setdefault(x[0], []).append(x[1])
    words = [(w, times[k].get(w[0])) for k, said in enumerate(ayat) for w in said]
    off = [min((w[1] - t for t in near), key=abs) if near else None for w, near in words]
    firsts, at = {}, 0
    for said in ayat:
        firsts[at] = said[0]
        at += len(said)
    for i in range(1, len(words) - 1):
        a, d, b = off[i - 1 : i + 2]
        if None in (a, d, b) or d > -600:
            continue
        # The first word of an ayah is the likeliest to be put on the end of the one before.
        if max(abs(a), abs(b)) > (1300 if words[i][0] is firsts.get(i) else 350):
            continue
        w, after = words[i][0], words[i + 1][0]
        w[1] = round(min(w[1] - d + LAG, after[1] - 60))
        w[2] = max(w[2], w[1] + 50)


def main():
    station, surahs, folder = sys.argv[1], [int(x) for x in sys.argv[2].split(",")], Path(sys.argv[3])
    listed = next(s for s in json.loads((A.WEB / "data/stations.json").read_text())["stations"] if s["id"] == station)
    tracks = {t["surah"]: t for t in json.loads((A.WEB / listed["programme"].lstrip("/")).read_text())["tracks"]}
    model = A.MMS_FA.get_model(with_star=True).eval()
    for s in surahs:
        file = folder / station / f"{s:03d}.json"
        doc = json.loads(file.read_text())
        report = json.loads(file.with_suffix(".report").read_text())
        published = A.fetch(f"{A.API}/chapter_recitations/{A.RECITATIONS[station]}/{s}?segments=true")["audio_file"]["timestamps"]
        total = doc["ayahs"][-1][1]
        said, changes = second_pass(doc["ayahs"], A.spoken(s), published, report, lambda lo, hi: listen(model, tracks[s]["audio"], lo, hi))
        steady(said, published)
        doc["ayahs"] = in_line(said, total)
        file.write_text(json.dumps(doc, separators=(",", ":")) + "\n")
        for ayah, goes_back in changes:
            print(f"{station} {s}:{ayah} goes back from {', '.join(goes_back) or 'nowhere'}", flush=True)


if __name__ == "__main__":
    main()
