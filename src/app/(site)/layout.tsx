import { Footer } from "@/components/site/footer";
import { Header } from "@/components/site/header";
import { WhatsAppIcon } from "@/components/site/whatsapp-icon";
import { getFacets } from "@/lib/data/vehicles";
import { getSite, usingSampleData } from "@/lib/site";
import { whatsappLink } from "@/lib/whatsapp";

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const [site, facets] = await Promise.all([getSite(), getFacets()]);
  const chat = whatsappLink(site.whatsapp, `Hello ${site.name}, I would like to ask about a car.`);
  return (
    <>
      <a href="#main" className="sr-only z-50 bg-gold px-4 py-3 font-semibold text-ink focus:not-sr-only focus:fixed focus:top-2 focus:left-2">
        Skip to content
      </a>
      {usingSampleData && (
        <p className="bg-gold px-4 py-1.5 text-center text-xs font-semibold text-ink">Preview site. The cars, prices and inspection reports shown are samples.</p>
      )}
      <Header name={site.name} logo={site.logo} hasFeatured={facets.has.featured} phone={site.phone} chat={chat} />
      <main id="main" className="flex-1">
        {children}
      </main>
      <Footer />
      {chat && (
        <a
          href={chat}
          target="_blank"
          rel="noreferrer"
          aria-label="Message us on WhatsApp"
          className="fixed right-3 bottom-3 z-30 grid size-12 place-items-center rounded-full bg-[#1FA855] text-white shadow-lg ring-4 ring-white/70 transition-transform hover:scale-105 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink print:hidden sm:right-6 sm:bottom-6 sm:size-14 lg:max-[1699px]:hidden"
        >
          <WhatsAppIcon className="size-7 sm:size-8" />
        </a>
      )}
    </>
  );
}
