import "server-only";
import { fetchSite, isLive } from "./data/showroom-api";

/**
 * Showroom identity. The name, logo, phone and WhatsApp number below are the brand's own and always win; the
 * NEXT_PUBLIC_ values in the environment can change them without a code change. Everything else comes from
 * the live showroom's settings when there are any. Missing contact details are hidden, so visitors never
 * see an invented number.
 */
const defaults = {
  name: process.env.NEXT_PUBLIC_SHOWROOM_NAME || "GULF MOTORS",
  description: "Browse cars with clear prices, full specifications and panel-by-panel inspection reports.",
  logo: "/gulf-motors-logo.png",
  seoTitle: null as string | null,
  whatsapp: process.env.NEXT_PUBLIC_WHATSAPP || "0335 6711113",
  phone: process.env.NEXT_PUBLIC_PHONE || "0335 6711113",
  email: process.env.NEXT_PUBLIC_EMAIL || null,
  address: process.env.NEXT_PUBLIC_ADDRESS || null,
  hours: process.env.NEXT_PUBLIC_HOURS || null,
  social: [] as { name: string; url: string }[],
};
export type Site = typeof defaults;

/** On Vercel, without an address of its own yet, the deployment's own vercel.app address is used. */
export const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "http://localhost:3000");
/** Sample stock shows a notice and is kept out of search engines. */
export const usingSampleData = !isLive;

const SOCIAL: Record<string, string> = { facebook: "Facebook", instagram: "Instagram", tiktok: "TikTok", youtube: "YouTube", x: "X" };

export async function getSite(): Promise<Site> {
  if (!isLive) return defaults;
  const { name, branding: b } = await fetchSite();
  return {
    ...defaults,
    name: defaults.name || name,
    description: b?.seoDescription || b?.tagline || defaults.description,
    seoTitle: b?.seoTitle || null,
    whatsapp: defaults.whatsapp,
    phone: defaults.phone,
    email: b?.email || defaults.email,
    address: [b?.address, b?.city && !b.address?.toLowerCase().includes(b.city.toLowerCase()) && b.city].filter(Boolean).join(", ") || defaults.address,
    social: Object.entries(b?.socialLinks ?? {})
      .filter(([key, url]) => SOCIAL[key] && /^https:\/\//.test(url))
      .map(([key, url]) => ({ name: SOCIAL[key], url })),
  };
}
