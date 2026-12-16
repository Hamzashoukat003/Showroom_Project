-- Phase 2: SaaS control plane.

-- ── Plans (platform-level, configurable — nothing hardcoded) ─────────────

create table public.plans (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[a-z0-9_]{2,30}$'),
  name text not null check (length(name) between 2 and 60),
  price_pkr numeric(12, 2) not null check (price_pkr >= 0),
  billing_period text not null check (billing_period in ('monthly', 'yearly')),
  trial_days int not null default 0 check (trial_days between 0 and 90),
  max_staff int check (max_staff > 0), -- null = unlimited
  max_vehicles int check (max_vehicles > 0),
  max_storage_mb int check (max_storage_mb > 0),
  features text[] not null default '{}',
  is_active boolean not null default true,
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  check (not is_default or is_active)
);
create unique index plans_one_default on public.plans (is_default) where is_default;

-- ── Subscriptions (history kept: plan change = cancel + insert) ──────────

create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  plan_id uuid not null references public.plans (id),
  status text not null check (status in ('trialing', 'active', 'past_due', 'cancelled')),
  trial_ends_at timestamptz,
  current_period_end timestamptz,
  cancelled_at timestamptz,
  created_at timestamptz not null default now(),
  check ((status = 'cancelled') = (cancelled_at is not null))
);
create unique index subscriptions_one_current on public.subscriptions (tenant_id)
  where status <> 'cancelled';
create index on public.subscriptions (plan_id);

-- ── Branding ──────────────────────────────────────────────────────────────

create table public.tenant_branding (
  tenant_id uuid primary key references public.tenants (id) on delete cascade,
  logo_path text check (logo_path is null or logo_path like tenant_id::text || '/%'),
  primary_color text not null default '#16181d' check (primary_color ~ '^#[0-9a-f]{6}$'),
  accent_color text not null default '#b4532a' check (accent_color ~ '^#[0-9a-f]{6}$'),
  tagline text check (length(tagline) <= 160),
  phone text check (length(phone) <= 20),
  whatsapp text check (length(whatsapp) <= 20),
  email text check (length(email) <= 254),
  address text check (length(address) <= 300),
  city text check (length(city) <= 80),
  social_links jsonb not null default '{}' check (jsonb_typeof(social_links) = 'object'),
  updated_at timestamptz not null default now()
);

-- ── Triggers ──────────────────────────────────────────────────────────────

-- Only platform admins may change a tenant's approval status.
create function private.guard_tenant_status() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.status is distinct from old.status
     and current_user = 'authenticated'
     and not private.is_platform_admin() then
    raise exception 'permission denied: only platform admins can change tenant status'
      using errcode = '42501';
  end if;
  return new;
end $$;

create trigger tenants_guard_status before update on public.tenants
  for each row execute function private.guard_tenant_status();

-- Staff count may not exceed the current plan's max_staff (no subscription → 1).
create function private.enforce_staff_limit() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  lim int;
  cnt int;
begin
  -- serialize concurrent inserts for the same tenant
  perform 1 from public.tenants where id = new.tenant_id for update;

  select p.max_staff into lim
    from public.subscriptions s join public.plans p on p.id = s.plan_id
   where s.tenant_id = new.tenant_id and s.status <> 'cancelled';
  if not found then lim := 1; end if;

  if lim is not null then
    select count(*) into cnt from public.memberships where tenant_id = new.tenant_id;
    if cnt >= lim then
      raise exception 'plan limit reached: staff (max %)', lim
        using errcode = 'P0001', hint = 'plan_limit';
    end if;
  end if;
  return new;
end $$;

create trigger memberships_staff_limit before insert on public.memberships
  for each row execute function private.enforce_staff_limit();

revoke all on function private.guard_tenant_status(), private.enforce_staff_limit() from public;

-- ── RLS ───────────────────────────────────────────────────────────────────

alter table public.plans enable row level security;
alter table public.subscriptions enable row level security;
alter table public.tenant_branding enable row level security;

create policy plans_select on public.plans for select to authenticated
  using (is_active or private.is_platform_admin());
create policy plans_insert on public.plans for insert to authenticated
  with check (private.is_platform_admin());
create policy plans_update on public.plans for update to authenticated
  using (private.is_platform_admin()) with check (private.is_platform_admin());
-- no delete: plans are deactivated, subscriptions reference them

create policy subs_select on public.subscriptions for select to authenticated
  using (
    private.has_role(tenant_id, array['showroom_owner', 'manager', 'accountant'])
    or private.is_platform_admin()
  );
create policy subs_insert on public.subscriptions for insert to authenticated
  with check (private.is_platform_admin());
create policy subs_update on public.subscriptions for update to authenticated
  using (private.is_platform_admin()) with check (private.is_platform_admin());
-- no delete: subscription history is kept

create policy branding_select on public.tenant_branding for select to authenticated
  using (private.is_member(tenant_id) or private.is_platform_admin());
create policy branding_insert on public.tenant_branding for insert to authenticated
  with check (private.has_role(tenant_id, array['showroom_owner']) or private.is_platform_admin());
create policy branding_update on public.tenant_branding for update to authenticated
  using (private.has_role(tenant_id, array['showroom_owner', 'manager']) or private.is_platform_admin())
  with check (private.has_role(tenant_id, array['showroom_owner', 'manager']) or private.is_platform_admin());
create policy branding_delete on public.tenant_branding for delete to authenticated
  using (private.is_platform_admin());

-- ── Grants ────────────────────────────────────────────────────────────────

grant select, insert, update on public.plans, public.subscriptions to authenticated;
grant select, insert, update, delete on public.tenant_branding to authenticated;
grant update (name, status) on public.tenants to authenticated;
