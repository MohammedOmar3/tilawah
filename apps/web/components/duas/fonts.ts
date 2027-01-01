import { Amiri, Cormorant_Garamond } from "next/font/google";

// Only this section needs these, so they are not loaded with the live page.
const serif = Cormorant_Garamond({
  variable: "--font-duas-serif",
  weight: ["500", "600"],
  style: ["normal", "italic"],
  subsets: ["latin", "latin-ext"], // the transliteration's ā, ḥ and ʿ
  display: "swap",
  preload: false,
});
const hadith = Amiri({
  variable: "--font-duas-arabic",
  weight: "400",
  subsets: ["arabic"],
  display: "swap",
  preload: false,
});

export const fontClasses = `${serif.variable} ${hadith.variable}`;
