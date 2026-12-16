import type { Metadata } from "next";
import Link from "next/link";
import { BackLink } from "@/components/admin/back-link";
import { AdminHeading } from "@/components/admin/parts";
import { SocialComposer } from "@/components/admin/social-composer";
import { mediaUrl } from "@/lib/data/showroom-api";
import { pkrShort } from "@/lib/format";
import { getSite } from "@/lib/site";
import { can } from "@/lib/staff/roles";
import { requireStaff } from "@/lib/staff/session";
import { getCompose } from "@/lib/staff/social";
import { PLATFORM_ORDER } from "@/lib/staff/social-fields";

export const metadata: Metadata = { title: "Prepare a post" };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function NewPostPage({ searchParams }: Props) {
  const raw = await searchParams;
  const car = typeof raw.car === "string" ? raw.car : "";
  const { role } = await requireStaff();
  if (!can.social(role)) return <AdminHeading title="Prepare a post">Social media is for the owner and general managers.</AdminHeading>;
  if (!car) {
    return (
      <>
        <BackLink href="/staff/social">Social media</BackLink>
        <AdminHeading title="Prepare a post">Choose a car on the Social media page first.</AdminHeading>
      </>
    );
  }
  const [c, site] = await Promise.all([getCompose(car), getSite()]);
  const listed = c.vehicle.status === "available" || c.vehicle.status === "reserved";
  // Minimum for the schedule box, in Pakistan time.
  // eslint-disable-next-line react-hooks/purity
  const min = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Karachi", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).format(Date.now()).replace(" ", "T");
  const photos = c.images.map((i) => ({ id: i.id, thumb: mediaUrl(i.thumbPath ?? i.path) ?? "", full: mediaUrl(i.path) ?? "" }));
  const targets = [...c.targets].sort((a, b) => PLATFORM_ORDER.indexOf(a.id) - PLATFORM_ORDER.indexOf(b.id));

  return (
    <>
      <div className="pt-6">
        <BackLink href={`/staff/inventory/${car}`}>Back to the car</BackLink>
      </div>
      <AdminHeading title="Prepare a post">
        {c.vehicle.name}
        {c.vehicle.askingPricePkr && `, ${pkrShort(Number(c.vehicle.askingPricePkr))}`}. Posts link to{" "}
        <a href={c.link} target="_blank" rel="noreferrer" className="underline underline-offset-4">
          the car on your website
        </a>
        .
      </AdminHeading>
      {listed ? (
        <SocialComposer car={{ id: car, name: c.vehicle.name, price: c.vehicle.askingPricePkr ? pkrShort(Number(c.vehicle.askingPricePkr)) : null }} photos={photos} targets={targets} showroom={site.name} min={min} />
      ) : (
        <p className="rounded-lg border bg-white px-6 py-10 text-center">
          Only cars on the website can be shared. This car is {c.vehicle.status}.{" "}
          <Link href={`/staff/inventory/${car}`} className="font-semibold underline underline-offset-4">
            Open the car
          </Link>
        </p>
      )}
    </>
  );
}
