import type { Tone } from "@/components/ui/badge";

/* Sales, payments and car costs as the showroom database stores them, with the words staff see. */

export const SALE_STATUSES = { draft: "Draft", finalized: "Finalised", cancelled: "Cancelled" } as const;
export type SaleStatus = keyof typeof SALE_STATUSES;
export const SALE_TONE: Record<SaleStatus, Tone> = { draft: "warn", finalized: "good", cancelled: "neutral" };

export const PAYMENT_KINDS = { token: "Token", advance: "Advance", instalment: "Instalment", final: "Full or final payment", refund: "Refund to the buyer" } as const;
export const PAYMENT_METHODS = { cash: "Cash", bank_transfer: "Bank transfer", cheque: "Cheque", card: "Card", other: "Other" } as const;
export const EXPENSE_CATEGORIES = { repair: "Repair", maintenance: "Maintenance", detailing: "Detailing", transport: "Transport", registration: "Registration or transfer", commission: "Commission", other: "Other" } as const;

/** The plain amount the API stores, from what staff type: "4,250,000" or "4250000.50". Null when it is not a positive amount. */
export function readMoney(v: string) {
  const s = v.replace(/[,\s]/g, "");
  if (!/^\d{1,12}(\.\d{1,2})?$/.test(s) || Number(s) <= 0) return null;
  return s;
}

const TZ = "Asia/Karachi";
/** Today in Pakistan, as YYYY-MM-DD. */
export const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date());

/**
 * The API sends a calendar date as the instant it starts in Pakistan ("2026-12-13T19:00:00.000Z" is 14 December),
 * or as YYYY-MM-DD. Both become YYYY-MM-DD here.
 */
export const day = (v: string) => (/^\d{4}-\d{2}-\d{2}$/.test(v) ? v : new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date(v)));
export const showDay = (v: string) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${day(v)}T00:00:00Z`));

/** A date staff may enter for money already paid or spent: not in the future, and not absurdly old. */
export function pastDay(v: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v) || Number.isNaN(Date.parse(`${v}T00:00:00Z`))) return "Choose a date";
  if (v > today()) return "This date has not come yet";
  if (v < "2000-01-01") return "Check the year";
  return null;
}

const ONES = ["", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
const small = (n: number): string => (n < 20 ? ONES[n] : `${TENS[Math.floor(n / 10)]}${n % 10 ? `-${ONES[n % 10]}` : ""}`);
const hundreds = (n: number) => [n >= 100 && `${ONES[Math.floor(n / 100)]} hundred`, n % 100 && small(n % 100)].filter(Boolean).join(" ");

/** 7050000.5 -> "Rupees seventy lakh fifty thousand and fifty paisa only", counted in crore and lakh as in Pakistan. */
export function rupeesInWords(amount: number) {
  const rupees = Math.floor(amount);
  const paisa = Math.round((amount - rupees) * 100);
  const parts: string[] = [];
  let n = rupees;
  const crore = Math.floor(n / 1e7);
  n %= 1e7;
  if (crore) parts.push(`${crore >= 1000 ? rupeesInWords(crore).replace(/^Rupees | only$/g, "") : hundreds(crore)} crore`);
  for (const [size, name] of [[1e5, "lakh"], [1e3, "thousand"]] as const) {
    const k = Math.floor(n / size);
    n %= size;
    if (k) parts.push(`${small(k)} ${name}`);
  }
  if (n) parts.push(hundreds(n));
  const words = parts.join(" ") || "zero";
  return `Rupees ${words}${paisa ? ` and ${small(paisa)} paisa` : ""} only`;
}
