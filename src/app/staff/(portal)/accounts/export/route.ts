import type { NextRequest } from "next/server";
import { allSales, getBalances, getFinanceReport, inPeriod, SALE_PAGES } from "@/lib/staff/finance";
import { day, EXPENSE_CATEGORIES, SALE_STATUSES } from "@/lib/staff/finance-fields";
import { readPeriod } from "@/lib/staff/period";
import { can } from "@/lib/staff/roles";
import { requireStaff, StaffApiError } from "@/lib/staff/session";

/*
 * Spreadsheets for Excel, as CSV. Only for the owner, general managers and the accountant; the API checks that
 * again for every figure. Amounts are plain numbers so Excel can add them up.
 */

type Cell = string | number | null | undefined;

/** Quotes every text cell, and stops Excel reading a name such as "=HYPERLINK(...)" as a formula. */
function cell(v: Cell) {
  if (v === null || v === undefined) return "";
  if (typeof v === "number") return String(v);
  const safe = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
  return `"${safe.replace(/"/g, '""')}"`;
}
const csv = (rows: Cell[][]) => `﻿${rows.map((r) => r.map(cell).join(",")).join("\r\n")}\r\n`;
const n = (v: string | null | undefined) => (v === null || v === undefined ? null : Number(v));

export async function GET(req: NextRequest) {
  const { role } = await requireStaff();
  if (!can.money(role)) return new Response("Accounts are for the owner, general managers and the accountant.", { status: 403 });
  const params = Object.fromEntries(req.nextUrl.searchParams);
  const { from, to } = readPeriod(params);
  const what = params.what;
  let rows: Cell[][];
  try {
    if (what === "sales") {
      const { items, partial } = await allSales();
      rows = [
        ["Sale date", "Status", "Invoice", "Car", "Registration", "Buyer", "Salesperson", "Sale price (PKR)", "Received (PKR)", "Balance (PKR)", "Profit (PKR)"],
        ...items
          .filter((s) => inPeriod(s, from, to))
          .reverse()
          .map((s) => [day(s.saleDate), SALE_STATUSES[s.status], s.invoiceNumber, s.vehicleName, s.registrationNumber, s.customerName, s.salespersonEmail, n(s.salePricePkr), n(s.receivedPkr), s.status === "cancelled" ? 0 : n(s.balancePkr), s.missingPurchasePrice ? "No purchase price" : n(s.profitPkr)]),
        ...(partial ? [[`Only the newest ${SALE_PAGES * 30} sales were read.`]] : []),
      ];
    } else if (what === "owed") {
      const b = await getBalances();
      rows = [
        ["List", "Sale date", "Invoice", "Car", "Buyer", "Sale price (PKR)", "Received (PKR)", "Balance (PKR)"],
        ...b.owed.map((s) => ["Owed by buyer", day(s.saleDate), s.invoiceNumber, s.vehicleName, s.customerName, n(s.salePricePkr), n(s.receivedPkr), n(s.balancePkr)]),
        ...b.advances.map((s) => ["Advance on draft sale", day(s.saleDate), s.invoiceNumber, s.vehicleName, s.customerName, n(s.salePricePkr), n(s.receivedPkr), n(s.balancePkr)]),
        ...(b.partial ? [[`Only the newest ${SALE_PAGES * 30} sales of each kind were read.`]] : []),
      ];
    } else if (what === "summary") {
      const r = await getFinanceReport({ from, to });
      rows = [
        ["Period", `${from} to ${to}`],
        [],
        ["Figure", "Amount (PKR)", "Count"],
        ["Sales (finalised)", n(r.totals.revenuePkr), r.totals.carsSold],
        ["Cost of cars sold", n(r.totals.costOfSalesPkr)],
        ["Profit on cars sold", n(r.totals.netProfitPkr)],
        ["Money received after refunds", n(r.collected.netPkr), r.collected.n],
        ["Owed by buyers today", n(r.receivables.balancePkr), r.receivables.sales],
        ["Stock at cost today", n(r.stock.costPkr), r.stock.cars],
        ["Stock at asking price today", n(r.stock.askingPkr), r.stock.cars],
        [],
        ["Salesperson", "Sales (PKR)", "Cars", "Profit (PKR)"],
        ...r.bySalesperson.map((p) => [p.email, n(p.revenuePkr), p.carsSold, n(p.netProfitPkr)]),
        [],
        ["Car costs", "Amount (PKR)", "Items"],
        ...r.expensesByCategory.map((e) => [EXPENSE_CATEGORIES[e.category as keyof typeof EXPENSE_CATEGORIES] ?? e.category, n(e.amountPkr), e.n]),
        [],
        ["Running costs such as rent and salaries are not recorded in the system, so profit is before them."],
      ];
    } else {
      return new Response("Choose sales, owed or summary.", { status: 400 });
    }
  } catch (e) {
    if (!(e instanceof StaffApiError)) throw e;
    return new Response(e.message, { status: e.status });
  }
  return new Response(csv(rows), {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="${what}-${from}-to-${to}.csv"`,
      "cache-control": "private, no-store",
    },
  });
}
