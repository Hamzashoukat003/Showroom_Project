import type { Metadata } from "next";
import { InquiryForm } from "@/components/site/inquiry-form";
import { PageHeading } from "@/components/site/sections";
import { getSite } from "@/lib/site";

export const metadata: Metadata = { title: "Sell your car", description: "Send us your car's details and arrange an inspection and offer.", alternates: { canonical: "/sell-your-car" } };

const steps = [
  ["Send the details", "Make, model, year, mileage and the price you have in mind."],
  ["Bring it for inspection", "We check every body panel and the main mechanical parts."],
  ["Get an offer", "The offer is based on the inspection, and you can see the report it came from."],
];

export default async function SellYourCar() {
  const { whatsapp } = await getSite();
  return (
    <div className="shell pb-20">
      <PageHeading title="Sell your car">Send us the basics and we will tell you whether it suits our showroom.</PageHeading>
      <div className="grid gap-12 lg:grid-cols-[3fr_2fr]">
        <div className="rounded-lg bg-white p-5 sm:p-8"><InquiryForm kind="sell" whatsapp={whatsapp} /></div>
        <ol className="divide-y self-start border-y">
          {steps.map(([t, d], i) => (
            <li key={t} className="grid grid-cols-[2.5rem_1fr] py-6">
              <span className="text-2xl leading-none font-extrabold text-gold-deep">{i + 1}</span>
              <span><strong className="block text-lg leading-tight">{t}</strong><span className="mt-1.5 block leading-relaxed text-ink-3">{d}</span></span>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
