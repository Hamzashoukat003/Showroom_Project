import type { Metadata } from "next";
import Image from "next/image";
import { BackLink } from "@/components/admin/back-link";
import { AdminHeading } from "@/components/admin/parts";
import { PrintButton } from "@/components/admin/print-button";
import { pkrFull } from "@/lib/format";
import { getSite } from "@/lib/site";
import { getReceipt } from "@/lib/staff/finance";
import { PAYMENT_KINDS, PAYMENT_METHODS, rupeesInWords, showDay } from "@/lib/staff/finance-fields";
import { can } from "@/lib/staff/roles";
import { requireStaff } from "@/lib/staff/session";

// The browser offers this as the PDF's file name.
export const metadata: Metadata = { title: "Payment receipt" };

type Props = { params: Promise<{ id: string }> };
const label = (m: Record<string, string>, k: string) => m[k] ?? k;

export default async function ReceiptPage({ params }: Props) {
  const { id } = await params;
  const { role } = await requireStaff();
  if (!can.sales(role)) return <AdminHeading title="Receipt">Sales are for the owner, general managers, sales executives and the accountant.</AdminHeading>;
  const [r, site] = await Promise.all([getReceipt(id), getSite()]);
  const amount = Number(r.amountPkr);
  const refund = r.kind === "refund";
  const rows = [
    [refund ? "Paid to" : "Received from", `${r.customerName}, ${r.customerPhone}`],
    ["For", [r.vehicleName, r.registrationNumber].filter(Boolean).join(", ")],
    ["Payment", label(PAYMENT_KINDS, r.kind)],
    ["Method", [label(PAYMENT_METHODS, r.method), r.reference].filter(Boolean).join(", ")],
    ["Sale price", pkrFull(Number(r.salePricePkr))],
    ["Balance today", pkrFull(Math.max(0, Number(r.balancePkr)))],
  ];

  return (
    <>
      <div className="print:hidden">
        <BackLink href={`/staff/sales/${r.saleId}`}>Back to the sale</BackLink>
        <AdminHeading title={`Receipt ${r.receiptNumber}`} action={<PrintButton />}>
          The balance is as of today, so a reprint later may show less still to pay.
        </AdminHeading>
      </div>

      <article className="mx-auto max-w-[40rem] rounded-lg border bg-white p-6 text-sm sm:p-10 print:max-w-none print:rounded-none print:border-0 print:p-0">
        <header className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-ink pb-5">
          <div className="flex items-center gap-4">
            <Image src={site.logo} alt="" width={120} height={72} loading="eager" className="h-12 w-auto object-contain" />
            <div>
              <p className="font-extrabold">{r.showroom.name}</p>
              <p className="text-slate">{[r.showroom.phone || site.phone, [r.showroom.address, r.showroom.city].filter(Boolean).join(", ")].filter(Boolean).join(", ")}</p>
            </div>
          </div>
          <div className="sm:text-right">
            <p className="text-xl font-extrabold">{refund ? "Refund voucher" : "Payment receipt"}</p>
            <p className="font-semibold">{r.receiptNumber}</p>
            <p className="text-slate">{showDay(r.receivedOn)}</p>
          </div>
        </header>
        {r.voidedAt && <p className="mt-5 border-2 border-danger px-4 py-3 font-bold text-danger">VOID. {r.voidReason}</p>}

        <p className="mt-6 text-3xl font-extrabold">{pkrFull(amount)}</p>
        <p className="mt-1 font-semibold">{rupeesInWords(amount)}.</p>

        <dl className="mt-6 grid grid-cols-[9rem_1fr] gap-x-3 gap-y-2 border-t pt-5">
          {rows.map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="text-slate">{k}</dt>
              <dd className="font-semibold break-words">{v}</dd>
            </div>
          ))}
        </dl>

        <div className="mt-14 grid grid-cols-2 gap-10 break-inside-avoid">
          <p className="border-t border-ink pt-2 text-slate">{refund ? "Received by the buyer" : "Paid by"}</p>
          <p className="border-t border-ink pt-2 text-slate">For {r.showroom.name}{r.receivedByEmail ? ` (${r.receivedByEmail})` : ""}</p>
        </div>
      </article>
    </>
  );
}
