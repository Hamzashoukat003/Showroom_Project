"use client";

import { Menu, Phone } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Brand } from "@/components/brand";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { WhatsAppIcon } from "./whatsapp-icon";

export const NAV = [
  ["Home", "/"],
  ["All cars", "/cars"],
  ["New arrivals", "/new-arrivals"],
  ["Featured", "/featured"],
  ["Sell your car", "/sell-your-car"],
  ["About us", "/about"],
  ["Contact us", "/contact"],
] as const;

export function Header({ name, logo, hasFeatured, phone, chat }: { name: string; logo: string; hasFeatured: boolean; phone: string | null; chat: string | null }) {
  const tel = phone ? `tel:${phone.replace(/[^\d+]/g, "")}` : null;
  const nav = NAV.filter(([, href]) => href !== "/featured" || hasFeatured);
  const [open, setOpen] = useState(false);
  const notes = [
    "Panel-by-panel inspection reports",
    "Clear prices on every car",
    phone ? `Call or WhatsApp ${phone}` : null,
    "Sell your car to us",
    "Open to visit before you buy",
  ].filter(Boolean) as string[];
  return (
    <header className="on-dark sticky top-0 z-40 bg-ink text-ivory">
      {/* Moving strip. Shown twice so the loop has no gap; the copy is hidden from screen readers. */}
      <div className="ticker overflow-hidden border-b border-gold/15 bg-[linear-gradient(90deg,var(--color-ink),var(--color-ink-2),var(--color-ink))]">
        <div className="ticker-track flex w-max">
          {[0, 1].map((copy) => (
            <ul key={copy} aria-hidden={copy === 1} className="flex shrink-0 items-center">
              {notes.map((n) => (
                <li key={n} className="flex items-center gap-3 px-5 py-1.5 text-xs font-bold tracking-wide text-ivory/90 uppercase sm:text-[0.8rem]">
                  <span aria-hidden className="size-1.5 rounded-full bg-gold shadow-[0_0_8px_var(--color-gold)]" />
                  {n}
                </li>
              ))}
            </ul>
          ))}
        </div>
      </div>
      <div className="shell flex h-16 items-center justify-between gap-2 sm:gap-6">
        <Link href="/" className="min-w-0 text-xl font-extrabold tracking-[-0.04em] text-glow">
          <Brand name={name} logo={logo} />
        </Link>
        <nav aria-label="Main" className="hidden items-center lg:flex">
          {nav.slice(1).map(([label, href]) => (
            <Link key={href} href={href} className="px-3.5 py-5 text-sm font-bold text-ivory/90 transition-[color,text-shadow] hover:text-glow-gold">
              {label}
            </Link>
          ))}
        </nav>
        <div className="flex shrink-0 items-center gap-0.5 sm:gap-1 lg:ml-auto lg:gap-2">
          {tel && (
            <a href={tel} aria-label={`Call us on ${phone}`} className="grid size-11 place-items-center rounded-md hover:bg-ivory/10 hover:text-gold xl:flex xl:w-auto xl:gap-2 xl:px-2 xl:text-sm xl:font-semibold">
              <Phone aria-hidden className="size-5" />
              <span className="hidden xl:inline">{phone}</span>
            </a>
          )}
          {chat && (
            <a href={chat} target="_blank" rel="noreferrer" aria-label="Message us on WhatsApp" className="grid size-11 place-items-center rounded-md text-[#25D366] hover:bg-ivory/10">
              <WhatsAppIcon className="size-6" />
            </a>
          )}
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetTrigger aria-label="Open menu" className="-mr-2 grid size-11 place-items-center rounded-md hover:bg-ivory/10 lg:hidden">
            <Menu className="size-6" />
          </SheetTrigger>
          <SheetContent title={name} dark>
            <nav aria-label="Mobile" className="flex flex-col px-5 py-4">
              {nav.map(([label, href]) => (
                <Link key={href} href={href} onClick={() => setOpen(false)} className="border-b border-ivory/10 py-4 text-lg font-semibold hover:text-gold">
                  {label}
                </Link>
              ))}
            </nav>
          </SheetContent>
        </Sheet>
        </div>
      </div>
      {/* Glowing gold line under the header. */}
      <div aria-hidden className="h-px bg-[linear-gradient(90deg,transparent,var(--color-gold),transparent)] shadow-[0_0_12px_1px_var(--color-gold)] motion-safe:animate-[glow-line_4s_ease-in-out_infinite]" />
    </header>
  );
}
