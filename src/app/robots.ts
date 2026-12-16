import type { MetadataRoute } from "next";
import { siteUrl, usingSampleData } from "@/lib/site";

export default function robots(): MetadataRoute.Robots {
  if (usingSampleData) return { rules: { userAgent: "*", disallow: "/" } };
  return { rules: { userAgent: "*", allow: "/", disallow: ["/preview", "/staff", "/auth"] }, sitemap: `${siteUrl}/sitemap.xml` };
}
