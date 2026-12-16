import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { Hero } from "@/components/site/hero";
import { Button } from "@/components/ui/button";
import { CarPhoto } from "@/components/vehicle/car-photo";
import { PanelMap } from "@/components/vehicle/panel-map";
import { photoAlt, VehicleBadges, VehicleCard } from "@/components/vehicle/vehicle-card";
import { km, pkrShort } from "@/lib/format";
import { getFacets, getFeatured, getNewArrivals } from "@/lib/data/vehicles";
import { vehicleName, type Vehicle } from "@/lib/types";

export default async function Home() {
  const [facets, picked, arrivals] = await Promise.all([getFacets(), getFeatured(6), getNewArrivals(9)]);
  // Until the team has picked featured cars, the newest ones lead the page.
  const featured = picked.length ? picked : arrivals;
  const [lead, ...rest] = featured;
  const leadId = lead?.id;
  const shown = new Set(featured.slice(0, 3).map((v) => v.id));
  const fresh = arrivals.filter((v) => !shown.has(v.id)).slice(0, 3);
  // The clearest example is the car whose panels show the widest mix of conditions.
  const example = [...featured, ...arrivals]
    .filter((v) => v.inspection)
    .sort((a, b) => panelVariety(b) - panelVariety(a))[0];

  return (
    <>
      <Hero makes={facets.makes} total={facets.total} />

      {lead && (
        <section className="shell py-16 lg:py-24">
          {picked.length ? <SectionHeading title="Featured cars" href="/featured" link="See all featured" /> : <SectionHeading title="Latest cars" href="/cars" link="See all cars" />}
          <div className="grid gap-5 lg:grid-cols-[1.7fr_1fr]">
            <LeadCar vehicle={lead} key={leadId} />
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-1">
              {rest.slice(0, 2).map((v) => (
                <CompactCar key={v.id} vehicle={v} />
              ))}
            </div>
          </div>
        </section>
      )}

      {facets.bodies.length > 0 && <section className="bg-paper py-16 lg:py-24">
        <div className="shell grid gap-10 lg:grid-cols-[1fr_2fr]">
          <div>
            <h2 className="text-3xl font-extrabold sm:text-4xl">Browse by body type</h2>
            <p className="mt-3 max-w-xs leading-relaxed text-ink-3">Counts show what is on sale right now.</p>
          </div>
          <ul className="grid border-t sm:grid-cols-2 sm:gap-x-10">
            {facets.bodies.map(({ body, count }) => (
              <li key={body} className="border-b">
                <Link href={`/cars?body=${encodeURIComponent(body)}`} className="group flex items-baseline justify-between py-4 text-xl font-bold transition-colors hover:text-gold-deep">
                  {body}
                  <span className="flex items-center gap-3 text-base font-medium text-slate">
                    {count} {count === 1 ? "car" : "cars"}
                    <ArrowRight aria-hidden className="size-4 transition-transform group-hover:translate-x-1" />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>}

      {example?.inspection && (
        <section className="on-dark bg-ink py-16 text-ivory lg:py-24">
          <div className="shell grid items-center gap-12 lg:grid-cols-[5fr_7fr] lg:gap-20">
            <div>
              <h2 className="text-3xl leading-tight font-extrabold sm:text-5xl">Genuine, repainted or replaced. See it panel by panel.</h2>
              <p className="mt-5 max-w-md text-lg leading-relaxed text-ivory/80">
                Our inspectors record the paint condition of every panel. You see the result before you travel to see the car.
              </p>
              <Button asChild variant="gold" size="lg" className="mt-8">
                <Link href={`/cars/${example.slug}#inspection`}>Read this report</Link>
              </Button>
            </div>
            <div>
              <p className="mb-5 text-lg font-bold">
                {example.year} {vehicleName(example)}
              </p>
              <PanelMap panels={example.inspection.panels} dark />
            </div>
          </div>
        </section>
      )}

      {fresh.length > 0 && (
        <section className="shell py-16 lg:py-24">
          <SectionHeading title={picked.length ? "New arrivals" : "More cars"} href={picked.length ? "/new-arrivals" : "/cars"} link={picked.length ? "See all new arrivals" : "See all cars"} />
          <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {fresh.map((v) => (
              <VehicleCard key={v.id} vehicle={v} />
            ))}
          </div>
        </section>
      )}

      <section className="bg-gold">
        <div className="shell flex flex-col gap-6 py-14 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="text-3xl font-extrabold sm:text-4xl">Selling your car?</h2>
            <p className="mt-2 max-w-lg text-lg">Send us the details, bring it for inspection, and get an offer based on the report.</p>
          </div>
          <Button asChild size="lg">
            <Link href="/sell-your-car">Send car details</Link>
          </Button>
        </div>
      </section>
    </>
  );
}

const facts = (...parts: (string | number | null)[]) => parts.filter((p) => p !== null).join(", ");
const panelVariety = (v: Vehicle) => new Set(Object.values(v.inspection?.panels ?? {})).size;

function SectionHeading({ title, href, link }: { title: string; href: string; link: string }) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
      <h2 className="text-3xl font-extrabold sm:text-4xl">{title}</h2>
      <Link href={href} className="py-2 font-semibold underline decoration-gold decoration-2 underline-offset-6 hover:decoration-ink">
        {link}
      </Link>
    </div>
  );
}

function LeadCar({ vehicle: v }: { vehicle: Vehicle }) {
  return (
    <article className="group relative flex min-h-[26rem] flex-col justify-end overflow-hidden rounded-lg bg-ink text-ivory">
      <CarPhoto src={v.images[0]} alt={photoAlt(v)} sizes="(min-width: 1024px) 52rem, 100vw" className="object-cover transition-transform duration-1000 ease-drive group-hover:scale-[1.02]" />
      <div className="absolute inset-x-0 bottom-0 h-2/3 bg-linear-to-t from-ink to-transparent" />
      <div className="absolute top-4 left-4 flex gap-1.5">
        <VehicleBadges vehicle={v} />
      </div>
      <div className="relative flex flex-wrap items-end justify-between gap-4 p-5 sm:p-8">
        <div>
          <h3 className="text-2xl font-extrabold sm:text-4xl">
            <Link href={`/cars/${v.slug}`} className="after:absolute after:inset-0">
              {v.make} {v.model} {v.variant}
            </Link>
          </h3>
          <p className="mt-2 text-ivory/85">
            {facts(v.year, km(v.mileageKm), v.fuel, v.city)}
          </p>
        </div>
        <p className="text-2xl font-extrabold text-gold sm:text-3xl">{pkrShort(v.price)}</p>
      </div>
    </article>
  );
}

function CompactCar({ vehicle: v }: { vehicle: Vehicle }) {
  return (
    <article className="group relative flex flex-col overflow-hidden rounded-lg bg-white">
      <div className="relative aspect-[16/9] flex-1 overflow-hidden bg-slate/15">
        <CarPhoto src={v.images[0]} alt={photoAlt(v)} sizes="(min-width: 1024px) 30rem, (min-width: 640px) 50vw, 100vw" className="object-cover transition-transform duration-700 ease-drive group-hover:scale-[1.03]" />
      </div>
      <div className="flex items-end justify-between gap-4 p-4">
        <div>
          <h3 className="font-bold">
            <Link href={`/cars/${v.slug}`} className="after:absolute after:inset-0">
              {v.make} {v.model} <span className="font-medium text-slate">{v.variant}</span>
            </Link>
          </h3>
          <p className="mt-0.5 text-sm text-slate">
            {facts(v.year, km(v.mileageKm), v.city)}
          </p>
        </div>
        <p className="shrink-0 font-extrabold">{pkrShort(v.price)}</p>
      </div>
    </article>
  );
}
