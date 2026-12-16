import { ChevronDown } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { PageHeading } from "@/components/site/sections";

export const metadata: Metadata = {
  title: "Common questions",
  description: "Answers about prices, inspections, reserved cars, viewing a car and selling yours.",
  alternates: { canonical: "/faq" },
};

const groups: { title: string; items: [question: string, answer: string][] }[] = [
  {
    title: "Buying",
    items: [
      ["Is the price on the listing the final price?", "It is the asking price for the car. Registration, transfer and tax costs are separate, so ask us for the full amount before you decide."],
      ["Can I see the car before I decide?", "Yes. Send a message from the car's page and we will agree a time. You can bring your own mechanic."],
      ["What does Reserved mean?", "Another buyer has put the car on hold. If that sale falls through it goes back on sale, so leave your number if you are interested."],
      ["Why do some cars have no photos or report yet?", "New arrivals can be listed before their photos and inspection are finished. Both are added to the same page."],
    ],
  },
  {
    title: "Inspection",
    items: [
      ["What does the Inspected badge mean?", "The car has an approved inspection report, and you can read it on the car's page. Cars without the badge do not have one yet."],
      ["Does Repainted mean the car was in an accident?", "Not always. Panels are also resprayed for scratches or faded paint. Ask us what we know about that car."],
      ["Is the report a warranty?", "No. It records what the inspector found on that day."],
    ],
  },
  {
    title: "Selling",
    items: [
      ["How do I sell my car to you?", "Send the make, model, year and mileage from the Sell your car page. If it suits our showroom we will invite you for an inspection."],
      ["Do I have to accept your offer?", "No. You are free to say no after the inspection."],
    ],
  },
];

export default function Faq() {
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: groups.flatMap((g) => g.items).map(([name, text]) => ({ "@type": "Question", name, acceptedAnswer: { "@type": "Answer", text } })),
  };
  return (
    <div className="shell pb-20">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <PageHeading title="Common questions" />
      <div className="space-y-12">
        {groups.map((g) => (
          <section key={g.title} className="grid gap-4 lg:grid-cols-[1fr_3fr]">
            <h2 className="text-2xl font-extrabold">{g.title}</h2>
            <div className="border-t">
              {g.items.map(([q, a]) => (
                <details key={q} className="group border-b">
                  <summary className="flex items-center justify-between gap-4 py-5 text-lg font-bold">
                    {q}
                    <ChevronDown aria-hidden className="size-5 shrink-0 transition-transform group-open:rotate-180" />
                  </summary>
                  <p className="max-w-prose pb-6 leading-relaxed text-ink-3">{a}</p>
                </details>
              ))}
            </div>
          </section>
        ))}
      </div>
      <p className="mt-12 text-lg">
        Something else?{" "}
        <Link href="/contact" className="font-semibold underline decoration-gold decoration-2 underline-offset-4">
          Send us a message
        </Link>
      </p>
    </div>
  );
}
