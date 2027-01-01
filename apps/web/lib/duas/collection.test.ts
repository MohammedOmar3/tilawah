import { Duas } from "@tilawah/contracts/duas";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DAY, PATHS, PROPHETS, arrange, momentAt, prophetId } from "./collection";

const all = Duas.parse(JSON.parse(readFileSync("public/data/duas.json", "utf8")));
const { sets, byId } = arrange(all);

describe("arrange", () => {
  it("finds every dua that the lists name, and leaves no list empty", () => {
    for (const x of [...DAY, ...PATHS]) expect(sets.get(x.id)!.duas).toHaveLength(x.duas.split(" ").length);
    for (const [id, s] of sets) expect(s.duas.length, id).toBeGreaterThan(0);
  });
  it("lists a dua once in each set", () => {
    for (const [id, s] of sets) expect(new Set(s.duas.map((d) => d.id)).size, id).toBe(s.duas.length);
  });
  it("puts every dua in a category", () => {
    const found = new Set([...sets].filter(([id]) => id.startsWith("about-")).flatMap(([, s]) => s.duas.map((d) => d.id)));
    expect(found.size).toBe(all.length);
  });
  it("says the three Quls once after a prayer and three times in the morning", () => {
    const times = (set: string) => sets.get(set)!.duas.find((d) => d.id === "ikhlas")!.times;
    expect(times("after-prayer")).toBe(1);
    expect(times("morning")).toBe(3);
    expect(byId.get("ikhlas")!.times).toBe(3);
  });
  it("gives each prophet their own duas", () => {
    for (const { name } of PROPHETS) {
      for (const d of sets.get(prophetId(name))!.duas) {
        expect(d.quran!.by).toContain(name === "Muhammad" ? "The Prophet ﷺ" : name);
      }
    }
  });
});

describe("momentAt", () => {
  const at = (h: number, m = 0) => DAY[momentAt(new Date(2026, 0, 1, h, m))]!.id;
  it("follows the clock", () => {
    expect(at(4)).toBe("waking-up");
    expect(at(6, 29)).toBe("waking-up");
    expect(at(6, 30)).toBe("morning");
    expect(at(13)).toBe("eating");
    expect(at(21)).toBe("before-sleep");
  });
  it("keeps the small hours for sleep", () => {
    expect(at(0)).toBe("before-sleep");
    expect(at(3, 59)).toBe("before-sleep");
  });
});
