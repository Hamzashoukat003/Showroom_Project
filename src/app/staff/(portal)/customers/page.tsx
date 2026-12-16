import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { AdminHeading } from "@/components/admin/parts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { getCustomers } from "@/lib/staff/crm";
import { dateTime, SOURCES } from "@/lib/staff/crm-fields";
import { can } from "@/lib/staff/roles";
import { requireStaff } from "@/lib/staff/session";

export const metadata: Metadata = { title: "Customers" };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function CustomersPage({ searchParams }: Props) {
  const raw = await searchParams;
  const { role } = await requireStaff();
  if (!can.leads(role)) return <AdminHeading title="Customers">Customers are for the owner, general managers and sales executives.</AdminHeading>;
  const q = (typeof raw.q === "string" ? raw.q : "").trim().slice(0, 60);
  const page = Math.min(500, Math.max(1, Number.parseInt(typeof raw.page === "string" ? raw.page : "") || 1));
  const list = await getCustomers({ ...(q && { q }), page: String(page) });
  const pages = Math.max(1, Math.ceil(list.total / list.pageSize));
  const href = (p: number) => `/staff/customers?${new URLSearchParams({ ...(q && { q }), page: String(p) })}`;

  return (
    <>
      <AdminHeading
        title="Customers"
        action={
          <Button asChild variant="gold">
            <Link href="/staff/leads/new">Add lead</Link>
          </Button>
        }
      >
        {role === "sales_rep" ? "Customers of your leads, and of leads nobody has taken yet." : "Everyone who has asked about a car. A customer is added with their first lead."}
      </AdminHeading>
      <Form action="/staff/customers" key={q} className="mb-4 flex flex-wrap items-center gap-3">
        <Input type="search" name="q" aria-label="Search customers" placeholder="Name, phone or email" defaultValue={q} className="sm:w-72" />
        <Button type="submit" variant="outline">
          Search
        </Button>
        <p role="status" className="text-sm text-slate sm:ml-auto">
          {list.total} {list.total === 1 ? "customer" : "customers"}
        </p>
      </Form>
      {list.items.length === 0 ? (
        <div className="rounded-lg border bg-white px-6 py-14 text-center font-bold">{q ? `No customers match "${q}"` : "No customers yet"}</div>
      ) : (
        <ul className="divide-y overflow-hidden rounded-lg border bg-white">
          {list.items.map((c) => (
            <li key={c.id} className="relative grid gap-x-4 gap-y-1 p-4 hover:bg-paper md:grid-cols-[2fr_1.5fr_8rem_11rem] md:items-center">
              <div className="min-w-0">
                <Link href={`/staff/customers/${c.id}`} className="font-semibold after:absolute after:inset-0">
                  {c.name}
                </Link>
                <p className="text-sm text-slate">{[c.phone, c.city].filter(Boolean).join(", ")}</p>
              </div>
              <p className="min-w-0 truncate text-sm text-slate">{c.email ?? ""}</p>
              <p className="text-sm">
                {c.openLeads > 0 ? `${c.openLeads} open` : "No open leads"}
                <span className="text-slate">, {SOURCES[c.source as keyof typeof SOURCES] ?? c.source}</span>
              </p>
              <p className="text-sm text-slate md:text-right">{c.lastActivityAt ? `Last activity ${dateTime(c.lastActivityAt)}` : ""}</p>
            </li>
          ))}
        </ul>
      )}
      {pages > 1 && (
        <nav aria-label="Pages" className="mt-5 flex items-center justify-center gap-4 text-sm">
          {page > 1 && (
            <Button asChild variant="outline">
              <Link href={href(page - 1)}>Previous</Link>
            </Button>
          )}
          Page {page} of {pages}
          {page < pages && (
            <Button asChild variant="outline">
              <Link href={href(page + 1)}>Next</Link>
            </Button>
          )}
        </nav>
      )}
    </>
  );
}
