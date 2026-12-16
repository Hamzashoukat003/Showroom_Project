const grouped = new Intl.NumberFormat("en-US");
const trim = (n: number) => Number(n.toFixed(3)).toString();

/** 14500000 -> "PKR 1.45 crore". The way prices are spoken in Pakistan. */
export function pkrShort(n: number) {
  const sign = n < 0 ? "-" : "";
  const v = Math.abs(n);
  if (v >= 1e7) return `${sign}PKR ${trim(v / 1e7)} crore`;
  if (v >= 1e5) return `${sign}PKR ${trim(v / 1e5)} lakh`;
  return `${sign}PKR ${grouped.format(v)}`;
}

export const pkrFull = (n: number) => `PKR ${grouped.format(n)}`;
export const km = (n: number | null) => (n === null ? "Mileage not stated" : `${grouped.format(n)} km`);

export function shortDate(iso: string) {
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(iso));
}

export function engineLabel(v: { engineCc: number | null; batteryKwh: number | null }) {
  if (v.engineCc) return `${grouped.format(v.engineCc)} cc`;
  if (v.batteryKwh) return `${v.batteryKwh} kWh`;
  return null;
}

const exact = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
/** 5246400 -> "5,246,400". For tables of money, where the column heading says PKR and every rupee counts. */
export const amount = (n: number) => exact.format(n);
