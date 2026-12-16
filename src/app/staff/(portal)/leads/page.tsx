import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { LeadBoard, type BoardColumn } from "@/components/admin/lead-board";
import { AdminHeading } from "@/components/admin/parts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/field";
import { getLeads, type LeadRow } from "@/lib/staff/crm";
import { dateTime, OPEN, SOURCES, STATUS_TONE, STATUSES, type LeadStatus } from "@/lib/staff/crm-fields";
import { can } from "@/lib/staff/roles";
import { requireStaff } from "@/lib/staff/session";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Leads" };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

const WHO = { all: "Everyone's", me: "Mine", unassigned: "Not assigned" };
const LIST_TABS: Record<string, string> = { open: "Open", ...STATUSES, closed: "All closed" };

export default async function LeadsPage({ searchParams }: Props) {
  const raw = await searchParams;
  const text = (k: string) => (typeof raw[k] === "string" ? raw[k] : "");
  const { role, userId } = await requireStaff();
  if (!can.leads(role)) return <AdminHeading title="Leads">Leads are for the owner, general managers and sales executives.</AdminHeading>;

  const view = text("view") === "list" ? "list" : "board";
  const who = Object.hasOwn(WHO, text("who")) ? text("who") : "all";
  const source = Object.hasOwn(SOURCES, text("source")) ? text("source") : "";
  const q = text("q").trim().slice(0, 60);
  const status = Object.hasOwn(LIST_TABS, text("status")) ? text("status") : "open";
  const page = Math.min(500, Math.max(1, Number.parseInt(text("page")) || 1));
  const filters = { ...(who !== "all" && { assigned: who }), ...(source && { source }), ...(q && { q }) };
  const href = (change: Record<string, string>) => `/staff/leads?${new URLSearchParams({ view, ...(who !== "all" && { who }), ...(source && { source }), ...(q && { q }), ...(view === "list" && { status }), ...change })}`;
  const filtered = Object.keys(filters).length > 0;

  return (
    <>
      <AdminHeading
        title="Leads"
        action={
          <div className="flex flex-wrap gap-2">
            {can.assignLeads(role) && (
              <Button asChild variant="outline">
                <Link href="/staff/leads/report">Conversion report</Link>
              </Button>
            )}
            <Button asChild variant="gold">
              <Link href="/staff/leads/new">Add lead</Link>
            </Button>
          </div>
        }
      >
        {role === "sales_rep" ? "Leads assigned to you, and new ones nobody has taken yet." : "Website inquiries arrive here by themselves. Add calls, walk-ins and messages by hand."}
      </AdminHeading>

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <nav aria-label="View" className="flex rounded-md border bg-white p-1 text-sm font-semibold">
          {(["board", "list"] as const).map((v) => (
            <Link key={v} href={href({ view: v })} aria-current={v === view ? "page" : undefined} className={cn("flex h-9 items-center rounded-sm px-3 text-slate hover:text-ink", v === view && "bg-ink text-ivory hover:text-ivory")}>
              {v === "board" ? "Pipeline" : "List"}
            </Link>
          ))}
        </nav>
        <Form action="/staff/leads" key={`${who}${source}${q}`} className="flex flex-wrap items-center gap-3">
          <input type="hidden" name="view" value={view} />
          {view === "list" && <input type="hidden" name="status" value={status} />}
          <Input type="search" name="q" aria-label="Search leads" placeholder="Name or phone" defaultValue={q} className="sm:w-56" />
          <div className="w-40">
            <Select name="who" aria-label="Assigned to" defaultValue={who}>
              {Object.entries(WHO).map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </Select>
          </div>
          <div className="w-40">
            <Select name="source" aria-label="Source" defaultValue={source}>
              <option value="">Every source</option>
              {Object.entries(SOURCES).map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </Select>
          </div>
          <Button type="submit" variant="outline">
            Show
          </Button>
          {filtered && (
            <Link href={`/staff/leads?view=${view}`} className="text-sm font-semibold underline underline-offset-4">
              Clear
            </Link>
          )}
        </Form>
      </div>

      {view === "board" ? <Board filters={filters} href={href} userId={userId} canAssign={can.assignLeads(role)} /> : <List filters={filters} status={status} page={page} href={href} />}
    </>
  );
}

const CLOSED: LeadStatus[] = ["converted", "lost"];

async function Board({ filters, href, userId, canAssign }: { filters: Record<string, string>; href: (c: Record<string, string>) => string; userId: string; canAssign: boolean }) {
  const lists = await Promise.all([...OPEN, ...CLOSED].map((s) => getLeads({ ...filters, status: s })));
  const columns: BoardColumn[] = [...OPEN, ...CLOSED].map((s, i) => ({
    status: s,
    total: lists[i].total,
    closed: CLOSED.includes(s),
    items: CLOSED.includes(s) ? [] : lists[i].items,
    more: CLOSED.includes(s) || lists[i].total > lists[i].items.length ? href({ view: "list", status: s }) : null,
  }));
  // Rendered on the server for each request, so the time is the same everywhere on the page.
  // eslint-disable-next-line react-hooks/purity
  const now = Date.now();
  return <LeadBoard columns={columns} userId={userId} canAssign={canAssign} now={now} />;
}

async function List({ filters, status, page, href }: { filters: Record<string, string>; status: string; page: number; href: (c: Record<string, string>) => string }) {
  const list = await getLeads({ ...filters, status, page: String(page) });
  const pages = Math.max(1, Math.ceil(list.total / list.pageSize));
  // eslint-disable-next-line react-hooks/purity
  const now = Date.now();
  return (
    <>
      <nav aria-label="Filter by stage" className="flex gap-1 overflow-x-auto border-b">
        {Object.entries(LIST_TABS).map(([tab, label]) => (
          <Link key={tab} href={href({ status: tab, page: "1" })} aria-current={tab === status ? "page" : undefined} className={cn("flex h-11 shrink-0 items-center border-b-2 border-transparent px-3 text-sm font-semibold text-slate hover:text-ink", tab === status && "border-gold-deep text-ink")}>
            {label}
          </Link>
        ))}
      </nav>
      <p role="status" className="my-3 text-sm text-slate">
        {list.total} {list.total === 1 ? "lead" : "leads"}
      </p>
      {list.items.length === 0 ? (
        <div className="rounded-lg border bg-white px-6 py-14 text-center font-bold">No leads here</div>
      ) : (
        <ul className="divide-y overflow-hidden rounded-lg border bg-white">
          {list.items.map((l) => (
            <LeadLine key={l.id} lead={l} now={now} />
          ))}
        </ul>
      )}
      {pages > 1 && (
        <nav aria-label="Pages" className="mt-5 flex items-center justify-center gap-4 text-sm">
          {page > 1 && (
            <Button asChild variant="outline">
              <Link href={href({ page: String(page - 1) })}>Previous</Link>
            </Button>
          )}
          Page {page} of {pages}
          {page < pages && (
            <Button asChild variant="outline">
              <Link href={href({ page: String(page + 1) })}>Next</Link>
            </Button>
          )}
        </nav>
      )}
    </>
  );
}

function LeadLine({ lead: l, now }: { lead: LeadRow; now: number }) {
  const late = l.nextFollowUp && Date.parse(l.nextFollowUp) < now;
  return (
    <li className="relative grid gap-x-4 gap-y-1 p-4 hover:bg-paper md:grid-cols-[2fr_8rem_2fr_10rem] md:items-center">
      <div className="min-w-0">
        <Link href={`/staff/leads/${l.id}`} className="font-semibold after:absolute after:inset-0">
          {l.customerName}
        </Link>
        <p className="text-sm text-slate">
          {l.customerPhone}, {SOURCES[l.source as keyof typeof SOURCES] ?? l.source}
        </p>
      </div>
      <div>
        <Badge tone={STATUS_TONE[l.status]}>{STATUSES[l.status]}</Badge>
      </div>
      <p className="min-w-0 truncate text-sm text-slate">
        {l.vehicleName ?? "No car chosen"}, {l.assignedEmail ?? "not assigned"}
      </p>
      <p className={cn("text-sm text-slate md:text-right", late && "font-semibold text-danger")}>{l.nextFollowUp ? `${late ? "Overdue, " : "Next: "}${dateTime(l.nextFollowUp)}` : `Last activity ${dateTime(l.lastActivityAt)}`}</p>
    </li>
  );
}
