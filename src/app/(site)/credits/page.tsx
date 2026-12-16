import type { Metadata } from "next";
import { PageHeading } from "@/components/site/sections";
import credits from "../../../../public/sample/credits.json";

/** The three cars in the home page banner. Number plates and stickers are blurred. */
const HERO = [
  { title: "Hyundai Elantra, home page banner", page: "https://www.pexels.com/photo/red-hyundai-elantra-parked-on-urban-street-36958891/", creator: "Critical Smith", license: "Pexels License" },
  { title: "Honda Civic, home page banner", page: "https://unsplash.com/photos/black-honda-civic-si-parked-zE2VGbJSYns", creator: "Harrison Fitts", license: "Unsplash License" },
  { title: "Toyota Corolla, home page banner", page: "https://www.pexels.com/photo/white-toyota-corolla-on-beachfront-37620310/", creator: "Mumtaz Niazi", license: "Pexels License" },
];

export const metadata: Metadata = { title: "Photo credits", robots: { index: false } };

export default function Credits() {
  return (
    <div className="shell max-w-4xl pb-20">
      <PageHeading title="Photo credits">Sample photographs are used under Creative Commons licences and cropped to fit, and one has been retouched to hide a phone number. They will be replaced by the showroom&apos;s own photographs.</PageHeading>
      <ul className="divide-y border-y text-sm">
        {credits.map((c) => (
          <li key={c.file} className="flex flex-wrap justify-between gap-x-6 gap-y-1 py-3">
            <a href={c.page} target="_blank" rel="noreferrer" className="font-semibold underline underline-offset-4">{c.title}</a>
            <span className="text-slate">{c.creator}, {c.license.startsWith("cc0") ? "CC0 1.0" : `CC ${c.license.toUpperCase()}`}</span>
          </li>
        ))}
        {HERO.map((h) => (
          <li key={h.page} className="flex flex-wrap justify-between gap-x-6 gap-y-1 py-3">
            <a href={h.page} target="_blank" rel="noreferrer" className="font-semibold underline underline-offset-4">{h.title}</a>
            <span className="text-slate">{h.creator}, {h.license}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
