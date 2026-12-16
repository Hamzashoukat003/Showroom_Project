"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { act, type FormState } from "@/lib/staff/act";
import { customerSchema, type CustomerInput, fieldErrors, FOLLOW_UP_KINDS, KINDS, NOTE_KINDS, SOURCES, STATUSES } from "@/lib/staff/crm-fields";
import { can } from "@/lib/staff/roles";
import { callAs } from "@/lib/staff/session";

/*
 * Every argument comes from the browser, so each is checked here. Who may change which lead is decided by the
 * showroom API and the database: a sales executive can only touch leads assigned to them or to nobody.
 */

const RELOAD = "Please reload the page and try again.";
const DENIED = "Only the person the lead is assigned to, or a manager, can change it.";
const isId = (v: unknown): v is string => z.uuid().safeParse(v).success;
const text = (form: FormData, k: string) => String(form.get(k) ?? "");
const crm = { site: false };
const pick = <T extends Record<string, string>>(choices: T, v: string) => (Object.hasOwn(choices, v) ? (v as keyof T & string) : null);

export async function createLead(form: FormData): Promise<FormState> {
  const source = pick(SOURCES, text(form, "source"));
  const kind = pick(KINDS, text(form, "kind"));
  const customerId = text(form, "customerId");
  const vehicleId = text(form, "vehicleId");
  const assignedTo = text(form, "assignedTo");
  const note = text(form, "note").trim();
  const errors: Record<string, string> = {};
  if (!source) errors.source = "Choose where the lead came from";
  if (!kind) errors.kind = "Choose what the customer wants";
  if ((vehicleId && !isId(vehicleId)) || (assignedTo && !isId(assignedTo)) || (customerId && !isId(customerId))) return { error: RELOAD };
  if (note.length > 4000) errors.note = "Keep the note under 4,000 letters";
  let customer: CustomerInput | undefined;
  if (!customerId) {
    const c = customerSchema.safeParse(Object.fromEntries(["name", "phone", "email", "city", "budgetMinPkr", "budgetMaxPkr", "preferences"].map((k) => [k, text(form, k)])));
    if (c.success) customer = c.data;
    else Object.assign(errors, fieldErrors(c.error));
  }
  if (Object.keys(errors).length) return { errors };

  let made: { id: string; existingCustomer: boolean } | null = null;
  const state = await act(
    async ({ access, role, userId }) => {
      // A sales executive keeps the leads they add. The API enforces this too.
      const to = can.assignLeads(role) ? assignedTo || null : userId;
      made = await callAs(access, "/crm/leads", {
        method: "POST",
        body: { source, kind, ...(customerId ? { customerId } : { customer }), ...(vehicleId && { vehicleId }), ...(to && { assignedTo: to }), ...(note && { note }) },
      });
      return {};
    },
    "Your role cannot add leads.",
    crm,
  );
  if (state.error || !made) return state;
  const { id, existingCustomer } = made;
  redirect(`/staff/leads/${id}${existingCustomer && !customerId ? "?existing=1" : ""}`);
}

export type LeadChange = { status?: string; lostReason?: string; assignedTo?: string | null; vehicleId?: string | null };

export async function changeLead(id: string, change: LeadChange): Promise<FormState> {
  if (!isId(id)) return { error: RELOAD };
  const body: LeadChange = {};
  if (change.status !== undefined) {
    if (!pick(STATUSES, change.status)) return { error: RELOAD };
    body.status = change.status;
    if (change.status === "lost") {
      const reason = (change.lostReason ?? "").trim();
      if (reason.length < 2) return { errors: { lostReason: "Say why the lead was lost" } };
      if (reason.length > 300) return { errors: { lostReason: "Keep the reason under 300 letters" } };
      body.lostReason = reason;
    }
  }
  if (change.assignedTo !== undefined) {
    if (change.assignedTo !== null && !isId(change.assignedTo)) return { error: RELOAD };
    body.assignedTo = change.assignedTo;
  }
  if (change.vehicleId !== undefined) {
    if (change.vehicleId !== null && !isId(change.vehicleId)) return { error: RELOAD };
    body.vehicleId = change.vehicleId;
  }
  if (!Object.keys(body).length) return { error: RELOAD };
  return act(
    async ({ access }) => {
      await callAs(access, `/crm/leads/${id}`, { method: "PATCH", body });
      return { message: "Saved." };
    },
    DENIED,
    crm,
  );
}

export async function addNote(id: string, form: FormData): Promise<FormState> {
  const kind = pick(NOTE_KINDS, text(form, "kind"));
  const body = text(form, "body").trim();
  if (!isId(id) || !kind) return { error: RELOAD };
  if (!body) return { errors: { body: "Write what was said or done" } };
  if (body.length > 4000) return { errors: { body: "Keep this under 4,000 letters" } };
  return act(
    async ({ access }) => {
      await callAs(access, `/crm/leads/${id}/activities`, { method: "POST", body: { kind, body } });
      return { message: "Added." };
    },
    DENIED,
    crm,
  );
}

/** `when` comes from a date and time box, in Pakistan time. */
export async function addFollowUp(id: string, form: FormData): Promise<FormState> {
  const kind = pick(FOLLOW_UP_KINDS, text(form, "kind"));
  const when = text(form, "when");
  const note = text(form, "note").trim();
  const assignedTo = text(form, "assignedTo");
  if (!isId(id) || !kind || (assignedTo && !isId(assignedTo))) return { error: RELOAD };
  const errors: Record<string, string> = {};
  const due = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(when) ? new Date(`${when}:00+05:00`) : null;
  if (!due || Number.isNaN(due.getTime())) errors.when = "Choose a date and time";
  else if (due.getTime() < Date.now() - 60_000) errors.when = "Choose a time that has not passed";
  else if (due.getTime() > Date.now() + 366 * 86_400_000) errors.when = "Choose a date within a year";
  if (note.length > 1000) errors.note = "Keep the note under 1,000 letters";
  if (Object.keys(errors).length) return { errors };
  return act(
    async ({ access }) => {
      await callAs(access, `/crm/leads/${id}/follow-ups`, { method: "POST", body: { kind, dueAt: `${when}:00+05:00`, ...(note && { note }), ...(assignedTo && { assignedTo }) } });
      return { message: "Scheduled." };
    },
    DENIED,
    crm,
  );
}

export async function completeFollowUp(id: string, outcome: string): Promise<FormState> {
  const o = outcome.trim();
  if (!isId(id)) return { error: RELOAD };
  if (o.length > 1000) return { errors: { outcome: "Keep this under 1,000 letters" } };
  return act(
    async ({ access }) => {
      await callAs(access, `/crm/follow-ups/${id}/complete`, { method: "POST", body: o ? { outcome: o } : {} });
      return { message: "Marked as done." };
    },
    DENIED,
    crm,
  );
}

export async function saveCustomer(id: string, form: FormData): Promise<FormState> {
  if (!isId(id)) return { error: RELOAD };
  const c = customerSchema.safeParse(Object.fromEntries(["name", "phone", "email", "city", "budgetMinPkr", "budgetMaxPkr", "preferences"].map((k) => [k, text(form, k)])));
  if (!c.success) return { errors: fieldErrors(c.error) };
  const state = await act(
    async ({ access }) => {
      await callAs(access, `/crm/customers/${id}`, { method: "PATCH", body: c.data });
      return { message: "Saved." };
    },
    "You can only change customers whose leads are yours.",
    crm,
  );
  return state.error === "Another customer already has this phone number" ? { errors: { phone: "Another customer already has this phone number. Search for them under Customers." } } : state;
}
