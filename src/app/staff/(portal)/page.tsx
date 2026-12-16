import type { Metadata } from "next";
import Link from "next/link";
import { BarList, ColumnChart } from "@/components/admin/charts";
import { AdminHeading, Headline, Panel, Stat } from "@/components/admin/parts";
import { Badge } from "@/components/ui/badge";
import { pkrShort } from "@/lib/format";
import { STAGE_TONE, STATUS } from "@/lib/staff/car-fields";
import { getStaffDashboard } from "@/lib/staff/dashboard";
import { can } from "@/lib/staff/roles";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Dashboard" };

const FAILED = "This part could not be loaded. Reload the page to try again.";
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const words = (s: string) => (s.charAt(0).toUpperCase() + s.slice(1)).replaceAll("_", " ");
const monthName = (m: string, style: "short" | "long") => new Intl.DateTimeFormat("en-GB", { month: style, timeZone: "UTC" }).format(new Date(`${m}-01`));
// Pakistan time on every server.
const date = (iso: string) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Karachi" }).format(new Date(iso));
const dateTime = (iso: string) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Asia/Karachi" }).format(new Date(iso));

export default async function StaffDashboard() {
  const d = await getStaffDashboard();
  const money = can.money(d.role);
  const sells = can.sales(d.role);
  const leads = can.leads(d.role);
  const now = d.trend?.at(-1);
  const month = monthName(d.day.slice(0, 7), "long");
  const labels = d.trend?.map((t) => monthName(t.month, "short")) ?? [];
  const p = d.purchases;

  return (
    <>
      <AdminHeading title="Dashboard">
        {month} so far, up to {date(d.day)}.
      </AdminHeading>

      {money && (
        <section aria-label={`${month} summary`} className="on-dark grid gap-px overflow-hidden rounded-lg bg-ink-3 text-ivory sm:grid-cols-3">
          <Headline label="Sales" value={now ? pkrShort(now.sales) : "Not available"} note={now ? plural(now.cars, "car sold", "cars sold") : FAILED} />
          <Headline label="Profit on cars sold" value={now ? pkrShort(now.profit) : "Not available"} note={now ? "After purchase price and car expenses" : FAILED} accent />
          <Headline
            label="Purchases"
            value={p ? pkrShort(p.cost) : "Not available"}
            note={p ? [plural(p.cars, "car bought", "cars bought"), p.missingPrice && `${p.missingPrice} without a price`, p.partial && "newest 100 cars only"].filter(Boolean).join(", ") : FAILED}
          />
        </section>
      )}
      {d.salesMissingCost > 0 && (
        <p role="note" className="mt-3 rounded-md bg-warn-soft px-4 py-3 text-sm font-medium text-gold-deep">
          {plural(d.salesMissingCost, "recent sale has", "recent sales have")} no purchase price, so the profit shown is too high until it is filled in.
        </p>
      )}

      {/* Grows to fill each row, whatever number of figures a role sees. */}
      <dl className="mt-5 flex flex-wrap gap-px overflow-hidden rounded-lg border bg-line *:min-w-36 *:flex-1 sm:*:min-w-44">
        {d.stock ? (
          <>
            <Stat label="In stock" value={String(d.stock.inStock)} note={d.stockCost ? `${pkrShort(d.stockCost.value)} at cost${d.stockCost.missing ? `, ${d.stockCost.missing} without a price` : ""}` : `${d.stock.draft} not listed yet`} />
            <Stat label="Available" value={String(d.stock.available)} note="On the website" />
            <Stat label="Reserved" value={String(d.stock.reserved)} note="Not counted as sold" />
            <Stat label="Sold" value={String(d.stock.sold)} note="All time" />
            <Stat label="New arrivals" value={d.stock.arrivals} note="Added in the last 30 days" />
          </>
        ) : (
          <Stat label="Stock" value="Not available" note={FAILED} />
        )}
        {sells && <Stat label="Pending payments" value={d.drafts ? pkrShort(d.drafts.balance) : "Not available"} note={d.drafts ? `${plural(d.drafts.count, "sale")} not finalised${d.drafts.partial ? ", newest 30 added up" : ""}` : FAILED} />}
        {money && <Stat label="Buyers owe us" value={d.receivables ? pkrShort(d.receivables.balance) : "Not available"} note={d.receivables ? `${plural(d.receivables.sales, "finalised sale")}` : FAILED} />}
        {leads && <Stat label="New leads" value={d.leads ? String(d.leads.fresh) : "Not available"} note={d.leads ? "Not contacted yet" : FAILED} />}
        {leads && <Stat label="Follow-ups" value={d.followUps ? String(d.followUps.total) : "Not available"} note={d.followUps ? `Next 7 days, ${d.followUps.overdue} overdue` : FAILED} />}
      </dl>

      {money && (
        <div className="mt-5 grid gap-5 xl:grid-cols-2">
          <Panel title="Sales and cost of cars sold" note="Last 12 months">
            {d.trend ? (
              <ColumnChart
                caption="Monthly sales and cost of cars sold"
                labels={labels}
                series={[
                  { label: "Sales", color: "var(--color-chart-1)", values: d.trend.map((t) => t.sales) },
                  { label: "Cost", color: "var(--color-chart-2)", values: d.trend.map((t) => t.cost) },
                ]}
              />
            ) : (
              <Empty>{FAILED}</Empty>
            )}
          </Panel>
          <Panel title="Profit and loss by month" note="Last 12 months. Bars below the line are losses">
            {d.trend ? <ColumnChart caption="Profit or loss by month" labels={labels} series={[{ label: "Profit", color: "var(--color-chart-1)", values: d.trend.map((t) => t.profit) }]} /> : <Empty>{FAILED}</Empty>}
          </Panel>
        </div>
      )}

      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <Panel title="Stock by status">
          {d.stock ? (
            <BarList
              unit={["car", "cars"]}
              items={[
                { label: "Draft", value: d.stock.draft },
                { label: "Available", value: d.stock.available },
                { label: "Reserved", value: d.stock.reserved },
                { label: "Sold", value: d.stock.sold },
              ]}
            />
          ) : (
            <Empty>{FAILED}</Empty>
          )}
        </Panel>
        <Panel title="Listed cars by type">{d.bodies?.length ? <BarList items={d.bodies} unit={["car", "cars"]} /> : <Empty>{d.bodies ? "No cars are listed on the website." : FAILED}</Empty>}</Panel>
      </div>

      {sells && (
        <div className="mt-5">
          <Panel title={money ? "Recent sales" : "Your recent sales"}>
            {d.sales?.length ? (
              <div className="-mx-5 overflow-x-auto px-5">
                <table className="w-full min-w-[40rem] text-left text-sm">
                  <thead>
                    <tr className="border-b text-slate">
                      {["Car", "Buyer", "Date", "Sale price", "Still to receive", ...(money ? ["Profit"] : [])].map((h, i) => (
                        <th key={h} scope="col" className={cn("py-2.5 pr-4 font-semibold last:pr-0", i > 2 && "text-right")}>
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {d.sales.map((s) => {
                      const balance = Number(s.balancePkr);
                      return (
                        <tr key={s.id} className="relative border-b last:border-0 hover:bg-paper">
                          <td className="py-3 pr-4 font-semibold">
                            <Link href={`/staff/sales/${s.id}`} className="after:absolute after:inset-0">
                              {s.vehicleName}
                            </Link>
                          </td>
                          <td className="py-3 pr-4">{s.customerName}</td>
                          <td className="py-3 pr-4 whitespace-nowrap">{date(s.saleDate)}</td>
                          <td className="py-3 pr-4 text-right whitespace-nowrap">{pkrShort(Number(s.salePricePkr))}</td>
                          <td className={cn("py-3 pr-4 text-right whitespace-nowrap", !money && "pr-0", balance > 0 ? "font-semibold text-danger" : "text-slate")}>{balance > 0 ? pkrShort(balance) : "Paid"}</td>
                          {money && <td className={cn("py-3 text-right font-semibold whitespace-nowrap", Number(s.profitPkr) < 0 && "text-danger")}>{s.missingPurchasePrice || s.profitPkr == null ? "No purchase price" : pkrShort(Number(s.profitPkr))}</td>}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <Empty>{d.sales ? "No finalised sales yet." : FAILED}</Empty>
            )}
          </Panel>
        </div>
      )}

      <div className="mt-5 grid gap-5 lg:grid-cols-2 xl:grid-cols-3">
        {leads && (
          <Panel title="Upcoming follow-ups">
            {d.followUps?.next.length ? (
              <ul className="divide-y text-sm">
                {d.followUps.next.map((f) => {
                  const late = f.overdue;
                  return <Row key={f.id} href={`/staff/leads/${f.leadId}`} title={f.customerName} sub={[words(f.kind), f.vehicleName].filter(Boolean).join(", ")} end={<span className={cn(late && "font-semibold text-danger")}>{late ? `Overdue, ${dateTime(f.dueAt)}` : dateTime(f.dueAt)}</span>} />;
                })}
              </ul>
            ) : (
              <Empty>{d.followUps ? "Nothing is due in the next 7 days." : FAILED}</Empty>
            )}
          </Panel>
        )}
        {leads && (
          <Panel title="Recent customer activity">
            {d.leads?.recent.length ? (
              <ul className="divide-y text-sm">
                {d.leads.recent.map((l) => (
                  <Row key={l.id} href={`/staff/leads/${l.id}`} title={l.customerName} sub={[words(l.status), l.vehicleName].filter(Boolean).join(", ")} end={dateTime(l.lastActivityAt)} />
                ))}
              </ul>
            ) : (
              <Empty>{d.leads ? "No leads yet. Website inquiries appear here." : FAILED}</Empty>
            )}
          </Panel>
        )}
        <Panel title="Recent stock updates">
          {d.updates?.length ? (
            <ul className="divide-y text-sm">
              {d.updates.map((v) => (
                <Row key={v.id} href={`/staff/inventory/${v.id}`} title={v.name} sub={dateTime(v.at)} end={<Badge tone={STAGE_TONE[STATUS[v.status]]}>{STATUS[v.status]}</Badge>} />
              ))}
            </ul>
          ) : (
            <Empty>{d.updates ? "No cars yet." : FAILED}</Empty>
          )}
        </Panel>
      </div>
    </>
  );
}

function Row({ title, sub, end, href }: { href?: string; title: string; sub: string; end: React.ReactNode }) {
  return (
    <li className="flex items-center justify-between gap-4 py-2.5">
      <span className="min-w-0">
        {href ? (
          <Link href={href} className="block truncate font-semibold hover:underline">
            {title}
          </Link>
        ) : (
          <span className="block truncate font-semibold">{title}</span>
        )}
        <span className="block truncate text-slate">{sub}</span>
      </span>
      <span className="shrink-0 text-right text-slate">{end}</span>
    </li>
  );
}

const Empty = ({ children }: { children: React.ReactNode }) => <p className="text-sm text-slate">{children}</p>;
