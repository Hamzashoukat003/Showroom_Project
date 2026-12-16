import type { Metadata } from "next";
import Form from "next/form";
import { BackLink } from "@/components/admin/back-link";
import { AdminHeading, Panel, Stat } from "@/components/admin/parts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { getLeadReport } from "@/lib/staff/crm";
import { dayKey, fullDate, OPEN, SOURCES, STATUSES } from "@/lib/staff/crm-fields";
import { can } from "@/lib/staff/roles";
import { requireStaff } from "@/lib/staff/session";

export const metadata: Metadata = { title: "Lead conversion" };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const rate = (r: number | null) => (r === null ? "No closed leads" : `${r}%`);

/** Conversion counts only leads closed in the period: converted out of converted plus lost. */
export default async function LeadReportPage({ searchParams }: Props) {
  const raw = await searchParams;
  const { role } = await requireStaff();
  if (!can.assignLeads(role)) return <AdminHeading title="Lead conversion">Only the owner and the general manager can open this report.</AdminHeading>;
  // eslint-disable-next-line react-hooks/purity
  const now = Date.now();
  const today = dayKey(new Date(now));
  const pick = (k: string, fallback: string) => (typeof raw[k] === "string" && DAY.test(raw[k]) ? raw[k] : fallback);
  let from = pick("from", dayKey(new Date(now - 29 * 86_400_000)));
  let to = pick("to", today);
  if (from > to) [from, to] = [to, from];
  const r = await getLeadReport({ from, to });
  const t = r.totals;

  return (
    <>
      <div className="pt-6">
        <BackLink href="/staff/leads">Leads</BackLink>
      </div>
      <AdminHeading title="Lead conversion">
        {fullDate(`${r.from}T12:00:00+05:00`)} to {fullDate(`${r.to}T12:00:00+05:00`)}. The conversion rate counts leads closed in this period: converted, out of converted and lost.
      </AdminHeading>
      <Form action="/staff/leads/report" className="mb-6 flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1.5 text-sm font-semibold">
          From
          <Input type="date" name="from" defaultValue={from} max={today} className="w-44" />
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-semibold">
          To
          <Input type="date" name="to" defaultValue={to} max={today} className="w-44" />
        </label>
        <Button type="submit" variant="outline">
          Show
        </Button>
      </Form>

      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border bg-ivory lg:grid-cols-5">
        <Stat label="New leads" value={String(t.created)} note="Added in the period" />
        <Stat label="Converted" value={String(t.converted)} note="Closed as converted" />
        <Stat label="Lost" value={String(t.lost)} note="Closed as lost" />
        <Stat label="Conversion rate" value={rate(t.conversionRate)} note="Converted, of all closed" />
        <Stat label="Days to convert" value={t.avgDaysToConvert === null ? "None yet" : String(t.avgDaysToConvert)} note="Average, first contact to sale" />
      </dl>

      <div className="mt-5 grid items-start gap-5 xl:grid-cols-2">
        <Panel title="By source" note="Leads added in the period, by where they came from.">
          <Table head={["Source", "New", "Converted", "Lost", "Rate"]} rows={r.bySource.map((s) => [SOURCES[s.source as keyof typeof SOURCES] ?? s.source, s.created, s.converted, s.lost, rate(s.conversionRate)])} empty="No leads in this period." />
        </Panel>
        <Panel title="By person" note="Open now, and closed in the period.">
          <Table head={["Person", "Open", "Converted", "Lost", "Rate"]} rows={r.byPerson.map((p) => [p.email ?? "Not assigned", p.open, p.converted, p.lost, rate(p.conversionRate)])} empty="No leads yet." />
        </Panel>
        <Panel title="Pipeline now" note="Open leads at each stage today, whenever they were added.">
          <Table head={["Stage", "Leads"]} rows={OPEN.map((s) => [STATUSES[s], r.pipeline[s] ?? 0])} empty="" />
        </Panel>
        <Panel title="Why leads were lost" note="The five most given reasons in the period.">
          <Table head={["Reason", "Leads"]} rows={r.lostReasons.map((l) => [l.reason, l.n])} empty="No leads were lost in this period." />
        </Panel>
      </div>
    </>
  );
}

function Table({ head, rows, empty }: { head: string[]; rows: (string | number)[][]; empty: string }) {
  if (!rows.length) return <p className="text-sm text-slate">{empty}</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b text-left text-slate">
            {head.map((h, i) => (
              <th key={h} scope="col" className={i ? "py-2 pl-3 text-right font-semibold" : "py-2 font-semibold"}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y">
          {rows.map((row, i) => (
            <tr key={i}>
              {row.map((cell, j) =>
                j ? (
                  <td key={j} className="py-2 pl-3 text-right tabular-nums">
                    {cell}
                  </td>
                ) : (
                  <th key={j} scope="row" className="max-w-56 truncate py-2 text-left font-normal">
                    {cell}
                  </th>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
