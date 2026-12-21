import type { Metadata } from "next";
import Link from "next/link";
import { PageHeading } from "@/components/site/sections";
import { Button } from "@/components/ui/button";
import { InspectionReport } from "@/components/vehicle/inspection-report";
import type { Inspection } from "@/lib/types";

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

/*
 * A made-up report that shows what a real one looks like. It is not attached to any car, and the page labels
 * it as an example in three places, so nobody reads it as an inspection of a car for sale.
 */
const EXAMPLE: Inspection = {
  inspectedOn: "2026-12-01",
  overall: "Good",
  remarks: "Example only. A real report describes one particular car and is approved by our inspector before it is published.",
  panels: {
    frontBumper: "Original", bonnet: "Repainted", roof: "Original", boot: "Original", rearBumper: "Minor damage",
    frontLeftFender: "Replaced", frontRightFender: "Original", frontLeftDoor: "Original", frontRightDoor: "Original",
    rearLeftDoor: "Original", rearRightDoor: "Original", rearLeftFender: "Original", rearRightFender: "Original", pillars: "Original",
  },
  mechanical: [
    { item: "Engine", result: "Good" },
    { item: "Gearbox", result: "Good" },
    { item: "Suspension", result: "Fair", note: "Front bushes show some wear." },
    { item: "Air conditioning", result: "Good" },
    { item: "Battery", result: "Needs attention", note: "Weak on a cold start; replacement advised." },
    { item: "Brakes", result: "Good" },
    { item: "Steering", result: "Good" },
    { item: "Electrical system", result: "Good" },
    { item: "Tyres", result: "Fair" },
    { item: "Cooling system", result: "Good" },
  ],
  interior: [],
  tyres: [],
  documents: [],
};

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
      <section id="example" className="mt-16 scroll-mt-28">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-2xl font-extrabold">Example report</h2>
          <span className="rounded-sm bg-gold px-2 py-1 text-xs font-bold tracking-wide text-ink uppercase">Example, not a real car</span>
        </div>
        <p className="mt-2 max-w-prose leading-relaxed text-ink-3">
          This is what you will see on a car that has been inspected. The results below are made up to show every kind of finding; they do not describe any car we sell.
        </p>
        <div className="relative mt-6 overflow-hidden rounded-lg ring-2 ring-gold/60">
          <InspectionReport report={EXAMPLE} />
          <span aria-hidden className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 -rotate-12 text-[clamp(4rem,14vw,10rem)] font-black tracking-widest text-ink/[0.05] select-none">EXAMPLE</span>
        </div>
      </section>
      <Button asChild size="lg" className="mt-12">
        <Link href="/cars">See cars for sale</Link>
      </Button>
    </div>
  );
}
