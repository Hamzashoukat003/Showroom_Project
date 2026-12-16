import { CalendarClock, Car, ClipboardCheck, Contact, ExternalLink, HandCoins, Kanban, Landmark, LayoutDashboard, Megaphone, ShoppingBag, Users } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { AdminShell } from "@/components/admin/shell";
import { Brand } from "@/components/brand";
import { SignOut } from "@/components/admin/sign-out";
import { getSite } from "@/lib/site";
import { can, PLANNED, ROLES } from "@/lib/staff/roles";
import { requireStaff } from "@/lib/staff/session";

export default function PortalLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<p className="p-8 text-sm text-slate">Loading the staff area…</p>}>
      <Portal>{children}</Portal>
    </Suspense>
  );
}

async function Portal({ children }: { children: React.ReactNode }) {
  // For the menu only. Each page checks again where it reads data.
  const [{ email, role }, site] = await Promise.all([requireStaff(), getSite()]);
  const links = [
    { label: "Dashboard", href: "/staff", icon: <LayoutDashboard aria-hidden /> },
    ...(can.leads(role)
      ? [
          { label: "Leads", href: "/staff/leads", icon: <Kanban aria-hidden /> },
          { label: "Follow-ups", href: "/staff/follow-ups", icon: <CalendarClock aria-hidden /> },
          { label: "Customers", href: "/staff/customers", icon: <Contact aria-hidden /> },
        ]
      : []),
    ...(can.sales(role) ? [{ label: "Sales", href: "/staff/sales", icon: <HandCoins aria-hidden /> }] : []),
    { label: "Inventory", href: "/staff/inventory", icon: <Car aria-hidden /> },
    ...(can.costs(role) ? [{ label: "Purchases", href: "/staff/purchases", icon: <ShoppingBag aria-hidden /> }] : []),
    { label: "Inspections", href: "/staff/inspections", icon: <ClipboardCheck aria-hidden /> },
    ...(can.money(role) ? [{ label: "Accounts", href: "/staff/accounts", icon: <Landmark aria-hidden /> }] : []),
    ...(can.social(role) ? [{ label: "Social media", href: "/staff/social", icon: <Megaphone aria-hidden /> }] : []),
    ...(can.viewTeam(role) ? [{ label: "Staff and roles", href: "/staff/team", icon: <Users aria-hidden /> }] : []),
  ];
  return (
    <AdminShell
      name={<Brand name={site.name} logo={site.logo} />}
      links={links}
      planned={PLANNED}
      footer={
        <>
          <p className="truncate text-sm font-semibold" title={email}>
            {email}
          </p>
          <p className="text-xs text-mist">{ROLES[role]?.label ?? role}</p>
          <div className="mt-2 flex flex-wrap gap-x-5 text-sm text-ivory/80">
            <SignOut />
            <Link href="/" className="inline-flex h-11 items-center gap-2 hover:text-gold">
              <ExternalLink aria-hidden className="size-4" /> Website
            </Link>
          </div>
        </>
      }
    >
      {children}
    </AdminShell>
  );
}
