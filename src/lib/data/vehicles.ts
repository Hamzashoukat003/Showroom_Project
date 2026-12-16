import "server-only";
import type { Vehicle } from "@/lib/types";
import { matches, PAGE_SIZE, sortVehicles, type Filters, type SortKey } from "./filters";
import { sampleVehicles } from "./sample-vehicles";
import { fetchStock, fetchVehicle, isLive } from "./showroom-api";

/* The only way public pages read vehicles: live stock when a showroom is configured, samples otherwise. */

const isPublic = (v: Vehicle) => v.status === "Published" || v.status === "Reserved";

async function listed(): Promise<Vehicle[]> {
  return isLive ? fetchStock() : sampleVehicles.filter(isPublic);
}

/**
 * The live list has no inspections, so cards about to be shown pick theirs up from the car's own record.
 * If that lookup fails the card only loses its badge; it must not take the whole list down.
 */
async function withInspection(cars: Vehicle[]) {
  if (!isLive) return cars;
  return Promise.all(cars.map(async (v) => ({ ...v, inspection: (await fetchVehicle(v.slug).catch(() => null))?.inspection ?? null })));
}

export async function searchVehicles(filters: Filters, sort: SortKey, page: number) {
  const all = sortVehicles((await listed()).filter((v) => matches(v, filters)), sort);
  const pages = Math.max(1, Math.ceil(all.length / PAGE_SIZE));
  const current = Math.min(page, pages);
  return { items: await withInspection(all.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE)), total: all.length, pages, page: current };
}

export async function getVehicle(slug: string): Promise<Vehicle | null> {
  return isLive ? fetchVehicle(slug) : ((await listed()).find((v) => v.slug === slug) ?? null);
}

export async function getListings() {
  return (await listed()).map(({ slug, updatedOn }) => ({ slug, updatedOn }));
}

export async function getFeatured(limit: number) {
  return withInspection(sortVehicles((await listed()).filter((v) => v.featured), "newest").slice(0, limit));
}

/** Cars added in the last few days, or the latest cars when nothing is that recent. */
export async function getNewArrivals(limit = 24) {
  const all = sortVehicles(await listed(), "newest");
  const recent = all.filter((v) => v.isNew);
  return withInspection((recent.length ? recent : all).slice(0, limit));
}

export async function getSimilar(v: Vehicle, limit = 3) {
  const score = (o: Vehicle) => (o.body === v.body ? 3 : 0) + (o.make === v.make ? 2 : 0) - Math.abs(o.price - v.price) / v.price;
  const others = (await listed()).filter((o) => o.id !== v.id).sort((a, b) => score(b) - score(a));
  return withInspection(others.slice(0, limit));
}

export type Facets = {
  /** make -> model -> variants */
  makes: Record<string, Record<string, string[]>>;
  cities: string[];
  registered: string[];
  years: number[];
  bodies: { body: string; count: number }[];
  /** Filters and sorts that the stock has data for; the rest are not offered. */
  has: { condition: boolean; featured: boolean; updated: boolean };
  total: number;
};

const unique = <T,>(list: (T | null)[]) => [...new Set(list)].filter((x): x is T => x !== null);

export async function getFacets(): Promise<Facets> {
  const list = await listed();
  const makes: Facets["makes"] = {};
  const bodies = new Map<string, number>();
  for (const v of list) {
    const variants = ((makes[v.make] ??= {})[v.model] ??= []);
    if (v.variant && !variants.includes(v.variant)) variants.push(v.variant);
    if (v.body) bodies.set(v.body, (bodies.get(v.body) ?? 0) + 1);
  }
  return {
    makes: Object.fromEntries(Object.entries(makes).sort(([a], [b]) => a.localeCompare(b))),
    cities: unique(list.map((v) => v.city)).sort(),
    registered: unique(list.map((v) => v.registeredIn)).sort(),
    years: unique(list.map((v) => v.year)).sort((a, b) => b - a),
    bodies: [...bodies].map(([body, count]) => ({ body, count })).sort((a, b) => b.count - a.count),
    has: {
      condition: unique(list.map((v) => v.condition)).length > 1,
      featured: list.some((v) => v.featured),
      updated: list.some((v) => v.updatedOn !== v.publishedOn),
    },
    total: list.length,
  };
}
