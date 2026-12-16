import { CarFront, Phone } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { FollowUpDone } from "@/components/admin/lead-forms";
import { AdminHeading } from "@/components/admin/parts";
import { Badge } from "@/components/ui/badge";
import { getAgenda, type AgendaItem } from "@/lib/staff/crm";
import { dateTime, dayKey, dayName, FOLLOW_UP_KINDS, STATUS_TONE, STATUSES, time } from "@/lib/staff/crm-fields";
import { can } from "@/lib/staff/roles";
import { requireStaff } from "@/lib/staff/session";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Follow-ups" };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

/** Calls, messages and showroom visits that are overdue or due in the next seven days, day by day. */
export default async function FollowUpsPage({ searchParams }: Props) {
  const raw = await searchParams;
  const { role } = await requireStaff();
  if (!can.leads(role)) return <AdminHeading title="Follow-ups">Follow-ups are for the owner, general managers and sales executives.</AdminHeading>;
  const all = can.assignLeads(role) && raw.who === "all";
  const items = await getAgenda(all ? "all" : "mine");
  // eslint-disable-next-line react-hooks/purity
  const now = Date.now();
  const today = dayKey(new Date(now));
  const days = Array.from({ length: 7 }, (_, i) => dayKey(new Date(now + i * 86_400_000)));
  const overdue = items.filter((f) => Date.parse(f.dueAt) < now);
  const byDay = (d: string) => items.filter((f) => Date.parse(f.dueAt) >= now && dayKey(f.dueAt) === d);
  const later = items.filter((f) => Date.parse(f.dueAt) >= now && !days.includes(dayKey(f.dueAt)));

  return (
    <>
      <AdminHeading title="Follow-ups">Overdue reminders and the next seven days, in Pakistan time. Schedule new ones from a lead.</AdminHeading>
      {can.assignLeads(role) && (
        <nav aria-label="Whose follow-ups" className="mb-5 flex w-fit rounded-md border bg-white p-1 text-sm font-semibold">
          {[
            ["mine", "Mine"],
            ["all", "Everyone's"],
          ].map(([v, l]) => (
            <Link key={v} href={`/staff/follow-ups${v === "all" ? "?who=all" : ""}`} aria-current={(v === "all") === all ? "page" : undefined} className={cn("flex h-9 items-center rounded-sm px-3 text-slate hover:text-ink", (v === "all") === all && "bg-ink text-ivory hover:text-ivory")}>
              {l}
            </Link>
          ))}
        </nav>
      )}
      <div className="space-y-6">
        {overdue.length > 0 && <Day title={`Overdue (${overdue.length})`} items={overdue} showDate late />}
        {days.map((d) => (
          <Day key={d} title={d === today ? `Today, ${dayName(d)}` : dayName(d)} items={byDay(d)} />
        ))}
        {later.length > 0 && <Day title="Later" items={later} showDate />}
      </div>
    </>
  );
}

function Day({ title, items, showDate, late }: { title: string; items: AgendaItem[]; showDate?: boolean; late?: boolean }) {
  return (
    <section aria-label={title}>
      <h2 className={cn("mb-2 text-sm font-bold", late && "text-danger")}>{title}</h2>
      {items.length === 0 ? (
        <p className="rounded-lg border border-dashed px-4 py-3 text-sm text-slate">Nothing due.</p>
      ) : (
        <ul className="divide-y overflow-hidden rounded-lg border bg-white">
          {items.map((f) => (
            <li key={f.id} className="flex flex-wrap items-center gap-x-5 gap-y-2 p-4">
              <p className={cn("w-28 shrink-0 text-sm font-semibold", late && "text-danger")}>{showDate ? dateTime(f.dueAt) : time(f.dueAt)}</p>
              <div className="min-w-0 grow">
                <p className="text-sm">
                  <span className="font-semibold">{FOLLOW_UP_KINDS[f.kind as keyof typeof FOLLOW_UP_KINDS] ?? f.kind}</span> with{" "}
                  <Link href={`/staff/leads/${f.leadId}`} className="font-semibold underline underline-offset-4">
                    {f.customerName}
                  </Link>{" "}
                  <Badge tone={STATUS_TONE[f.leadStatus]}>{STATUSES[f.leadStatus]}</Badge>
                </p>
                <p className="mt-1 flex flex-wrap gap-x-4 text-sm text-slate [&_svg]:size-3.5">
                  <span className="inline-flex items-center gap-1.5">
                    <Phone aria-hidden /> {f.customerPhone}
                  </span>
                  {f.vehicleName && (
                    <span className="inline-flex items-center gap-1.5">
                      <CarFront aria-hidden /> {f.vehicleName}
                    </span>
                  )}
                  {f.note && <span>{f.note}</span>}
                  {f.assignedEmail && <span>{f.assignedEmail}</span>}
                </p>
              </div>
              <FollowUpDone id={f.id} label={`${f.customerName} ${dateTime(f.dueAt)}`} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
