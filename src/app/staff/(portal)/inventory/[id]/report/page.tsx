import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { BackLink } from "@/components/admin/back-link";
import { AdminHeading } from "@/components/admin/parts";
import { PrintButton } from "@/components/admin/print-button";
import { Button } from "@/components/ui/button";
import { PanelMap } from "@/components/vehicle/panel-map";
import { mediaUrl } from "@/lib/data/showroom-api";
import { km, shortDate } from "@/lib/format";
import { CHECK, CHECK_ITEMS, STORED_PANELS } from "@/lib/inspection";
import { getSite } from "@/lib/site";
import { CONDITION_CODES } from "@/lib/staff/car-fields";
import { asReport, carName, getCar, getInspection } from "@/lib/staff/cars";
import { can } from "@/lib/staff/roles";
import { requireStaff } from "@/lib/staff/session";

// The browser offers this as the PDF's file name.
export const metadata: Metadata = { title: "Inspection report" };

const CONDITIONS: Record<string, string> = CONDITION_CODES;
const RESULTS: Record<string, string> = { ...CHECK, not_inspected: "Not inspected" };

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ notes?: string }> };

export default async function ReportPage({ params, searchParams }: Props) {
  const { id } = await params;
  const [{ role }, car, { current: r, photos }, site, query] = await Promise.all([requireStaff(), getCar(id), getInspection(id), getSite(), searchParams]);
  if (!r || (r.status === "draft" && !can.inspect(role))) {
    return (
      <>
        <BackLink href={`/staff/inventory/${id}`}>Back to the car</BackLink>
        <AdminHeading title="Inspection report">There is no approved report to print for this car.</AdminHeading>
      </>
    );
  }
  const forStaff = query.notes === "1";
  const panels = Object.entries(STORED_PANELS).filter(([k]) => r.panels[k]);
  const count = (v: string) => panels.filter(([k]) => r.panels[k].value === v).length;
  const checks = Object.entries(CHECK_ITEMS).filter(([k]) => r.checks[k]);
  const checked = checks.filter(([k]) => r.checks[k].value !== "not_inspected");
  const good = checked.filter(([k]) => r.checks[k].value === "ok").length;
  const facts = [
    ["Mileage", car.mileageKm === null ? null : km(car.mileageKm)],
    ["Colour", car.exteriorColor],
    ["Engine", car.engineCc ? `${car.engineCc} cc` : null],
    ["Registered in", car.registrationCity],
    ["Registration", forStaff ? car.registrationNumber : null],
    ["Chassis", forStaff ? car.chassisNumber : null],
    ["Stock number", car.id.slice(0, 8).toUpperCase()],
  ].filter(([, v]) => v);

  return (
    <>
      <div className="print:hidden">
        <BackLink href={`/staff/inventory/${id}`}>Back to the car</BackLink>
        <AdminHeading
          title="Inspection report"
          action={
            <div className="flex flex-wrap gap-2">
              <Button asChild variant="outline">
                <Link href={`/staff/inventory/${id}/report${forStaff ? "" : "?notes=1"}`}>{forStaff ? "Version for buyers" : "Version for staff"}</Link>
              </Button>
              <PrintButton />
            </div>
          }
        >
          {forStaff ? "Staff version, with private notes and numbers. Do not give this to buyers." : "Buyer version. Private notes, registration and chassis numbers are left out."}
        </AdminHeading>
      </div>

      <article className="mx-auto max-w-[52rem] rounded-lg border bg-white p-6 text-sm sm:p-10 print:max-w-none print:rounded-none print:border-0 print:p-0">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b-2 border-ink pb-5">
          <div className="flex items-center gap-4">
            <Image src={site.logo} alt="" width={160} height={96} loading="eager" className="h-16 w-auto object-contain" />
            <div>
              <p className="text-lg font-extrabold">{site.name}</p>
              <p className="text-slate">{[site.phone, site.address].filter(Boolean).join(", ")}</p>
            </div>
          </div>
          <div className="sm:text-right">
            <p className="text-lg font-extrabold">Inspection report</p>
            <p className="text-slate">{r.status === "approved" ? `Approved ${shortDate(r.approvedAt!)}` : "Not approved"}</p>
          </div>
        </header>
        {r.status === "draft" && <p className="mt-5 border-2 border-danger px-4 py-3 font-bold text-danger">DRAFT. This inspection is not finished or approved. Do not rely on it.</p>}
        {forStaff && <p className="mt-5 hidden font-bold print:block">For staff only. Contains private notes.</p>}

        <h2 className="mt-6 text-2xl font-extrabold">{carName(car)}</h2>
        <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-2 sm:grid-cols-4 print:grid-cols-4">
          {facts.map(([k, v]) => (
            <div key={k}>
              <dt className="text-slate">{k}</dt>
              <dd className="font-semibold break-words">{v}</dd>
            </div>
          ))}
        </dl>

        <dl className="mt-6 grid gap-4 border-y py-4 sm:grid-cols-2 print:grid-cols-2">
          <div>
            <dt className="text-slate">Exterior</dt>
            <dd className="text-base font-bold">
              {count("genuine")} of {panels.length} panels original
              {count("not_inspected") > 0 && `, ${count("not_inspected")} not inspected`}
            </dd>
          </div>
          <div>
            <dt className="text-slate">Mechanical</dt>
            <dd className="text-base font-bold">
              {checked.length ? `${good} of ${checks.length} checks good` : "Not inspected"}
              {checked.length > 0 && checked.length < checks.length && `, ${checks.length - checked.length} not inspected`}
            </dd>
          </div>
        </dl>
        {r.publicSummary && <p className="mt-5 text-base whitespace-pre-line">{r.publicSummary}</p>}

        {/* Browsers drop background colours in print unless told otherwise. */}
        <PanelMap panels={asReport(r).panels} className="mx-auto mt-6 max-w-lg break-inside-avoid [print-color-adjust:exact]" />

        <div className="mt-8 grid gap-x-10 gap-y-6 sm:grid-cols-2 print:grid-cols-2">
          <ReportList title="Body panels" rows={panels.map(([k, label]) => ({ label, value: CONDITIONS[r.panels[k].value] ?? "Not inspected", note: forStaff ? r.panels[k].notes : null }))} />
          <ReportList title="Mechanical" rows={checks.map(([k, label]) => ({ label, value: RESULTS[r.checks[k].value] ?? "Not inspected", note: forStaff ? r.checks[k].notes : null }))} />
        </div>

        {forStaff && r.notes && (
          <section className="mt-6 break-inside-avoid">
            <h3 className="font-bold">Private notes</h3>
            <p className="mt-1 whitespace-pre-line">{r.notes}</p>
          </section>
        )}
        {forStaff && photos.length > 0 && (
          <section className="mt-6">
            <h3 className="font-bold">Evidence photos</h3>
            <ul className="mt-2 grid grid-cols-3 gap-3">
              {photos.map((p) => {
                const src = mediaUrl(p.thumbPath ?? p.path);
                return (
                  <li key={p.id} className="break-inside-avoid">
                    {src && <Image src={src} alt="" width={480} height={360} loading="eager" className="w-full rounded-sm" />}
                    {STORED_PANELS[p.panel ?? ""] ?? "General"}
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        <footer className="mt-8 break-inside-avoid border-t pt-4 text-slate">
          <p>
            Inspection officer: <span className="text-ink">{r.inspectedBy ?? "Not recorded"}</span>
          </p>
          {r.approvedBy && (
            <p>
              Approved by: <span className="text-ink">{r.approvedBy}</span>
            </p>
          )}
          <p className="mt-2">This report records what was seen on the day of the inspection. Items marked not inspected were not checked.</p>
        </footer>
      </article>
    </>
  );
}

function ReportList({ title, rows }: { title: string; rows: { label: string; value: string; note: string | null }[] }) {
  return (
    <section>
      <h3 className="border-b pb-1 font-bold">{title}</h3>
      <ul>
        {rows.map((r) => (
          <li key={r.label} className="break-inside-avoid border-b py-1.5">
            <span className="flex justify-between gap-4">
              {r.label} <strong className="font-semibold">{r.value}</strong>
            </span>
            {r.note && <span className="block text-slate">{r.note}</span>}
          </li>
        ))}
      </ul>
    </section>
  );
}
