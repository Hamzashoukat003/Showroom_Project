-- Site style, hero text and SEO fields for the showroom branding.

-- ── Branding: style, hero and SEO (public marketing text) ─────────────────

alter table public.tenant_branding
  add column site_style text not null default 'classic' check (site_style in ('classic', 'glow', 'luxe')),
  add column hero_headline text check (length(hero_headline) <= 80),
  add column hero_subline text check (length(hero_subline) <= 200),
  add column seo_title text check (length(seo_title) <= 70),
  add column seo_description text check (length(seo_description) <= 160),
  add column seo_keywords text[] not null default '{}' check (cardinality(seo_keywords) <= 12);

create function private.seo_keywords_ok(k text[]) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(bool_and(length(x) between 2 and 40), true) from unnest(k) x
$$;
alter table public.tenant_branding
  add constraint tenant_branding_seo_keywords_len check (private.seo_keywords_ok(seo_keywords));
grant execute on function private.seo_keywords_ok(text[]) to authenticated;

