import { CarFront } from "lucide-react";
import type { Metadata } from "next";
import Form from "next/form";
import Image from "next/image";
import Link from "next/link";
import { AdminHeading } from "@/components/admin/parts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/field";
import { mediaUrl } from "@/lib/data/showroom-api";
import { km, pkrShort } from "@/lib/format";
import { stage, STAGE_TONE, STATUS } from "@/lib/staff/car-fields";
import { carName, getCars } from "@/lib/staff/cars";
import { can } from "@/lib/staff/roles";
import { requireStaff } from "@/lib/staff/session";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Inventory" };

const TABS = { active: "In stock", ...STATUS };
const SORTS = { updated: "Last changed", newest: "Newest first", oldest: "Oldest first", price_desc: "Price, high to low", price_asc: "Price, low to high" };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function InventoryPage({ searchParams }: Props) {
  const raw = await searchParams;
  const text = (k: string) => (typeof raw[k] === "string" ? raw[k] : "");
  const status = Object.hasOwn(TABS, text("status")) ? text("status") : "active";
  const sort = Object.hasOwn(SORTS, text("sort")) ? text("sort") : "updated";
  const q = text("q").trim().slice(0, 60);
  const page = Math.min(500, Math.max(1, Number.parseInt(text("page")) || 1));
  const { role } = await requireStaff();
  const list = await getCars({ status, sort, page: String(page), ...(q && { q }) });

  const pages = Math.max(1, Math.ceil(list.total / list.pageSize));
  const href = (change: Record<string, string>) => `/staff/inventory?${new URLSearchParams({ status, sort, ...(q && { q }), ...change })}`;
  const c = list.counts;
  const count = (tab: string) => (tab === "active" ? (c.draft ?? 0) + (c.available ?? 0) + (c.reserved ?? 0) : (c[tab as keyof typeof STATUS] ?? 0));

  return (
    <>
      <AdminHeading
        title="Inventory"
        action={
          can.editCars(role) && (
            <Button asChild variant="gold">
              <Link href="/staff/inventory/new">Add car</Link>
            </Button>
          )
        }
      />
      <nav aria-label="Filter by status" className="flex gap-1 overflow-x-auto border-b">
        {Object.entries(TABS).map(([tab, label]) => (
          <Link key={tab} href={href({ status: tab })} aria-current={tab === status ? "page" : undefined} className={cn("flex h-11 shrink-0 items-center gap-2 border-b-2 border-transparent px-3 text-sm font-semibold text-slate hover:text-ink", tab === status && "border-gold-deep text-ink")}>
            {label} <span className="font-normal">{count(tab)}</span>
          </Link>
        ))}
      </nav>
      <Form action="/staff/inventory" key={`${q}${sort}${status}`} className="my-4 flex flex-wrap items-center gap-3">
        <input type="hidden" name="status" value={status} />
        <Input type="search" name="q" aria-label="Search inventory" placeholder={role === "sales_rep" ? "Make or model" : "Make, model, registration or chassis"} defaultValue={q} className="sm:w-80" />
        <div className="w-48">
          <Select name="sort" aria-label="Sort by" defaultValue={sort}>
            {Object.entries(SORTS).map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </Select>
        </div>
        <Button type="submit" variant="outline">
          Show
        </Button>
        <p role="status" className="text-sm text-slate sm:ml-auto">
          {list.total} {list.total === 1 ? "car" : "cars"}
        </p>
      </Form>

      {list.items.length === 0 ? (
        <div className="rounded-lg border bg-white px-6 py-14 text-center">
          <p className="font-bold">{q ? `No cars match "${q}"` : "No cars here"}</p>
          {q && (
            <Button asChild variant="outline" className="mt-4">
              <Link href={`/staff/inventory?status=${status}`}>Clear search</Link>
            </Button>
          )}
        </div>
      ) : (
        <ul className="divide-y overflow-hidden rounded-lg border bg-white">
          {list.items.map((v) => {
            const step = stage(v);
            const src = mediaUrl(v.coverThumb);
            return (
              <li key={v.id} className="relative grid grid-cols-[5.5rem_1fr] items-center gap-x-4 gap-y-1.5 p-3 hover:bg-paper lg:grid-cols-[5.5rem_2fr_9rem_9rem_8rem_8rem] lg:px-4">
                <div className="relative row-span-4 grid aspect-[4/3] place-items-center self-start overflow-hidden rounded-sm bg-ivory text-slate lg:row-span-1">{src ? <Image src={src} alt="" fill sizes="10rem" className="object-contain" /> : <CarFront aria-hidden className="size-6" />}</div>
                <div className="min-w-0">
                  <Link href={`/staff/inventory/${v.id}`} className="font-semibold after:absolute after:inset-0">
                    {carName(v)}
                  </Link>
                  <p className="text-sm text-slate">{[km(v.mileageKm), v.registrationCity].filter(Boolean).join(", ")}</p>
                </div>
                <div>
                  <Badge tone={STAGE_TONE[step]}>{step}</Badge>
                </div>
                <p className="font-semibold lg:text-right">{v.askingPricePkr ? pkrShort(Number(v.askingPricePkr)) : <span className="font-normal text-slate">No price yet</span>}</p>
                <p className="text-sm text-slate lg:text-right">
                  {v.inspection === "approved" ? "Inspected" : "Not inspected"}
                  <span className="lg:block">
                    <span className="lg:hidden">, </span>
                    {v.photoCount} {v.photoCount === 1 ? "photo" : "photos"}
                  </span>
                </p>
                <p className="hidden text-right text-sm text-slate lg:block">{v.status === "sold" || v.status === "archived" ? "" : `${v.daysInStock} ${v.daysInStock === 1 ? "day" : "days"} in stock`}</p>
              </li>
            );
          })}
        </ul>
      )}
      {pages > 1 && (
        <nav aria-label="Pages" className="mt-5 flex items-center justify-center gap-4 text-sm">
          {page > 1 && (
            <Button asChild variant="outline">
              <Link href={href({ page: String(page - 1) })}>Previous</Link>
            </Button>
          )}
          Page {page} of {pages}
          {page < pages && (
            <Button asChild variant="outline">
              <Link href={href({ page: String(page + 1) })}>Next</Link>
            </Button>
          )}
        </nav>
      )}
    </>
  );
}
