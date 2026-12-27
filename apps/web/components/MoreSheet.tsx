import Link from "next/link";
import Sheet from "./Sheet";

const PLANNED = [
  { name: "Duas", note: "A searchable collection" },
  { name: "How to pray", note: "A step by step guide" },
  { name: "How to perform umrah", note: "A step by step guide" },
  { name: "Developers", note: "Open source code and data" },
  { name: "Support Tilawah", note: "Run on donations" },
] as const;

/** Where the rest of Tilawah will live. */
export default function MoreSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="More"
      subtitle="Where the rest of Tilawah will live."
      closeLabel="Close"
    >
      <ul className="m-0 list-none p-0">
        {PLANNED.map((x) => (
          <li key={x.name} className="grid grid-cols-[1fr_auto] items-center gap-3 border-t border-line py-3">
            <span>
              <b className="block text-[14.5px] font-semibold">{x.name}</b>
              <small className="text-[13px] text-ink-2">{x.note}</small>
            </span>
            <span className="rounded-full bg-bg-2 px-2.5 py-[3px] text-xs text-ink-2">Planned</span>
          </li>
        ))}
      </ul>
      <p className="m-0 border-t border-line pt-3 text-[13px] text-ink-2">
        <Link href="/privacy" className="underline decoration-line-strong underline-offset-4 hover:text-ink">
          Privacy and credits
        </Link>
      </p>
    </Sheet>
  );
}
