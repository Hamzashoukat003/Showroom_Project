import type { Metadata } from "next";
import Link from "next/link";
import { AdminHeading, Panel } from "@/components/admin/parts";
import { Badge } from "@/components/ui/badge";
import { stage, STAGE_TONE } from "@/lib/staff/car-fields";
import { carName, getCars, type CarRow } from "@/lib/staff/cars";

export const metadata: Metadata = { title: "Inspections" };

/** ponytail: reads the 200 oldest cars in stock, because the API cannot filter by inspection state. */
const PAGES = 8;

export default async function InspectionsPage() {
  const ask = (page: number) => getCars({ status: "active", sort: "oldest", page: String(page) });
  const first = await ask(1);
  const pages = Math.ceil(first.total / first.pageSize);
  const rest = await Promise.all(Array.from({ length: Math.max(0, Math.min(pages, PAGES) - 1) }, (_, i) => ask(i + 2)));
  const cars = [first, ...rest].flatMap((p) => p.items);
  const open = cars.filter((c) => c.inspection === "draft");
  const waiting = cars.filter((c) => !c.inspection);
  return (
    <>
      <AdminHeading title="Inspections">
        {cars.length - open.length - waiting.length} of {cars.length} cars in stock have an approved inspection.{pages > PAGES && " Only the 200 oldest are counted here."}
      </AdminHeading>
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <Panel title={`Not inspected (${waiting.length})`} note="Longest in stock first">
          <CarLinks cars={waiting} empty="Every car in stock has been inspected." />
        </Panel>
        <Panel title={`Drafts to finish (${open.length})`} note="Buyers cannot see drafts">
          <CarLinks cars={open} empty="No drafts are open." />
        </Panel>
      </div>
    </>
  );
}

function CarLinks({ cars, empty }: { cars: CarRow[]; empty: string }) {
  if (!cars.length) return <p className="text-sm text-slate">{empty}</p>;
  return (
    <ul className="divide-y text-sm">
      {cars.map((c) => (
        <li key={c.id} className="flex items-center justify-between gap-4">
          <Link href={`/staff/inventory/${c.id}/inspection`} className="min-w-0 grow py-3 font-semibold hover:underline">
            {carName(c)}
            <span className="block font-normal text-slate">
              {c.daysInStock} {c.daysInStock === 1 ? "day" : "days"} in stock
            </span>
          </Link>
          <Badge tone={STAGE_TONE[stage(c)]}>{stage(c)}</Badge>
        </li>
      ))}
    </ul>
  );
}
