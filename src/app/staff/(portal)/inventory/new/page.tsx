import type { Metadata } from "next";
import { BackLink } from "@/components/admin/back-link";
import { CarForm } from "@/components/admin/car-form";
import { AdminHeading } from "@/components/admin/parts";
import { can } from "@/lib/staff/roles";
import { requireStaff } from "@/lib/staff/session";

export const metadata: Metadata = { title: "Add car" };

export default async function NewCarPage() {
  const { role } = await requireStaff();
  if (!can.editCars(role)) return <AdminHeading title="Add car">Only the owner, the general manager and inventory managers can add cars.</AdminHeading>;
  return (
    <>
      <BackLink href="/staff/inventory">Inventory</BackLink>
      <AdminHeading title="Add car">Make, model and year are enough to start. Photos, documents and the inspection come next. Nothing is public until you publish.</AdminHeading>
      <CarForm id={null} car={{}} />
    </>
  );
}
