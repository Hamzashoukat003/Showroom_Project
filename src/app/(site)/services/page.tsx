import type { Metadata } from "next";
import Link from "next/link";
import { PageHeading } from "@/components/site/sections";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = {
  title: "Our services",
  description: "Buy an inspected car, sell us yours, or ask us to look for a particular car.",
  alternates: { canonical: "/services" },
};

const services = [
  {
    title: "Buy a car",
    body: "Every listing has an asking price, full specifications and, once the car has been inspected, its panel and mechanical report. Choose a car online, then come and see it.",
    href: "/cars",
    link: "See cars for sale",
  },
  {
    title: "Sell your car",
    body: "Send us the make, model, year and mileage. If it suits our showroom we will invite you for an inspection and make an offer based on the result.",
    href: "/sell-your-car",
    link: "Send car details",
  },
  {
    title: "Vehicle inspection",
    body: "We record the condition of the body panels and the main mechanical parts of the cars we sell. An inspector signs off the report before it appears on the site.",
    href: "/inspection-process",
    link: "See what we check",
  },
  {
    title: "Find a particular car",
    body: "If the car you want is not listed, tell us the model, year range and budget. We will contact you if a match arrives.",
    href: "/contact",
    link: "Tell us what you want",
  },
];

export default function Services() {
  return (
    <div className="shell pb-20">
      <PageHeading title="Our services">What we can do for you, whether you are buying or selling.</PageHeading>
      <ul className="border-t">
        {services.map((s) => (
          <li key={s.title} className="grid gap-x-12 gap-y-4 border-b py-8 lg:grid-cols-[1fr_2fr_auto] lg:items-center">
            <h2 className="text-2xl font-extrabold">{s.title}</h2>
            <p className="max-w-prose leading-relaxed text-ink-3">{s.body}</p>
            <Button asChild variant="outline" className="justify-self-start">
              <Link href={s.href}>{s.link}</Link>
            </Button>
          </li>
        ))}
      </ul>
    </div>
  );
}
