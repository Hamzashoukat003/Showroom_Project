-- Phase 3: vehicles core, inquiries, safe public views.

-- ── Vehicles ──────────────────────────────────────────────────────────────

create table public.vehicles (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  branch_id uuid,
  status text not null default 'draft'
    check (status in ('draft', 'available', 'reserved', 'sold', 'archived')),
  make text not null check (length(make) between 1 and 40),
  model text not null check (length(model) between 1 and 60),
  variant text check (length(variant) <= 80),
  model_year int not null check (model_year between 1950 and 2100),
  registration_year int check (registration_year between 1950 and 2100),
  registration_city text check (length(registration_city) <= 60),
  mileage_km int check (mileage_km between 0 and 2000000),
  engine_cc int check (engine_cc between 0 and 10000),
  fuel text check (fuel in ('petrol', 'diesel', 'hybrid', 'electric', 'cng', 'lpg')),
  transmission text check (transmission in ('manual', 'automatic')),
  body_type text check (body_type in (
    'sedan', 'hatchback', 'suv', 'crossover', 'pickup', 'van', 'coupe', 'convertible', 'wagon'
  )),
  exterior_color text check (length(exterior_color) <= 40),
  interior_color text check (length(interior_color) <= 40),
  asking_price_pkr numeric(14, 2) check (asking_price_pkr >= 0),
  title text check (length(title) <= 140),
  description text check (length(description) <= 5000),
  features text[] not null default '{}',
  published_at timestamptz,
  -- private (never in public_site views)
  purchase_price_pkr numeric(14, 2) check (purchase_price_pkr >= 0),
  acquisition_date date,
  registration_number text check (length(registration_number) <= 20),
  chassis_number text check (length(chassis_number) <= 40),
  engine_number text check (length(engine_number) <= 40),
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, id),
  foreign key (tenant_id, branch_id) references public.branches (tenant_id, id),
  check (status = 'draft' or asking_price_pkr is not null)
);
create index on public.vehicles (tenant_id, status);
create index on public.vehicles (tenant_id, make, model);
create index on public.vehicles (tenant_id, asking_price_pkr);

create table public.vehicle_images (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  vehicle_id uuid not null,
  storage_path text not null check (storage_path like tenant_id::text || '/vehicles/' || vehicle_id::text || '/images/%'),
  position int not null default 0,
  is_cover boolean not null default false,
  alt text check (length(alt) <= 200),
  created_at timestamptz not null default now(),
  foreign key (tenant_id, vehicle_id) references public.vehicles (tenant_id, id) on delete cascade
);
create index on public.vehicle_images (vehicle_id, position);
create unique index vehicle_images_one_cover on public.vehicle_images (vehicle_id) where is_cover;

-- ── Inquiries (from the public site only) ─────────────────────────────────

create table public.inquiries (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  vehicle_id uuid,
  kind text not null check (kind in ('vehicle', 'contact', 'sell_your_car')),
  name text not null check (length(name) between 2 and 100),
  phone text not null check (length(phone) between 7 and 20),
  email text check (length(email) <= 254),
  message text check (length(message) <= 2000),
  details jsonb not null default '{}' check (jsonb_typeof(details) = 'object'),
  ip_hash text,
  status text not null default 'new' check (status in ('new', 'handled', 'spam')),
  created_at timestamptz not null default now(),
  foreign key (tenant_id, vehicle_id) references public.vehicles (tenant_id, id) on delete set null (vehicle_id)
);
create index on public.inquiries (tenant_id, created_at desc);
create index on public.inquiries (ip_hash, created_at);

-- ── Stock limit from plan ─────────────────────────────────────────────────

create function private.enforce_vehicle_limit() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  lim int;
  cnt int;
begin
  if new.status not in ('draft', 'available', 'reserved') then return new; end if;
  if tg_op = 'UPDATE' and old.status in ('draft', 'available', 'reserved') then return new; end if;

  perform 1 from public.tenants where id = new.tenant_id for update;
  select p.max_vehicles into lim
    from public.subscriptions s join public.plans p on p.id = s.plan_id
   where s.tenant_id = new.tenant_id and s.status <> 'cancelled';
  if not found then
    raise exception 'plan limit reached: vehicles (no active subscription)'
      using errcode = 'P0001', hint = 'plan_limit';
  end if;
  if lim is not null then
    select count(*) into cnt from public.vehicles
     where tenant_id = new.tenant_id and status in ('draft', 'available', 'reserved');
    if cnt >= lim then
      raise exception 'plan limit reached: vehicles (max %)', lim
        using errcode = 'P0001', hint = 'plan_limit';
    end if;
  end if;
  return new;
end $$;

create trigger vehicles_stock_limit before insert or update of status on public.vehicles
  for each row execute function private.enforce_vehicle_limit();
revoke all on function private.enforce_vehicle_limit() from public;

-- ── RLS ───────────────────────────────────────────────────────────────────

alter table public.vehicles enable row level security;
alter table public.vehicle_images enable row level security;
alter table public.inquiries enable row level security;

create policy vehicles_select on public.vehicles for select to authenticated
  using (private.is_member(tenant_id) or private.is_platform_admin());
create policy vehicles_insert on public.vehicles for insert to authenticated
  with check (private.has_role(tenant_id, array['showroom_owner', 'manager', 'inventory_manager']));
create policy vehicles_update on public.vehicles for update to authenticated
  using (private.has_role(tenant_id, array['showroom_owner', 'manager', 'inventory_manager']))
  with check (private.has_role(tenant_id, array['showroom_owner', 'manager', 'inventory_manager']));
create policy vehicles_delete on public.vehicles for delete to authenticated
  using (private.has_role(tenant_id, array['showroom_owner', 'manager']));

create policy vimages_select on public.vehicle_images for select to authenticated
  using (private.is_member(tenant_id) or private.is_platform_admin());
create policy vimages_insert on public.vehicle_images for insert to authenticated
  with check (private.has_role(tenant_id, array['showroom_owner', 'manager', 'inventory_manager']));
create policy vimages_update on public.vehicle_images for update to authenticated
  using (private.has_role(tenant_id, array['showroom_owner', 'manager', 'inventory_manager']))
  with check (private.has_role(tenant_id, array['showroom_owner', 'manager', 'inventory_manager']));
create policy vimages_delete on public.vehicle_images for delete to authenticated
  using (private.has_role(tenant_id, array['showroom_owner', 'manager', 'inventory_manager']));

create policy inquiries_select on public.inquiries for select to authenticated
  using (private.has_role(tenant_id, array['showroom_owner', 'manager', 'sales_rep']));
create policy inquiries_update on public.inquiries for update to authenticated
  using (private.has_role(tenant_id, array['showroom_owner', 'manager', 'sales_rep']))
  with check (private.has_role(tenant_id, array['showroom_owner', 'manager', 'sales_rep']));
create policy inquiries_delete on public.inquiries for delete to authenticated
  using (private.has_role(tenant_id, array['showroom_owner']));
-- no insert policy: inquiries are created only by the public API

grant select, insert, update, delete on public.vehicles, public.vehicle_images to authenticated;
grant select, delete on public.inquiries to authenticated;
grant update (status) on public.inquiries to authenticated;

-- ── Public views: only approved fields, only listable vehicles ────────────

create schema public_site;
revoke all on schema public_site from public;

create view public_site.vehicles with (security_barrier) as
select
  v.id, v.tenant_id, v.status, v.make, v.model, v.variant, v.model_year, v.registration_year,
  v.registration_city, v.mileage_km, v.engine_cc, v.fuel, v.transmission, v.body_type,
  v.exterior_color, v.interior_color, v.asking_price_pkr, v.title, v.description, v.features,
  v.published_at,
  (select i.storage_path from public.vehicle_images i
    where i.vehicle_id = v.id order by i.is_cover desc, i.position limit 1) as cover_path
from public.vehicles v
join public.tenants t on t.id = v.tenant_id
where v.status in ('available', 'reserved')
  and v.published_at is not null
  and t.status = 'active';

create view public_site.vehicle_images with (security_barrier) as
select i.vehicle_id, i.storage_path, i.position, i.is_cover, i.alt
from public.vehicle_images i
join public_site.vehicles v on v.id = i.vehicle_id;
