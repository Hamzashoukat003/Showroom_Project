import type { Metadata } from "next";
import { CarGrid, PageHeading } from "@/components/site/sections";
import { getNewArrivals } from "@/lib/data/vehicles";

export const metadata: Metadata = { title: "New arrivals", description: "The cars most recently added to our showroom.", alternates: { canonical: "/new-arrivals" } };

export default async function NewArrivals() {
  const cars = await getNewArrivals();
  return (
    <div className="shell pb-20">
      <PageHeading title="New arrivals">{cars.length ? "The latest cars to reach the showroom, newest first." : "No cars are listed yet. Please check back soon."}</PageHeading>
      <CarGrid cars={cars} />
    </div>
  );
}
