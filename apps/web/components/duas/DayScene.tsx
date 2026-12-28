"use client";

import { type CSSProperties, useEffect, useMemo, useRef, useState } from "react";
import { type Collection, DAY, type DuaSet, countOf, momentAt } from "@/lib/duas/collection";
import { type Sky, drawSky, momentPoint } from "@/lib/duas/sky";

export interface DaySceneProps {
  collection: Collection;
  dark: boolean;
  onRead: (set: DuaSet) => void;
  onList: (set: DuaSet) => void;
}

/** The moments of the day along the path of the sun, or the moon at night, over the edge of the earth. */
export default function DayScene({ collection, dark, onRead, onList }: DaySceneProps) {
  const ref = useRef<HTMLElement>(null);
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const [at, setAt] = useState(() => momentAt(new Date()));

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new ResizeObserver(() => {
      if (el.clientWidth > 0) setSize({ width: el.clientWidth, height: el.clientHeight });
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const sky = useMemo(() => size && drawSky(size.width, size.height), [size]);
  const moment = DAY[at]!;
  const set = collection.sets.get(moment.id)!;

  return (
    <section className="day" ref={ref} aria-label="Duas for the moments of the day">
      {sky && size && <SkyDrawing sky={sky} dark={dark} orb={momentPoint(at, size.width, size.height)} />}
      {size &&
        DAY.map((m, i) => {
          const { x, y } = momentPoint(i, size.width, size.height);
          const side = x < 90 ? "start" : x > size.width - 90 ? "end" : undefined;
          return (
            <button
              key={m.id}
              type="button"
              className="moment"
              style={{ left: x, top: y } as CSSProperties}
              data-side={side}
              data-half={i < DAY.length / 2 ? "first" : "second"}
              data-end={i === 0 || i === DAY.length - 1 || undefined}
              data-low={(i !== 3 && i !== 4) || undefined}
              data-near={Math.abs(i - at) === 1 || undefined}
              aria-pressed={i === at}
              aria-label={m.name}
              onClick={() => setAt(i)}
            >
              <span aria-hidden="true">{m.name}</span>
            </button>
          );
        })}
      <div className="chosen">
        <h2>{moment.name}</h2>
        <p>
          {moment.note} {countOf(set.duas.length)}.
        </p>
        <button type="button" className="go" onClick={() => onRead(set)}>
          Begin
        </button>
        <button type="button" className="all" onClick={() => onList(set)}>
          See the list
        </button>
      </div>
    </section>
  );
}

function SkyDrawing({ sky, dark, orb }: { sky: Sky; dark: boolean; orb: { x: number; y: number } }) {
  const { width, height, earth, edge } = sky;
  const dots = (list: Sky["stars"]) => list.map((d, i) => <circle key={i} cx={d.x} cy={d.y} r={d.r} opacity={d.alpha} />);
  return (
    <svg className="sky" viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
      <defs>
        <linearGradient id="duas-sky" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="var(--bg)" />
          <stop offset=".75" stopColor="var(--d-sky)" />
          <stop offset="1" stopColor="var(--d-sky)" />
        </linearGradient>
        <radialGradient id="duas-halo">
          <stop offset={earth.r / (earth.r + sky.haloDepth)} stopColor="var(--d-halo)" stopOpacity=".52" />
          <stop offset="1" stopColor="var(--d-halo)" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="duas-earth" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="var(--d-limb)" />
          <stop offset="1" stopColor="var(--bg)" />
        </linearGradient>
        <radialGradient id="duas-glow">
          <stop offset="0" stopColor="var(--d-orb)" stopOpacity=".5" />
          <stop offset="1" stopColor="var(--d-orb)" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width={width} height={height} fill="url(#duas-sky)" />
      {dark && <g fill="#fff">{dots(sky.stars)}</g>}
      <circle cx={earth.x} cy={earth.y} r={earth.r + sky.haloDepth} fill="url(#duas-halo)" />
      <circle cx={earth.x} cy={earth.y} r={earth.r} fill="var(--bg)" />
      <path d={`${edge}V${height}H0Z`} fill="url(#duas-earth)" />
      <path d={edge} fill="none" stroke="var(--d-edge)" strokeWidth="1.6" />
      <g fill="var(--d-land)">{dots(sky.towns)}</g>
      <path d={sky.path} fill="none" stroke="var(--d-dot)" strokeWidth="1.5" opacity=".6" />
      <g className="orb" style={{ transform: `translate(${orb.x}px,${orb.y}px)` }}>
        <circle r="62" fill="url(#duas-glow)" />
        <circle r="17" fill="var(--d-orb)" />
        {dark ? (
          <g fill="#d6cdac">
            <circle cx="-5" cy="-4" r="3.4" />
            <circle cx="5" cy="5" r="4.4" />
            <circle cx="6" cy="-7" r="2" />
          </g>
        ) : (
          <circle r="17" fill="none" stroke="#fff" strokeOpacity=".6" strokeWidth="2" />
        )}
      </g>
    </svg>
  );
}
