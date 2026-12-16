import type { Metadata } from "next";
import Link from "next/link";
import { PageHeading } from "@/components/site/sections";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = {
  title: "How we inspect cars",
  description: "The body panels and mechanical parts we check, what each result means, and what the report does not cover.",
  alternates: { canonical: "/inspection-process" },
};

const steps = [
  ["Body panels", "The inspector looks at each panel in turn: both bumpers, the bonnet, roof, boot, all four doors, all four fenders and the pillars."],
  ["Mechanical parts", "Engine, gearbox, suspension, air conditioning, battery, brakes, steering, electrical system, tyres and cooling system."],
  ["Sign-off", "The report is approved before it goes on the site. Once approved it cannot be edited. If something changes, the car is inspected again."],
  ["On the listing", "The report appears with the car, and the listing gets an Inspected badge. A car without that badge has no approved report."],
];
const meanings = [
  ["Original", "The panel still has its factory paint."],
  ["Repainted", "The panel has been resprayed. This can be cosmetic or follow a repair, so ask us why."],
  ["Replaced", "The panel is not the one the car left the factory with."],
  ["Minor damage", "Small dents, scratches or marks."],
  ["Damaged", "Damage you will see straight away."],
  ["Not inspected", "We could not check this panel, so we make no claim about it."],
];

export default function InspectionProcess() {
  return (
    <div className="shell pb-20">
      <PageHeading title="How we inspect cars">We check the car, write down what we find, and show you the result before you visit.</PageHeading>
      <ol className="grid gap-x-16 border-t lg:grid-cols-2">
        {steps.map(([title, body], i) => (
          <li key={title} className="grid grid-cols-[2.5rem_1fr] border-b py-8">
            <span className="text-2xl leading-none font-extrabold text-gold-deep">{i + 1}</span>
            <div>
              <h2 className="text-xl leading-tight font-bold">{title}</h2>
              <p className="mt-2 max-w-lg leading-relaxed text-ink-3">{body}</p>
            </div>
          </li>
        ))}
      </ol>
      <div className="mt-16 grid gap-12 lg:grid-cols-[3fr_2fr] lg:gap-20">
        <section>
          <h2 className="text-2xl font-extrabold">What the panel results mean</h2>
          <dl className="mt-4 border-t">
            {meanings.map(([term, meaning]) => (
              <div key={term} className="grid gap-1 border-b py-3.5 sm:grid-cols-[10rem_1fr]">
                <dt className="font-semibold">{term}</dt>
                <dd className="text-ink-3">{meaning}</dd>
              </div>
            ))}
          </dl>
        </section>
        <section className="self-start rounded-lg bg-paper p-6">
          <h2 className="text-xl font-extrabold">What the report does not cover</h2>
          <p className="mt-3 leading-relaxed text-ink-3">
            It describes the car on the day we inspected it. It is not a warranty, and it does not confirm ownership or registration. Check those with the excise office before you pay. You are welcome to bring your own mechanic.
          </p>
        </section>
      </div>
      <Button asChild size="lg" className="mt-12">
        <Link href="/cars">See cars for sale</Link>
      </Button>
    </div>
  );
}
