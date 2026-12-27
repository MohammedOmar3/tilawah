"use client";

import type { Surah } from "@tilawah/contracts";
import { useEffect, useMemo, useRef, useState } from "react";
import { type AyahRef, type Book, arabicNumber, juzOfPage } from "@/lib/mushaf/book";
import { type Place, createSearch } from "@/lib/mushaf/search";
import Sheet from "../Sheet";
import { SearchIcon } from "./icons";

export interface IndexSheetProps {
  open: boolean;
  onClose: () => void;
  book: Book;
  surahs: readonly Surah[];
  /** The surah on the open page; the list opens at it. */
  current: number;
  onGo: (page: number, ayah: AyahRef | null) => void;
}

/** The index of the mushaf: surahs, juz, and a search that takes names, ayat and pages. */
export default function IndexSheet({ open, onClose, book, surahs, current, onGo }: IndexSheetProps) {
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<"surah" | "juz">("surah");
  const listRef = useRef<HTMLDivElement>(null);
  const search = useMemo(() => createSearch(surahs), [surahs]);
  const everything = useMemo<Place[]>(
    () =>
      kind === "surah"
        ? surahs.map((s) => ({ kind: "surah", surah: s.number }))
        : book.juz.map((_, i) => ({ kind: "juz", juz: i + 1 })),
    [kind, surahs, book],
  );
  const places = search(query) ?? everything;
  const close = () => {
    setQuery("");
    onClose();
  };

  useEffect(() => {
    if (!open) return;
    const list = listRef.current;
    const row = list?.querySelector<HTMLElement>(`[data-surah="${current}"]`);
    if (list && row) list.scrollTop = row.offsetTop - list.offsetTop - 120;
  }, [open, current]);

  const row = (p: Place) => {
    const surah = "surah" in p ? surahs[p.surah - 1]! : null;
    let page: number;
    let ayah: AyahRef | null = null;
    let number = "";
    let name = "";
    let note = "";
    let arabic = "";
    if (p.kind === "surah") {
      ayah = { s: p.surah, a: 1 };
      page = book.pageOf(p.surah, 1);
      number = String(p.surah);
      name = surah!.nameTransliterated;
      note = `${surah!.ayahCount} ayat`;
      arabic = surah!.nameArabic;
    } else if (p.kind === "ayah") {
      ayah = { s: p.surah, a: p.ayah };
      page = book.pageOf(p.surah, p.ayah);
      number = String(p.ayah);
      name = `${surah!.nameTransliterated}, ayah ${p.ayah}`;
      arabic = surah!.nameArabic;
    } else if (p.kind === "juz") {
      const [s, a] = book.juz[p.juz - 1]!;
      ayah = { s, a };
      page = book.pageOf(s, a);
      number = String(p.juz);
      name = `Juz ${p.juz}`;
      note = `from ${surahs[s - 1]!.nameTransliterated} ${a}`;
      arabic = `الجزء ${arabicNumber(p.juz)}`;
    } else {
      page = p.page;
      name = `Page ${p.page}`;
      note = `juz ${juzOfPage(p.page)}`;
    }
    return (
      <button
        key={`${p.kind}-${number || page}-${ayah?.s ?? ""}`}
        type="button"
        className="fr"
        data-surah={p.kind === "surah" ? p.surah : undefined}
        onClick={() => {
          setQuery("");
          onGo(page, ayah);
        }}
      >
        <span className="k">{number}</span>
        <span>
          {name}
          {note && <small>{note}</small>}
        </span>
        <span className="ar" lang="ar">
          {arabic}
        </span>
        <span className="p">{page}</span>
      </button>
    );
  };

  return (
    <Sheet open={open} onClose={close} title="Index" titleArabic="فهرس السور" closeLabel="Close" tall>
      <div className="mushaf-index">
        <div className="find">
          <SearchIcon />
          <input
            type="search"
            autoComplete="off"
            aria-label="Find a surah, ayah, page or juz"
            placeholder="Surah, 67:5, page 582 or juz 30"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <div className="kinds" role="group" aria-label="List">
          <button type="button" aria-pressed={kind === "surah"} onClick={() => setKind("surah")}>
            Surahs
          </button>
          <button type="button" aria-pressed={kind === "juz"} onClick={() => setKind("juz")}>
            Juz
          </button>
        </div>
        <div ref={listRef} className="list">
          {open && places.map(row)}
          {places.length === 0 && <p className="none">Nothing matches. Try a surah name, 67:5, page 582 or juz 30.</p>}
        </div>
      </div>
    </Sheet>
  );
}
