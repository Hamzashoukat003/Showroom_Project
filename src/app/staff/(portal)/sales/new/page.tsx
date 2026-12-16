import type { Metadata } from "next";
import Link from "next/link";
import { BackLink } from "@/components/admin/back-link";
import { AdminHeading } from "@/components/admin/parts";
import { NewSaleForm } from "@/components/admin/sale-forms";
import { pkrShort } from "@/lib/format";
import { getCustomer, getLead } from "@/lib/staff/crm";
import { getSaleOptions } from "@/lib/staff/finance";
import { today } from "@/lib/staff/finance-fields";
import { can, ROLES, type Role } from "@/lib/staff/roles";
import { requireStaff } from "@/lib/staff/session";

export const metadata: Metadata = { title: "Record a sale" };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function NewSalePage({ searchParams }: Props) {
  const raw = await searchParams;
  const text = (k: string) => (typeof raw[k] === "string" ? raw[k] : "");
  const { role, userId } = await requireStaff();
  if (!can.sales(role)) return <AdminHeading title="Record a sale">Sales are for the owner, general managers, sales executives and the accountant.</AdminHeading>;

  // A lead or customer can only be read by people who work with leads; the accountant types the buyer in.
  const [options, lead, customer] = await Promise.all([getSaleOptions(), can.leads(role) && text("lead") ? getLead(text("lead")) : null, can.leads(role) && text("customer") && !text("lead") ? getCustomer(text("customer")) : null]);
  const cars = options.vehicles.map((v) => ({ id: v.id, label: [v.name, v.registrationNumber, v.askingPricePkr && pkrShort(Number(v.askingPricePkr))].filter(Boolean).join(", "), askingPricePkr: v.askingPricePkr }));
  const wanted = text("car") || lead?.vehicle?.id || "";
  const car = cars.some((c) => c.id === wanted) ? wanted : "";
  const buyer = lead ? { leadId: lead.id, name: lead.customer.name, phone: lead.customer.phone } : customer ? { customerId: customer.id, name: customer.name, phone: customer.phone } : null;
  const money = can.money(role);
  const staff = money ? options.staff.map((s) => ({ id: s.id, label: `${s.email}, ${ROLES[s.role as Role]?.label ?? s.role}` })) : null;
  const back = lead ? { href: `/staff/leads/${lead.id}`, label: "Back to the lead" } : wanted && text("car") ? { href: `/staff/inventory/${wanted}`, label: "Back to the car" } : { href: "/staff/sales", label: "Sales" };

  return (
    <>
      <div className="pt-6">
        <BackLink href={back.href}>{back.label}</BackLink>
      </div>
      <AdminHeading title="Record a sale">Record it when the buyer agrees the price, before or with the first payment. Payments are added on the next page.</AdminHeading>
      {wanted && !car && <p className="mb-5 rounded-md bg-warn-soft px-3 py-2 text-sm">That car cannot be sold now: it already has a sale, or it is sold or archived. Choose another car.</p>}
      {lead && (lead.status === "lost" || lead.status === "converted") && <p className="mb-5 rounded-md bg-warn-soft px-3 py-2 text-sm">This lead is closed as {lead.status}. You can still record the sale against it.</p>}
      {cars.length === 0 ? (
        <p className="rounded-lg border bg-white px-6 py-10 text-center">
          No car can be sold right now. Every car in stock already has a sale, or none is in stock. <Link href="/staff/inventory" className="font-semibold underline underline-offset-4">Inventory</Link>
        </p>
      ) : (
        <div className="max-w-3xl">
          <NewSaleForm cars={cars} car={car} buyer={buyer} staff={staff} self={money && staff?.some((s) => s.id === userId) ? userId : null} today={today()} />
        </div>
      )}
    </>
  );
}
