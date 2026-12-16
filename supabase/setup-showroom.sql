-- GULF MOTORS: the starting rows for a new Supabase project.
-- Run once in the SQL editor, after every file in supabase/migrations has been applied in order.
-- Already done on the live project (wttiblcbbrujxsduzxbm) on 2026-12-16.

-- The showroom. The website finds it by SHOWROOM_SLUG (default gulf-motors).
insert into public.tenants (slug, name, status) values ('gulf-motors', 'GULF MOTORS', 'active')
on conflict (slug) do nothing;

-- One plan with no limits on staff, cars or storage.
insert into public.plans (code, name, price_pkr, billing_period, is_default)
values ('own_showroom', 'Own showroom (no limits)', 0, 'yearly', true)
on conflict (code) do nothing;

insert into public.subscriptions (tenant_id, plan_id, status)
select t.id, p.id, 'active' from public.tenants t, public.plans p
 where t.slug = 'gulf-motors' and p.code = 'own_showroom'
   and not exists (select 1 from public.subscriptions s where s.tenant_id = t.id and s.status <> 'cancelled');

-- Contact details shown on the website, invoices and receipts.
insert into public.tenant_branding (tenant_id, phone, whatsapp)
select id, '0335 6711113', '0335 6711113' from public.tenants where slug = 'gulf-motors'
on conflict (tenant_id) do nothing;

-- The owner. First create the person in Authentication > Users (Add user, with "Auto Confirm User"),
-- then put their email below and run this part. Everyone else is added from the website, under
-- Staff and roles.
--
-- insert into public.memberships (tenant_id, user_id, role)
-- select t.id, u.id, 'showroom_owner' from public.tenants t, auth.users u
--  where t.slug = 'gulf-motors' and u.email = 'owner@example.com';
