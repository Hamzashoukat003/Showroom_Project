import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import type { BodyType, FuelType, Transmission, Vehicle } from "@/lib/types";
import { toInspection } from "@/lib/inspection";
import { slugify } from "./filters";

/*
 * The live showroom: the public API of the AUTONEX system that owns the Supabase database.
 * It returns public fields only (no costs, chassis or engine numbers, or internal notes),
 * and turns every inquiry into a customer and a lead. Called from the server only.
 */

const base = process.env.SHOWROOM_API_URL?.replace(/\/$/, "");
const domain = process.env.SHOWROOM_DOMAIN;
const media = process.env.SHOWROOM_MEDIA_URL?.replace(/\/$/, "");

/** Both are needed. Setting only one is a mistake, so it fails instead of quietly showing sample cars. */
export const isLive = Boolean(base || domain);
if (isLive && !(base && domain)) throw new Error("Set both SHOWROOM_API_URL and SHOWROOM_DOMAIN, or neither.");

const NEW_FOR_DAYS = 10;
/** Staff changes expire this tag, so the website follows at once. Changes made elsewhere show within minutes. */
export const SHOWROOM_TAG = "showroom";

export type ApiCard = {
  id: string;
  status: "available" | "reserved";
  make: string;
  model: string;
  variant: string | null;
  modelYear: number;
  registrationCity: string | null;
  mileageKm: number | null;
  engineCc: number | null;
  fuel: string | null;
  transmission: string | null;
  bodyType: string | null;
  pricePkr: string;
  summary: string | null;
  coverPath: string | null;
  exteriorColor: string | null;
};
type ApiDetail = ApiCard & {
  registrationYear: number | null;
  description: string | null;
  features: string[] | null;
  images: { path: string; kind: string }[];
  inspection: { summary: string | null; approvedAt: string; panels: Record<string, string>; checks: Record<string, string> } | null;
};
type ApiSite = {
  name: string;
  branding: {
    logoPath: string | null;
    tagline: string | null;
    phone: string | null;
    whatsapp: string | null;
    email: string | null;
    address: string | null;
    city: string | null;
    socialLinks: Record<string, string> | null;
    seoTitle: string | null;
    seoDescription: string | null;
  } | null;
};

export async function showroomRequest(path: string, init?: RequestInit) {
  return fetch(base + path, {
    ...init,
    // "use cache" below is the only cache. Without this, Next also keeps responses on disk between builds.
    cache: "no-store",
    // For an upload, fetch sets the multipart type and boundary itself.
    headers: { ...(!(init?.body instanceof FormData) && { "content-type": "application/json" }), ...init?.headers, "x-tenant-host": domain! },
    signal: AbortSignal.timeout(15_000),
  });
}

/** null for "no such thing"; any other failure throws, so an outage never looks like an empty showroom. */
async function get<T>(path: string): Promise<T | null> {
  const res = await showroomRequest(path);
  if (res.status === 404 || res.status === 400) return null;
  if (!res.ok) throw new Error(`Showroom API ${path} returned ${res.status}`);
  return res.json() as Promise<T>;
}

const missingShowroom = () => new Error(`No active showroom is registered for ${domain}.`);
export const mediaUrl = (path: string | null) => (path && media ? `${media}/${path}` : null);

export async function fetchSite() {
  "use cache";
  cacheLife("minutes");
  cacheTag(SHOWROOM_TAG);
  const site = await get<ApiSite>("/public/site");
  if (!site) throw missingShowroom();
  return site;
}

const FUEL: Record<string, FuelType> = { petrol: "Petrol", diesel: "Diesel", hybrid: "Hybrid", electric: "Electric", cng: "CNG", lpg: "LPG" };
const TRANSMISSION: Record<string, Transmission> = { manual: "Manual", automatic: "Automatic" };
const BODY: Record<string, BodyType> = { sedan: "Sedan", hatchback: "Hatchback", suv: "SUV", crossover: "Crossover", pickup: "Pickup", van: "Van", coupe: "Coupe", convertible: "Convertible", wagon: "Wagon" };

export function toVehicle(c: ApiCard, publishedOn: string, city: string | null): Vehicle {
  return {
    id: c.id,
    ref: c.id.slice(0, 8).toUpperCase(),
    slug: `${slugify([c.modelYear, c.make, c.model, c.variant].filter(Boolean).join(" "))}-${c.id}`,
    make: c.make,
    model: c.model,
    variant: c.variant,
    year: c.modelYear,
    registrationYear: null,
    registeredIn: c.registrationCity,
    price: Number(c.pricePkr),
    mileageKm: c.mileageKm,
    fuel: FUEL[c.fuel ?? ""] ?? null,
    transmission: TRANSMISSION[c.transmission ?? ""] ?? null,
    engineCc: c.engineCc,
    batteryKwh: null,
    body: BODY[c.bodyType ?? ""] ?? null,
    drive: null,
    doors: null,
    seats: null,
    color: c.exteriorColor,
    city,
    condition: null,
    featured: false,
    isNew: Date.parse(publishedOn) >= Date.now() - NEW_FOR_DAYS * 86_400_000,
    status: c.status === "reserved" ? "Reserved" : "Published",
    publishedOn,
    updatedOn: publishedOn,
    images: [mediaUrl(c.coverPath)].filter((x) => x !== null),
    features: [],
    summary: c.summary,
    inspection: null,
  };
}

/**
 * Every listed car, newest first. Filtering happens in filters.ts, as it does for sample stock.
 * ponytail: whole stock in one cached list; move filtering to the API if a showroom passes ~1,000 cars.
 */
export async function fetchStock(): Promise<Vehicle[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag(SHOWROOM_TAG);
  type Page = { items: ApiCard[]; total: number; pageSize: number };
  const [site, first, dates] = await Promise.all([fetchSite(), get<Page>("/public/vehicles"), get<{ cars: { id: string; publishedAt: string }[] }>("/public/sitemap")]);
  if (!first || !dates) throw missingShowroom();
  const published = new Map(dates.cars.map((c) => [c.id, c.publishedAt]));
  const cards = new Map(first.items.map((c) => [c.id, c]));
  for (let page = 2; page <= Math.ceil(first.total / first.pageSize); page++) {
    const next = await get<Page>(`/public/vehicles?page=${page}`);
    for (const c of next?.items ?? []) cards.set(c.id, c);
  }
  return [...cards.values()].map((c) => toVehicle(c, published.get(c.id) ?? new Date().toISOString(), site.branding?.city ?? null));
}

const UUID = /[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

/** Accepts our own slug or a bare id, because social posts link to /cars/<id>. */
export async function fetchVehicle(slug: string): Promise<Vehicle | null> {
  "use cache";
  cacheLife("minutes");
  cacheTag(SHOWROOM_TAG);
  const id = slug.match(UUID)?.[0];
  if (!id) return null;
  const listed = (await fetchStock()).find((v) => v.id === id);
  const d = await get<ApiDetail>(`/public/vehicles/${id}`);
  if (!d) return null;
  const site = await fetchSite();
  const v = toVehicle(d, listed?.publishedOn ?? new Date().toISOString(), site.branding?.city ?? null);
  const photos = d.images.map((i) => mediaUrl(i.path)).filter((x) => x !== null);
  return {
    ...v,
    registrationYear: d.registrationYear,
    images: photos.length ? photos : v.images,
    features: d.features ?? [],
    summary: d.description ?? d.summary,
    inspection: d.inspection ? toInspection(d.inspection) : null,
  };
}

export type InquiryBody = {
  kind: "vehicle" | "contact" | "sell_your_car";
  vehicleId?: string;
  name: string;
  phone: string;
  message?: string;
  details?: { make: string; model: string; year: number; mileageKm?: number; expectedPricePkr?: string };
  website?: string;
};

export async function sendInquiry(body: InquiryBody, visitorIp: string | null) {
  const res = await showroomRequest("/public/inquiries", { method: "POST", body: JSON.stringify(body), headers: visitorIp ? { "x-client-ip": visitorIp } : {} });
  return res.status;
}
