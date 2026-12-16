-- Phase 4: inventory details, media, documents, inspections.

-- ── Vehicles: more details ────────────────────────────────────────────────

alter table public.vehicles
  add column summary text check (length(summary) <= 300),
  -- private (never in public_site views)
  add column vin text check (length(vin) <= 40),
  add column previous_owners int check (previous_owners between 0 and 20),
  add column import_status text check (import_status in ('local', 'imported')),
  add column documents_on_file text[] not null default '{}'
    check (documents_on_file <@ array['original_file', 'smart_card', 'number_plates', 'tax_paid', 'spare_key']),
  add column internal_notes text check (length(internal_notes) <= 2000);

-- ── Images: kind, variants, size ──────────────────────────────────────────

alter table public.vehicle_images
  add column kind text not null default 'exterior'
    check (kind in ('exterior', 'interior', 'engine', 'dashboard', 'odometer', 'inspection', 'other')),
  add column panel text,
  add column thumb_path text,
  add column mime text not null default 'image/webp' check (mime = 'image/webp'),
  add column size_bytes bigint not null default 0 check (size_bytes >= 0),
  add column width int,
  add column height int,
  add check (thumb_path is null or thumb_path like tenant_id::text || '/vehicles/' || vehicle_id::text || '/images/%'),
  add check (panel is null or kind = 'inspection');

-- ── Documents (private storage only) ──────────────────────────────────────

create table public.vehicle_documents (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  vehicle_id uuid not null,
  kind text not null check (kind in ('registration', 'token_tax', 'transfer_letter', 'invoice', 'customs', 'other')),
  file_name text not null check (length(file_name) between 1 and 200),
  storage_path text not null unique
    check (storage_path like tenant_id::text || '/vehicles/' || vehicle_id::text || '/documents/%'),
  mime text not null check (mime in ('application/pdf', 'image/jpeg', 'image/png', 'image/webp')),
  size_bytes bigint not null check (size_bytes > 0),
  uploaded_by uuid,
  created_at timestamptz not null default now(),
  foreign key (tenant_id, vehicle_id) references public.vehicles (tenant_id, id) on delete cascade
);
create index on public.vehicle_documents (vehicle_id);

-- ── Inspections ───────────────────────────────────────────────────────────

create table public.vehicle_inspections (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  vehicle_id uuid not null,
  status text not null default 'draft' check (status in ('draft', 'approved')),
  notes text check (length(notes) <= 2000), -- internal
  public_summary text check (length(public_summary) <= 500),
  inspected_by uuid,
  approved_by uuid,
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, id),
  foreign key (tenant_id, vehicle_id) references public.vehicles (tenant_id, id) on delete cascade,
  check ((status = 'approved') = (approved_at is not null))
);
create unique index vehicle_inspections_one_draft on public.vehicle_inspections (vehicle_id)
  where status = 'draft';
create index on public.vehicle_inspections (vehicle_id, approved_at desc);

create table public.vehicle_body_panels (
  tenant_id uuid not null,
  inspection_id uuid not null,
  panel text not null check (panel in (
    'bonnet', 'front_bumper', 'rear_bumper', 'fender_fl', 'fender_fr', 'quarter_rl', 'quarter_rr',
    'door_fl', 'door_fr', 'door_rl', 'door_rr', 'roof',
    'pillar_a_l', 'pillar_a_r', 'pillar_b_l', 'pillar_b_r', 'pillar_c_l', 'pillar_c_r', 'trunk'
  )),
  condition text not null default 'not_inspected' check (condition in (
    'genuine', 'painted', 'replaced', 'minor_damage', 'major_damage', 'not_inspected'
  )),
  notes text check (length(notes) <= 300),
  primary key (inspection_id, panel),
  foreign key (tenant_id, inspection_id) references public.vehicle_inspections (tenant_id, id) on delete cascade
);

create table public.vehicle_mechanical_checks (
  tenant_id uuid not null,
  inspection_id uuid not null,
  item text not null check (item in (
    'engine', 'gearbox', 'suspension', 'ac', 'battery', 'brakes', 'steering', 'electrical', 'tyres', 'cooling'
  )),
  result text not null default 'not_inspected' check (result in ('ok', 'attention', 'fault', 'not_inspected')),
  notes text check (length(notes) <= 300),
  primary key (inspection_id, item),
  foreign key (tenant_id, inspection_id) references public.vehicle_inspections (tenant_id, id) on delete cascade
);

-- Approved inspections are frozen; a new round starts a new draft.
-- Vehicle deletion cascades through approved inspections: allow it for that path only.
-- (Cascaded deletes fire row triggers; pg_trigger_depth() > 1 identifies them.)
create function private.freeze_approved_inspection() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  insp_id uuid;
  st text;
begin
  if tg_op = 'DELETE' and pg_trigger_depth() > 1 then return old; end if;
  if tg_table_name = 'vehicle_inspections' then
    if old.status = 'approved' then
      raise exception 'approved inspection cannot be changed' using errcode = 'P0001', hint = 'frozen';
    end if;
    return coalesce(new, old);
  end if;
  insp_id := coalesce(new.inspection_id, old.inspection_id);
  select status into st from public.vehicle_inspections where id = insp_id;
  if st = 'approved' then
    raise exception 'approved inspection cannot be changed' using errcode = 'P0001', hint = 'frozen';
  end if;
  return coalesce(new, old);
end $$;
revoke all on function private.freeze_approved_inspection() from public;

create trigger inspections_frozen before update or delete on public.vehicle_inspections
  for each row execute function private.freeze_approved_inspection();
create trigger panels_frozen before insert or update or delete on public.vehicle_body_panels
  for each row execute function private.freeze_approved_inspection();
create trigger checks_frozen before insert or update or delete on public.vehicle_mechanical_checks
  for each row execute function private.freeze_approved_inspection();

-- ── Limits: photos per vehicle, storage per plan ──────────────────────────

create function private.enforce_media_limits() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  lim_mb int;
  used bigint;
  n int;
begin
  perform 1 from public.tenants where id = new.tenant_id for update;
  if tg_table_name = 'vehicle_images' then
    select count(*) into n from public.vehicle_images where vehicle_id = new.vehicle_id;
    if n >= 40 then
      raise exception 'photo limit reached (max 40 per vehicle)' using errcode = 'P0001', hint = 'plan_limit';
    end if;
  end if;
  select p.max_storage_mb into lim_mb
    from public.subscriptions s join public.plans p on p.id = s.plan_id
   where s.tenant_id = new.tenant_id and s.status <> 'cancelled';
  if lim_mb is not null then
    select coalesce((select sum(size_bytes) from public.vehicle_images where tenant_id = new.tenant_id), 0)
         + coalesce((select sum(size_bytes) from public.vehicle_documents where tenant_id = new.tenant_id), 0)
      into used;
    if used + new.size_bytes > lim_mb::bigint * 1024 * 1024 then
      raise exception 'plan limit reached: storage (max % MB)', lim_mb using errcode = 'P0001', hint = 'plan_limit';
    end if;
  end if;
  return new;
end $$;
revoke all on function private.enforce_media_limits() from public;

create trigger vehicle_images_limits before insert on public.vehicle_images
  for each row execute function private.enforce_media_limits();
create trigger vehicle_documents_limits before insert on public.vehicle_documents
  for each row execute function private.enforce_media_limits();

-- ── RLS ───────────────────────────────────────────────────────────────────

alter table public.vehicle_documents enable row level security;
alter table public.vehicle_inspections enable row level security;
alter table public.vehicle_body_panels enable row level security;
alter table public.vehicle_mechanical_checks enable row level security;

create policy vdocs_select on public.vehicle_documents for select to authenticated
  using (private.has_role(tenant_id, array['showroom_owner', 'manager', 'inventory_manager', 'accountant']));
create policy vdocs_insert on public.vehicle_documents for insert to authenticated
  with check (private.has_role(tenant_id, array['showroom_owner', 'manager', 'inventory_manager']));
create policy vdocs_delete on public.vehicle_documents for delete to authenticated
  using (private.has_role(tenant_id, array['showroom_owner', 'manager', 'inventory_manager']));

create policy vinsp_select on public.vehicle_inspections for select to authenticated
  using (private.is_member(tenant_id) or private.is_platform_admin());
create policy vinsp_insert on public.vehicle_inspections for insert to authenticated
  with check (private.has_role(tenant_id, array['showroom_owner', 'manager', 'inspection_officer']));
create policy vinsp_update on public.vehicle_inspections for update to authenticated
  using (private.has_role(tenant_id, array['showroom_owner', 'manager', 'inspection_officer']))
  with check (private.has_role(tenant_id, array['showroom_owner', 'manager', 'inspection_officer']));
create policy vinsp_delete on public.vehicle_inspections for delete to authenticated
  using (private.has_role(tenant_id, array['showroom_owner', 'manager', 'inspection_officer']));

create policy vpanels_select on public.vehicle_body_panels for select to authenticated
  using (private.is_member(tenant_id) or private.is_platform_admin());
create policy vpanels_write on public.vehicle_body_panels for all to authenticated
  using (private.has_role(tenant_id, array['showroom_owner', 'manager', 'inspection_officer']))
  with check (private.has_role(tenant_id, array['showroom_owner', 'manager', 'inspection_officer']));

create policy vchecks_select on public.vehicle_mechanical_checks for select to authenticated
  using (private.is_member(tenant_id) or private.is_platform_admin());
create policy vchecks_write on public.vehicle_mechanical_checks for all to authenticated
  using (private.has_role(tenant_id, array['showroom_owner', 'manager', 'inspection_officer']))
  with check (private.has_role(tenant_id, array['showroom_owner', 'manager', 'inspection_officer']));

-- Inspection officers may add inspection photos (only).
drop policy vimages_insert on public.vehicle_images;
create policy vimages_insert on public.vehicle_images for insert to authenticated
  with check (
    private.has_role(tenant_id, array['showroom_owner', 'manager', 'inventory_manager'])
    or (kind = 'inspection' and private.has_role(tenant_id, array['inspection_officer']))
  );

grant select, insert, delete on public.vehicle_documents to authenticated;
grant select, insert, update, delete on public.vehicle_inspections, public.vehicle_body_panels,
  public.vehicle_mechanical_checks to authenticated;

-- ── Public views (approved fields only) ───────────────────────────────────

create or replace view public_site.vehicles with (security_barrier) as
select
  v.id, v.tenant_id, v.status, v.make, v.model, v.variant, v.model_year, v.registration_year,
  v.registration_city, v.mileage_km, v.engine_cc, v.fuel, v.transmission, v.body_type,
  v.exterior_color, v.interior_color, v.asking_price_pkr, v.title, v.description, v.features,
  v.published_at,
  c.storage_path as cover_path,
  v.summary,
  c.thumb_path as cover_thumb_path
from public.vehicles v
join public.tenants t on t.id = v.tenant_id
left join lateral (
  select i.storage_path, i.thumb_path from public.vehicle_images i
   where i.vehicle_id = v.id and i.kind <> 'inspection'
   order by i.is_cover desc, i.position, i.created_at limit 1
) c on true
where v.status in ('available', 'reserved')
  and v.published_at is not null
  and t.status = 'active';

create or replace view public_site.vehicle_images with (security_barrier) as
select i.vehicle_id, i.storage_path, i.position, i.is_cover, i.alt, i.thumb_path, i.kind
from public.vehicle_images i
join public_site.vehicles v on v.id = i.vehicle_id
where i.kind <> 'inspection';

-- Latest approved inspection: conditions and results only (no notes, no inspector).
create view public_site.vehicle_inspections with (security_barrier) as
select distinct on (vi.vehicle_id)
  vi.vehicle_id, vi.public_summary, vi.approved_at,
  (select coalesce(jsonb_object_agg(p.panel, p.condition), '{}') from public.vehicle_body_panels p
    where p.inspection_id = vi.id) as panels,
  (select coalesce(jsonb_object_agg(m.item, m.result), '{}') from public.vehicle_mechanical_checks m
    where m.inspection_id = vi.id) as checks
from public.vehicle_inspections vi
join public_site.vehicles v on v.id = vi.vehicle_id
where vi.status = 'approved'
order by vi.vehicle_id, vi.approved_at desc;

-- ── Supabase Storage buckets (real Supabase only; skipped on local Postgres) ──

do $$
begin
  if exists (select 1 from information_schema.tables where table_schema = 'storage' and table_name = 'buckets') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
      ('vehicle-media', 'vehicle-media', true, 5242880, array['image/webp']),
      ('vehicle-documents', 'vehicle-documents', false, 5242880,
        array['application/pdf', 'image/jpeg', 'image/png', 'image/webp'])
    on conflict (id) do nothing;
  end if;
end $$;
