import type { Metadata } from "next";
import { BackLink } from "@/components/admin/back-link";
import { VehicleView } from "@/components/vehicle/vehicle-view";
import { getSite } from "@/lib/site";
import { asListing, getCar, getInspection } from "@/lib/staff/cars";

export const metadata: Metadata = { title: "Preview listing" };

export default async function PreviewListingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [car, inspection, site] = await Promise.all([getCar(id), getInspection(id), getSite()]);
  return (
    <>
      <BackLink href={`/staff/inventory/${id}`}>Back to the car</BackLink>
      <p role="note" className="mt-8 rounded-md bg-warn-soft px-4 py-3 text-sm font-medium text-gold-deep">
        Preview. This is how buyers would see the car. {!car.askingPricePkr && "It has no asking price yet, so it shows zero. "}Links and the form are switched off.
      </p>
      {/* inert: a message sent from here would arrive as a real customer inquiry. */}
      <div inert className="-mx-4 mt-5 bg-ivory sm:mx-0 sm:rounded-lg">
        <VehicleView v={asListing(car, inspection.current, null)} site={site} similar={[]} />
      </div>
    </>
  );
}
