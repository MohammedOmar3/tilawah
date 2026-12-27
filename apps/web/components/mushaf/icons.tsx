import type { ReactNode } from "react";

const Line = ({ children, className = "" }: { children: ReactNode; className?: string }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    className={className}
  >
    {children}
  </svg>
);

export const PlayIcon = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M8 5.5v13l11-6.5z" />
  </svg>
);
export const PauseIcon = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M7 5.5h3.5v13H7zM13.5 5.5H17v13h-3.5z" />
  </svg>
);
export const PreviousIcon = () => (
  <Line>
    <path d="M18 6.5v11L9.5 12zM6 6.5v11" />
  </Line>
);
export const NextIcon = () => (
  <Line>
    <path d="M6 6.5v11l8.5-5.5zM18 6.5v11" />
  </Line>
);
export const DownIcon = () => (
  <Line>
    <path d="M7 10l5 5 5-5" />
  </Line>
);
export const TickIcon = () => (
  <Line>
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </Line>
);
export const SearchIcon = () => (
  <Line>
    <circle cx="11" cy="11" r="7" />
    <path d="M20 20l-4-4" />
  </Line>
);
