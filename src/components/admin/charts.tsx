"use client";

import { useEffect, useRef, useState } from "react";
import { pkrShort } from "@/lib/format";

type Series = { label: string; color: string; values: number[] };

const H = 240;
const PAD = { top: 20, right: 8, bottom: 28, left: 56 };

/** 4px rounded at the value's end, square at the zero line. Losses hang below it. */
const column = (x: number, y: number, w: number, h: number, down = false) => {
  const r = Math.min(4, h);
  if (down) return `M${x} ${y} V${y + h - r} Q${x} ${y + h} ${x + r} ${y + h} H${x + w - r} Q${x + w} ${y + h} ${x + w} ${y + h - r} V${y} Z`;
  return `M${x} ${y + h} V${y + r} Q${x} ${y} ${x + r} ${y} H${x + w - r} Q${x + w} ${y} ${x + w} ${y + r} V${y + h} Z`;
};

function niceStep(range: number) {
  const raw = range / 4;
  const mag = 10 ** Math.floor(Math.log10(raw));
  return [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw)!;
}

const axis = (n: number) => (n === 0 ? "0" : Math.abs(n) >= 1e7 ? `${+(n / 1e7).toFixed(2)} cr` : `${+(n / 1e5).toFixed(1)} lakh`);

/** Monthly columns for one or two PKR series. Hover, tap or tab through months for exact values. */
export function ColumnChart({ labels, series, caption, period = "Month" }: { labels: string[]; series: Series[]; caption: string; period?: string }) {
  const [active, setActive] = useState<number | null>(null);
  // Drawn at the container's real width, so labels stay readable on phones.
  const box = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(560);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const o = new ResizeObserver(([e]) => {
      // Very wide screens use a larger base text size (globals.css). Dividing by it makes the chart grow too.
      const zoom = parseFloat(getComputedStyle(document.documentElement).fontSize) / 16 || 1;
      setW(Math.max(260, Math.round(e.contentRect.width / zoom)));
    });
    o.observe(el);
    return () => o.disconnect();
  }, []);
  const all = series.flatMap((s) => s.values);
  const max = Math.max(...all, 0);
  const min = Math.min(...all, 0);
  // An empty year still gets a sensible scale.
  const step = niceStep(max - min || 4e5);
  const top = Math.max(Math.ceil(max / step) * step, min < 0 ? 0 : step);
  const bottom = Math.floor(min / step) * step;
  const band = (W - PAD.left - PAD.right) / labels.length;
  const BAR = Math.min(22, Math.floor((band * 0.7) / series.length));
  const plot = H - PAD.top - PAD.bottom;
  const y = (v: number) => PAD.top + (plot * (top - v)) / (top - bottom);
  const group = series.length * BAR + (series.length - 1) * 2;
  const last = labels.length - 1;
  // Name every second (or third…) period when the names do not fit, and leave exact values to the tooltip and table.
  const every = Math.max(1, Math.ceil((Math.max(...labels.map((l) => l.length)) * 6.6 + 10) / band));
  const tight = every > 1;

  return (
    <figure>
      {series.length > 1 && (
        <div className="mb-2 flex gap-5 text-sm">
          {series.map((s) => (
            <span key={s.label} className="inline-flex items-center gap-2">
              <span aria-hidden className="size-3 rounded-xs" style={{ background: s.color }} /> {s.label}
            </span>
          ))}
        </div>
      )}
      <div ref={box} className="relative" onPointerLeave={() => setActive(null)}>
        <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="group" aria-label={caption}>
          {Array.from({ length: Math.round((top - bottom) / step) + 1 }, (_, i) => bottom + i * step).map((v) => (
            <g key={v}>
              <line x1={PAD.left} x2={W - PAD.right} y1={y(v)} y2={y(v)} stroke="var(--color-line)" strokeOpacity={v ? 0.6 : 1} strokeWidth={v || !bottom ? 1 : 2} />
              <text x={PAD.left - 8} y={y(v) + 4} textAnchor="end" fontSize="11.5" fill="var(--color-slate)">
                {axis(v)}
              </text>
            </g>
          ))}
          {labels.map((label, i) => {
            const x0 = PAD.left + band * i;
            const bx = x0 + (band - group) / 2;
            return (
              <g key={label}>
                {active === i && <rect x={x0} y={PAD.top} width={band} height={plot} fill="var(--color-slate)" opacity="0.08" />}
                {series.map((s, j) => (
                  <path key={s.label} d={column(bx + j * (BAR + 2), y(Math.max(s.values[i], 0)), BAR, Math.abs(y(s.values[i]) - y(0)), s.values[i] < 0)} fill={s.color} />
                ))}
                {series.length === 1 && i === last && !tight && (
                  <text x={bx + BAR / 2} y={y(Math.max(series[0].values[i], 0)) - 6} textAnchor="middle" fontSize="12" fontWeight="700" fill="var(--color-ink)">
                    {axis(series[0].values[i])}
                  </text>
                )}
                {(last - i) % every === 0 && (
                  <text x={x0 + band / 2} y={H - 8} textAnchor="middle" fontSize="12" fill="var(--color-slate)">
                    {label}
                  </text>
                )}
                <rect
                  x={x0}
                  y={0}
                  width={band}
                  height={H}
                  fill="transparent"
                  tabIndex={0}
                  role="img"
                  aria-label={`${label}: ${series.map((s) => `${s.label} ${pkrShort(s.values[i])}`).join(", ")}`}
                  onPointerEnter={() => setActive(i)}
                  onPointerDown={() => setActive(i)}
                  onFocus={() => setActive(i)}
                  onBlur={() => setActive(null)}
                />
              </g>
            );
          })}
        </svg>
        {active !== null && (
          <div
            aria-hidden
            className="pointer-events-none absolute top-0 z-10 rounded-md bg-ink px-3 py-2 text-xs whitespace-nowrap text-ivory"
            style={{ left: `${((PAD.left + band * (active + 0.5)) / W) * 100}%`, transform: `translateX(${active > last / 2 ? "-100%" : "0"})` }}
          >
            <p className="font-semibold">{labels[active]}</p>
            {series.map((s) => (
              <p key={s.label} className="mt-1 flex items-center gap-2">
                <span className="size-2.5 rounded-xs" style={{ background: s.color }} />
                {s.label} <strong className="ml-auto pl-3 text-nowrap">{pkrShort(s.values[active])}</strong>
              </p>
            ))}
          </div>
        )}
      </div>
      <details className="mt-2 text-sm">
        <summary className="py-1 text-slate">Show as table</summary>
        <table className="mt-2 w-full text-left">
          <thead>
            <tr className="border-b">
              <th className="py-1.5 font-semibold">{period}</th>
              {series.map((s) => (
                <th key={s.label} className="py-1.5 text-right font-semibold">
                  {s.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {labels.map((l, i) => (
              <tr key={l} className="border-b last:border-0">
                <td className="py-1.5">{l}</td>
                {series.map((s) => (
                  <td key={s.label} className="py-1.5 text-right">
                    {pkrShort(s.values[i])}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}

/** Ranked horizontal bars. Every value is printed, so it needs no separate table. */
export function BarList({ items, unit }: { items: { label: string; value: number }[]; unit: [one: string, many: string] }) {
  const max = Math.max(...items.map((i) => i.value), 1);
  return (
    <ul className="space-y-2.5">
      {items.map((i) => (
        <li key={i.label} title={`${i.label}: ${i.value} ${i.value === 1 ? unit[0] : unit[1]}`} className="grid grid-cols-[6.5rem_1fr] items-center gap-3 text-sm">
          <span className="truncate">{i.label}</span>
          <span className="flex items-center gap-2">
            <span aria-hidden className="h-4 rounded-r-sm bg-slate" style={{ width: `${(i.value / max) * 85}%` }} />
            <span className="font-semibold">{i.value}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}
