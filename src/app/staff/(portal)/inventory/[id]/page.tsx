import { Circle, CircleCheck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { BackLink } from "@/components/admin/back-link";
import { CarDocuments, CarPhotos } from "@/components/admin/car-media";
import { CarStatusActions } from "@/components/admin/car-status";
import { ShareCar, type ShareTexts } from "@/components/admin/share-car";
import { AdminHeading, Panel } from "@/components/admin/parts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { mediaUrl } from "@/lib/data/showroom-api";
import { km, pkrFull, pkrShort, shortDate } from "@/lib/format";
import { GROUPS, missing, stage, STAGE_TONE } from "@/lib/staff/car-fields";
import { carName, getCar, listingPhotos, type CarDetail } from "@/lib/staff/cars";
import { getCarCosts, getSaleOptions } from "@/lib/staff/finance";
import { can } from "@/lib/staff/roles";
import { requireStaff } from "@/lib/staff/session";
import { getCompose } from "@/lib/staff/social";
import { siteUrl } from "@/lib/site";

export const metadata: Metadata = { title: "Car" };

const size = (bytes: number) => (bytes < 1e6 ? `${Math.max(1, Math.round(bytes / 1e3))} KB` : `${(bytes / 1e6).toFixed(1)} MB`);

/** What each platform is given to post. Taken from the social composer's captions, with a plain one to fall back on. */
async function shareTexts(id: string, name: string, price: string | null) {
  const link = `${siteUrl.replace(/\/$/, "")}/cars/${id}`;
  const plain = `${name}${price ? `\n${price}` : ""}\n\nSee the photos, inspection and details:\n${link}`;
  const compose = await getCompose(id).catch(() => null);
  const caption = (p: string) => compose?.targets.find((t) => t.id === p)?.caption || plain;
  const texts: ShareTexts = { facebook: caption("facebook"), instagram: caption("instagram"), olx: caption("olx"), whatsapp: caption("facebook") };
  return { link, texts };
}

export default async function CarPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ shared?: string }> }) {
  const [{ id }, { shared }] = await Promise.all([params, searchParams]);
  const [{ role }, car] = await Promise.all([requireStaff(), getCar(id)]);
  // Whether the car can be sold now, and its sale if it has one. Neither is needed to show the car.
  const [options, costs] = await Promise.all([can.sales(role) ? getSaleOptions().catch(() => null) : null, can.costs(role) ? getCarCosts(id).catch(() => null) : null]);
  const sellable = options?.vehicles.some((v) => v.id === id) ?? false;
  const photos = listingPhotos(car);
  const need = missing({ ...car, photoCount: photos.length });
  const details = need.filter((n) => n !== "at least one photo");
  const step = stage({ ...car, photoCount: photos.length, inspection: car.inspection?.status ?? null });
  const edits = can.editCars(role);
  const listed = car.status === "available" || car.status === "reserved";
  const share = can.social(role) && car.status === "available" ? await shareTexts(id, carName(car), car.askingPricePkr ? pkrFull(Number(car.askingPricePkr)) : null) : null;

  const tasks = [
    { done: details.length === 0, label: "Details", todo: `Add ${details.join(", ")}` },
    { done: photos.length > 0, label: "Photos", todo: "Add at least one" },
    { done: car.inspection?.status === "approved", label: "Inspection", todo: car.inspection ? "Waiting for approval" : "Not started. You can still publish, and buyers will see that the car is not inspected" },
  ];

  return (
    <>
      <BackLink href="/staff/inventory">Inventory</BackLink>
      <AdminHeading
        title={carName(car)}
        action={
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline">
              {listed ? <Link href={`/cars/${car.id}`}>See on website</Link> : <Link href={`/staff/inventory/${id}/preview`}>Preview listing</Link>}
            </Button>
            {can.leads(role) && car.status !== "sold" && car.status !== "archived" && (
              <Button asChild variant="outline">
                <Link href={`/staff/leads/new?car=${id}`}>New lead for this car</Link>
              </Button>
            )}
            {costs && (
              <Button asChild variant="outline">
                <Link href={`/staff/inventory/${id}/costs`}>Costs and profit</Link>
              </Button>
            )}
            {costs?.sale && can.sales(role) && (
              <Button asChild variant="outline">
                <Link href={`/staff/sales/${costs.sale.id}`}>Open the sale</Link>
              </Button>
            )}
            {share && <ShareCar key={shared ?? "closed"} carId={id} name={carName(car)} link={share.link} photo={photos[0] ? mediaUrl(photos[0].path) : null} texts={share.texts} startOpen={shared === "1"} />}
            {can.social(role) && listed && (
              <Button asChild variant="outline">
                <Link href={`/staff/social/new?car=${id}`}>Social media posts</Link>
              </Button>
            )}
            {sellable && (
              <Button asChild variant="gold">
                <Link href={`/staff/sales/new?car=${id}`}>Record a sale</Link>
              </Button>
            )}
            {edits && (
              <Button asChild>
                <Link href={`/staff/inventory/${id}/edit`}>Edit details</Link>
              </Button>
            )}
          </div>
        }
      >
        <span className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <Badge tone={STAGE_TONE[step]}>{step}</Badge>
          {car.askingPricePkr ? pkrFull(Number(car.askingPricePkr)) : "No price yet"}
          {listed && car.publishedAt && <span>Published {shortDate(car.publishedAt)}</span>}
        </span>
      </AdminHeading>

      <div className="grid items-start gap-5 xl:grid-cols-[2fr_1fr]">
        {/* First on phones: what to do next comes before the long list of details. */}
        <div className="grid min-w-0 gap-5 xl:order-last">
          {(edits || car.status === "draft") && (
            <Panel title={car.status === "draft" ? "Ready to publish?" : "Status"}>
              {car.status === "draft" && (
                <ul className="mb-5 space-y-3 text-sm">
                  {tasks.map((t) => (
                    <li key={t.label} className="flex gap-3">
                      {t.done ? <CircleCheck role="img" aria-label="Done" className="size-5 shrink-0 text-good" /> : <Circle role="img" aria-label="To do" className="size-5 shrink-0 text-slate" />}
                      <span>
                        <strong className="font-semibold">{t.label}</strong>
                        {!t.done && <span className="block text-slate">{t.todo}</span>}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              {edits && <CarStatusActions key={car.status} carId={id} status={car.status} ready={need.length === 0} canPublish={can.publish(role)} canDelete={can.deleteCars(role)} canShare={can.social(role)} />}
              {edits && car.status === "draft" && !can.publish(role) && <p className="mt-3 text-sm text-slate">The owner or the general manager publishes the car when it is ready.</p>}
              {edits && listed && <p className="mt-3 text-sm text-slate">A car is marked sold when its sale is finalised under Sales.</p>}
            </Panel>
          )}

          <Panel title="Inspection" note={car.inspection?.status === "approved" ? `Approved ${car.inspection.approvedAt ? shortDate(car.inspection.approvedAt) : ""}` : car.inspection ? "A draft is open. Buyers cannot see it" : "Not inspected yet"}>
            <div className="flex flex-wrap gap-2">
              <Button asChild variant="outline">
                <Link href={`/staff/inventory/${id}/inspection`}>{car.inspection || !can.inspect(role) ? "Open inspection" : "Inspect this car"}</Link>
              </Button>
              {car.inspection?.status === "approved" && (
                <Button asChild variant="outline">
                  <Link href={`/staff/inventory/${id}/report`}>Printable report</Link>
                </Button>
              )}
            </div>
          </Panel>

          {car.documents && (
            <Panel title="Documents" note="Private. Links last five minutes, and each opening is recorded.">
              <CarDocuments carId={id} canEdit={edits} documents={car.documents.map((d) => ({ id: d.id, kind: d.kind, fileName: d.fileName, size: size(d.sizeBytes), added: shortDate(d.createdAt) }))} />
            </Panel>
          )}
        </div>

        <div className="grid min-w-0 gap-5">
          <Panel title="Photos" note={edits ? "Anyone can see these once the car is published. Put papers under Documents, not here." : undefined}>
            <CarPhotos carId={id} canEdit={edits} photos={photos.map((p) => ({ id: p.id, kind: p.kind, isCover: p.isCover, src: mediaUrl(p.thumbPath ?? p.path) }))} />
          </Panel>
          <Panel title="Details">
            <Details car={car} />
          </Panel>
        </div>
      </div>
    </>
  );
}

/** Every field the role may see. The API leaves the rest out, so those do not appear at all. */
function Details({ car }: { car: CarDetail }) {
  return (
    <div className="space-y-6">
      {GROUPS.map((g) => {
        const fields = g.fields.filter((f) => car[f.name] !== undefined);
        if (!fields.length) return null;
        return (
          <section key={g.id}>
            <h3 className="text-sm font-bold">
              {g.title}
              {g.confidential && <span className="ml-2 font-normal text-slate">Private</span>}
            </h3>
            <dl className="mt-1 grid text-sm sm:grid-cols-2 sm:gap-x-10">
              {fields.map((f) => {
                const v = car[f.name];
                const empty = v == null || v === "" || (Array.isArray(v) && !v.length);
                let value = String(v);
                if (empty) value = "Not recorded";
                else if (Array.isArray(v)) value = v.map((x) => f.options?.[x] ?? x).join(", ");
                else if (f.kind === "money") value = pkrShort(Number(v));
                else if (f.kind === "date") value = shortDate(value);
                else if (f.name === "mileageKm") value = km(Number(v));
                else value = f.options?.[value] ?? value;
                return f.wide ? (
                  <div key={f.name} className="border-b py-2.5 sm:col-span-2">
                    <dt className="text-slate">{f.label}</dt>
                    <dd className={empty ? "text-slate" : "mt-0.5 break-words whitespace-pre-line"}>{value}</dd>
                  </div>
                ) : (
                  <div key={f.name} className="flex justify-between gap-4 border-b py-2.5">
                    <dt className="text-slate">{f.label.replace(/ \((PKR|km)\)$/, "")}</dt>
                    <dd className={empty ? "text-slate" : "min-w-0 text-right font-semibold break-words"}>{value}</dd>
                  </div>
                );
              })}
            </dl>
          </section>
        );
      })}
    </div>
  );
}
