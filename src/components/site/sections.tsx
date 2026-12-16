import { VehicleCard } from "@/components/vehicle/vehicle-card";
import type { Vehicle } from "@/lib/types";

export function PageHeading({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="py-10 lg:py-14">
      <h1 className="text-4xl font-extrabold sm:text-5xl">{title}</h1>
      {children && <p className="mt-3 max-w-2xl text-lg leading-relaxed text-ink-3">{children}</p>}
    </div>
  );
}

export function CarGrid({ cars }: { cars: Vehicle[] }) {
  return (
    <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
      {cars.map((v, i) => (
        <VehicleCard key={v.id} vehicle={v} priority={i === 0} />
      ))}
    </div>
  );
}
