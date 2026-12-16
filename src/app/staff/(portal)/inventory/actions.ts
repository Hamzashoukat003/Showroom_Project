"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { CHECK, CHECK_ITEMS, STORED_PANELS } from "@/lib/inspection";
import { act, type FormState } from "@/lib/staff/act";
import { CONDITION_CODES, DOCUMENT_KINDS, MAX_FILE, missing, PHOTO_KINDS, readCar, type CarStatus } from "@/lib/staff/car-fields";
import { listingPhotos, type CarDetail } from "@/lib/staff/cars";
import { can } from "@/lib/staff/roles";
import { callAs } from "@/lib/staff/session";

/*
 * Every argument here comes from the browser, so each is checked. Who may do what is decided by the API;
 * the one rule added here is that publishing needs the owner or the general manager.
 */

const isId = (v: unknown) => z.uuid().safeParse(v).success;
const RELOAD = "Please reload the page and try again.";
const base = (id: string) => `/stock/vehicles/${id}`;

export async function saveCar(id: string | null, form: FormData): Promise<FormState> {
  if (id !== null && !isId(id)) return { error: RELOAD };
  const { car, errors } = readCar(form);
  if (Object.keys(errors).length) return { errors };
  let saved = id;
  const state = await act(async ({ access }) => {
    const r = await callAs<{ id: string }>(access, id ? base(id) : "/stock/vehicles", { method: id ? "PATCH" : "POST", body: car });
    saved = r.id;
    return {};
  });
  // Already exists (chassis and so on): say it in words.
  if (state.error) return { ...state, error: state.error.startsWith("Already exists") ? "Another car already has this chassis, engine or registration number." : state.error };
  redirect(`/staff/inventory/${saved}`);
}

export async function setStatus(id: string, to: CarStatus): Promise<FormState> {
  if (!isId(id) || !["draft", "available", "reserved", "archived"].includes(to)) return { error: RELOAD };
  return act(async ({ access, role }) => {
    const c = await callAs<CarDetail>(access, base(id));
    if (c.status === "draft" && (to === "available" || to === "reserved")) {
      if (!can.publish(role)) return { error: "Only the owner or the general manager can publish a car." };
      const need = missing({ ...c, photoCount: listingPhotos(c).length });
      if (need.length) return { error: `Add these before publishing: ${need.join(", ")}.` };
    }
    await callAs(access, `${base(id)}/status`, { method: "POST", body: { status: to } });
    return {};
  });
}

export async function deleteCar(id: string): Promise<FormState> {
  if (!isId(id)) return { error: RELOAD };
  const state = await act(async ({ access }) => {
    await callAs(access, base(id), { method: "DELETE" });
    return {};
  });
  if (state.error) return state;
  redirect("/staff/inventory");
}

function upload(form: FormData, fields: Record<string, string>) {
  const file = form.get("file");
  if (!(file instanceof File) || !file.size) return "Choose a file.";
  if (file.size > MAX_FILE) return "This file is over 4 MB.";
  const body = new FormData();
  for (const [k, v] of Object.entries(fields)) body.set(k, v);
  body.set("file", file);
  return body;
}

export async function addPhoto(id: string, form: FormData): Promise<FormState> {
  const kind = String(form.get("kind"));
  const panel = String(form.get("panel") ?? "");
  if (!isId(id) || !(PHOTO_KINDS[kind] || kind === "inspection") || (panel && !STORED_PANELS[panel])) return { error: RELOAD };
  const body = upload(form, { kind, ...(panel && kind === "inspection" && { panel }) });
  if (typeof body === "string") return { error: body };
  return act(async ({ access }) => {
    await callAs(access, `${base(id)}/images`, { method: "POST", body });
    return {};
  });
}

export async function changePhoto(id: string, imageId: string, what: "cover" | "delete"): Promise<FormState> {
  if (!isId(id) || !isId(imageId)) return { error: RELOAD };
  return act(async ({ access }) => {
    await callAs(access, `${base(id)}/images/${imageId}${what === "cover" ? "/cover" : ""}`, { method: what === "cover" ? "POST" : "DELETE" });
    return {};
  });
}

export async function orderPhotos(id: string, ids: string[]): Promise<FormState> {
  if (!isId(id) || !Array.isArray(ids) || !ids.every(isId)) return { error: RELOAD };
  return act(async ({ access }) => {
    // The API wants every photo, and the ones for the inspection are not in the list being ordered.
    const c = await callAs<CarDetail>(access, base(id));
    await callAs(access, `${base(id)}/images/order`, { method: "PUT", body: { ids: [...ids, ...c.images.map((i) => i.id).filter((i) => !ids.includes(i))] } });
    return {};
  });
}

export async function addDocument(id: string, form: FormData): Promise<FormState> {
  const kind = String(form.get("kind"));
  if (!isId(id) || !DOCUMENT_KINDS[kind]) return { error: RELOAD };
  const body = upload(form, { kind });
  if (typeof body === "string") return { error: body };
  return act(async ({ access }) => {
    await callAs(access, `${base(id)}/documents`, { method: "POST", body });
    return { message: "Saved." };
  });
}

export async function deleteDocument(id: string, docId: string): Promise<FormState> {
  if (!isId(id) || !isId(docId)) return { error: RELOAD };
  return act(async ({ access }) => {
    await callAs(access, `${base(id)}/documents/${docId}`, { method: "DELETE" });
    return {};
  });
}

const NO_INSPECT = "Only the owner, the general manager and inspection officers can change inspections.";

export async function startInspection(id: string): Promise<FormState> {
  if (!isId(id)) return { error: RELOAD };
  return act(async ({ access }) => {
    await callAs(access, `${base(id)}/inspection`, { method: "POST" });
    return {};
  }, NO_INSPECT);
}

export async function discardInspection(id: string): Promise<FormState> {
  if (!isId(id)) return { error: RELOAD };
  return act(async ({ access }) => {
    await callAs(access, `${base(id)}/inspection`, { method: "DELETE" });
    return {};
  }, NO_INSPECT);
}

const entries = (codes: string[], values: string[]) =>
  z.partialRecord(z.enum(codes as [string, ...string[]]), z.object({ value: z.enum(values as [string, ...string[]]), notes: z.string().trim().max(300, "Keep each note under 300 letters") }));
const inspectionSchema = z.object({
  panels: entries(Object.keys(STORED_PANELS), Object.keys(CONDITION_CODES)),
  checks: entries(Object.keys(CHECK_ITEMS), [...Object.keys(CHECK), "not_inspected"]),
  notes: z.string().trim().max(2000, "Keep the private notes under 2,000 letters"),
  publicSummary: z.string().trim().max(500, "Keep the public summary under 500 letters"),
});
export type InspectionInput = z.infer<typeof inspectionSchema>;

/** Approving saves first, so what is approved is always what is on the screen. */
export async function saveInspection(id: string, input: InspectionInput, approve: boolean): Promise<FormState> {
  const d = inspectionSchema.safeParse(input);
  if (!isId(id) || !d.success) return { error: d.error?.issues.find((i) => i.code === "too_big")?.message ?? RELOAD };
  return act(async ({ access }) => {
    await callAs(access, `${base(id)}/inspection`, { method: "PUT", body: d.data });
    if (approve) await callAs(access, `${base(id)}/inspection/approve`, { method: "POST" });
    return { message: approve ? "Approved." : "Draft saved." };
  }, NO_INSPECT);
}
