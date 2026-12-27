import type { ReactNode } from "react";
import { Mark, MoonIcon, SlidersIcon, SunIcon } from "./icons";

export interface TopBarProps {
  /** The presence pill, on the live page. */
  presence: ReactNode;
  /** The sections, on wide screens. */
  nav: ReactNode;
  onBrand: () => void;
  /** The page navigation has the middle of the bar, so on small screens the name makes room. */
  compact: boolean;
  dark: boolean;
  onToggleTheme: () => void;
  onOpenSettings: () => void;
}

const iconButton =
  "glass grid size-[38px] place-items-center rounded-full text-ink-2 transition-colors hover:border-line-strong hover:text-ink";

export default function TopBar({ presence, nav, onBrand, compact, dark, onToggleTheme, onOpenSettings }: TopBarProps) {
  return (
    <header className="pointer-events-none fixed inset-x-0 top-0 z-[5] flex items-center justify-between gap-3 px-[max(16px,3vw)] pt-[calc(env(safe-area-inset-top,0px)+12px)] pb-2 *:pointer-events-auto min-[900px]:grid min-[900px]:grid-cols-[1fr_auto_1fr]">
      <div className="flex min-w-0 items-center">
        <h1 className="m-0">
          <button type="button" onClick={onBrand} className="flex items-center gap-2.5 rounded-full">
            <Mark />
            <span
              className={`text-[12.5px] font-semibold tracking-[0.22em] uppercase ${compact ? "max-[699px]:sr-only" : "max-[520px]:sr-only"}`}
            >
              Tilawah
            </span>
            <span className="sr-only">: more</span>
          </button>
        </h1>
        {nav}
      </div>
      {presence}
      <div className="col-start-3 flex gap-2 justify-self-end">
        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={dark ? "Switch to Fajr (light)" : "Switch to Night (dark)"}
          className={iconButton}
        >
          {dark ? <MoonIcon /> : <SunIcon />}
        </button>
        <button type="button" onClick={onOpenSettings} aria-label="Settings" className={iconButton}>
          <SlidersIcon />
        </button>
      </div>
    </header>
  );
}
