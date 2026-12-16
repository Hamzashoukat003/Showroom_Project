"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { pkrFull } from "@/lib/format";
import { act, type FormState } from "@/lib/staff/act";
import { EXPENSE_CATEGORIES, PAYMENT_KINDS, PAYMENT_METHODS, pastDay, readMoney } from "@/lib/staff/finance-fields";
import { can } from "@/lib/staff/roles";
import { callAs } from "@/lib/staff/session";

/*
 * Every argument comes from the browser, so each is checked here first. The showroom API checks the role again,
 * and the database has the last word on money: a payment above the balance, a refund above what was received,
 * a change to a finalised sale or a cost on a sold car are all refused there, whatever this file does.
 */

const RELOAD = "Please reload the page and try again.";
const DENIED = "Your role does not allow this.";
const isId = (v: unknown): v is string => z.uuid().safeParse(v).success;
const text = (form: FormData, k: string) => String(form.get(k) ?? "").trim();
const pick = <T extends Record<string, string>>(choices: T, v: string) => (Object.hasOwn(choices, v) ? v : null);
/** Leads and payments never show on the website; only a change to the car's status does. */
const quiet = { site: false };
const PHONE = /^\+?[0-9 -]{7,20}$/;

/** The database's words, with amounts written the way staff read them. */
function tidy(state: FormState): FormState {
  if (!state.error) return state;
  let error = state.error.replace(/(\d+(?:\.\d+)?) PKR/g, (_, n: string) => pkrFull(Number(n)));
  if (error.startsWith("Enter the car")) error = "Enter the car's purchase price first (Edit details, then Purchase), so the profit is right.";
  return { ...state, error };
}

function reason(v: string) {
  if (v.length < 3) return "Give a reason of at least 3 letters";
  if (v.length > 300) return "Keep the reason under 300 letters";
  return null;
}

export async function createSale(form: FormData): Promise<FormState> {
  const vehicleId = text(form, "vehicleId");
  const leadId = text(form, "leadId");
  const customerId = text(form, "customerId");
  const salespersonId = text(form, "salespersonId");
  const price = readMoney(text(form, "salePricePkr"));
  const date = text(form, "saleDate");
  const notes = text(form, "notes");
  const name = text(form, "buyerName");
  const phone = text(form, "buyerPhone");
  if ((leadId && !isId(leadId)) || (customerId && !isId(customerId)) || (salespersonId && !isId(salespersonId))) return { error: RELOAD };
  const errors: Record<string, string> = {};
  if (!isId(vehicleId)) errors.vehicleId = "Choose the car";
  if (!price) errors.salePricePkr = "Enter the agreed price in rupees";
  const badDate = pastDay(date);
  if (badDate) errors.saleDate = badDate;
  if (notes.length > 1000) errors.notes = "Keep the notes under 1,000 letters";
  if (!leadId && !customerId) {
    if (name.length < 2 || name.length > 100) errors.buyerName = "Enter the buyer's name";
    if (!PHONE.test(phone)) errors.buyerPhone = "Enter a mobile number such as 0300 1234567";
  }
  if (Object.keys(errors).length) return { errors };

  let made: { id: string } | null = null;
  const state = await act(async ({ access, role, userId }) => {
    // A sales executive records only their own sales; the API does the same.
    const salesperson = can.money(role) ? salespersonId || (role === "accountant" ? "" : userId) : userId;
    if (!salesperson) return { errors: { salespersonId: "Choose who made the sale" } };
    made = await callAs(access, "/finance/sales", {
      method: "POST",
      body: {
        vehicleId,
        ...(leadId ? { leadId } : customerId ? { customerId } : { buyer: { name, phone } }),
        salespersonId: salesperson,
        salePricePkr: price,
        saleDate: date,
        ...(notes && { notes }),
      },
    });
    return {};
  }, "Your role cannot record sales.");
  if (state.error || state.errors || !made) return tidy(state);
  redirect(`/staff/sales/${(made as { id: string }).id}`);
}

export async function updateSale(id: string, form: FormData): Promise<FormState> {
  if (!isId(id)) return { error: RELOAD };
  const price = readMoney(text(form, "salePricePkr"));
  const date = text(form, "saleDate");
  const notes = text(form, "notes");
  const salespersonId = text(form, "salespersonId");
  if (salespersonId && !isId(salespersonId)) return { error: RELOAD };
  const errors: Record<string, string> = {};
  if (!price) errors.salePricePkr = "Enter the agreed price in rupees";
  const badDate = pastDay(date);
  if (badDate) errors.saleDate = badDate;
  if (notes.length > 1000) errors.notes = "Keep the notes under 1,000 letters";
  if (Object.keys(errors).length) return { errors };
  return tidy(
    await act(
      async ({ access, role }) => {
        const body = { salePricePkr: price, saleDate: date, notes: notes || null, ...(can.money(role) && salespersonId && { salespersonId }) };
        await callAs(access, `/finance/sales/${id}`, { method: "PATCH", body });
        return { message: "Saved." };
      },
      "Only the salesperson, a manager or the accountant can change this draft.",
      quiet,
    ),
  );
}

/** Locks the sale, issues the invoice and marks the car sold on the website. */
export async function finalizeSale(id: string): Promise<FormState> {
  if (!isId(id)) return { error: RELOAD };
  return tidy(
    await act(async ({ access }) => {
      await callAs(access, `/finance/sales/${id}/finalize`, { method: "POST" });
      return { message: "Finalised. The invoice is ready." };
    }, "Only the owner, a general manager or the accountant can finalise a sale."),
  );
}

/** The car goes back on sale. Money already received stays recorded and can be refunded. */
export async function cancelSale(id: string, why: string): Promise<FormState> {
  const r = why.trim();
  if (!isId(id)) return { error: RELOAD };
  const bad = reason(r);
  if (bad) return { errors: { reason: bad } };
  return tidy(
    await act(async ({ access }) => {
      await callAs(access, `/finance/sales/${id}/cancel`, { method: "POST", body: { reason: r } });
      return { message: "Cancelled." };
    }, "Only the owner can cancel a finalised sale."),
  );
}

export async function addPayment(saleId: string, form: FormData): Promise<FormState> {
  if (!isId(saleId)) return { error: RELOAD };
  const kind = pick(PAYMENT_KINDS, text(form, "kind"));
  const method = pick(PAYMENT_METHODS, text(form, "method"));
  const amount = readMoney(text(form, "amountPkr"));
  const date = text(form, "receivedOn");
  const reference = text(form, "reference");
  const note = text(form, "note");
  if (!kind || !method) return { error: RELOAD };
  const errors: Record<string, string> = {};
  if (!amount) errors.amountPkr = "Enter the amount in rupees";
  const badDate = pastDay(date);
  if (badDate) errors.receivedOn = badDate;
  if (reference.length > 120) errors.reference = "Keep this under 120 letters";
  if (note.length > 500) errors.note = "Keep the note under 500 letters";
  if (method === "cheque" && !reference) errors.reference = "Enter the cheque number";
  if (Object.keys(errors).length) return { errors };
  return tidy(
    await act(
      async ({ access }) => {
        await callAs(access, `/finance/sales/${saleId}/payments`, { method: "POST", body: { kind, method, amountPkr: amount, receivedOn: date, ...(reference && { reference }), ...(note && { note }) } });
        return { message: kind === "refund" ? "Refund recorded." : "Payment recorded. Its receipt is in the list." };
      },
      "Only the owner, a general manager or the accountant can record payments.",
      quiet,
    ),
  );
}

/** Payments are never deleted or edited: a mistake is voided with a reason and recorded again. */
export async function voidPayment(id: string, why: string): Promise<FormState> {
  const r = why.trim();
  if (!isId(id)) return { error: RELOAD };
  const bad = reason(r);
  if (bad) return { errors: { reason: bad } };
  return tidy(
    await act(
      async ({ access }) => {
        await callAs(access, `/finance/payments/${id}/void`, { method: "POST", body: { reason: r } });
        return { message: "Voided." };
      },
      "Only the owner, a general manager or the accountant can void payments.",
      quiet,
    ),
  );
}

export async function addExpense(vehicleId: string, form: FormData): Promise<FormState> {
  if (!isId(vehicleId)) return { error: RELOAD };
  const category = pick(EXPENSE_CATEGORIES, text(form, "category"));
  const amount = readMoney(text(form, "amountPkr"));
  const date = text(form, "incurredOn");
  const vendor = text(form, "vendor");
  const note = text(form, "note");
  if (!category) return { error: RELOAD };
  const errors: Record<string, string> = {};
  if (!amount) errors.amountPkr = "Enter the amount in rupees";
  const badDate = pastDay(date);
  if (badDate) errors.incurredOn = badDate;
  if (vendor.length > 120) errors.vendor = "Keep this under 120 letters";
  if (note.length > 500) errors.note = "Keep the note under 500 letters";
  if (Object.keys(errors).length) return { errors };
  return tidy(
    await act(
      async ({ access }) => {
        await callAs(access, `/finance/vehicles/${vehicleId}/expenses`, { method: "POST", body: { category, amountPkr: amount, incurredOn: date, ...(vendor && { vendor }), ...(note && { note }) } });
        return { message: "Cost added." };
      },
      DENIED,
      quiet,
    ),
  );
}

export async function voidExpense(id: string, why: string): Promise<FormState> {
  const r = why.trim();
  if (!isId(id)) return { error: RELOAD };
  const bad = reason(r);
  if (bad) return { errors: { reason: bad } };
  return tidy(
    await act(
      async ({ access }) => {
        await callAs(access, `/finance/expenses/${id}/void`, { method: "POST", body: { reason: r } });
        return { message: "Voided." };
      },
      "Only the owner, a general manager or the accountant can void a cost.",
      quiet,
    ),
  );
}
