import type { Metadata } from "next";
import { BackLink } from "@/components/admin/back-link";
import { CarForm } from "@/components/admin/car-form";
import { AdminHeading } from "@/components/admin/parts";
import { carName, getCar } from "@/lib/staff/cars";
import { can } from "@/lib/staff/roles";
import { requireStaff } from "@/lib/staff/session";

export const metadata: Metadata = { title: "Edit car" };

export default async function EditCarPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [{ role }, car] = await Promise.all([requireStaff(), getCar(id)]);
  if (!can.editCars(role)) return <AdminHeading title="Edit car">Only the owner, the general manager and inventory managers can edit cars.</AdminHeading>;
  const listed = car.status === "available" || car.status === "reserved";
  return (
    <>
      <BackLink href={`/staff/inventory/${id}`}>Back to the car</BackLink>
      <AdminHeading title={`Edit ${carName(car)}`}>{listed && "This car is on the website. Changes appear there as soon as you save."}</AdminHeading>
      <CarForm id={id} car={car} />
    </>
  );
}
