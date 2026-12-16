import { BadgeCheck, MessageCircle } from "lucide-react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { engineLabel, km, pkrFull, pkrShort } from "@/lib/format";
import { inspectionLabel } from "@/lib/inspection";
import { getSite } from "@/lib/site";
import { vehicleName, type Vehicle } from "@/lib/types";
import { whatsappLink } from "@/lib/whatsapp";
import { CarPhoto } from "./car-photo";

export function VehicleBadges({ vehicle: v }: { vehicle: Vehicle }) {
  return (
    <>
      {v.status === "Reserved" && <Badge tone="ink">Reserved</Badge>}
      {v.isNew && <Badge tone="gold">New arrival</Badge>}
      {v.featured && <Badge tone="ink">Featured</Badge>}
      {v.inspection && (
        <Badge className="bg-white text-good">
          <BadgeCheck aria-hidden /> {inspectionLabel(v.inspection)}
        </Badge>
      )}
    </>
  );
}

/** Alt text. The colour is added only when it is known. */
export const photoAlt = (v: Vehicle) => `${v.year} ${vehicleName(v)}${v.color ? ` in ${v.color}` : ""}`;

export async function VehicleCard({ vehicle: v, priority }: { vehicle: Vehicle; priority?: boolean }) {
  const { whatsapp } = await getSite();
  const href = `/cars/${v.slug}`;
  const name = vehicleName(v);
  const ask = whatsappLink(whatsapp, `Hello, I am interested in the ${v.year} ${name} (${v.ref}). Is it available?`);
  const specs = [String(v.year), km(v.mileageKm), v.fuel, v.transmission, engineLabel(v), v.body].filter((s) => s !== null);
  const place = v.city ?? (v.registeredIn && `Registered in ${v.registeredIn}`);
  return (
    <article className="group relative flex flex-col overflow-hidden rounded-lg bg-white">
      <div className="relative aspect-[3/2] overflow-hidden bg-slate/15">
        <CarPhoto
          src={v.images[0]}
          alt={photoAlt(v)}
          preload={priority}
          sizes="(min-width: 1280px) 27rem, (min-width: 640px) 50vw, 100vw"
          className="object-cover transition-transform duration-700 ease-drive group-hover:scale-[1.03]"
        />
        <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
          <VehicleBadges vehicle={v} />
        </div>
      </div>
      <div className="flex flex-1 flex-col p-4 sm:p-5">
        <h3 className="text-lg leading-snug font-bold">
          <Link href={href} className="after:absolute after:inset-0">
            {v.make} {v.model} <span className="font-medium text-slate">{v.variant}</span>
          </Link>
        </h3>
        <p className="mt-1 text-xl font-extrabold tracking-tight" title={pkrFull(v.price)}>
          {pkrShort(v.price)}
        </p>
        <ul className="mt-4 grid grid-cols-3 gap-x-3 gap-y-2 border-t pt-4 text-sm text-ink-3">
          {specs.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ul>
        <div className="mt-auto flex items-center justify-between gap-3 pt-5">
          <span className="text-sm text-slate">{place}</span>
          <span className="flex gap-2">
            {ask && (
              <Button asChild variant="outline" size="icon" className="relative z-10">
                <a href={ask} target="_blank" rel="noreferrer" aria-label={`Ask about the ${name} on WhatsApp`}>
                  <MessageCircle />
                </a>
              </Button>
            )}
            <Button asChild className="relative z-10">
              <Link href={href} aria-label={`View details of the ${v.year} ${name}`}>
                View details
              </Link>
            </Button>
          </span>
        </div>
      </div>
    </article>
  );
}

export function VehicleCardSkeleton() {
  return (
    <div aria-hidden className="overflow-hidden rounded-lg bg-white">
      <div className="skeleton aspect-[3/2] rounded-none" />
      <div className="space-y-3 p-5">
        <div className="skeleton h-5 w-3/4" />
        <div className="skeleton h-6 w-1/2" />
        <div className="skeleton h-14 w-full" />
        <div className="skeleton ml-auto h-11 w-32" />
      </div>
    </div>
  );
}
