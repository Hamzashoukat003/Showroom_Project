import "server-only";
import { notFound } from "next/navigation";
import { cache } from "react";
import { toInspection } from "@/lib/inspection";
import { mediaUrl, toVehicle } from "@/lib/data/showroom-api";
import type { CarStatus } from "./car-fields";
import { callAs, requireStaff, StaffApiError } from "./session";

/* Cars as staff see them. The API leaves out what the role may not see: costs, numbers and documents. */

export type CarRow = {
  id: string;
  status: CarStatus;
  make: string;
  model: string;
  variant: string | null;
  modelYear: number;
  mileageKm: number | null;
  registrationCity: string | null;
  askingPricePkr: string | null;
  daysInStock: number;
  photoCount: number;
  coverThumb: string | null;
  inspection: "draft" | "approved" | null;
};
export type CarList = { items: CarRow[]; total: number; page: number; pageSize: number; counts: Partial<Record<CarStatus, number>> };

export type CarImage = { id: string; path: string; thumbPath: string | null; kind: string; panel: string | null; isCover: boolean };
export type CarDocument = { id: string; kind: string; fileName: string; sizeBytes: number; createdAt: string };
export type CarDetail = {
  id: string;
  status: CarStatus;
  make: string;
  model: string;
  variant: string | null;
  modelYear: number;
  registrationYear: number | null;
  registrationCity: string | null;
  mileageKm: number | null;
  engineCc: number | null;
  fuel: string | null;
  transmission: string | null;
  bodyType: string | null;
  exteriorColor: string | null;
  askingPricePkr: string | null;
  summary: string | null;
  description: string | null;
  features: string[] | null;
  internalNotes: string | null;
  publishedAt: string | null;
  createdAt: string;
  /** Present only for roles that may see them. */
  purchasePricePkr?: string | null;
  acquisitionDate?: string | null;
  registrationNumber?: string | null;
  chassisNumber?: string | null;
  engineNumber?: string | null;
  images: CarImage[];
  documents: CarDocument[] | null;
  inspection: { id: string; status: "draft" | "approved"; approvedAt: string | null } | null;
} & Record<string, unknown>;

type Entry = { value: string; notes: string | null };
export type InspectionData = {
  current: {
    id: string;
    status: "draft" | "approved";
    notes: string | null;
    publicSummary: string | null;
    updatedAt: string;
    approvedAt: string | null;
    inspectedBy: string | null;
    approvedBy: string | null;
    panels: Record<string, Entry>;
    checks: Record<string, Entry>;
  } | null;
  history: { id: string; status: string; approvedAt: string | null }[];
  photos: { id: string; path: string; thumbPath: string | null; panel: string | null }[];
};

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

async function find<T>(id: string, path = ""): Promise<T> {
  if (!UUID.test(id)) notFound();
  const { access } = await requireStaff();
  try {
    return await callAs<T>(access, `/stock/vehicles/${id}${path}`);
  } catch (e) {
    if (e instanceof StaffApiError && e.status === 404) notFound();
    throw e;
  }
}

export const getCar = cache((id: string) => find<CarDetail>(id));
export const getInspection = cache((id: string) => find<InspectionData>(id, "/inspection"));

export async function getCars(q: Record<string, string>) {
  const { access } = await requireStaff();
  return callAs<CarList>(access, `/stock/vehicles?${new URLSearchParams(q)}`);
}

export const carName = (c: Pick<CarDetail, "modelYear" | "make" | "model" | "variant">) => [c.modelYear, c.make, c.model, c.variant].filter(Boolean).join(" ");
export const listingPhotos = (c: CarDetail) => c.images.filter((i) => i.kind !== "inspection").sort((a, b) => Number(b.isCover) - Number(a.isCover));

const values = (entries: Record<string, Entry>) => Object.fromEntries(Object.entries(entries).map(([k, e]) => [k, e.value]));

/** The report in the shape the website shows. Notes are left out here, as they are there. */
export function asReport(r: NonNullable<InspectionData["current"]>) {
  return toInspection({ summary: r.publicSummary, approvedAt: r.approvedAt ?? r.updatedAt, panels: values(r.panels), checks: values(r.checks) });
}

/** How the car would look on the website right now. Only an approved inspection is included. */
export function asListing(c: CarDetail, inspection: InspectionData["current"], city: string | null) {
  const photos = listingPhotos(c);
  const v = toVehicle({ ...c, status: c.status === "reserved" ? "reserved" : "available", pricePkr: c.askingPricePkr ?? "0", coverPath: photos[0]?.path ?? null }, c.publishedAt ?? new Date().toISOString(), city);
  return {
    ...v,
    registrationYear: c.registrationYear,
    images: photos.map((p) => mediaUrl(p.path)).filter((x) => x !== null),
    features: c.features ?? [],
    summary: c.description ?? c.summary,
    inspection: inspection?.status === "approved" ? asReport(inspection) : null,
  };
}
