import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { CarGrid, PageHeading } from "@/components/site/sections";
import { Button } from "@/components/ui/button";
import { CarFilters } from "@/components/vehicle/car-filters";
import { VehicleCardSkeleton } from "@/components/vehicle/vehicle-card";
import { carsUrl, parseSearch, type RawSearch } from "@/lib/data/filters";
import { getFacets, searchVehicles } from "@/lib/data/vehicles";

export const metadata: Metadata = {
  title: "Cars for sale",
  description: "Search new and used cars by make, model, price, year, mileage, fuel and city.",
  alternates: { canonical: "/cars" },
};

type Props = { searchParams: Promise<RawSearch> };

export default function Cars({ searchParams }: Props) {
  return (
    <div className="shell pb-20">
      <PageHeading title="Cars for sale" />
      <Suspense fallback={<ResultsSkeleton />}>
        <Results searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Results({ searchParams }: Props) {
  const { filters, sort, page } = parseSearch(await searchParams);
  const [facets, result] = await Promise.all([getFacets(), searchVehicles(filters, sort, page)]);

  if (!facets.total) {
    return (
      <div className="rounded-lg bg-paper px-6 py-16 text-center">
        <h2 className="text-2xl font-bold">No cars are listed yet</h2>
        <p className="mx-auto mt-2 max-w-sm text-ink-3">Tell us what you want and we will contact you when a match arrives.</p>
        <Button asChild className="mt-6">
          <Link href="/contact">Tell us what you want</Link>
        </Button>
      </div>
    );
  }

  return (
    <CarFilters filters={filters} sort={sort} facets={facets} total={result.total}>
      {result.items.length ? (
        <CarGrid cars={result.items} />
      ) : (
        <div className="rounded-lg bg-paper px-6 py-16 text-center">
          <h2 className="text-2xl font-bold">No cars match these filters</h2>
          <p className="mx-auto mt-2 max-w-sm text-ink-3">Remove a filter or two, or tell us what you want and we will look out for it.</p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Button asChild>
              <Link href="/cars">Clear filters</Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/contact">Tell us what you want</Link>
            </Button>
          </div>
        </div>
      )}
      {result.pages > 1 && (
        <nav aria-label="Pages" className="mt-10 flex flex-wrap justify-center gap-2">
          {Array.from({ length: result.pages }, (_, i) => i + 1).map((n) => (
            <Button key={n} asChild size="icon" variant={n === result.page ? "ink" : "outline"}>
              <Link href={carsUrl(filters, sort, n)} aria-label={`Page ${n}`} aria-current={n === result.page ? "page" : undefined}>
                {n}
              </Link>
            </Button>
          ))}
        </nav>
      )}
    </CarFilters>
  );
}

function ResultsSkeleton() {
  return (
    <div role="status" aria-label="Loading cars" className="grid items-start gap-8 lg:grid-cols-[17rem_1fr]">
      <div className="skeleton hidden h-[56rem] lg:block" />
      <div>
        <div className="mb-5 flex justify-between">
          <div className="skeleton h-11 w-24" />
          <div className="skeleton h-11 w-48" />
        </div>
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }, (_, i) => (
            <VehicleCardSkeleton key={i} />
          ))}
        </div>
      </div>
    </div>
  );
}
