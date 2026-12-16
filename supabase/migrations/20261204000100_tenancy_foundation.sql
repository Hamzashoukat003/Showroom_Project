-- Phase 1: tenancy foundation.

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

-- ── Tables ────────────────────────────────────────────────────────────────

create table public.tenants (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9](-?[a-z0-9])*$' and length(slug) between 3 and 40),
  name text not null check (length(name) between 2 and 120),
  status text not null default 'pending' check (status in ('pending', 'active', 'suspended')),
  created_at timestamptz not null default now()
);

create table public.tenant_domains (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  domain text not null unique check (domain = lower(domain)),
  kind text not null check (kind in ('subdomain', 'custom')),
  verified_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.tenant_domains (tenant_id);

create table public.branches (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  name text not null,
  city text,
  created_at timestamptz not null default now(),
  unique (tenant_id, id)
);
create index on public.branches (tenant_id);

create table public.memberships (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null check (role in (
    'showroom_owner', 'manager', 'sales_rep', 'inventory_manager', 'inspection_officer', 'accountant'
  )),
  branch_id uuid,
  created_at timestamptz not null default now(),
  unique (tenant_id, user_id),
  -- branch must belong to the same tenant
  foreign key (tenant_id, branch_id) references public.branches (tenant_id, id)
);
create index on public.memberships (user_id);

create table public.platform_admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table public.audit_logs (
  id bigint generated always as identity primary key,
  tenant_id uuid references public.tenants (id) on delete restrict,
  actor_id uuid,
  action text not null,
  entity text not null,
  entity_id text,
  before jsonb,
  after jsonb,
  created_at timestamptz not null default now()
);
create index on public.audit_logs (tenant_id, created_at desc);

-- ── Helpers (SECURITY DEFINER avoids RLS recursion on memberships) ────────

create function private.is_platform_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.platform_admins where user_id = auth.uid())
$$;

create function private.is_member(t uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.memberships where tenant_id = t and user_id = auth.uid())
$$;

create function private.has_role(t uuid, roles text[]) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.memberships
    where tenant_id = t and user_id = auth.uid() and role = any (roles)
  )
$$;

revoke all on all functions in schema private from public;
grant execute on all functions in schema private to authenticated;

-- ── RLS ───────────────────────────────────────────────────────────────────

alter table public.tenants enable row level security;
alter table public.tenant_domains enable row level security;
alter table public.branches enable row level security;
alter table public.memberships enable row level security;
alter table public.platform_admins enable row level security;
alter table public.audit_logs enable row level security;

-- tenants: members read their own; owners rename; platform admins manage
create policy tenants_select on public.tenants for select to authenticated
  using (private.is_member(id) or private.is_platform_admin());
create policy tenants_insert on public.tenants for insert to authenticated
  with check (private.is_platform_admin());
create policy tenants_update on public.tenants for update to authenticated
  using (private.has_role(id, array['showroom_owner']) or private.is_platform_admin())
  with check (private.has_role(id, array['showroom_owner']) or private.is_platform_admin());
create policy tenants_delete on public.tenants for delete to authenticated
  using (private.is_platform_admin());
-- owners must not change their own approval status
revoke update on public.tenants from authenticated;
grant update (name) on public.tenants to authenticated;

-- tenant_domains: control plane only
create policy domains_select on public.tenant_domains for select to authenticated
  using (private.is_member(tenant_id) or private.is_platform_admin());
create policy domains_insert on public.tenant_domains for insert to authenticated
  with check (private.is_platform_admin());
create policy domains_update on public.tenant_domains for update to authenticated
  using (private.is_platform_admin()) with check (private.is_platform_admin());
create policy domains_delete on public.tenant_domains for delete to authenticated
  using (private.is_platform_admin());

-- branches: members read; owner/manager write
create policy branches_select on public.branches for select to authenticated
  using (private.is_member(tenant_id) or private.is_platform_admin());
create policy branches_insert on public.branches for insert to authenticated
  with check (private.has_role(tenant_id, array['showroom_owner', 'manager']));
create policy branches_update on public.branches for update to authenticated
  using (private.has_role(tenant_id, array['showroom_owner', 'manager']))
  with check (private.has_role(tenant_id, array['showroom_owner', 'manager']));
create policy branches_delete on public.branches for delete to authenticated
  using (private.has_role(tenant_id, array['showroom_owner', 'manager']));

-- memberships: members read their tenant's staff; owners/platform admins manage
create policy memberships_select on public.memberships for select to authenticated
  using (private.is_member(tenant_id) or private.is_platform_admin());
create policy memberships_insert on public.memberships for insert to authenticated
  with check (private.has_role(tenant_id, array['showroom_owner']) or private.is_platform_admin());
create policy memberships_update on public.memberships for update to authenticated
  using (private.has_role(tenant_id, array['showroom_owner']) or private.is_platform_admin())
  with check (private.has_role(tenant_id, array['showroom_owner']) or private.is_platform_admin());
create policy memberships_delete on public.memberships for delete to authenticated
  using (private.has_role(tenant_id, array['showroom_owner']) or private.is_platform_admin());

-- platform_admins: readable by platform admins only; managed via service role
create policy platform_admins_select on public.platform_admins for select to authenticated
  using (private.is_platform_admin());

-- audit_logs: append-only; actor must be the caller
create policy audit_select on public.audit_logs for select to authenticated
  using (
    private.has_role(tenant_id, array['showroom_owner', 'manager', 'accountant'])
    or private.is_platform_admin()
  );
create policy audit_insert on public.audit_logs for insert to authenticated
  with check (actor_id = auth.uid() and (private.is_member(tenant_id) or private.is_platform_admin()));

-- ── Grants (anon gets nothing) ────────────────────────────────────────────

grant select, insert, delete on public.tenants to authenticated;
grant select, insert, update, delete on public.tenant_domains, public.branches, public.memberships
  to authenticated;
grant select on public.platform_admins to authenticated;
grant select, insert on public.audit_logs to authenticated;
