import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { AdminHeading, Pager } from "@/components/admin/parts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { amount } from "@/lib/format";
import { getSales } from "@/lib/staff/finance";
import { SALE_STATUSES, SALE_TONE, showDay } from "@/lib/staff/finance-fields";
import { can } from "@/lib/staff/roles";
import { requireStaff } from "@/lib/staff/session";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Sales" };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

const TABS: Record<string, string> = { open: "All but cancelled", draft: "Drafts", finalized: "Finalised", cancelled: "Cancelled" };

export default async function SalesPage({ searchParams }: Props) {
  const raw = await searchParams;
  const text = (k: string) => (typeof raw[k] === "string" ? raw[k] : "");
  const { role } = await requireStaff();
  if (!can.sales(role)) return <AdminHeading title="Sales">Sales are for the owner, general managers, sales executives and the accountant.</AdminHeading>;
  const money = can.money(role);
  const status = Object.hasOwn(TABS, text("status")) ? text("status") : "open";
  const q = text("q").trim().slice(0, 60);
  const page = Math.min(500, Math.max(1, Number.parseInt(text("page")) || 1));
  const list = await getSales({ status, page: String(page), ...(q && { q }) });
  const pages = Math.max(1, Math.ceil(list.total / list.pageSize));
  const href = (change: Record<string, string>) => `/staff/sales?${new URLSearchParams({ status, ...(q && { q }), ...change })}`;
  const heads = ["Car", "Buyer", "Date", "Status", "Price (PKR)", "Still to receive", ...(money ? ["Profit"] : [])];

  return (
    <>
      <AdminHeading
        title="Sales"
        action={
          <div className="flex flex-wrap gap-2">
            {money && (
              <Button asChild variant="outline">
                <Link href="/staff/accounts">Accounts</Link>
              </Button>
            )}
            <Button asChild variant="gold">
              <Link href="/staff/sales/new">Record a sale</Link>
            </Button>
          </div>
        }
      >
        {money ? "Every sale, with payments and profit. A sale counts once it is finalised; a draft only reserves the car." : "Your sales. A draft reserves the car; the accountant or a manager finalises it once the deal is done."}
      </AdminHeading>

      <Form action="/staff/sales" key={q} className="mb-4 flex flex-wrap items-center gap-3">
        <input type="hidden" name="status" value={status} />
        <Input type="search" name="q" aria-label="Search sales" placeholder="Buyer, car, registration or invoice" defaultValue={q} className="sm:w-72" />
        <Button type="submit" variant="outline">
          Search
        </Button>
        {q && (
          <Link href={`/staff/sales?status=${status}`} className="text-sm font-semibold underline underline-offset-4">
            Clear
          </Link>
        )}
      </Form>

      <nav aria-label="Filter by status" className="flex gap-1 overflow-x-auto border-b">
        {Object.entries(TABS).map(([tab, label]) => (
          <Link key={tab} href={href({ status: tab, page: "1" })} aria-current={tab === status ? "page" : undefined} className={cn("flex h-11 shrink-0 items-center border-b-2 border-transparent px-3 text-sm font-semibold text-slate hover:text-ink", tab === status && "border-gold-deep text-ink")}>
            {label}
          </Link>
        ))}
      </nav>
      <p role="status" className="my-3 text-sm text-slate">
        {list.total} {list.total === 1 ? "sale" : "sales"}
      </p>

      {list.items.length === 0 ? (
        <div className="rounded-lg border bg-white px-6 py-14 text-center">
          <p className="font-bold">No sales here</p>
          <p className="mt-1 text-sm text-slate">Record a sale when a buyer agrees a price, even before any money is paid.</p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border bg-white">
          <table className="w-full min-w-[52rem] text-left text-sm">
            <thead>
              <tr className="border-b text-slate">
                {heads.map((h, i) => (
                  <th key={h} scope="col" className={cn("px-4 py-3 font-semibold", i > 3 && "text-right")}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {list.items.map((s) => {
                const balance = Number(s.balancePkr);
                const cancelled = s.status === "cancelled";
                return (
                  <tr key={s.id} className="relative border-b last:border-0 hover:bg-paper">
                    <td className="px-4 py-3">
                      <Link href={`/staff/sales/${s.id}`} className="font-semibold after:absolute after:inset-0">
                        {s.vehicleName}
                      </Link>
                      <p className="text-xs text-slate">{[s.registrationNumber, s.invoiceNumber, money && s.salespersonEmail].filter(Boolean).join(", ")}</p>
                    </td>
                    <td className="px-4 py-3">{s.customerName}</td>
                    <td className="px-4 py-3 whitespace-nowrap">{showDay(s.saleDate)}</td>
                    <td className="px-4 py-3">
                      <Badge tone={SALE_TONE[s.status]}>{SALE_STATUSES[s.status]}</Badge>
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">{amount(Number(s.salePricePkr))}</td>
                    <td className={cn("px-4 py-3 text-right whitespace-nowrap", !cancelled && balance > 0 ? "font-semibold" : "text-slate", s.status === "finalized" && balance > 0 && "text-danger")}>
                      {cancelled ? (Number(s.receivedPkr) > 0 ? `${amount(Number(s.receivedPkr))} to refund` : "None") : balance > 0 ? amount(balance) : "Paid"}
                    </td>
                    {money && (
                      <td className={cn("px-4 py-3 text-right whitespace-nowrap", Number(s.profitPkr) < 0 && "text-danger", cancelled && "text-slate line-through")}>
                        {s.missingPurchasePrice ? <span className="text-slate">No purchase price</span> : amount(Number(s.profitPkr))}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <Pager page={page} pages={pages} href={(p) => href({ page: String(p) })} />
    </>
  );
}
