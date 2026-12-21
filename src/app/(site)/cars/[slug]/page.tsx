import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { VehicleView } from "@/components/vehicle/vehicle-view";
import { getListings, getSimilar, getVehicle } from "@/lib/data/vehicles";
import { km, pkrShort } from "@/lib/format";
import { getSite, siteUrl } from "@/lib/site";
import { vehicleName, type Vehicle } from "@/lib/types";

type Props = { params: Promise<{ slug: string }> };

export async function generateStaticParams() {
  // Next needs at least one path, so a showroom with no cars yet builds a "not found" page.
  const cars = (await getListings()).slice(0, 50).map(({ slug }) => ({ slug }));
  return cars.length ? cars : [{ slug: "none" }];
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const v = await getVehicle((await params).slug);
  if (!v) return { title: "Car not found" };
  const title = `${v.year} ${vehicleName(v)}${v.city ? ` in ${v.city}` : ""}`;
  const description = `${[pkrShort(v.price), km(v.mileageKm), v.fuel, v.transmission].filter(Boolean).join(", ")}. ${v.summary ?? ""}`.trim().slice(0, 200);
  return { title, description, alternates: { canonical: `/cars/${v.slug}` }, openGraph: { title, description, images: v.images.slice(0, 1) } };
}

export default function VehiclePage({ params }: Props) {
  return (
    <Suspense fallback={<DetailSkeleton />}>
      <Detail params={params} />
    </Suspense>
  );
}

async function Detail({ params }: Props) {
  const v = await getVehicle((await params).slug);
  if (!v) notFound();
  const [similar, site] = await Promise.all([getSimilar(v), getSite()]);
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd(v)).replace(/</g, "\\u003c") }} />
      <VehicleView v={v} site={site} similar={similar} />
    </>
  );
}

function jsonLd(v: Vehicle) {
  return {
    "@context": "https://schema.org",
    "@type": "Car",
    name: `${v.year} ${vehicleName(v)}`,
    image: v.images.map((i) => new URL(i, siteUrl).href),
    description: v.summary ?? undefined,
    brand: { "@type": "Brand", name: v.make },
    model: v.model,
    vehicleConfiguration: v.variant ?? undefined,
    vehicleModelDate: String(v.year),
    mileageFromOdometer: v.mileageKm === null ? undefined : { "@type": "QuantitativeValue", value: v.mileageKm, unitCode: "KMT" },
    fuelType: v.fuel ?? undefined,
    vehicleTransmission: v.transmission ?? undefined,
    bodyType: v.body ?? undefined,
    color: v.color ?? undefined,
    offers: {
      "@type": "Offer",
      price: v.price,
      priceCurrency: "PKR",
      availability: `https://schema.org/${v.status === "Reserved" ? "Reserved" : "InStock"}`,
      itemCondition: v.condition ? `https://schema.org/${v.condition}Condition` : undefined,
      url: new URL(`/cars/${v.slug}`, siteUrl).href,
    },
  };
}

function DetailSkeleton() {
  return (
    <div role="status" aria-label="Loading car" className="shell grid min-h-[calc(100svh-4rem)] content-start gap-8 pt-17 pb-20 lg:grid-cols-[1fr_23rem] lg:gap-12">
      <div className="skeleton aspect-[4/3] max-h-[calc(100svh-8rem)] w-full" />
      <div className="space-y-4">
        <div className="skeleton h-9 w-3/4" />
        <div className="skeleton h-12 w-1/2" />
        <div className="skeleton h-24" />
        <div className="skeleton h-13" />
      </div>
    </div>
  );
}
