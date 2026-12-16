import type { Metadata } from "next";
import Image from "next/image";
import { BackLink } from "@/components/admin/back-link";
import { AdminHeading } from "@/components/admin/parts";
import { PrintButton } from "@/components/admin/print-button";
import { km, pkrFull } from "@/lib/format";
import { getSite } from "@/lib/site";
import { fullDate } from "@/lib/staff/crm-fields";
import { getInvoice, getSale } from "@/lib/staff/finance";
import { rupeesInWords, showDay } from "@/lib/staff/finance-fields";
import { can } from "@/lib/staff/roles";
import { requireStaff } from "@/lib/staff/session";

// The browser offers this as the PDF's file name.
export const metadata: Metadata = { title: "Invoice" };

type Props = { params: Promise<{ id: string }> };

/** The invoice as issued when the sale was finalised. Its contents are a frozen copy; only the payment lines are today's. */
export default async function InvoicePage({ params }: Props) {
  const { id } = await params;
  const { role } = await requireStaff();
  if (!can.sales(role)) return <AdminHeading title="Invoice">Sales are for the owner, general managers, sales executives and the accountant.</AdminHeading>;
  const [sale, inv, site] = await Promise.all([getSale(id), getInvoice(id), getSite()]);
  if (!inv) {
    return (
      <>
        <BackLink href={`/staff/sales/${id}`}>Back to the sale</BackLink>
        <AdminHeading title="Invoice">The invoice is issued when the sale is finalised.</AdminHeading>
      </>
    );
  }
  const { showroom: shop, customer: c, vehicle: v } = inv.snapshot;
  const total = Number(inv.totalPkr);
  const cancelled = inv.saleStatus === "cancelled";
  const car = [
    ["Vehicle", [v.year, v.make, v.model, v.variant].filter(Boolean).join(" ")],
    ["Colour", v.colour],
    ["Mileage", v.mileageKm === null ? null : km(v.mileageKm)],
    ["Registration", v.registrationNumber],
    ["Chassis number", v.chassisNumber],
    ["Engine number", v.engineNumber],
  ].filter(([, val]) => val);

  return (
    <>
      <div className="print:hidden">
        <BackLink href={`/staff/sales/${id}`}>Back to the sale</BackLink>
        <AdminHeading title={`Invoice ${inv.number}`} action={<PrintButton />}>
          {cancelled ? "This sale was cancelled after the invoice was issued. The copy is kept and marked cancelled." : "The invoice is a fixed copy made when the sale was finalised. Payments are shown as of today."}
        </AdminHeading>
      </div>

      <article className="mx-auto max-w-[52rem] rounded-lg border bg-white p-6 text-sm sm:p-10 print:max-w-none print:rounded-none print:border-0 print:p-0">
        <header className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-ink pb-5">
          <div className="flex items-center gap-4">
            <Image src={site.logo} alt="" width={160} height={96} loading="eager" className="h-16 w-auto object-contain" />
            <div>
              <p className="text-lg font-extrabold">{shop.name}</p>
              <p className="text-slate">{[shop.address, shop.city].filter(Boolean).join(", ") || site.address}</p>
              <p className="text-slate">{[shop.phone || site.phone, shop.email].filter(Boolean).join(", ")}</p>
            </div>
          </div>
          <div className="sm:text-right">
            <p className="text-2xl font-extrabold">Sale invoice</p>
            <p className="font-semibold">{inv.number}</p>
            <p className="text-slate">Issued {fullDate(inv.issuedAt)}</p>
          </div>
        </header>
        {cancelled && <p className="mt-5 border-2 border-danger px-4 py-3 font-bold text-danger">CANCELLED. {inv.cancelReason}</p>}

        <div className="mt-6 grid gap-6 sm:grid-cols-2 print:grid-cols-2">
          <section>
            <h2 className="text-xs font-bold tracking-wide text-slate uppercase">Sold to</h2>
            <p className="mt-1 text-base font-bold">{c.name}</p>
            <p>{c.phone}</p>
            {c.email && <p>{c.email}</p>}
            {c.city && <p>{c.city}</p>}
          </section>
          <section className="sm:text-right print:text-right">
            <h2 className="text-xs font-bold tracking-wide text-slate uppercase">Sale date</h2>
            <p className="mt-1 text-base font-bold">{showDay(inv.snapshot.saleDate)}</p>
            {sale.salespersonEmail && <p className="text-slate">Salesperson: {sale.salespersonEmail}</p>}
          </section>
        </div>

        <table className="mt-8 w-full text-left">
          <thead>
            <tr className="border-y-2 border-ink">
              <th scope="col" className="py-2 font-bold">
                Description
              </th>
              <th scope="col" className="py-2 text-right font-bold">
                Amount
              </th>
            </tr>
          </thead>
          <tbody>
            <tr className="border-b align-top">
              <td className="py-3 pr-4">
                <dl className="grid gap-x-3 gap-y-1 sm:grid-cols-[9rem_minmax(0,1fr)] print:grid-cols-[9rem_minmax(0,1fr)]">
                  {car.map(([k, val]) => (
                    <div key={k} className="contents">
                      <dt className="text-slate">{k}</dt>
                      <dd className="mb-1 font-semibold break-words sm:mb-0 print:mb-0">{val}</dd>
                    </div>
                  ))}
                </dl>
              </td>
              <td className="py-3 text-right font-semibold whitespace-nowrap">{pkrFull(total)}</td>
            </tr>
          </tbody>
          <tfoot>
            <tr>
              <th scope="row" className="pt-4 text-right font-bold">
                Total
              </th>
              <td className="pt-4 text-right text-base font-extrabold whitespace-nowrap">{pkrFull(total)}</td>
            </tr>
            <tr>
              <th scope="row" className="pt-1 text-right font-normal text-slate">
                Received to date
              </th>
              <td className="pt-1 text-right whitespace-nowrap">{pkrFull(Number(inv.receivedPkr))}</td>
            </tr>
            <tr>
              <th scope="row" className="pt-1 text-right font-bold">
                Balance due
              </th>
              <td className="pt-1 text-right font-bold whitespace-nowrap">{cancelled ? "None" : pkrFull(Math.max(0, Number(inv.balancePkr)))}</td>
            </tr>
          </tfoot>
        </table>
        <p className="mt-4 font-semibold">{rupeesInWords(total)}.</p>
        {inv.snapshot.notes && (
          <section className="mt-6 break-inside-avoid">
            <h2 className="font-bold">Terms and notes</h2>
            <p className="mt-1 whitespace-pre-line">{inv.snapshot.notes}</p>
          </section>
        )}

        <div className="mt-16 grid grid-cols-2 gap-10 break-inside-avoid">
          {["Buyer's signature", `For ${shop.name}`].map((s) => (
            <p key={s} className="border-t border-ink pt-2 text-slate">
              {s}
            </p>
          ))}
        </div>
      </article>
    </>
  );
}
