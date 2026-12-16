import "server-only";
import { notFound } from "next/navigation";
import { cache } from "react";
import type { CarList } from "./cars";
import { day } from "./finance-fields";
import type { SaleStatus } from "./finance-fields";
import { callAs, requireStaff, StaffApiError } from "./session";

/*
 * Sales, payments and car costs, read from the showroom API as the signed-in person. The API leaves out purchase
 * prices and profit for a sales executive, and only gives them their own sales: the database decides that.
 * Amounts arrive as decimal strings and stay strings until they are shown.
 */

export type SaleRow = {
  id: string;
  status: SaleStatus;
  saleDate: string;
  salePricePkr: string;
  salespersonId: string;
  salespersonEmail: string | null;
  vehicleName: string;
  registrationNumber: string | null;
  customerName: string;
  invoiceNumber: string | null;
  receivedPkr: string;
  balancePkr: string;
  /** Only for the owner, general managers and the accountant. */
  profitPkr?: string;
  missingPurchasePrice?: boolean;
};
type Page<T> = { items: T[]; total: number; page: number; pageSize: number };

export type Payment = {
  id: string;
  kind: string;
  method: string;
  amountPkr: string;
  receivedOn: string;
  reference: string | null;
  note: string | null;
  receiptNumber: string;
  receivedByEmail: string | null;
  createdAt: string;
  voidedAt: string | null;
  voidReason: string | null;
};

export type Sale = {
  id: string;
  status: SaleStatus;
  saleDate: string;
  salePricePkr: string;
  notes: string | null;
  leadId: string | null;
  salespersonId: string;
  salespersonEmail: string | null;
  createdAt: string;
  finalizedAt: string | null;
  finalizedByEmail: string | null;
  cancelledAt: string | null;
  cancelledByEmail: string | null;
  cancelReason: string | null;
  vehicle: { id: string; name: string; status: string; registrationNumber: string | null; askingPricePkr: string | null; purchasePricePkr?: string | null };
  customer: { id: string; name: string; phone: string; city: string | null };
  receivedPkr: string;
  balancePkr: string;
  invoice: { number: string; issuedAt: string } | null;
  payments: Payment[];
  expensesPkr?: string;
  profitPkr?: string;
};

export type SaleOptions = { vehicles: { id: string; status: string; name: string; askingPricePkr: string | null; registrationNumber: string | null }[]; staff: { id: string; email: string; role: string }[] };

export type Invoice = {
  number: string;
  issuedAt: string;
  totalPkr: string;
  saleStatus: SaleStatus;
  cancelReason: string | null;
  receivedPkr: string;
  balancePkr: string;
  snapshot: {
    showroom: { name: string; phone: string | null; email: string | null; address: string | null; city: string | null };
    customer: { name: string; phone: string; email: string | null; city: string | null };
    vehicle: { year: number; make: string; model: string; variant: string | null; colour: string | null; mileageKm: number | null; registrationNumber: string | null; chassisNumber?: string | null; engineNumber?: string | null };
    salePricePkr: string;
    saleDate: string;
    notes: string | null;
  };
};

export type Receipt = {
  receiptNumber: string;
  kind: string;
  method: string;
  amountPkr: string;
  receivedOn: string;
  reference: string | null;
  voidedAt: string | null;
  voidReason: string | null;
  receivedByEmail: string | null;
  saleId: string;
  salePricePkr: string;
  balancePkr: string;
  customerName: string;
  customerPhone: string;
  vehicleName: string;
  registrationNumber: string | null;
  showroom: { name: string; phone: string | null; email: string | null; address: string | null; city: string | null };
};

export type Expense = { id: string; category: string; amountPkr: string; incurredOn: string; vendor: string | null; note: string | null; createdByEmail: string | null; createdAt: string; voidedAt: string | null; voidReason: string | null };
export type CarCosts = {
  id: string;
  name: string;
  status: string;
  purchasePricePkr: string | null;
  acquisitionDate: string | null;
  askingPricePkr: string | null;
  expensesPkr: string;
  totalCostPkr: string;
  expectedMarginPkr: string | null;
  /** The sale is finalised: no more costs can be added or voided. */
  closed: boolean;
  expenses: Expense[];
  sale: { id: string; status: SaleStatus; salePricePkr: string } | null;
};

export type FinanceReport = {
  from: string;
  to: string;
  bucket: "day" | "month";
  totals: { carsSold: number; revenuePkr: string; costOfSalesPkr: string; netProfitPkr: string };
  series: { period: string; carsSold: number; revenuePkr: string; netProfitPkr: string }[];
  bySalesperson: { userId: string; email: string; carsSold: number; revenuePkr: string; netProfitPkr: string }[];
  expensesByCategory: { category: string; n: number; amountPkr: string }[];
  collected: { netPkr: string; n: number };
  stock: { cars: number; costPkr: string; askingPkr: string; missingPurchasePrice: number };
  receivables: { sales: number; balancePkr: string };
};

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

async function ask<T>(path: string) {
  const { access } = await requireStaff();
  return callAs<T>(access, path);
}

/** Someone else's sale looks the same as a missing one. */
async function one<T>(id: string, path: string) {
  if (!UUID.test(id)) notFound();
  try {
    return await ask<T>(path);
  } catch (e) {
    if (e instanceof StaffApiError && e.status === 404) notFound();
    throw e;
  }
}

export const getSales = (q: Record<string, string>) => ask<Page<SaleRow>>(`/finance/sales?${new URLSearchParams(q)}`);
export const getSale = cache((id: string) => one<Sale>(id, `/finance/sales/${id}`));
/** Cars with no sale in progress, and who may be named as the salesperson. */
export const getSaleOptions = cache(() => ask<SaleOptions>("/finance/sale-options"));
export const getCarCosts = cache((id: string) => one<CarCosts>(id, `/finance/vehicles/${id}/costs`));
export const getFinanceReport = (q: { from?: string; to?: string }) => ask<FinanceReport>(`/finance/report?${new URLSearchParams(q)}`);

/** The invoice, or null while the sale is a draft. */
export async function getInvoice(saleId: string) {
  try {
    return await one<Invoice>(saleId, `/finance/sales/${saleId}/invoice`);
  } catch (e) {
    // Only the sale can be missing at this point: notFound() has already been thrown for that.
    if (e instanceof StaffApiError && e.status === 404) return null;
    throw e;
  }
}
export const getReceipt = (id: string) => one<Receipt>(id, `/finance/payments/${id}/receipt`);

/** At most this many pages of 30 sales are read to add up balances or export. */
export const SALE_PAGES = 20;

/**
 * Every sale with this status (or every sale), newest first, up to SALE_PAGES pages. The API has no balance or date filter, so
 * these are read whole and filtered here. `partial` says some were left out.
 */
export async function allSales(status?: "finalized" | "draft") {
  const q: Record<string, string> = status ? { status } : {};
  const first = await getSales(q);
  const pages = Math.ceil(first.total / first.pageSize);
  const rest = await Promise.all(Array.from({ length: Math.min(pages, SALE_PAGES) - 1 }, (_, i) => getSales({ ...q, page: String(i + 2) })));
  return { items: [first, ...rest].flatMap((p) => p.items), partial: pages > SALE_PAGES };
}

/** Finalised sales the buyer has not paid in full, and drafts where money has been taken already. */
export async function getBalances() {
  const [done, drafts] = await Promise.all([allSales("finalized"), allSales("draft")]);
  return {
    owed: done.items.filter((s) => Number(s.balancePkr) > 0),
    advances: drafts.items.filter((s) => Number(s.receivedPkr) > 0),
    partial: done.partial || drafts.partial,
  };
}

export type PurchaseRow = CarList["items"][number] & { costs: CarCosts | null };

/** One page of cars, newest bought first, each with its purchase price and costs. */
export async function getPurchases(q: Record<string, string>) {
  const cars = await ask<CarList>(`/stock/vehicles?${new URLSearchParams({ ...q, sort: "newest" })}`);
  const costs = await Promise.all(cars.items.map((c) => ask<CarCosts>(`/finance/vehicles/${c.id}/costs`).catch(() => null)));
  return { ...cars, items: cars.items.map((c, i) => ({ ...c, costs: costs[i] })) };
}

/** Whether a sale date falls in [from, to]. */
export const inPeriod = (s: { saleDate: string }, from: string, to: string) => {
  const d = day(s.saleDate);
  return d >= from && d <= to;
};
