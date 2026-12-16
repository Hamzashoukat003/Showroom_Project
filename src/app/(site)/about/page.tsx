import type { Metadata } from "next";
import Link from "next/link";
import { PageHeading } from "@/components/site/sections";
import { Button } from "@/components/ui/button";
import { getSite } from "@/lib/site";

export async function generateMetadata(): Promise<Metadata> {
  return { title: "About us", description: `How ${(await getSite()).name} inspects, prices and sells cars.`, alternates: { canonical: "/about" } };
}

const points = [
  ["We say what has been repainted", "Every inspection covers each body panel. If a door has been repainted or a bumper replaced, the listing shows it before you visit."],
  ["We do not call a car inspected until it is", "Cars waiting for inspection are marked that way. The inspected badge only appears after a completed report."],
  ["The price is on the page", "Each listing has an asking price, so you can compare cars and plan a budget before you speak to anyone."],
  ["You can see the papers", "Ask to see the registration and the chassis and engine numbers when you visit, and check them with the excise office before you pay."],
];

export default async function About() {
  const site = await getSite();
  return (
    <div className="shell pb-20">
      <PageHeading title={`About ${site.name}`}>We buy, inspect and sell new and used cars, and we put what we find in writing.</PageHeading>
      <dl className="grid gap-x-16 border-t lg:grid-cols-2">
        {points.map(([title, body]) => (
          <div key={title} className="border-b py-8">
            <dt className="text-xl font-bold">{title}</dt>
            <dd className="mt-2 max-w-lg leading-relaxed text-ink-3">{body}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-10 flex flex-wrap gap-3">
        <Button asChild size="lg"><Link href="/cars">See all cars</Link></Button>
        <Button asChild size="lg" variant="outline"><Link href="/contact">Contact us</Link></Button>
      </div>
    </div>
  );
}
