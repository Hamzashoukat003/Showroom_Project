import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { BackLink } from "@/components/admin/back-link";
import { InspectionForm, StartInspection } from "@/components/admin/inspection-form";
import { AdminHeading, Panel } from "@/components/admin/parts";
import { PhotoUploader } from "@/components/admin/uploader";
import { Button } from "@/components/ui/button";
import { InspectionReport } from "@/components/vehicle/inspection-report";
import { mediaUrl } from "@/lib/data/showroom-api";
import { shortDate } from "@/lib/format";
import { CHECK_ITEMS, STORED_PANELS } from "@/lib/inspection";
import { asReport, carName, getCar, getInspection } from "@/lib/staff/cars";
import { can } from "@/lib/staff/roles";
import { requireStaff } from "@/lib/staff/session";

export const metadata: Metadata = { title: "Inspection" };

export default async function InspectionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [{ role }, car, { current, history, photos }] = await Promise.all([requireStaff(), getCar(id), getInspection(id)]);
  const inspects = can.inspect(role);
  const draft = current?.status === "draft";
  const approvedBefore = history.some((h) => h.status === "approved");
  const notes = current ? Object.entries({ ...STORED_PANELS, ...CHECK_ITEMS }).flatMap(([k, label]) => ({ label, note: (current.panels[k] ?? current.checks[k])?.notes })).filter((n) => n.note) : [];

  let state = "Not inspected yet.";
  if (draft) state = `Draft opened by ${current.inspectedBy ?? "staff"}. Buyers cannot see it${approvedBefore ? " and still see the last approved report" : ""}.`;
  else if (current) state = `Approved ${shortDate(current.approvedAt!)} by ${current.approvedBy ?? "staff"}.`;

  return (
    <>
      <BackLink href={`/staff/inventory/${id}`}>Back to the car</BackLink>
      <AdminHeading
        title="Inspection"
        action={
          current &&
          (!draft || inspects) && (
            <Button asChild variant="outline">
              <Link href={`/staff/inventory/${id}/report`}>Printable report</Link>
            </Button>
          )
        }
      >
        {carName(car)}. {state}
      </AdminHeading>

      <div className="space-y-6">
        {draft && inspects && <InspectionForm key={current.id} carId={id} draft={current} />}
        {draft && !inspects && <p className="rounded-lg border bg-white p-5 text-sm">An inspection is being written. The report appears here once it is approved.</p>}
        {!current && !inspects && <p className="rounded-lg border bg-white p-5 text-sm">The owner, the general manager or an inspection officer can start one.</p>}
        {current && !draft && (
          <>
            <InspectionReport report={asReport(current)} />
            {(current.notes || notes.length > 0) && (
              <Panel title="Private notes" note="For staff only. Never shown on the website.">
                {current.notes && <p className="text-sm whitespace-pre-line">{current.notes}</p>}
                <ul className="mt-2 text-sm">
                  {notes.map((n) => (
                    <li key={n.label} className="py-1">
                      <strong className="font-semibold">{n.label}:</strong> {n.note}
                    </li>
                  ))}
                </ul>
              </Panel>
            )}
          </>
        )}
        {!draft && inspects && (
          <Panel title={current ? "Inspect again" : "Start"} note={current ? "Starts from the last results. The current report stays public until the new one is approved." : "You can save a draft and come back to it."}>
            <StartInspection carId={id} again={Boolean(current)} />
          </Panel>
        )}
        {(photos.length > 0 || (draft && inspects)) && (
          <Panel title="Evidence photos" note="For staff and the staff version of the printed report. Not shown on the website.">
            {draft && inspects && <PhotoUploader carId={id} field="panel" label="These photos show" choices={STORED_PANELS} />}
            <ul className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-6">
              {photos.map((p) => {
                const src = mediaUrl(p.thumbPath ?? p.path);
                return (
                  <li key={p.id} className="text-sm">
                    <a href={mediaUrl(p.path) ?? undefined} target="_blank" rel="noreferrer" className="relative block aspect-[4/3] overflow-hidden rounded-md bg-ivory">
                      {src && <Image src={src} alt={`Open photo: ${STORED_PANELS[p.panel ?? ""] ?? "general"}`} fill sizes="16rem" className="object-contain" />}
                    </a>
                    {STORED_PANELS[p.panel ?? ""] ?? "General"}
                  </li>
                );
              })}
            </ul>
          </Panel>
        )}
      </div>
    </>
  );
}
