import type { Metadata } from "next";
import { BackLink } from "@/components/admin/back-link";
import { NewLeadForm } from "@/components/admin/lead-forms";
import { AdminHeading } from "@/components/admin/parts";
import { getCarChoices, getCustomer, getSalesStaff } from "@/lib/staff/crm";
import { can, ROLES, type Role } from "@/lib/staff/roles";
import { requireStaff } from "@/lib/staff/session";

export const metadata: Metadata = { title: "Add lead" };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

/** `?customer=` adds a lead to someone already known, `?car=` picks the car. */
export default async function NewLeadPage({ searchParams }: Props) {
  const raw = await searchParams;
  const { role } = await requireStaff();
  if (!can.leads(role)) return <AdminHeading title="Add lead">Leads are for the owner, general managers and sales executives.</AdminHeading>;
  const customerId = typeof raw.customer === "string" ? raw.customer : null;
  const [customer, cars, staff] = await Promise.all([customerId ? getCustomer(customerId) : null, getCarChoices(), can.assignLeads(role) ? getSalesStaff() : null]);
  const car = typeof raw.car === "string" && cars.some((c) => c.id === raw.car) ? raw.car : "";
  return (
    <div className="max-w-3xl">
      <div className="pt-6">
        <BackLink href={customer ? `/staff/customers/${customer.id}` : "/staff/leads"}>{customer ? customer.name : "Leads"}</BackLink>
      </div>
      <AdminHeading title={customer ? `New lead for ${customer.name}` : "Add lead"}>For a call, a walk-in or a message. Website inquiries are added by themselves.</AdminHeading>
      <NewLeadForm
        customer={customer && { id: customer.id, name: customer.name, phone: customer.phone }}
        cars={cars.map((c) => ({ id: c.id, label: `${c.name}${c.status === "draft" ? " (not published)" : c.status === "reserved" ? " (reserved)" : ""}` }))}
        staff={staff && staff.map((s) => ({ id: s.id, label: `${s.email}, ${ROLES[s.role as Role]?.label ?? s.role}` }))}
        car={car}
        canAssign={can.assignLeads(role)}
      />
    </div>
  );
}
