import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { AdminHeading, Pager } from "@/components/admin/parts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { amount, pkrShort } from "@/lib/format";
import { STATUS } from "@/lib/staff/car-fields";
import { carName } from "@/lib/staff/cars";
import { getPurchases } from "@/lib/staff/finance";
import { showDay } from "@/lib/staff/finance-fields";
import { can } from "@/lib/staff/roles";
import { requireStaff } from "@/lib/staff/session";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Purchases" };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };
const TABS: Record<string, string> = { active: "In stock", sold: "Sold", archived: "Archived" };

/** Every car the showroom bought, with what it cost. Read from the cars themselves: AUTONEX has no separate purchase record. */
export default async function PurchasesPage({ searchParams }: Props) {
  const raw = await searchParams;
  const text = (k: string) => (typeof raw[k] === "string" ? raw[k] : "");
  const { role } = await requireStaff();
  if (!can.costs(role)) return <AdminHeading title="Purchases">Purchases are for the owner, general managers, the inventory manager and the accountant.</AdminHeading>;
  const status = Object.hasOwn(TABS, text("status")) ? text("status") : "active";
  const q = text("q").trim().slice(0, 60);
  const page = Math.min(500, Math.max(1, Number.parseInt(text("page")) || 1));
  const list = await getPurchases({ status, page: String(page), ...(q && { q }) });
  const pages = Math.max(1, Math.ceil(list.total / list.pageSize));
  const href = (change: Record<string, string>) => `/staff/purchases?${new URLSearchParams({ status, ...(q && { q }), ...change })}`;
  const shown = list.items.map((c) => c.costs).filter((c) => c !== null);
  const sum = (f: (c: (typeof shown)[number]) => string | null) => shown.reduce((n, c) => n + Number(f(c) ?? 0), 0);
  const missing = shown.filter((c) => c.purchasePricePkr === null).length;
  const heads = ["Car", "Bought", "Purchase price (PKR)", "Costs since", "Total cost", status === "sold" ? "Sold for" : "Asking", status === "sold" ? "Profit" : "Margin"];

  return (
    <>
      <AdminHeading
        title="Purchases"
        action={
          <Button asChild variant="gold">
            <Link href="/staff/inventory/new">Add a car</Link>
          </Button>
        }
      >
        Cars bought, with the price paid and the costs since. Private: never shown to sales staff or on the website. A purchase is recorded by adding the car with its purchase price and date.
      </AdminHeading>

      <Form action="/staff/purchases" key={q} className="mb-4 flex flex-wrap items-center gap-3">
        <input type="hidden" name="status" value={status} />
        <Input type="search" name="q" aria-label="Search cars" placeholder="Make, model or registration" defaultValue={q} className="sm:w-72" />
        <Button type="submit" variant="outline">
          Search
        </Button>
      </Form>
      <nav aria-label="Filter by status" className="flex gap-1 overflow-x-auto border-b">
        {Object.entries(TABS).map(([tab, label]) => (
          <Link key={tab} href={href({ status: tab, page: "1" })} aria-current={tab === status ? "page" : undefined} className={cn("flex h-11 shrink-0 items-center border-b-2 border-transparent px-3 text-sm font-semibold text-slate hover:text-ink", tab === status && "border-gold-deep text-ink")}>
            {label}
          </Link>
        ))}
      </nav>
      <p role="status" className="my-3 text-sm text-slate">
        {list.total} {list.total === 1 ? "car" : "cars"}, newest first.{" "}
        {shown.length > 0 && `On this page: ${pkrShort(sum((c) => c.purchasePricePkr))} paid, ${pkrShort(sum((c) => c.expensesPkr))} in costs.`}
        {missing > 0 && <span className="font-semibold text-danger"> {missing} without a purchase price.</span>}
      </p>

      {list.items.length === 0 ? (
        <div className="rounded-lg border bg-white px-6 py-14 text-center font-bold">No cars here</div>
      ) : (
        <div className="overflow-x-auto rounded-lg border bg-white">
          <table className="w-full min-w-[56rem] text-left text-sm">
            <thead>
              <tr className="border-b text-slate">
                {heads.map((h, i) => (
                  <th key={h} scope="col" className={cn("px-4 py-3 font-semibold", i > 1 && "text-right")}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {list.items.map((v) => {
                const c = v.costs;
                const price = c?.sale && status === "sold" ? Number(c.sale.salePricePkr) : v.askingPricePkr === null ? null : Number(v.askingPricePkr);
                const margin = c && c.purchasePricePkr !== null && price !== null ? price - Number(c.totalCostPkr) : null;
                return (
                  <tr key={v.id} className="relative border-b last:border-0 hover:bg-paper">
                    <td className="px-4 py-3">
                      <Link href={`/staff/inventory/${v.id}/costs`} className="font-semibold after:absolute after:inset-0">
                        {carName(v)}
                      </Link>
                      <p className="text-xs text-slate">{STATUS[v.status]}</p>
                    </td>
                    {c ? (
                      <>
                        <td className="px-4 py-3 whitespace-nowrap">{c.acquisitionDate ? showDay(c.acquisitionDate) : <span className="text-slate">Not entered</span>}</td>
                        <td className={cn("px-4 py-3 text-right whitespace-nowrap", c.purchasePricePkr === null && "font-semibold text-danger")}>{c.purchasePricePkr === null ? "Missing" : amount(Number(c.purchasePricePkr))}</td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">{Number(c.expensesPkr) ? amount(Number(c.expensesPkr)) : <span className="text-slate">None</span>}</td>
                        <td className="px-4 py-3 text-right font-semibold whitespace-nowrap">{amount(Number(c.totalCostPkr))}</td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">{price === null ? <span className="text-slate">None</span> : amount(price)}</td>
                        <td className={cn("px-4 py-3 text-right font-semibold whitespace-nowrap", margin !== null && margin < 0 && "text-danger")}>{margin === null ? <span className="font-normal text-slate">Not known</span> : amount(margin)}</td>
                      </>
                    ) : (
                      <td colSpan={6} className="px-4 py-3 text-right text-slate">
                        Costs could not be loaded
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
