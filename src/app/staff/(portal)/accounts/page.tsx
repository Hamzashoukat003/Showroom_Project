import { Download } from "lucide-react";
import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { ColumnChart } from "@/components/admin/charts";
import { AdminHeading, Headline, Panel } from "@/components/admin/parts";
import { PrintButton } from "@/components/admin/print-button";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { amount, pkrShort } from "@/lib/format";
import { getBalances, getFinanceReport, type SaleRow } from "@/lib/staff/finance";
import { EXPENSE_CATEGORIES, showDay } from "@/lib/staff/finance-fields";
import { chartPoints, PRESETS, readPeriod, type Preset } from "@/lib/staff/period";
import { can } from "@/lib/staff/roles";
import { requireStaff } from "@/lib/staff/session";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Accounts" };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };
const label = (m: Record<string, string>, k: string) => m[k] ?? k;
const plural = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;

function Table({ heads, rows, empty }: { heads: string[]; rows: React.ReactNode[][]; empty: string }) {
  if (!rows.length) return <p className="text-sm text-slate">{empty}</p>;
  return (
    <div className="-mx-5 overflow-x-auto px-5">
      <table className="w-full min-w-[26rem] text-left text-sm">
        <thead>
          <tr className="border-b text-slate">
            {heads.map((h, i) => (
              <th key={h} scope="col" className={cn("py-2 pr-4 font-semibold last:pr-0", i > 0 && "text-right")}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-b last:border-0">
              {r.map((c, j) => (
                <td key={j} className={cn("py-2.5 pr-4 last:pr-0", j > 0 && "text-right whitespace-nowrap")}>
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const saleLink = (s: SaleRow) => (
  <Link href={`/staff/sales/${s.id}`} className="font-semibold underline-offset-4 hover:underline">
    {s.vehicleName}
  </Link>
);

export default async function AccountsPage({ searchParams }: Props) {
  const raw = await searchParams;
  const { role } = await requireStaff();
  if (!can.money(role)) return <AdminHeading title="Accounts">Accounts are for the owner, general managers and the accountant.</AdminHeading>;
  const period = readPeriod(raw);
  const { from, to } = period;
  const [r, balances] = await Promise.all([getFinanceReport({ from, to }), getBalances()]);
  const chart = chartPoints(from, to, r.series);
  const revenue = Number(r.totals.revenuePkr);
  const profit = Number(r.totals.netProfitPkr);
  const owed = balances.owed.reduce((n, s) => n + Number(s.balancePkr), 0);
  const held = balances.advances.reduce((n, s) => n + Number(s.receivedPkr), 0);
  const costs = r.expensesByCategory.reduce((n, e) => n + Number(e.amountPkr), 0);
  const range = `${showDay(from)} to ${showDay(to)}`;
  const exportHref = (what: string) => `/staff/accounts/export?${new URLSearchParams({ what, from, to })}`;

  return (
    <>
      <AdminHeading
        title="Accounts"
        action={
          <div className="flex flex-wrap gap-2 print:hidden">
            <Button asChild variant="outline">
              <Link href="/staff/sales">Sales</Link>
            </Button>
            <PrintButton />
          </div>
        }
      >
        Sales, profit and money owed for {range}. A sale counts on the day it is finalised; drafts and reservations do not.
      </AdminHeading>

      <div className="mb-5 flex flex-wrap items-end gap-3 print:hidden">
        <nav aria-label="Period" className="flex flex-wrap rounded-md border bg-white p-1 text-sm font-semibold">
          {(Object.keys(PRESETS) as Preset[]).map((p) => (
            <Link key={p} href={`/staff/accounts?p=${p}`} aria-current={period.preset === p ? "page" : undefined} className={cn("flex h-9 items-center rounded-sm px-3 text-slate hover:text-ink", period.preset === p && "bg-ink text-ivory hover:text-ivory")}>
              {PRESETS[p]}
            </Link>
          ))}
        </nav>
        <Form action="/staff/accounts" key={`${from}${to}`} className="flex flex-wrap items-end gap-2">
          <label className="flex flex-col gap-1 text-sm font-semibold">
            From
            <Input type="date" name="from" defaultValue={from} required className="w-40" />
          </label>
          <label className="flex flex-col gap-1 text-sm font-semibold">
            To
            <Input type="date" name="to" defaultValue={to} required className="w-40" />
          </label>
          <Button type="submit" variant="outline">
            Show
          </Button>
        </Form>
      </div>
      {period.problem && <p className="mb-5 rounded-md bg-warn-soft px-3 py-2 text-sm">{period.problem}</p>}

      <section aria-label="Summary" className="on-dark grid gap-px overflow-hidden rounded-lg bg-ink-3 text-ivory sm:grid-cols-2 xl:grid-cols-4">
        <Headline label="Sales" value={pkrShort(revenue)} note={`${plural(r.totals.carsSold, "car")} sold`} />
        <Headline label="Profit on cars sold" value={pkrShort(profit)} note={r.totals.carsSold ? `${pkrShort(Math.round(profit / r.totals.carsSold))} a car on average` : "No finalised sales"} accent />
        <Headline label="Money received" value={pkrShort(Number(r.collected.netPkr))} note={`${plural(r.collected.n, "payment")}, after refunds`} />
        <Headline label="Owed by buyers" value={pkrShort(Number(r.receivables.balancePkr))} note={`${plural(r.receivables.sales, "finalised sale")}, as of today`} />
      </section>

      <div className="mt-5 grid gap-5 xl:grid-cols-[3fr_2fr]">
        <Panel title={chart.daily ? "Sales and profit by day" : "Sales and profit by month"} note="Profit is the sale price less the purchase price and the car's own costs.">
          <ColumnChart
            caption={`Sales and profit, ${range}`}
            period={chart.daily ? "Day" : "Month"}
            labels={chart.labels}
            series={[
              { label: "Sales", color: "var(--color-chart-1)", values: chart.points.map((p) => p.sales) },
              { label: "Profit", color: "var(--color-chart-2)", values: chart.points.map((p) => p.profit) },
            ]}
          />
        </Panel>
        <Panel title="Profit and loss" note={range}>
          <dl className="space-y-2 text-sm">
            {[
              ["Sales (finalised)", pkrShort(revenue)],
              ["Cost of cars sold", `− ${pkrShort(Number(r.totals.costOfSalesPkr))}`],
              ["Profit on cars sold", pkrShort(profit)],
            ].map(([k, v], i) => (
              <div key={k} className={cn("flex justify-between gap-4", i === 2 && "border-t pt-2 text-base font-extrabold")}>
                <dt className={cn(i < 2 && "text-slate")}>{k}</dt>
                <dd className={cn("font-semibold", i === 2 && profit < 0 && "text-danger")}>{v}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-4 text-xs text-slate">Cost of cars sold is each car&apos;s purchase price plus its repair, transport, transfer and commission costs. Showroom running costs such as rent, salaries and bills are not recorded in the system yet, so they are not taken off here.</p>
          <dl className="mt-5 grid grid-cols-2 gap-3 border-t pt-4 text-sm">
            <div>
              <dt className="text-slate">Stock at cost</dt>
              <dd className="font-bold">{pkrShort(Number(r.stock.costPkr))}</dd>
              <dd className="text-xs text-slate">
                {plural(r.stock.cars, "car")}
                {r.stock.missingPurchasePrice > 0 && <span className="text-danger">, {r.stock.missingPurchasePrice} without a purchase price</span>}
              </dd>
            </div>
            <div>
              <dt className="text-slate">Stock at asking price</dt>
              <dd className="font-bold">{pkrShort(Number(r.stock.askingPkr))}</dd>
              <dd className="text-xs text-slate">If all sell at the asking price</dd>
            </div>
          </dl>
        </Panel>
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <Panel title="By salesperson" note={range}>
          <Table heads={["Salesperson", "Cars", "Sales (PKR)", "Profit (PKR)"]} empty="No finalised sales in this period." rows={r.bySalesperson.map((p) => [p.email, p.carsSold, amount(Number(p.revenuePkr)), <span key="p" className={cn(Number(p.netProfitPkr) < 0 && "text-danger")}>{amount(Number(p.netProfitPkr))}</span>])} />
        </Panel>
        <Panel title="Car costs paid" note={`${range}. Total ${pkrShort(costs)}`}>
          <Table heads={["What for", "Items", "Amount (PKR)"]} empty="No car costs recorded in this period." rows={r.expensesByCategory.map((e) => [label(EXPENSE_CATEGORIES, e.category), e.n, amount(Number(e.amountPkr))])} />
        </Panel>
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <Panel title="Owed by buyers" note={`Finalised sales not yet paid in full. Total ${pkrShort(owed)}`}>
          <Table heads={["Car and buyer", "Sold", "Still owed (PKR)"]} empty="Every finalised sale is paid in full." rows={balances.owed.map((s) => [<span key="c">{saleLink(s)}<span className="block text-xs text-slate">{s.customerName}{s.invoiceNumber && `, ${s.invoiceNumber}`}</span></span>, showDay(s.saleDate), <span key="b" className="font-semibold text-danger">{amount(Number(s.balancePkr))}</span>])} />
        </Panel>
        <Panel title="Advances on open deals" note={`Money taken on sales that are still drafts. It is the buyer's until the sale is finalised. Total ${pkrShort(held)}`}>
          <Table heads={["Car and buyer", "Received (PKR)", "Balance (PKR)"]} empty="No money is held on draft sales." rows={balances.advances.map((s) => [<span key="c">{saleLink(s)}<span className="block text-xs text-slate">{s.customerName}</span></span>, amount(Number(s.receivedPkr)), amount(Number(s.balancePkr))])} />
        </Panel>
      </div>
      {balances.partial && <p className="mt-3 text-sm text-slate">Only the newest 600 sales of each kind were added up for these two lists.</p>}

      <section className="mt-5 rounded-lg border bg-white p-5 print:hidden">
        <h2 className="font-bold">Download for Excel</h2>
        <p className="mt-0.5 text-sm text-slate">CSV files that open in Excel or Google Sheets. For a PDF, use Print or save as PDF above.</p>
        <div className="mt-4 flex flex-wrap gap-2">
          {[
            ["sales", `Sales, ${range}`],
            ["summary", "This summary"],
            ["owed", "Owed and advances"],
          ].map(([what, text]) => (
            <Button key={what} asChild variant="outline" className="h-auto min-h-11 max-w-full py-2 whitespace-normal">
              <a href={exportHref(what)} download>
                <Download aria-hidden /> {text}
              </a>
            </Button>
          ))}
        </div>
      </section>
    </>
  );
}

