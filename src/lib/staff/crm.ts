import "server-only";
import { notFound } from "next/navigation";
import { cache } from "react";
import type { LeadStatus } from "./crm-fields";
import { callAs, requireStaff, StaffApiError } from "./session";

/* Customers and leads, read from the showroom API as the signed-in person. A sales executive only gets the
   leads assigned to them or to nobody, and only those leads' customers: the database decides that. */

export type LeadRow = {
  id: string;
  status: LeadStatus;
  source: string;
  kind: string;
  assignedTo: string | null;
  assignedEmail: string | null;
  createdAt: string;
  lastActivityAt: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  vehicleName: string | null;
  nextFollowUp: string | null;
};
export type LeadList = { items: LeadRow[]; total: number; page: number; pageSize: number; counts: Partial<Record<LeadStatus, number>> };

export type Customer = {
  id: string;
  name: string;
  phone: string;
  email: string | null;
  city: string | null;
  budgetMinPkr: string | null;
  budgetMaxPkr: string | null;
  preferences: string | null;
  source: string;
  createdAt: string;
};

export type Activity = { id: string; kind: string; body: string | null; meta: Record<string, unknown>; actor: string | null; createdAt: string };
export type FollowUp = { id: string; kind: string; dueAt: string; note: string | null; assignedTo: string | null; assignedEmail: string | null; completedAt: string | null; completedByEmail: string | null; outcome: string | null };

export type Lead = {
  id: string;
  status: LeadStatus;
  source: string;
  kind: string;
  assignedTo: string | null;
  assignedEmail: string | null;
  lostReason: string | null;
  createdAt: string;
  closedAt: string | null;
  customer: Customer;
  vehicle: { id: string; status: string; name: string; askingPricePkr: string | null } | null;
  activities: Activity[];
  followUps: FollowUp[];
  otherLeads: { id: string; status: LeadStatus; source: string; createdAt: string }[];
};

export type CustomerRow = Pick<Customer, "id" | "name" | "phone" | "email" | "city" | "source" | "createdAt"> & { leads: number; openLeads: number; lastActivityAt: string | null };
export type CustomerDetail = Customer & { leads: { id: string; status: LeadStatus; source: string; kind: string; createdAt: string; lastActivityAt: string; vehicleName: string | null }[] };

export type AgendaItem = { id: string; kind: string; dueAt: string; note: string | null; assignedEmail: string | null; leadId: string; leadStatus: LeadStatus; customerName: string; customerPhone: string; vehicleName: string | null };

type Rate = { converted: number; lost: number; conversionRate: number | null };
export type LeadReport = {
  from: string;
  to: string;
  totals: Rate & { created: number; avgDaysToConvert: number | null };
  pipeline: Partial<Record<LeadStatus, number>>;
  bySource: (Rate & { source: string; created: number })[];
  byPerson: (Rate & { email: string | null; open: number })[];
  lostReasons: { reason: string; n: number }[];
};

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

async function ask<T>(path: string) {
  const { access } = await requireStaff();
  return callAs<T>(access, path);
}

/** Someone else's lead looks the same as a missing one. */
async function one<T>(id: string, path: string) {
  if (!UUID.test(id)) notFound();
  try {
    return await ask<T>(path);
  } catch (e) {
    if (e instanceof StaffApiError && e.status === 404) notFound();
    throw e;
  }
}

export const getLeads = (q: Record<string, string>) => ask<LeadList>(`/crm/leads?${new URLSearchParams(q)}`);
export const getLead = cache((id: string) => one<Lead>(id, `/crm/leads/${id}`));
export const getCustomers = (q: Record<string, string>) => ask<{ items: CustomerRow[]; total: number; page: number; pageSize: number }>(`/crm/customers?${new URLSearchParams(q)}`);
export const getCustomer = cache((id: string) => one<CustomerDetail>(id, `/crm/customers/${id}`));
/** Open follow-ups due in the next 7 days, and every overdue one. */
export const getAgenda = (scope: "mine" | "all") => ask<AgendaItem[]>(`/crm/follow-ups?scope=${scope}`);
export const getLeadReport = (q: { from?: string; to?: string }) => ask<LeadReport>(`/crm/report?${new URLSearchParams(q)}`);
/** People who can be given leads: the owner, general managers and sales executives. */
export const getSalesStaff = cache(() => ask<{ id: string; email: string; role: string }[]>("/crm/staff"));
export const getCarChoices = cache(() => ask<{ id: string; status: string; name: string; askingPricePkr: string | null }[]>("/crm/vehicle-options"));
