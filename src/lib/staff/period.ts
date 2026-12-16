import { today } from "./finance-fields";

/* The reporting period on the accounts page and in its exports, in Pakistan dates. */

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const shift = (key: string, months: number) => {
  const [y, m] = key.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 + months, 1)).toISOString().slice(0, 10);
};
const lastDay = (monthStart: string) => new Date(Date.parse(`${shift(monthStart, 1)}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);

export const PRESETS = { month: "This month", last: "Last month", year: "This year", "12m": "Last 12 months" } as const;
export type Preset = keyof typeof PRESETS;

export function presetRange(p: Preset, now = today()) {
  const month = `${now.slice(0, 8)}01`;
  if (p === "last") return { from: shift(month, -1), to: lastDay(shift(month, -1)) };
  if (p === "year") return { from: `${now.slice(0, 4)}-01-01`, to: now };
  if (p === "12m") return { from: shift(month, -11), to: now };
  return { from: month, to: now };
}

/** A period from the address bar: a preset, or two valid dates in order, at most two years apart. */
export function readPeriod(raw: Record<string, string | string[] | undefined>) {
  const text = (k: string) => (typeof raw[k] === "string" ? raw[k] : "");
  const from = text("from");
  const to = text("to");
  if (ISO.test(from) && ISO.test(to) && !Number.isNaN(Date.parse(from)) && !Number.isNaN(Date.parse(to))) {
    if (from > to) return { ...presetRange("month"), preset: "month" as const, problem: "The start date was after the end date, so this month is shown." };
    if (Date.parse(to) - Date.parse(from) > 731 * 86_400_000) return { ...presetRange("month"), preset: "month" as const, problem: "Choose two years or less. This month is shown." };
    const match = (Object.keys(PRESETS) as Preset[]).find((p) => presetRange(p).from === from && presetRange(p).to === to);
    return { from, to, preset: match ?? null, problem: null };
  }
  const preset = Object.hasOwn(PRESETS, text("p")) ? (text("p") as Preset) : "month";
  return { ...presetRange(preset), preset, problem: null };
}

const monthLabel = (key: string, withYear: boolean) => new Intl.DateTimeFormat("en-GB", { month: "short", ...(withYear && { year: "2-digit" }), timeZone: "UTC" }).format(new Date(`${key}T00:00:00Z`));
const dayLabel = (key: string) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${key}T00:00:00Z`));

/**
 * One point per day for a month or less, otherwise one per month, with the empty ones filled in. The API groups
 * by day up to 62 days; those days are added up into months here so a chart never has 60 thin columns.
 */
export function chartPoints(from: string, to: string, series: { period: string; revenuePkr: string; netProfitPkr: string }[]) {
  const daily = (Date.parse(to) - Date.parse(from)) / 86_400_000 < 31;
  const keys: string[] = [];
  if (daily) for (let d = from; d <= to; d = new Date(Date.parse(`${d}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10)) keys.push(d);
  else for (let m = `${from.slice(0, 8)}01`; m <= to; m = shift(m, 1)) keys.push(m);
  const at = new Map(keys.map((k) => [k, { sales: 0, profit: 0 }]));
  for (const s of series) {
    const k = daily ? s.period.slice(0, 10) : `${s.period.slice(0, 8)}01`;
    const p = at.get(k);
    if (!p) continue;
    p.sales += Number(s.revenuePkr);
    p.profit += Number(s.netProfitPkr);
  }
  const years = new Set(keys.map((k) => k.slice(0, 4))).size > 1;
  return { daily, labels: keys.map((k) => (daily ? dayLabel(k) : monthLabel(k, years))), points: keys.map((k) => at.get(k)!) };
}
