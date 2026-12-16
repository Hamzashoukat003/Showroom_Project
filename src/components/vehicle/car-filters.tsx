"use client";

import { SlidersHorizontal, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { PRICE_STEPS } from "@/components/site/quick-search";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/field";
import { Sheet, SheetClose, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { carsUrl, ENGINE_BANDS, FILTER_KEYS, SORTS, type FilterKey, type Filters, type SortKey } from "@/lib/data/filters";
import type { Facets } from "@/lib/data/vehicles";
import { km, pkrShort } from "@/lib/format";
import { BODY_TYPES, FUEL_TYPES, TRANSMISSIONS } from "@/lib/types";
import { cn } from "@/lib/utils";

type Props = { filters: Filters; sort: SortKey; facets: Facets; total: number; children: React.ReactNode };
type Option = [value: string, label: string];
const same = (list: readonly (string | number)[]): Option[] => list.map((v) => [String(v), String(v)]);

const prices: Option[] = PRICE_STEPS.map(([v, label]) => [String(v), `PKR ${label}`]);
const mileages: Option[] = [25000, 50000, 75000, 100000, 150000].map((v) => [String(v), `Up to ${km(v)}`]);

/** What an active filter is called in the removable chips above the results. */
function chipLabel(key: FilterKey, value: string) {
  switch (key) {
    case "minPrice": return `From ${pkrShort(Number(value) || 0)}`;
    case "maxPrice": return `Up to ${pkrShort(Number(value) || 0)}`;
    case "minYear": return `${value} or newer`;
    case "maxYear": return `${value} or older`;
    case "maxKm": return `Up to ${km(Number(value) || 0)}`;
    case "engine": return ENGINE_BANDS[value]?.[0] ?? value;
    case "featured": return "Featured only";
    case "registered": return `Registered in ${value}`;
    case "q": return `“${value}”`;
    default: return value;
  }
}

/** Filters live in the URL, so any search can be shared, bookmarked or reached with the back button. */
export function CarFilters({ filters, sort, facets, total, children }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const go = (next: Filters, nextSort = sort) => startTransition(() => router.push(carsUrl(next, nextSort), { scroll: false }));

  const set = (key: FilterKey, value: string) => {
    const next = { ...filters, [key]: value };
    if (key === "make") delete next.model;
    if (key === "make" || key === "model") delete next.variant;
    go(next);
  };

  const active = FILTER_KEYS.filter((k) => filters[k]);
  const models = filters.make ? Object.keys(facets.makes[filters.make] ?? {}) : [];
  const variants = filters.make && filters.model ? (facets.makes[filters.make]?.[filters.model] ?? []) : [];

  const pick = (key: FilterKey, label: string, any: string, options: Option[], disabled = false) => (
    <label className="block text-sm font-semibold">
      {label}
      <Select value={filters[key] ?? ""} disabled={disabled} onChange={(e) => set(key, e.target.value)} className="mt-1 font-normal">
        <option value="">{any}</option>
        {options.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </Select>
    </label>
  );

  const fields = (
    <div className="space-y-4">
      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          set("q", String(new FormData(e.currentTarget).get("q") ?? "").trim());
        }}
      >
        <label className="block text-sm font-semibold">
          Keyword
          <Input key={filters.q ?? ""} name="q" type="search" enterKeyHint="search" defaultValue={filters.q} placeholder="Civic Lahore, then Enter" className="mt-1 font-normal" />
        </label>
      </form>
      {pick("make", "Make", "Any make", same(Object.keys(facets.makes)))}
      {pick("model", "Model", filters.make ? "Any model" : "Choose a make first", same(models), !filters.make)}
      {pick("variant", "Variant", filters.model ? "Any variant" : "Choose a model first", same(variants), !filters.model)}
      <div className="grid grid-cols-2 gap-3">
        {pick("minPrice", "Price from", "Any", prices)}
        {pick("maxPrice", "Price to", "Any", prices)}
        {pick("minYear", "Year from", "Any", same(facets.years))}
        {pick("maxYear", "Year to", "Any", same(facets.years))}
      </div>
      {pick("maxKm", "Mileage", "Any mileage", mileages)}
      {pick("body", "Body type", "Any body type", same(BODY_TYPES))}
      {pick("fuel", "Fuel", "Any fuel", same(FUEL_TYPES))}
      {pick("transmission", "Transmission", "Any transmission", same(TRANSMISSIONS))}
      {pick("engine", "Engine capacity", "Any engine", Object.entries(ENGINE_BANDS).map(([v, [l]]) => [v, l]))}
      {facets.cities.length > 1 && pick("city", "City", "Any city", same(facets.cities))}
      {facets.registered.length > 1 && pick("registered", "Registered in", "Anywhere", same(facets.registered))}
      {facets.has.condition && pick("condition", "New or used", "New and used", same(["New", "Used"]))}
      {facets.has.featured && <label className="flex min-h-11 items-center gap-3 text-sm font-semibold">
        <input type="checkbox" checked={filters.featured === "1"} onChange={(e) => set("featured", e.target.checked ? "1" : "")} className="size-5 accent-ink" />
        Featured cars only
      </label>}
    </div>
  );

  const results = `${total} ${total === 1 ? "car" : "cars"}`;

  return (
    <div className="grid items-start gap-8 lg:grid-cols-[17rem_1fr]">
      <aside aria-label="Filters" className="hidden rounded-lg bg-paper p-5 lg:block">
        {fields}
      </aside>
      <div className="min-w-0">
        <div className="mb-5 flex flex-wrap items-center gap-3">
          <p role="status" className="mr-auto text-lg font-bold">
            {results}
          </p>
          <Sheet>
            <SheetTrigger asChild>
              <Button variant="outline" className="lg:hidden">
                <SlidersHorizontal /> Filters{active.length > 0 && ` (${active.length})`}
              </Button>
            </SheetTrigger>
            <SheetContent title="Filters">
              <div className="flex-1 overflow-y-auto p-5">{fields}</div>
              <div className="border-t bg-paper p-4">
                <SheetClose asChild>
                  <Button className="w-full">Show {results}</Button>
                </SheetClose>
              </div>
            </SheetContent>
          </Sheet>
          <Select aria-label="Sort cars" value={sort} onChange={(e) => go(filters, e.target.value as SortKey)} className="w-48">
            {Object.entries(SORTS).filter(([v]) => v !== "updated" || facets.has.updated).map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </Select>
        </div>
        {active.length > 0 && (
          <ul className="mb-5 flex flex-wrap items-center gap-2">
            {active.map((k) => (
              <li key={k}>
                <button type="button" onClick={() => set(k, "")} aria-label={`Remove filter: ${chipLabel(k, filters[k]!)}`} className="inline-flex h-9 items-center gap-1.5 rounded-md bg-ink px-3 text-sm font-medium text-ivory hover:bg-ink-3">
                  {chipLabel(k, filters[k]!)} <X className="size-3.5" />
                </button>
              </li>
            ))}
            <li>
              <Button variant="ghost" size="sm" onClick={() => go({})}>
                Clear all
              </Button>
            </li>
          </ul>
        )}
        <div aria-busy={pending} className={cn("transition-opacity", pending && "opacity-50")}>
          {children}
        </div>
      </div>
    </div>
  );
}
