// The page's ornaments, drawn here so they follow the theme's colours.

const CELL = 40;
const SIZE = CELL * 3;

/** An eight-pointed star: two squares, one turned by 45 degrees. */
function star(cx: number, cy: number, r: number, style: string): string {
  const square = (turn: number) =>
    [0, 1, 2, 3]
      .map((i) => {
        const t = ((i * 90 + turn) * Math.PI) / 180;
        return `${i ? "L" : "M"}${(cx + r * Math.cos(t)).toFixed(2)} ${(cy + r * Math.sin(t)).toFixed(2)}`;
      })
      .join("") + "Z";
  return `<path d="${square(0)}${square(45)}" ${style}/>`;
}

/** The illuminated border, as a border-image that repeats along the page's edges. */
export function frameImage(colours: { ground: string; gold: string; paper: string }): string {
  const { ground, gold, paper } = colours;
  let art = `<rect width="${SIZE}" height="${SIZE}" fill="${ground}"/><rect x="${CELL}" y="${CELL}" width="${CELL}" height="${CELL}" fill="${paper}"/>`;
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) {
      if (i === 1 && j === 1) continue;
      const x = i * CELL + CELL / 2;
      const y = j * CELL + CELL / 2;
      const corner = i !== 1 && j !== 1;
      if (!corner) {
        const d =
          j !== 1
            ? `M${x - 20} ${y}L${x} ${y - 13}L${x + 20} ${y}L${x} ${y + 13}Z`
            : `M${x} ${y - 20}L${x - 13} ${y}L${x} ${y + 20}L${x + 13} ${y}Z`;
        art += `<path d="${d}" fill="none" stroke="${gold}" stroke-width="1.1"/>`;
      }
      art += star(x, y, corner ? 15 : 9.5, `fill="${ground}" stroke="${gold}" stroke-width="1.5"`);
      art += star(x, y, corner ? 8 : 4, `fill="${gold}"`);
    }
  }
  const line = `fill="none" stroke="${gold}" stroke-width="3"`;
  art += `<rect x="1.5" y="1.5" width="${SIZE - 3}" height="${SIZE - 3}" ${line}/>`;
  art += `<rect x="${CELL - 2}" y="${CELL - 2}" width="${CELL + 4}" height="${CELL + 4}" ${line}/>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}" viewBox="0 0 ${SIZE} ${SIZE}">${art}</svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

/** The panel behind a surah's name. */
export const CARTOUCHE = `<svg viewBox="0 0 400 44" preserveAspectRatio="none" aria-hidden="true"><path d="M2 4H398V40H2Z" fill="var(--orn)" fill-opacity=".13" stroke="var(--orn-2)" stroke-width="1.5" vector-effect="non-scaling-stroke"/><path d="M58 6.5H342C354 6.5 354 22 368 22C354 22 354 37.5 342 37.5H58C46 37.5 46 22 32 22C46 22 46 6.5 58 6.5Z" fill="var(--paper)" stroke="var(--orn-2)" stroke-width="1.2" vector-effect="non-scaling-stroke"/></svg>`;
