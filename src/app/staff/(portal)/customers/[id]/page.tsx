import type { Metadata } from "next";
import Link from "next/link";
import { BackLink } from "@/components/admin/back-link";
import { CustomerForm } from "@/components/admin/lead-forms";
import { Panel } from "@/components/admin/parts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getCustomer } from "@/lib/staff/crm";
import { dateTime, fullDate, KINDS, SOURCES, STATUS_TONE, STATUSES } from "@/lib/staff/crm-fields";
import { can } from "@/lib/staff/roles";
import { requireStaff } from "@/lib/staff/session";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { role } = await requireStaff();
  if (!can.leads(role)) return { title: "Customer" };
  return { title: (await getCustomer((await params).id)).name };
}

export default async function CustomerPage({ params }: Props) {
  const { id } = await params;
  const { role } = await requireStaff();
  if (!can.leads(role)) return <p className="py-8">Customers are for the owner, general managers and sales executives.</p>;
  const c = await getCustomer(id);
  return (
    <>
      <div className="pt-6">
        <BackLink href="/staff/customers">Customers</BackLink>
      </div>
      <div className="flex flex-wrap items-end justify-between gap-4 py-6">
        <div>
          <h1 className="text-2xl font-extrabold sm:text-3xl">{c.name}</h1>
          <p className="mt-1 text-sm text-slate">
            Customer since {fullDate(c.createdAt)}. First came from {SOURCES[c.source as keyof typeof SOURCES] ?? c.source}.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline">
            <Link href={`/staff/sales/new?customer=${c.id}`}>Record a sale</Link>
          </Button>
          <Button asChild variant="gold">
            <Link href={`/staff/leads/new?customer=${c.id}`}>New lead for {c.name}</Link>
          </Button>
        </div>
      </div>
      <div className="grid items-start gap-5 xl:grid-cols-[1fr_24rem]">
        <Panel title="Details" note="Kept private to staff. Never shown on the website.">
          <CustomerForm id={c.id} values={c} />
        </Panel>
        <Panel title="Leads" note="Every time this customer has been in touch, newest first.">
          <ul className="divide-y border-y text-sm">
            {c.leads.map((l) => (
              <li key={l.id} className="py-3">
                <div className="flex items-center justify-between gap-2">
                  <Link href={`/staff/leads/${l.id}`} className="font-semibold underline underline-offset-4">
                    {l.vehicleName ?? KINDS[l.kind as keyof typeof KINDS] ?? l.kind}
                  </Link>
                  <Badge tone={STATUS_TONE[l.status]}>{STATUSES[l.status]}</Badge>
                </div>
                <p className="text-slate">
                  {SOURCES[l.source as keyof typeof SOURCES] ?? l.source}, {fullDate(l.createdAt)}. Last activity {dateTime(l.lastActivityAt)}
                </p>
              </li>
            ))}
          </ul>
          {c.leads.length === 0 && <p className="text-sm text-slate">No leads you can see.</p>}
        </Panel>
      </div>
    </>
  );
}
