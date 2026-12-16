import type { Metadata } from "next";
import Link from "next/link";
import { BackLink } from "@/components/admin/back-link";
import { AdminHeading, Panel } from "@/components/admin/parts";
import { ExpenseForm, VoidExpense } from "@/components/admin/sale-forms";
import { Badge } from "@/components/ui/badge";
import { pkrFull, pkrShort } from "@/lib/format";
import { dateTime } from "@/lib/staff/crm-fields";
import { getCarCosts } from "@/lib/staff/finance";
import { EXPENSE_CATEGORIES, SALE_STATUSES, SALE_TONE, showDay, today } from "@/lib/staff/finance-fields";
import { can } from "@/lib/staff/roles";
import { requireStaff } from "@/lib/staff/session";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Car costs" };

type Props = { params: Promise<{ id: string }> };
const label = (m: Record<string, string>, k: string) => m[k] ?? k;

/** What the car cost: purchase price plus repairs, transport, transfer, commission and the rest. Private to the business. */
export default async function CostsPage({ params }: Props) {
  const { id } = await params;
  const { role } = await requireStaff();
  if (!can.costs(role)) {
    return (
      <>
        <BackLink href={`/staff/inventory/${id}`}>Back to the car</BackLink>
        <AdminHeading title="Car costs">Costs are for the owner, general managers, the inventory manager and the accountant.</AdminHeading>
      </>
    );
  }
  const c = await getCarCosts(id);
  const purchase = c.purchasePricePkr === null ? null : Number(c.purchasePricePkr);
  const costs = Number(c.expensesPkr);
  const total = Number(c.totalCostPkr);
  const asking = c.askingPricePkr === null ? null : Number(c.askingPricePkr);
  const sold = c.sale ? Number(c.sale.salePricePkr) : null;
  const margin = sold ?? asking;
  const live = c.expenses.filter((e) => !e.voidedAt);

  return (
    <>
      <div className="pt-6">
        <BackLink href={`/staff/inventory/${id}`}>Back to the car</BackLink>
      </div>
      <AdminHeading title="Car costs">
        {c.name}. Private: never on the website and hidden from sales staff. {c.closed ? "The sale is finalised, so these costs are closed." : "Add each cost as it is paid, so the profit is right when the car sells."}
      </AdminHeading>

      <dl className="mb-5 grid grid-cols-2 gap-px overflow-hidden rounded-lg border bg-line sm:grid-cols-4">
        {[
          ["Purchase price", purchase === null ? "Not entered" : pkrShort(purchase), c.acquisitionDate ? `Bought ${showDay(c.acquisitionDate)}` : "Purchase date not entered"],
          ["Costs since", pkrShort(costs), `${live.length} ${live.length === 1 ? "item" : "items"}`],
          ["Total cost", pkrShort(total), purchase === null ? "Purchase price missing" : "Purchase and costs"],
          [sold !== null ? (c.sale?.status === "finalized" ? "Profit" : "Profit at agreed price") : "Margin at asking price", margin === null || purchase === null ? "Not known" : pkrShort(margin - total), sold !== null ? `${c.sale?.status === "finalized" ? "Sold" : "Agreed"} for ${pkrShort(sold)}` : asking !== null ? `Asking ${pkrShort(asking)}` : "No asking price yet"],
        ].map(([k, v, note], i) => (
          <div key={k} className="bg-white p-4">
            <dt className="text-sm text-slate">{k}</dt>
            <dd className={cn("mt-1 text-lg font-extrabold", i === 3 && margin !== null && purchase !== null && margin - total < 0 && "text-danger", purchase === null && i === 0 && "text-danger")}>{v}</dd>
            <dd className="text-xs text-slate">{note}</dd>
          </div>
        ))}
      </dl>
      {purchase === null && (
        <p className="mb-5 rounded-md bg-warn-soft px-3 py-2 text-sm">
          The purchase price is missing, so profit cannot be worked out and the sale cannot be finalised.{" "}
          {can.editCars(role) && (
            <Link href={`/staff/inventory/${id}/edit`} className="font-semibold underline underline-offset-4">
              Enter it under Edit details
            </Link>
          )}
        </p>
      )}

      <div className="grid items-start gap-5 xl:grid-cols-[1fr_22rem]">
        <Panel title="Costs" note="Mistakes are voided with a reason, never deleted.">
          {c.expenses.length > 0 ? (
            <ul className="divide-y border-y">
              {c.expenses.map((e) => (
                <li key={e.id} className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1 py-3 text-sm">
                  <div className={cn("min-w-0", e.voidedAt && "text-slate")}>
                    <p className="font-semibold">
                      <span className={cn(e.voidedAt && "line-through")}>{pkrFull(Number(e.amountPkr))}</span> <span className="font-normal text-slate">{label(EXPENSE_CATEGORIES, e.category)}</span>
                    </p>
                    <p className="text-slate">{[showDay(e.incurredOn), e.vendor && `to ${e.vendor}`, e.note, e.createdByEmail && `added by ${e.createdByEmail}`].filter(Boolean).join(", ")}</p>
                    {e.voidedAt && (
                      <p className="font-semibold text-danger">
                        Void: {e.voidReason} ({dateTime(e.voidedAt)})
                      </p>
                    )}
                  </div>
                  {can.money(role) && !e.voidedAt && !c.closed && <VoidExpense id={e.id} what={`${label(EXPENSE_CATEGORIES, e.category)}, ${pkrFull(Number(e.amountPkr))}`} />}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-slate">No costs recorded.</p>
          )}
          {!c.closed && (
            <div className="mt-6">
              <h3 className="mb-3 font-bold">Add a cost</h3>
              <ExpenseForm vehicleId={id} today={today()} />
              <p className="mt-3 text-xs text-slate">Record sale commission and transfer charges here too, so they come off this car&apos;s profit.</p>
            </div>
          )}
        </Panel>
        {c.sale && can.sales(role) ? (
          <Panel title="Sale">
            <p className="flex items-center gap-2 text-sm">
              <Badge tone={SALE_TONE[c.sale.status]}>{SALE_STATUSES[c.sale.status]}</Badge> {pkrFull(Number(c.sale.salePricePkr))}
            </p>
            <Link href={`/staff/sales/${c.sale.id}`} className="mt-3 inline-block text-sm font-semibold underline underline-offset-4">
              Open the sale
            </Link>
          </Panel>
        ) : c.sale ? (
          <Panel title="Sale">
            <p className="text-sm">{SALE_STATUSES[c.sale.status]}.</p>
          </Panel>
        ) : null}
      </div>
    </>
  );
}
