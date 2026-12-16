"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/field";
import { carsUrl, type Filters } from "@/lib/data/filters";
import type { Facets } from "@/lib/data/vehicles";

export const PRICE_STEPS = [
  [2500000, "25 lakh"],
  [5000000, "50 lakh"],
  [7500000, "75 lakh"],
  [10000000, "1 crore"],
  [15000000, "1.5 crore"],
  [20000000, "2 crore"],
  [30000000, "3 crore"],
] as const;

export function QuickSearch({ makes, icon }: { makes: Facets["makes"]; icon: React.ReactNode }) {
  const router = useRouter();
  const [make, setMake] = useState("");

  return (
    <form
      action="/cars"
      role="search"
      aria-label="Quick car search"
      className="grid grid-cols-2 gap-3 rounded-lg bg-ivory p-3 text-ink lg:grid-cols-[1fr_1fr_1fr_auto] lg:p-4"
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        router.push(carsUrl(Object.fromEntries(data) as Filters));
      }}
    >
      <label className="block text-xs font-semibold">
        Make
        <Select name="make" value={make} onChange={(e) => setMake(e.target.value)} className="mt-1">
          <option value="">Any make</option>
          {Object.keys(makes).map((m) => (
            <option key={m}>{m}</option>
          ))}
        </Select>
      </label>
      <label className="block text-xs font-semibold">
        Model
        <Select key={make} name="model" disabled={!make} className="mt-1">
          <option value="">{make ? "Any model" : "Choose make first"}</option>
          {Object.keys(makes[make] ?? {}).map((m) => (
            <option key={m}>{m}</option>
          ))}
        </Select>
      </label>
      <label className="block text-xs font-semibold">
        Highest price
        <Select name="maxPrice" className="mt-1">
          <option value="">Any price</option>
          {PRICE_STEPS.map(([v, label]) => (
            <option key={v} value={v}>
              PKR {label}
            </option>
          ))}
        </Select>
      </label>
      <Button type="submit" className="self-end lg:px-8">
        {icon} Search cars
      </Button>
    </form>
  );
}
