import "server-only";
import { fetchStock } from "@/lib/data/showroom-api";
import type { CarStatus } from "./car-fields";
import { can } from "./roles";
import { callAs, requireStaff } from "./session";

/*
 * Every figure comes from the showroom's records. Each part is asked for only when the role may see it
 * (the API refuses it otherwise), and a part that fails is null, so one fault does not hide the rest.
 */

type Page<T> = { items: T[]; total: number; pageSize: number };
type StockItem = { id: string; status: CarStatus; make: string; model: string; modelYear: number; updatedAt: string; createdAt: string; daysInStock: number };
type Report = {
  totals: { carsSold: number };
  series: { period: string; carsSold: number; revenuePkr: string; netProfitPkr: string }[];
  stock: { cars: number; costPkr: string; missingPurchasePrice: number };
  receivables: { sales: number; balancePkr: string };
};
type Sale = { id: string; status: string; saleDate: string; vehicleName: string; customerName: string; salePricePkr: string; balancePkr: string; profitPkr?: string | null; missingPurchasePrice?: boolean };
type Lead = { id: string; status: string; customerName: string; vehicleName: string | null; lastActivityAt: string };
type FollowUp = { id: string; kind: string; dueAt: string; leadId: string; customerName: string; vehicleName: string | null };

const DAY = 86_400_000;
/** Newest cars checked for this month's purchases. ponytail: needs a purchases total in the API beyond this. */
const PURCHASE_PAGES = 4;

/** Today in Pakistan, wherever the server runs. */
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Karachi" }).format(new Date());

/** The 12 months up to and including the given day, as YYYY-MM. */
function lastMonths(day: string) {
  const [y, m] = day.split("-").map(Number);
  return Array.from({ length: 12 }, (_, i) => new Date(Date.UTC(y, m - 12 + i, 1)).toISOString().slice(0, 7));
}

export async function getStaffDashboard() {
  const staff = await requireStaff();
  const { access, role } = staff;
  const day = today();
  const months = lastMonths(day);
  const ask = <T,>(allowed: boolean, path: string) => (allowed ? callAs<T>(access, path).catch(() => null) : null);

  const newest = (page: number) => callAs<Page<StockItem> & { counts: Record<string, number> }>(access, `/stock/vehicles?sort=newest&page=${page}`);

  async function getPurchases() {
    const first = await newest(1);
    const pages = Math.ceil(first.total / first.pageSize);
    const rest = await Promise.all(Array.from({ length: Math.min(pages, PURCHASE_PAGES) - 1 }, (_, i) => newest(i + 2)));
    const bought = [first, ...rest].flatMap((p) => p.items).filter((v) => v.daysInStock < Number(day.slice(8)));
    const details = await Promise.all(bought.map((v) => callAs<{ purchasePricePkr: string | null }>(access, `/stock/vehicles/${v.id}`)));
    return {
      cars: bought.length,
      cost: details.reduce((sum, d) => sum + Number(d.purchasePricePkr ?? 0), 0),
      missingPrice: details.filter((d) => d.purchasePricePkr === null).length,
      partial: pages > PURCHASE_PAGES,
    };
  }

  const [stock, updated, listed, report, sales, drafts, leads, followUps, purchases] = await Promise.all([
    newest(1).catch(() => null),
    ask<Page<StockItem>>(true, "/stock/vehicles?sort=updated"),
    fetchStock().catch(() => null),
    ask<Report>(can.money(role), `/finance/report?from=${months[0]}-01&to=${day}`),
    ask<Page<Sale>>(can.sales(role), "/finance/sales?status=finalized"),
    ask<Page<Sale>>(can.sales(role), "/finance/sales?status=draft"),
    ask<Page<Lead> & { counts: Record<string, number> }>(can.leads(role), "/crm/leads"),
    ask<FollowUp[]>(can.leads(role), "/crm/follow-ups?scope=all"),
    can.money(role) ? getPurchases().catch(() => null) : null,
  ]);

  const count = (s: string) => stock?.counts[s] ?? 0;
  const bodies = new Map<string, number>();
  for (const v of listed ?? []) bodies.set(v.body ?? "Not set", (bodies.get(v.body ?? "Not set") ?? 0) + 1);

  const trend =
    report &&
    months.map((month) => {
      const m = report.series.find((s) => s.period.startsWith(month));
      const sold = Number(m?.revenuePkr ?? 0);
      const profit = Number(m?.netProfitPkr ?? 0);
      return { month, cars: m?.carsSold ?? 0, sales: sold, profit, cost: sold - profit };
    });

  const since = Date.now() - 30 * DAY;
  const arrivals = stock?.items.filter((v) => Date.parse(v.createdAt) >= since).length ?? 0;
  return {
    role,
    day,
    stock: stock && {
      inStock: count("draft") + count("available") + count("reserved"),
      draft: count("draft"),
      available: count("available"),
      reserved: count("reserved"),
      sold: count("sold"),
      // One page is 25 cars. When all of them are new there may be more.
      arrivals: arrivals === stock.pageSize && stock.total > arrivals ? `${arrivals}+` : String(arrivals),
    },
    updates: updated && updated.items.slice(0, 6).map((v) => ({ id: v.id, name: `${v.modelYear} ${v.make} ${v.model}`, status: v.status, at: v.updatedAt })),
    bodies: listed && [...bodies].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value),
    trend,
    stockCost: report && { cars: report.stock.cars, value: Number(report.stock.costPkr), missing: report.stock.missingPurchasePrice },
    receivables: report && { sales: report.receivables.sales, balance: Number(report.receivables.balancePkr) },
    purchases,
    sales: sales && sales.items.slice(0, 6),
    /** Profit counts a missing purchase price as zero cost, so it must be pointed out. */
    salesMissingCost: sales?.items.filter((s) => s.missingPurchasePrice).length ?? 0,
    drafts: drafts && { count: drafts.total, balance: drafts.items.reduce((sum, s) => sum + Number(s.balancePkr), 0), partial: drafts.total > drafts.items.length },
    leads: leads && { fresh: leads.counts.new ?? 0, recent: leads.items.slice(0, 6) },
    followUps: followUps && { overdue: followUps.filter((f) => Date.parse(f.dueAt) < Date.now()).length, total: followUps.length, next: followUps.slice(0, 6).map((f) => ({ ...f, overdue: Date.parse(f.dueAt) < Date.now() })) },
  };
}
