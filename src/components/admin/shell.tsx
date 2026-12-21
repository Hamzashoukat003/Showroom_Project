"use client";

import { Menu } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

type NavProps = {
  links: { label: string; href: string; icon: React.ReactNode }[];
  planned: { label: string; phase: number }[];
  /** Who is signed in, and the way out. */
  footer?: React.ReactNode;
};

function Nav({ links, planned, footer, onNavigate }: NavProps & { onNavigate?: () => void }) {
  const path = usePathname();
  return (
    <>
      <nav aria-label="Admin" className="flex-1 overflow-y-auto p-3">
        {links.map(({ label, href, icon }) => {
          // "/staff" is the dashboard, not the parent of everything.
          const on = path === href || (href.split("/").length > 2 && path.startsWith(`${href}/`));
          return (
          <Link
            key={href}
            href={href}
            onClick={onNavigate}
            aria-current={on ? "page" : undefined}
            className={cn("flex h-11 items-center gap-3 rounded-md px-3 text-sm font-semibold text-ivory/80 hover:bg-ivory/8 hover:text-ivory [&_svg]:size-4.5", on && "bg-gold text-ink hover:bg-gold hover:text-ink")}
          >
            {icon} {label}
          </Link>
          );
        })}
        {planned.length > 0 && (
          <>
            <p className="mt-6 border-t border-ivory/15 px-3 pt-5 pb-2 text-xs font-semibold text-mist">Planned modules</p>
            <ul>
              {planned.map(({ label, phase }) => (
                <li key={label} className="flex justify-between px-3 py-1.5 text-sm text-mist">
                  {label} <span>Phase {phase}</span>
                </li>
              ))}
            </ul>
          </>
        )}
      </nav>
      {footer && <div className="border-t border-ivory/15 p-4">{footer}</div>}
    </>
  );
}

export function AdminShell({ name, notice, children, ...nav }: NavProps & { name: React.ReactNode; notice?: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="flex min-h-dvh flex-1 bg-paper print:bg-white">
      <aside className="on-dark sticky top-0 hidden h-dvh print:hidden! w-60 shrink-0 flex-col bg-ink text-ivory lg:flex">
        <div className="flex min-h-16 items-center px-4 py-3 text-lg leading-tight font-extrabold tracking-[-0.04em]">{name}</div>
        <Nav {...nav} />
      </aside>
      <div className="min-w-0 flex-1">
        <div className="on-dark sticky top-0 z-30 flex print:hidden h-14 items-center justify-between gap-3 bg-ink px-4 text-ivory lg:hidden">
          <div className="min-w-0 text-lg font-extrabold">{name}</div>
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger aria-label="Open admin menu" className="grid size-11 shrink-0 place-items-center rounded-md hover:bg-ivory/10">
              <Menu />
            </SheetTrigger>
            <SheetContent title="Admin" dark>
              <Nav {...nav} onNavigate={() => setOpen(false)} />
            </SheetContent>
          </Sheet>
        </div>
        {notice && <p className="bg-warn-soft px-4 py-2 text-sm font-medium text-gold-deep sm:px-8">{notice}</p>}
        <main className="mx-auto max-w-[90rem] px-4 pb-16 sm:px-8 print:max-w-none print:p-0">{children}</main>
      </div>
    </div>
  );
}
