import { Mail, MessageCircle, Phone } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { BackLink } from "@/components/admin/back-link";
import { FollowUpDone, FollowUpForm, LeadControls, NoteForm } from "@/components/admin/lead-forms";
import { Panel } from "@/components/admin/parts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { pkrShort } from "@/lib/format";
import { getCarChoices, getLead, getSalesStaff, type Activity } from "@/lib/staff/crm";
import { dateTime, FOLLOW_UP_KINDS, fullDate, KINDS, NOTE_KINDS, SOURCES, STATUS_TONE, STATUSES, whatsappChat, type LeadStatus } from "@/lib/staff/crm-fields";
import { can, ROLES, type Role } from "@/lib/staff/roles";
import { requireStaff } from "@/lib/staff/session";
import { cn } from "@/lib/utils";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { role } = await requireStaff();
  if (!can.leads(role)) return { title: "Lead" };
  return { title: `Lead: ${(await getLead((await params).id)).customer.name}` };
}

const label = <T extends Record<string, string>>(m: T, k: string) => m[k as keyof T] ?? k;

/** What an inquiry's form fields are called on the website. */
const DETAIL: Record<string, string> = { make: "Make", model: "Model", year: "Year", mileageKm: "Mileage (km)", expectedPricePkr: "Asking (PKR)" };

function Entry({ a }: { a: Activity }) {
  const meta = a.meta as { from?: string | null; to?: string | null; followUpKind?: string; note?: string | null; details?: Record<string, unknown> };
  let title: string;
  let body = a.body;
  if (a.kind === "inquiry") title = "Website inquiry";
  else if (a.kind === "status_change") {
    title = `Stage: ${label(STATUSES, String(meta.from))} to ${label(STATUSES, String(meta.to))}`;
    body = a.body && `Reason: ${a.body}`;
  } else if (a.kind === "assignment") title = meta.to ? `Assigned to ${meta.to}` : "Unassigned";
  else if (a.kind === "follow_up") {
    title = `${label(FOLLOW_UP_KINDS, String(meta.followUpKind))} done`;
    body = [meta.note && `Planned: ${meta.note}`, a.body && `Outcome: ${a.body}`].filter(Boolean).join("\n") || null;
  } else title = label(NOTE_KINDS, a.kind);
  const details = a.kind === "inquiry" && meta.details ? Object.entries(meta.details).filter(([, v]) => v !== null && v !== "") : [];
  return (
    <li className="relative border-l-2 border-ivory pb-5 pl-5 last:pb-0">
      <span aria-hidden className="absolute top-1.5 -left-[5px] size-2 rounded-full bg-gold-deep" />
      <p className="text-sm">
        <span className="font-semibold">{title}</span> <span className="text-slate">{dateTime(a.createdAt)}{a.actor ? `, ${a.actor}` : a.kind === "inquiry" ? ", from the website" : ""}</span>
      </p>
      {body && <p className="mt-1 text-sm whitespace-pre-line">{body}</p>}
      {details.length > 0 && (
        <dl className="mt-1 grid grid-cols-[auto_1fr] gap-x-3 text-sm">
          {details.map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="text-slate">{DETAIL[k] ?? k}</dt>
              <dd>{k !== "year" && /^\d+$/.test(String(v)) ? Number(v).toLocaleString("en-US") : String(v)}</dd>
            </div>
          ))}
        </dl>
      )}
    </li>
  );
}

export default async function LeadPage({ params, searchParams }: Props) {
  const [{ id }, raw] = await Promise.all([params, searchParams]);
  const { role, userId } = await requireStaff();
  if (!can.leads(role)) return <p className="py-8">Leads are for the owner, general managers and sales executives.</p>;
  const assign = can.assignLeads(role);
  const [lead, cars, staff] = await Promise.all([getLead(id), getCarChoices(), assign ? getSalesStaff() : null]);
  const c = lead.customer;
  const open = lead.followUps.filter((f) => !f.completedAt);
  const done = lead.followUps.filter((f) => f.completedAt);
  const closed = lead.status === "converted" || lead.status === "lost";
  const mine = assign || lead.assignedTo === userId;
  const wa = whatsappChat(c.phone);
  // eslint-disable-next-line react-hooks/purity
  const now = Date.now();
  const min = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Karachi", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).format(now).replace(" ", "T");
  // The car list only has cars in stock; keep the lead's own car even after it is sold.
  const carChoices = [...(lead.vehicle && !cars.some((v) => v.id === lead.vehicle?.id) ? [{ id: lead.vehicle.id, label: lead.vehicle.name }] : []), ...cars.map((v) => ({ id: v.id, label: v.name }))];
  const budget = [c.budgetMinPkr, c.budgetMaxPkr].map((v) => v && pkrShort(Number(v)));

  return (
    <>
      <div className="pt-6">
        <BackLink href="/staff/leads">Leads</BackLink>
      </div>
      <div className="flex flex-wrap items-end justify-between gap-4 py-6">
        <div>
          <h1 className="text-2xl font-extrabold sm:text-3xl">{c.name}</h1>
          <p className="mt-2 flex flex-wrap items-center gap-2 text-sm text-slate">
            <Badge tone={STATUS_TONE[lead.status]}>{STATUSES[lead.status]}</Badge>
            {label(KINDS, lead.kind)}. Source: {label(SOURCES, lead.source)}. Added {fullDate(lead.createdAt)}
          </p>
          {raw.existing === "1" && <p className="mt-3 rounded-md bg-warn-soft px-3 py-2 text-sm">This phone number already belonged to {c.name}, so the lead was added to their record.</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          {can.sales(role) && mine && lead.kind === "buy" && !closed && (
            <Button asChild variant="gold">
              <Link href={`/staff/sales/new?lead=${lead.id}`}>Record a sale</Link>
            </Button>
          )}
          <Button asChild variant="outline">
            <a href={`tel:${c.phone.replace(/[^\d+]/g, "")}`}>
              <Phone aria-hidden /> Call
            </a>
          </Button>
          {wa && (
            <Button asChild variant="outline">
              <a href={wa} target="_blank" rel="noreferrer">
                <MessageCircle aria-hidden /> WhatsApp
              </a>
            </Button>
          )}
          {c.email && (
            <Button asChild variant="outline">
              <a href={`mailto:${c.email}`}>
                <Mail aria-hidden /> Email
              </a>
            </Button>
          )}
        </div>
      </div>

      <div className="grid items-start gap-5 xl:grid-cols-[1fr_22rem]">
        <div className="space-y-5">
          <Panel title="Follow-ups" note={closed ? "Reopen the lead to schedule another." : "Reminders for calls, messages and showroom visits."}>
            {open.length > 0 && (
              <ul className="mb-5 divide-y border-y">
                {open.map((f) => {
                  const late = Date.parse(f.dueAt) < now;
                  return (
                    <li key={f.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-3 text-sm">
                      <div>
                        <p className={cn("font-semibold", late && "text-danger")}>
                          {label(FOLLOW_UP_KINDS, f.kind)}, {late ? "overdue since " : ""}
                          {dateTime(f.dueAt)}
                        </p>
                        <p className="text-slate">{[f.note, f.assignedEmail].filter(Boolean).join(", ")}</p>
                      </div>
                      {mine && <FollowUpDone id={f.id} label={`${label(FOLLOW_UP_KINDS, f.kind)} ${dateTime(f.dueAt)}`} />}
                    </li>
                  );
                })}
              </ul>
            )}
            {!closed && mine && <FollowUpForm id={lead.id} staff={staff && staff.map((s) => ({ id: s.id, label: s.email }))} canAssign={assign} min={min} />}
            {open.length === 0 && (closed || !mine) && <p className="text-sm text-slate">Nothing scheduled.</p>}
          </Panel>

          <Panel title="History" note="Calls, messages and visits, newest first.">
            {mine && (
              <div className="mb-6">
                <NoteForm id={lead.id} />
              </div>
            )}
            <ol>
              {lead.activities.map((a) => (
                <Entry key={a.id} a={a} />
              ))}
            </ol>
            {lead.activities.length === 0 && <p className="text-sm text-slate">Nothing recorded yet.</p>}
            {done.length > 0 && <p className="mt-4 text-xs text-slate">Completed follow-ups appear in the history with their outcome.</p>}
          </Panel>
        </div>

        {/* First on a phone: stage and contact details matter more there than the history. */}
        <div className="order-first space-y-5 xl:order-none">
          <Panel title="Lead">
            <LeadControls id={lead.id} status={lead.status} assignedTo={lead.assignedTo} vehicleId={lead.vehicle?.id ?? null} staff={staff && staff.map((s) => ({ id: s.id, label: `${s.email}, ${ROLES[s.role as Role]?.label ?? s.role}` }))} cars={carChoices} userId={userId} canAssign={assign} />
            {lead.status === "lost" && lead.lostReason && <p className="mt-4 text-sm">Lost because: {lead.lostReason}</p>}
            {!assign && <p className="mt-4 text-sm text-slate">Assigned to {lead.assignedEmail ?? "nobody"}.</p>}
            {lead.vehicle && (
              <p className="mt-4 text-sm">
                <Link href={`/staff/inventory/${lead.vehicle.id}`} className="font-semibold underline underline-offset-4">
                  {lead.vehicle.name}
                </Link>
                {lead.vehicle.askingPricePkr && <span className="text-slate">, {pkrShort(Number(lead.vehicle.askingPricePkr))}</span>}
              </p>
            )}
          </Panel>
          <Panel title="Customer">
            <dl className="space-y-2 text-sm">
              {[
                ["Phone", c.phone],
                ["Email", c.email],
                ["City", c.city],
                ["Budget", budget[0] && budget[1] ? `${budget[0]} to ${budget[1]}` : budget[1] ? `Up to ${budget[1]}` : budget[0] ? `From ${budget[0]}` : null],
                ["Looking for", c.preferences],
              ].map(([k, v]) => (
                <div key={k} className="grid grid-cols-[6.5rem_1fr] gap-2">
                  <dt className="text-slate">{k}</dt>
                  <dd className="break-words whitespace-pre-line">{v ?? <span className="text-slate">Not recorded</span>}</dd>
                </div>
              ))}
            </dl>
            <Link href={`/staff/customers/${c.id}`} className="mt-4 inline-block text-sm font-semibold underline underline-offset-4">
              Customer record and other leads
            </Link>
          </Panel>
          {lead.otherLeads.length > 0 && (
            <Panel title="Other leads from this customer">
              <ul className="divide-y text-sm">
                {lead.otherLeads.map((o) => (
                  <li key={o.id} className="flex items-center justify-between gap-2 py-2">
                    <Link href={`/staff/leads/${o.id}`} className="underline underline-offset-4">
                      {fullDate(o.createdAt)}, {label(SOURCES, o.source)}
                    </Link>
                    <Badge tone={STATUS_TONE[o.status as LeadStatus]}>{STATUSES[o.status as LeadStatus]}</Badge>
                  </li>
                ))}
              </ul>
            </Panel>
          )}
        </div>
      </div>
    </>
  );
}
