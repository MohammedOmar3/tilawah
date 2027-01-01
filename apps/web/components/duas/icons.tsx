import type { ReactNode } from "react";

const icon = (children: ReactNode) =>
  function Icon() {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        {children}
      </svg>
    );
  };

export const SearchIcon = icon(
  <>
    <circle cx="11" cy="11" r="6.5" />
    <path d="m16 16 4.5 4.5" />
  </>,
);
export const CloseIcon = icon(<path d="m6 6 12 12M18 6 6 18" />);
export const BackIcon = icon(<path d="m14.5 5-7 7 7 7" />);
export const NextIcon = icon(<path d="m9.5 5 7 7-7 7" />);
export const SavedIcon = icon(<path d="M6.5 4h11v16l-5.5-4-5.5 4Z" />);
export const TextIcon = icon(<path d="M3 18 8.2 6h.6L14 18M4.9 14h7.2M15 18l3-7h.4l3 7M16 15.8h4.2" />);
export const PlayIcon = icon(<path className="solid" d="M8 5.5v13l10.5-6.5Z" />);
export const StopIcon = icon(<path className="solid" d="M7 7h10v10H7Z" />);
export const CopyIcon = icon(
  <>
    <rect x="8.5" y="8.5" width="11" height="11" rx="2.5" />
    <path d="M15.5 8.5V7A2.5 2.5 0 0 0 13 4.5H7A2.5 2.5 0 0 0 4.5 7v6A2.5 2.5 0 0 0 7 15.5h1.5" />
  </>,
);
