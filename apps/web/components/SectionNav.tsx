"use client";

export type Section = "live" | "quran" | "duas" | "more";

const SECTIONS: readonly { id: Section; label: string; icon: string }[] = [
  {
    id: "live",
    label: "Live",
    icon: "M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18zM3 12h18M12 3c3 3 3.6 6 3.6 9S15 18 12 21c-3-3-3.6-6-3.6-9S9 6 12 3z",
  },
  {
    id: "quran",
    label: "Quran",
    icon: "M12 6.5C10 5 7 4.5 3.5 5v13c3.5-.5 6.5 0 8.5 1.5 2-1.5 5-2 8.5-1.5V5C17 4.5 14 5 12 6.5zM12 6.5v13",
  },
  {
    id: "duas",
    label: "Duas",
    icon: "M5 20.5V11.4C5 7.6 9.6 6.6 12 3.2c2.4 3.4 7 4.4 7 8.2v9.1zM9 20.5v-6.6c0-1.9 2-2.5 3-4.1 1 1.6 3 2.2 3 4.1v6.6",
  },
  { id: "more", label: "More", icon: "M4 7h16M4 12h16M4 17h16" },
];

export interface SectionNavProps {
  current: Section;
  onGo: (section: Section) => void;
}

/** The sections, in the header on wide screens. */
export function SectionLinks({ current, onGo }: SectionNavProps) {
  return (
    <nav aria-label="Sections" className="ml-3.5 hidden gap-0.5 min-[900px]:flex">
      {SECTIONS.map(({ id, label }) => (
        <button
          key={id}
          type="button"
          aria-current={id === current ? "page" : undefined}
          onClick={() => onGo(id)}
          className="h-9 rounded-full px-3.5 text-sm text-ink-2 transition-colors hover:bg-gold-wash hover:text-ink aria-[current=page]:bg-gold-wash aria-[current=page]:font-semibold aria-[current=page]:text-gold"
        >
          {label}
        </button>
      ))}
    </nav>
  );
}

/** The sections, as tabs at the bottom of a phone. */
export function SectionTabs({ current, onGo }: SectionNavProps) {
  return (
    <nav
      aria-label="Sections"
      className="fixed inset-x-0 bottom-0 z-[6] grid grid-cols-4 border-t border-line bg-surface-glass px-3 pt-1 pb-[calc(env(safe-area-inset-bottom,0px)+4px)] backdrop-blur-[22px] min-[900px]:hidden"
    >
      {SECTIONS.map(({ id, label, icon }) => (
        <button
          key={id}
          type="button"
          aria-current={id === current ? "page" : undefined}
          onClick={() => onGo(id)}
          className="grid h-[50px] place-content-center place-items-center gap-[3px] rounded-[14px] text-[11.5px] text-ink-2 aria-[current=page]:font-semibold aria-[current=page]:text-gold"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            className="size-[21px]"
          >
            <path d={icon} />
          </svg>
          {label}
        </button>
      ))}
    </nav>
  );
}
