import type { MetadataRoute } from "next";
import { getFacets, getListings } from "@/lib/data/vehicles";
import { siteUrl } from "@/lib/site";

const PAGES = ["", "/cars", "/new-arrivals", "/sell-your-car", "/services", "/inspection-process", "/about", "/contact", "/faq", "/privacy", "/terms"];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [cars, facets] = await Promise.all([getListings(), getFacets()]);
  return [
    ...[...PAGES, ...(facets.has.featured ? ["/featured"] : [])].map((path) => ({ url: siteUrl + path })),
    ...cars.map((c) => ({ url: `${siteUrl}/cars/${c.slug}`, lastModified: c.updatedOn })),
  ];
}
