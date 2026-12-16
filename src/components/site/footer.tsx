import Link from "next/link";
import { getFacets } from "@/lib/data/vehicles";
import { getSite, usingSampleData } from "@/lib/site";
import { whatsappLink } from "@/lib/whatsapp";

export async function Footer() {
  const [site, facets] = await Promise.all([getSite(), getFacets()]);
  const chat = whatsappLink(site.whatsapp, `Hello ${site.name}, I would like to ask about a car.`);
  const columns: { title: string; links: [label: string, href: string][] }[] = [
    {
      title: "Find a car",
      links: [
        ["All cars", "/cars"],
        ["New arrivals", "/new-arrivals"],
        ...(facets.has.featured ? ([["Featured cars", "/featured"]] as [string, string][]) : []),
        ...facets.bodies.slice(0, 2).map(({ body }): [string, string] => [`Body type: ${body}`, `/cars?body=${encodeURIComponent(body)}`]),
      ],
    },
    { title: "Showroom", links: [["Our services", "/services"], ["How we inspect", "/inspection-process"], ["Sell your car", "/sell-your-car"], ["About us", "/about"], ["Contact us", "/contact"]] },
    { title: "Help", links: [["Common questions", "/faq"], ["Privacy policy", "/privacy"], ["Terms and conditions", "/terms"], ...(usingSampleData ? ([["Photo credits", "/credits"]] as [string, string][]) : [])] },
  ];
  return (
    <footer className="on-dark mt-auto bg-ink text-ivory">
      <div className="shell grid gap-10 py-14 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1fr]">
        <div>
          <p className="text-2xl font-extrabold tracking-[-0.04em]">{site.name}</p>
          <p className="mt-3 max-w-sm text-sm leading-relaxed text-mist">{site.description}</p>
          <ul className="mt-5 space-y-1 text-sm">
            {site.address && <li>{site.address}</li>}
            {site.phone && <li><a href={`tel:${site.phone.replace(/[^\d+]/g, "")}`} className="hover:text-gold">{site.phone}</a></li>}
            {chat && <li><a href={chat} target="_blank" rel="noreferrer" className="hover:text-gold">WhatsApp {site.whatsapp}</a></li>}
            {site.email && <li><a href={`mailto:${site.email}`} className="hover:text-gold">{site.email}</a></li>}
            {site.hours && <li>{site.hours}</li>}
          </ul>
          {site.social.length > 0 && (
            <ul className="mt-5 flex flex-wrap gap-x-5 gap-y-1 text-sm">
              {site.social.map((s) => (
                <li key={s.name}>
                  <a href={s.url} target="_blank" rel="noreferrer" className="underline underline-offset-4 hover:text-gold">{s.name}</a>
                </li>
              ))}
            </ul>
          )}
        </div>
        {columns.map((c) => (
          <nav key={c.title} aria-label={c.title}>
            <p className="text-sm font-bold">{c.title}</p>
            <ul className="mt-3">
              {c.links.map(([label, href]) => (
                <li key={href}>
                  <Link href={href} className="inline-block py-1.5 text-sm text-mist transition-colors hover:text-gold">
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
      <div className="border-t border-ivory/10">
        <div className="shell flex flex-wrap items-center gap-x-6 gap-y-1 py-5 pr-24 text-xs text-mist">
          <p>© {site.name}</p>
          <Link href="/staff/login" className="inline-flex min-h-11 items-center font-semibold hover:text-gold" prefetch={false}>
            Staff login
          </Link>
        </div>
      </div>
    </footer>
  );
}
