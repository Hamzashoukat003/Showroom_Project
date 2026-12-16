import type { Metadata } from "next";
import { CarGrid, PageHeading } from "@/components/site/sections";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { getFeatured } from "@/lib/data/vehicles";

export const metadata: Metadata = { title: "Featured cars", description: "Cars picked out by our sales team.", alternates: { canonical: "/featured" } };

export default async function Featured() {
  const cars = await getFeatured(24);
  return (
    <div className="shell pb-20">
      <PageHeading title="Featured cars">{cars.length ? "Cars our sales team would show you first." : "We have not picked any featured cars at the moment."}</PageHeading>
      {cars.length ? <CarGrid cars={cars} /> : <Button asChild size="lg"><Link href="/cars">See all cars</Link></Button>}
    </div>
  );
}
