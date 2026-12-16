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
  return (
    <header className="on-dark sticky top-0 z-40 border-b border-ivory/10 bg-ink text-ivory">
      <div className="shell flex h-16 items-center justify-between gap-6">
        <Link href="/" className="text-xl font-extrabold tracking-[-0.04em]">
          <Brand name={name} logo={logo} />
        </Link>
        <nav aria-label="Main" className="hidden items-center lg:flex">
          {nav.slice(1).map(([label, href]) => (
            <Link key={href} href={href} className="px-3.5 py-5 text-sm font-medium text-ivory/80 transition-colors hover:text-gold">
              {label}
            </Link>
          ))}
        </nav>
        <div className="flex items-center gap-1 lg:ml-auto lg:gap-2">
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
    </header>
  );
}
