import type { Vehicle } from "@/lib/types";

export const FILTER_KEYS = ["q", "make", "model", "variant", "minPrice", "maxPrice", "minYear", "maxYear", "maxKm", "fuel", "transmission", "body", "engine", "city", "registered", "condition", "featured"] as const;
export type FilterKey = (typeof FILTER_KEYS)[number];
export type Filters = Partial<Record<FilterKey, string>>;

export const SORTS = {
  newest: "Newest first",
  "price-asc": "Price: low to high",
  "price-desc": "Price: high to low",
  mileage: "Lowest mileage",
  updated: "Recently updated",
} as const;
export type SortKey = keyof typeof SORTS;

export const ENGINE_BANDS: Record<string, [label: string, min: number, max: number]> = {
  "0-1300": ["Up to 1,300 cc", 0, 1300],
  "1301-1800": ["1,301 to 1,800 cc", 1301, 1800],
  "1801-2500": ["1,801 to 2,500 cc", 1801, 2500],
  "2501-9999": ["Over 2,500 cc", 2501, 9999],
};

export const PAGE_SIZE = 9;

export type RawSearch = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)?.trim() || undefined;

export function parseSearch(raw: RawSearch) {
  const filters: Filters = {};
  for (const key of FILTER_KEYS) {
    const value = one(raw[key]);
    if (value) filters[key] = value;
  }
  const sortRaw = one(raw.sort);
  const sort: SortKey = sortRaw && Object.hasOwn(SORTS, sortRaw) ? (sortRaw as SortKey) : "newest";
  const page = Math.max(1, Math.floor(Number(one(raw.page))) || 1);
  return { filters, sort, page };
}

/** Builds a /cars URL, dropping empty values so shared links stay short. */
export function carsUrl(filters: Filters, sort: SortKey = "newest", page = 1) {
  const p = new URLSearchParams();
  for (const key of FILTER_KEYS) if (filters[key]) p.set(key, filters[key]);
  if (sort !== "newest") p.set("sort", sort);
  if (page > 1) p.set("page", String(page));
  const qs = p.toString();
  return qs ? `/cars?${qs}` : "/cars";
}

/** A non-numeric value in the URL is ignored rather than hiding every car. */
const num = (v: string | undefined) => (v && Number.isFinite(Number(v)) ? Number(v) : undefined);

export function matches(v: Vehicle, f: Filters) {
  const eq = (a: string | null, b?: string) => !b || a?.toLowerCase() === b.toLowerCase();
  const minPrice = num(f.minPrice);
  const maxPrice = num(f.maxPrice);
  const minYear = num(f.minYear);
  const maxYear = num(f.maxYear);
  const maxKm = num(f.maxKm);
  if (f.q) {
    const text = `${v.year} ${v.make} ${v.model} ${v.variant} ${v.body} ${v.city} ${v.registeredIn} ${v.color} ${v.fuel}`.toLowerCase();
    if (!f.q.toLowerCase().split(/\s+/).every((w) => text.includes(w))) return false;
  }
  const band = f.engine && Object.hasOwn(ENGINE_BANDS, f.engine) ? ENGINE_BANDS[f.engine] : undefined;
  if (band && (v.engineCc === null || v.engineCc < band[1] || v.engineCc > band[2])) return false;
  return (
    eq(v.make, f.make) &&
    eq(v.model, f.model) &&
    eq(v.variant, f.variant) &&
    eq(v.fuel, f.fuel) &&
    eq(v.transmission, f.transmission) &&
    eq(v.body, f.body) &&
    eq(v.city, f.city) &&
    eq(v.registeredIn, f.registered) &&
    eq(v.condition, f.condition) &&
    (f.featured !== "1" || v.featured) &&
    (minPrice === undefined || v.price >= minPrice) &&
    (maxPrice === undefined || v.price <= maxPrice) &&
    (minYear === undefined || v.year >= minYear) &&
    (maxYear === undefined || v.year <= maxYear) &&
    (maxKm === undefined || (v.mileageKm !== null && v.mileageKm <= maxKm))
  );
}

const compare: Record<SortKey, (a: Vehicle, b: Vehicle) => number> = {
  newest: (a, b) => b.publishedOn.localeCompare(a.publishedOn),
  "price-asc": (a, b) => a.price - b.price,
  "price-desc": (a, b) => b.price - a.price,
  mileage: (a, b) => (a.mileageKm ?? Infinity) - (b.mileageKm ?? Infinity) || 0,
  updated: (a, b) => b.updatedOn.localeCompare(a.updatedOn),
};

export const sortVehicles = (list: Vehicle[], sort: SortKey) => [...list].sort(compare[sort]);

export const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
