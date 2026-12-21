import { MessageCircle, Phone } from "lucide-react";
import Link from "next/link";
import { InquiryForm } from "@/components/site/inquiry-form";
import { CarGrid } from "@/components/site/sections";
import { Button } from "@/components/ui/button";
import { Gallery } from "@/components/vehicle/gallery";
import { InspectionReport } from "@/components/vehicle/inspection-report";
import { ShareButton } from "@/components/vehicle/share-button";
import { VehicleBadges } from "@/components/vehicle/vehicle-card";
import { engineLabel, km, pkrFull, pkrShort } from "@/lib/format";
import type { Site } from "@/lib/site";
import { vehicleName, type Vehicle } from "@/lib/types";
import { whatsappLink } from "@/lib/whatsapp";

/** A car's public page. Staff see the same view as a preview before publishing. */
export function VehicleView({ v, site, similar }: { v: Vehicle; site: Site; similar: Vehicle[] }) {
  const name = `${v.year} ${vehicleName(v)}`;
  const ask = whatsappLink(site.whatsapp, `Hello, I am interested in the ${name} (${v.ref}). Is it available?`);

  // Details nobody has recorded are left out rather than shown blank.
  const specs = ([
    ["Model year", String(v.year)],
    ["Mileage", v.mileageKm === null ? null : km(v.mileageKm)],
    ["Fuel", v.fuel],
    ["Transmission", v.transmission],
    [v.batteryKwh ? "Battery" : "Engine", engineLabel(v)],
    ["Drive", v.drive],
    ["Body type", v.body],
    ["Colour", v.color],
    ["Doors", v.doors && String(v.doors)],
    ["Seats", v.seats && String(v.seats)],
    ["Condition", v.condition],
    ["Registered in", v.registeredIn],
    ["Registration year", v.registrationYear && String(v.registrationYear)],
    ["Stock number", v.ref],
  ] as [string, string | null][]).filter(([, value]) => value);

  return (
    <div className="shell pt-6 pb-20">
      <nav aria-label="Breadcrumb" className="mb-5 text-sm text-slate">
        <Link href="/cars" className="underline underline-offset-4 hover:text-ink">Cars for sale</Link>
        <span aria-hidden> / </span>
        <Link href={`/cars?make=${encodeURIComponent(v.make)}`} className="underline underline-offset-4 hover:text-ink">{v.make}</Link>
      </nav>

      <div className="grid items-start gap-8 lg:grid-cols-[1fr_23rem] lg:gap-12">
        <div className="min-w-0">
          <Gallery images={v.images} name={name} />
        </div>
        <aside className="lg:sticky lg:top-28">
          <div className="flex flex-wrap gap-1.5">
            <VehicleBadges vehicle={v} />
          </div>
          <h1 className="mt-4 text-3xl leading-tight font-extrabold">
            {v.make} {v.model} <span className="block text-xl font-semibold text-slate">{v.variant}</span>
          </h1>
          <p className="mt-5 text-4xl font-extrabold tracking-tight">{pkrShort(v.price)}</p>
          <p className="mt-1 text-sm text-slate">{pkrFull(v.price)} asking price</p>
          {v.status === "Reserved" && <p className="mt-4 rounded-md bg-warn-soft px-4 py-3 text-sm leading-relaxed">Another buyer has reserved this car. Leave your number and we will tell you if it becomes available.</p>}
          <p className="mt-5 border-t pt-5 leading-relaxed">
            {[v.year, km(v.mileageKm), v.fuel === "CNG" || v.fuel === "LPG" ? v.fuel : v.fuel?.toLowerCase(), v.transmission?.toLowerCase()].filter(Boolean).join(", ")}.{v.city && ` Located in ${v.city}.`}
          </p>
          <div className="mt-6 grid gap-3">
            {ask && (
              <Button asChild variant="gold" size="lg">
                <a href={ask} target="_blank" rel="noreferrer">
                  <MessageCircle /> Ask on WhatsApp
                </a>
              </Button>
            )}
            {site.phone && (
              <Button asChild size="lg">
                <a href={`tel:${site.phone.replace(/[^\d+]/g, "")}`}>
                  <Phone /> Call {site.phone}
                </a>
              </Button>
            )}
            <ShareButton title={name} />
          </div>
        </aside>
      </div>

      <div className="mt-14 grid gap-14 lg:grid-cols-[1fr_23rem] lg:gap-12">
        <div className="min-w-0 space-y-14">
          {v.summary && (
            <section>
              <h2 className="text-2xl font-extrabold">About this car</h2>
              <p className="mt-3 max-w-prose text-lg leading-relaxed whitespace-pre-line">{v.summary}</p>
            </section>
          )}
          <section>
            <h2 className="text-2xl font-extrabold">Specifications</h2>
            <dl className="mt-4 grid border-t sm:grid-cols-2 sm:gap-x-10">
              {specs.map(([k, val]) => (
                <div key={k} className="flex justify-between gap-4 border-b py-3">
                  <dt className="text-slate">{k}</dt>
                  <dd className="text-right font-semibold">{val}</dd>
                </div>
              ))}
            </dl>
          </section>
          {v.features.length > 0 && <section>
            <h2 className="text-2xl font-extrabold">Features</h2>
            <ul className="mt-4 grid list-disc gap-x-10 gap-y-2 pl-5 marker:text-gold-deep sm:grid-cols-2">
              {v.features.map((f) => (
                <li key={f}>{f}</li>
              ))}
            </ul>
          </section>}
          <section id="inspection">
            <h2 className="mb-5 text-2xl font-extrabold">Inspection report</h2>
            {v.inspection ? (
              <InspectionReport report={v.inspection} />
            ) : (
              <div className="rounded-lg border border-dashed border-slate/60 p-6">
                <p className="font-bold">Not inspected yet</p>
                <p className="mt-1 max-w-prose leading-relaxed text-ink-3">This car has no completed inspection, so we make no claims about its paint or mechanical condition. The report will appear here when it is done.</p>
                <Link href="/inspection-process#example" className="mt-3 inline-block font-semibold underline underline-offset-4 hover:text-gold-deep">See an example report</Link>
              </div>
            )}
          </section>
        </div>
        <section className="self-start rounded-lg bg-paper p-5 sm:p-6 lg:sticky lg:top-28 [&_form]:sm:grid-cols-1 [&_form>*]:sm:col-span-1">
          <h2 className="mb-5 text-xl font-extrabold">Ask about this car</h2>
          <InquiryForm kind="vehicle" vehicle={`${name} (${v.ref})`} vehicleId={v.id} whatsapp={site.whatsapp} />
        </section>
      </div>

      {similar.length > 0 && <section className="mt-20">
        <h2 className="mb-6 text-2xl font-extrabold">Similar cars</h2>
        <CarGrid cars={similar} />
      </section>}
    </div>
  );
}
