import type { Metadata } from "next";
import Link from "next/link";
import { BackLink } from "@/components/admin/back-link";
import { Panel } from "@/components/admin/parts";
import { CancelSale, FinalizeSale, PaymentForm, SaleDraftForm, VoidPayment } from "@/components/admin/sale-forms";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { pkrFull, pkrShort } from "@/lib/format";
import { dateTime } from "@/lib/staff/crm-fields";
import { getSale, getSaleOptions } from "@/lib/staff/finance";
import { day, PAYMENT_KINDS, PAYMENT_METHODS, SALE_STATUSES, SALE_TONE, showDay, today } from "@/lib/staff/finance-fields";
import { can, ROLES, type Role } from "@/lib/staff/roles";
import { requireStaff } from "@/lib/staff/session";
import { cn } from "@/lib/utils";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { role } = await requireStaff();
  if (!can.sales(role)) return { title: "Sale" };
  const s = await getSale((await params).id);
  return { title: `Sale: ${s.vehicle.name}` };
}

const label = (m: Record<string, string>, k: string) => m[k] ?? k;

function Rows({ rows }: { rows: [string, React.ReactNode, string?][] }) {
  return (
    <dl className="space-y-2 text-sm">
      {rows.map(([k, v, tone]) => (
        <div key={k} className="flex justify-between gap-4">
          <dt className="text-slate">{k}</dt>
          <dd className={cn("text-right font-semibold", tone)}>{v}</dd>
        </div>
      ))}
    </dl>
  );
}

export default async function SalePage({ params }: Props) {
  const { id } = await params;
  const { role, userId } = await requireStaff();
  if (!can.sales(role)) return <p className="py-8">Sales are for the owner, general managers, sales executives and the accountant.</p>;
  const money = can.money(role);
  const s = await getSale(id);
  const options = money && s.status === "draft" ? await getSaleOptions() : null;
  const staff = options && options.staff.map((p) => ({ id: p.id, label: `${p.email}, ${ROLES[p.role as Role]?.label ?? p.role}` }));

  const price = Number(s.salePricePkr);
  const received = Number(s.receivedPkr);
  const balance = Number(s.balancePkr);
  const asking = s.vehicle.askingPricePkr === null ? null : Number(s.vehicle.askingPricePkr);
  const purchase = s.vehicle.purchasePricePkr == null ? null : Number(s.vehicle.purchasePricePkr);
  const draft = s.status === "draft";
  const mine = s.salespersonId === userId;
  const canCancel = s.status === "finalized" ? role === "showroom_owner" : draft && (money || mine);
  const valid = s.payments.filter((p) => !p.voidedAt);
  const refunded = valid.filter((p) => p.kind === "refund").reduce((n, p) => n + Number(p.amountPkr), 0);

  return (
    <>
      <div className="pt-6">
        <BackLink href="/staff/sales">Sales</BackLink>
      </div>
      <div className="flex flex-wrap items-end justify-between gap-4 py-6">
        <div>
          <h1 className="text-2xl font-extrabold sm:text-3xl">{s.vehicle.name}</h1>
          <p className="mt-2 flex flex-wrap items-center gap-2 text-sm text-slate">
            <Badge tone={SALE_TONE[s.status]}>{SALE_STATUSES[s.status]}</Badge>
            {s.status === "finalized" ? "Sold to" : s.status === "draft" ? "Agreed with" : "Was agreed with"} {s.customer.name} on {showDay(s.saleDate)}
            {s.invoice && `. Invoice ${s.invoice.number}`}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {s.invoice && (
            <Button asChild variant="gold">
              <Link href={`/staff/sales/${s.id}/invoice`}>Invoice</Link>
            </Button>
          )}
          {s.leadId && can.leads(role) && (
            <Button asChild variant="outline">
              <Link href={`/staff/leads/${s.leadId}`}>Lead</Link>
            </Button>
          )}
          <Button asChild variant="outline">
            <Link href={`/staff/inventory/${s.vehicle.id}`}>Car</Link>
          </Button>
        </div>
      </div>

      {s.status === "cancelled" && (
        <p className="mb-5 rounded-md bg-danger-soft px-4 py-3 text-sm">
          <strong>Cancelled</strong> {s.cancelledAt && dateTime(s.cancelledAt)}
          {s.cancelledByEmail && ` by ${s.cancelledByEmail}`}: {s.cancelReason}. {received > 0 ? `${pkrFull(received)} received is still to be refunded.` : "Nothing is left to refund."}
        </p>
      )}

      <div className="grid items-start gap-5 xl:grid-cols-[1fr_22rem]">
        <div className="space-y-5">
          <Panel title="Payments" note="Every payment gets a numbered receipt. Mistakes are voided with a reason, never deleted.">
            <dl className="mb-5 grid grid-cols-3 gap-px overflow-hidden rounded-md border bg-line text-sm">
              {[
                ["Price", pkrShort(price)],
                ["Received", pkrShort(received)],
                [s.status === "cancelled" ? "To refund" : "Still to receive", s.status === "cancelled" ? pkrShort(received) : balance > 0 ? pkrShort(balance) : "Paid in full"],
              ].map(([k, v], i) => (
                <div key={k} className="bg-white p-3">
                  <dt className="text-slate">{k}</dt>
                  <dd className={cn("mt-0.5 text-base font-extrabold", i === 2 && balance > 0 && s.status === "finalized" && "text-danger")}>{v}</dd>
                </div>
              ))}
            </dl>
            {s.payments.length > 0 ? (
              <ul className="divide-y border-y">
                {s.payments.map((p) => {
                  const what = `${p.receiptNumber}, ${pkrFull(Number(p.amountPkr))}`;
                  return (
                    <li key={p.id} className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1 py-3 text-sm">
                      <div className={cn("min-w-0", p.voidedAt && "text-slate")}>
                        <p className="font-semibold">
                          <span className={cn(p.voidedAt && "line-through")}>
                            {p.kind === "refund" ? "−" : ""}
                            {pkrFull(Number(p.amountPkr))}
                          </span>{" "}
                          <span className="font-normal text-slate">
                            {label(PAYMENT_KINDS, p.kind)}, {label(PAYMENT_METHODS, p.method)}
                            {p.reference && ` ${p.reference}`}
                          </span>
                        </p>
                        <p className="text-slate">
                          <Link href={`/staff/receipts/${p.id}`} className="font-semibold text-ink underline underline-offset-4">
                            {p.receiptNumber}
                          </Link>
                          , {showDay(p.receivedOn)}
                          {p.receivedByEmail && `, by ${p.receivedByEmail}`}
                          {p.note && `. ${p.note}`}
                        </p>
                        {p.voidedAt && (
                          <p className="font-semibold text-danger">
                            Void: {p.voidReason} ({dateTime(p.voidedAt)})
                          </p>
                        )}
                      </div>
                      {money && !p.voidedAt && <VoidPayment id={p.id} what={what} />}
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="text-sm text-slate">No payments yet.</p>
            )}
            {refunded > 0 && <p className="mt-2 text-xs text-slate">Received is shown after {pkrShort(refunded)} refunded.</p>}
            {money ? (
              <div className="mt-6">
                <PaymentForm saleId={s.id} balance={balance} received={received} today={today()} cancelled={s.status === "cancelled"} />
              </div>
            ) : (
              <p className="mt-4 text-sm text-slate">The accountant or a manager records payments and gives the receipt.</p>
            )}
          </Panel>

          {draft && (money || mine) && (
            <Panel title="Change the draft" note="A finalised sale cannot be changed. To change the car, cancel this draft and record a new sale.">
              <SaleDraftForm id={s.id} values={{ salePricePkr: s.salePricePkr, saleDate: day(s.saleDate), notes: s.notes, salespersonId: s.salespersonId }} staff={staff} />
            </Panel>
          )}
          {!draft && s.notes && (
            <Panel title="Notes">
              <p className="text-sm whitespace-pre-line">{s.notes}</p>
            </Panel>
          )}
        </div>

        <div className="order-first space-y-5 xl:order-none">
          {(draft && money) || canCancel ? (
            <Panel title={draft ? "Finish the sale" : "Sale"}>
              <div className="space-y-4">
                {draft && money && (
                  <FinalizeSale
                    id={s.id}
                    blocked={purchase === null ? "Enter the car's purchase price before finalising, so the profit is right. Open the car, then Edit details." : null}
                  />
                )}
                {draft && money && balance > 0 && <p className="text-sm text-slate">If you finalise now, the {pkrShort(balance)} still to receive is listed as owed by the buyer.</p>}
                {draft && !money && <p className="text-sm text-slate">The accountant or a manager finalises the sale.</p>}
                {canCancel && (
                  <div className="border-t pt-4">
                    <p className="mb-2 text-sm text-slate">{draft ? "Cancelling puts the car back on sale." : "Only you, as the owner, can cancel a finalised sale. The car goes back on sale and the invoice is marked cancelled."}</p>
                    <CancelSale id={s.id} what={s.vehicle.name} />
                  </div>
                )}
              </div>
            </Panel>
          ) : null}

          {money && (
            <Panel title="Profit" note="Never shown to sales staff.">
              <Rows
                rows={[
                  ["Sale price", pkrFull(price)],
                  ...(asking !== null && asking > price ? [["Discount from asking", `${pkrFull(asking - price)}`] as [string, string]] : []),
                  ["Purchase price", purchase === null ? "Not entered" : `− ${pkrFull(purchase)}`, purchase === null ? "text-danger" : undefined],
                  ...(purchase !== null ? [["Gross profit", pkrFull(price - purchase)] as [string, string]] : []),
                  ["Car costs", `− ${pkrFull(Number(s.expensesPkr ?? 0))}`],
                  ["Profit on this car", purchase === null ? "Not known" : pkrFull(Number(s.profitPkr)), Number(s.profitPkr) < 0 ? "text-danger" : "text-good"],
                ]}
              />
              <p className="mt-4 text-sm">
                <Link href={`/staff/inventory/${s.vehicle.id}/costs`} className="font-semibold underline underline-offset-4">
                  {s.status === "finalized" ? "See the car's costs" : "Add commission, transfer or repair costs"}
                </Link>
              </p>
            </Panel>
          )}

          <Panel title="Buyer">
            <Rows rows={[["Name", s.customer.name], ["Phone", s.customer.phone], ["City", s.customer.city ?? "Not recorded"]]} />
            {can.leads(role) && (
              <Link href={`/staff/customers/${s.customer.id}`} className="mt-4 inline-block text-sm font-semibold underline underline-offset-4">
                Customer record
              </Link>
            )}
          </Panel>

          <Panel title="Record">
            <Rows
              rows={[
                ["Salesperson", s.salespersonEmail ?? "Former staff member"],
                ["Recorded", dateTime(s.createdAt)],
                ...(s.finalizedAt ? [["Finalised", `${dateTime(s.finalizedAt)}${s.finalizedByEmail ? `, ${s.finalizedByEmail}` : ""}`] as [string, string]] : []),
                ...(s.vehicle.registrationNumber ? [["Registration", s.vehicle.registrationNumber] as [string, string]] : []),
              ]}
            />
          </Panel>
        </div>
      </div>
    </>
  );
}
