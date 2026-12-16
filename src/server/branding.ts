import "server-only";

/** The showroom's own settings row, as the public site reads it. */
export const BRANDING_SELECT = `logo_path as "logoPath", primary_color as "primaryColor",
  accent_color as "accentColor", tagline, phone, whatsapp, email, address, city,
  social_links as "socialLinks", site_style as "siteStyle", hero_headline as "heroHeadline",
  hero_subline as "heroSubline", seo_title as "seoTitle", seo_description as "seoDescription",
  seo_keywords as "seoKeywords"`;
