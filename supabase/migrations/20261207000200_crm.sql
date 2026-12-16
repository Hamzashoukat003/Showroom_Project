-- Phase 5: CRM — customers, leads, history, follow-ups.

-- ── Helpers ───────────────────────────────────────────────────────────────

/** Pakistani numbers normalised to 92XXXXXXXXXX (0300…, +92 300…, 300… all match). */
create function private.phone_key(p text) returns text
language sql immutable set search_path = '' as $$
  select case
    when d ~ '^0[0-9]{10}$' then '92' || substr(d, 2)
    when d ~ '^0092' then substr(d, 3)
    when d ~ '^3[0-9]{9}$' then '92' || d
    else d
  end
  from (select regexp_replace(coalesce(p, ''), '[^0-9]', '', 'g') as d) x
$$;

-- ── Tables ────────────────────────────────────────────────────────────────

create table public.customers (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  name text not null check (length(name) between 2 and 100),
  phone text not null check (length(phone) between 7 and 20),
  phone_key text not null generated always as (private.phone_key(phone)) stored,
  email text check (length(email) <= 254),
  city text check (length(city) <= 80),
  budget_min_pkr numeric(14, 2) check (budget_min_pkr >= 0),
  budget_max_pkr numeric(14, 2) check (budget_max_pkr >= 0),
  preferences text check (length(preferences) <= 1000),
  source text not null default 'walk_in',
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, id),
  unique (tenant_id, phone_key),
  check (budget_max_pkr is null or budget_min_pkr is null or budget_max_pkr >= budget_min_pkr)
);

create table public.leads (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  customer_id uuid not null,
  vehicle_id uuid,
  source text not null check (source in (
    'website', 'facebook', 'instagram', 'tiktok', 'olx', 'whatsapp', 'phone', 'walk_in'
  )),
  kind text not null default 'buy' check (kind in ('buy', 'sell', 'general')),
  status text not null default 'new' check (status in (
    'new', 'contacted', 'interested', 'negotiation', 'visit_scheduled', 'token_received', 'converted', 'lost'
  )),
  assigned_to uuid references auth.users (id) on delete set null,
  lost_reason text check (length(lost_reason) <= 300),
  inquiry_id uuid unique references public.inquiries (id) on delete set null,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_activity_at timestamptz not null default now(),
  closed_at timestamptz,
  unique (tenant_id, id),
  foreign key (tenant_id, customer_id) references public.customers (tenant_id, id) on delete cascade,
  foreign key (tenant_id, vehicle_id) references public.vehicles (tenant_id, id) on delete set null (vehicle_id),
  check (status <> 'lost' or lost_reason is not null)
);
create index on public.leads (tenant_id, status, last_activity_at desc);
create index on public.leads (tenant_id, assigned_to);
create index on public.leads (customer_id);

-- Communication history: append-only (no update/delete for anyone but the database owner).
create table public.lead_activities (
  id bigint generated always as identity primary key,
  tenant_id uuid not null,
  lead_id uuid not null,
  kind text not null check (kind in (
    'note', 'call', 'whatsapp', 'sms', 'email', 'visit', 'inquiry', 'status_change', 'assignment', 'follow_up'
  )),
  body text check (length(body) <= 4000),
  meta jsonb not null default '{}' check (jsonb_typeof(meta) = 'object'),
  actor_id uuid,
  created_at timestamptz not null default now(),
  foreign key (tenant_id, lead_id) references public.leads (tenant_id, id) on delete cascade
);
create index on public.lead_activities (lead_id, created_at desc);

create table public.follow_ups (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  lead_id uuid not null,
  kind text not null default 'call' check (kind in ('call', 'visit', 'whatsapp', 'other')),
  due_at timestamptz not null,
  note text check (length(note) <= 1000),
  assigned_to uuid references auth.users (id) on delete set null,
  completed_at timestamptz,
  completed_by uuid,
  outcome text check (length(outcome) <= 1000),
  created_by uuid,
  created_at timestamptz not null default now(),
  foreign key (tenant_id, lead_id) references public.leads (tenant_id, id) on delete cascade
);
create index on public.follow_ups (tenant_id, assigned_to, due_at) where completed_at is null;
create index on public.follow_ups (lead_id);

-- ── Triggers ──────────────────────────────────────────────────────────────

-- Assignee must be a CRM member (owner, manager, sales rep) of the same showroom.
create function private.check_crm_assignee() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.assigned_to is not null and not exists (
    select 1 from public.memberships
     where tenant_id = new.tenant_id and user_id = new.assigned_to
       and role in ('showroom_owner', 'manager', 'sales_rep')
  ) then
    raise exception 'assignee is not a sales member of this showroom' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger leads_assignee before insert or update of assigned_to on public.leads
  for each row execute function private.check_crm_assignee();
create trigger follow_ups_assignee before insert or update of assigned_to on public.follow_ups
  for each row execute function private.check_crm_assignee();

-- Status/assignment changes keep closed_at right and are written to the history.
create function private.lead_changes() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.status is distinct from old.status then
    new.closed_at := case when new.status in ('converted', 'lost') then now() end;
    if new.status <> 'lost' then new.lost_reason := null; end if;
    insert into public.lead_activities (tenant_id, lead_id, kind, body, meta, actor_id)
    values (new.tenant_id, new.id, 'status_change', new.lost_reason,
            jsonb_build_object('from', old.status, 'to', new.status), auth.uid());
  end if;
  if tg_op = 'UPDATE' and new.assigned_to is distinct from old.assigned_to then
    insert into public.lead_activities (tenant_id, lead_id, kind, meta, actor_id)
    values (new.tenant_id, new.id, 'assignment',
            jsonb_build_object('from', old.assigned_to, 'to', new.assigned_to), auth.uid());
  end if;
  if tg_op = 'UPDATE' then new.updated_at := now(); new.last_activity_at := now(); end if;
  return new;
end $$;
create trigger leads_changes before update on public.leads
  for each row execute function private.lead_changes();

create function private.touch_lead() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.leads set last_activity_at = now() where id = new.lead_id;
  return new;
end $$;
create trigger lead_activities_touch after insert on public.lead_activities
  for each row when (new.kind not in ('status_change', 'assignment', 'inquiry'))
  execute function private.touch_lead();

-- Website inquiry → customer (matched by phone) + website lead + first history entry.
create function private.lead_for_inquiry(inquiry uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  q public.inquiries;
  cust uuid;
  lead uuid;
begin
  select * into q from public.inquiries where id = inquiry;
  if not found or exists (select 1 from public.leads where inquiry_id = inquiry) then return; end if;

  insert into public.customers (tenant_id, name, phone, email, source, created_at)
  values (q.tenant_id, q.name, q.phone, q.email, 'website', q.created_at)
  on conflict (tenant_id, phone_key) do update
    set email = coalesce(public.customers.email, excluded.email), updated_at = now()
  returning id into cust;

  insert into public.leads (tenant_id, customer_id, vehicle_id, source, kind, inquiry_id,
                            created_at, last_activity_at)
  values (q.tenant_id, cust, q.vehicle_id, 'website',
          case q.kind when 'vehicle' then 'buy' when 'sell_your_car' then 'sell' else 'general' end,
          q.id, q.created_at, q.created_at)
  returning id into lead;

  insert into public.lead_activities (tenant_id, lead_id, kind, body, meta, created_at)
  values (q.tenant_id, lead, 'inquiry', q.message,
          jsonb_build_object('inquiryKind', q.kind, 'details', q.details), q.created_at);
end $$;
revoke all on function private.lead_for_inquiry(uuid) from public, authenticated;

create function private.lead_from_inquiry() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.lead_for_inquiry(new.id);
  return new;
end $$;
create trigger inquiries_to_leads after insert on public.inquiries
  for each row execute function private.lead_from_inquiry();


-- ── RLS ───────────────────────────────────────────────────────────────────

/** Sales rep can see this customer through a lead assigned to them or unassigned. */
create function private.rep_sees_customer(t uuid, c uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.has_role(t, array['sales_rep']) and exists (
    select 1 from public.leads l
     where l.tenant_id = t and l.customer_id = c
       and (l.assigned_to = auth.uid() or l.assigned_to is null)
  )
$$;
revoke all on function private.rep_sees_customer(uuid, uuid) from public;
grant execute on function private.rep_sees_customer(uuid, uuid) to authenticated;
grant execute on function private.phone_key(text) to authenticated;

/**
 * Existing customer with this phone in showroom t (for de-duplication when a lead is added).
 * Returns only the id, and only to sales members of t.
 */
create function private.customer_id_by_phone(p_tenant uuid, p_phone text) returns uuid
language sql stable security definer set search_path = '' as $$
  select c.id from public.customers c
   where c.tenant_id = p_tenant and c.phone_key = private.phone_key(p_phone)
     and private.has_role(p_tenant, array['showroom_owner', 'manager', 'sales_rep'])
$$;
revoke all on function private.customer_id_by_phone(uuid, text) from public;
grant execute on function private.customer_id_by_phone(uuid, text) to authenticated;

alter table public.customers enable row level security;
alter table public.leads enable row level security;
alter table public.lead_activities enable row level security;
alter table public.follow_ups enable row level security;

create policy customers_select on public.customers for select to authenticated
  using (private.has_role(tenant_id, array['showroom_owner', 'manager'])
         or private.rep_sees_customer(tenant_id, id));
create policy customers_insert on public.customers for insert to authenticated
  with check (private.has_role(tenant_id, array['showroom_owner', 'manager', 'sales_rep']));
create policy customers_update on public.customers for update to authenticated
  using (private.has_role(tenant_id, array['showroom_owner', 'manager'])
         or private.rep_sees_customer(tenant_id, id))
  with check (private.has_role(tenant_id, array['showroom_owner', 'manager', 'sales_rep']));
create policy customers_delete on public.customers for delete to authenticated
  using (private.has_role(tenant_id, array['showroom_owner']));

create policy leads_select on public.leads for select to authenticated
  using (private.has_role(tenant_id, array['showroom_owner', 'manager'])
         or (private.has_role(tenant_id, array['sales_rep'])
             and (assigned_to = auth.uid() or assigned_to is null)));
create policy leads_insert on public.leads for insert to authenticated
  with check (private.has_role(tenant_id, array['showroom_owner', 'manager'])
              or (private.has_role(tenant_id, array['sales_rep'])
                  and (assigned_to = auth.uid() or assigned_to is null)));
create policy leads_update on public.leads for update to authenticated
  using (private.has_role(tenant_id, array['showroom_owner', 'manager'])
         or (private.has_role(tenant_id, array['sales_rep'])
             and (assigned_to = auth.uid() or assigned_to is null)))
  with check (private.has_role(tenant_id, array['showroom_owner', 'manager'])
              or (private.has_role(tenant_id, array['sales_rep']) and assigned_to = auth.uid()));
create policy leads_delete on public.leads for delete to authenticated
  using (private.has_role(tenant_id, array['showroom_owner']));

-- History and follow-ups follow the visibility of their lead (leads RLS applies in the subquery).
create policy activities_select on public.lead_activities for select to authenticated
  using (exists (select 1 from public.leads l where l.id = lead_id and l.tenant_id = lead_activities.tenant_id));
create policy activities_insert on public.lead_activities for insert to authenticated
  with check (
    actor_id = auth.uid()
    and kind in ('note', 'call', 'whatsapp', 'sms', 'email', 'visit', 'follow_up')
    and exists (select 1 from public.leads l where l.id = lead_id and l.tenant_id = lead_activities.tenant_id)
  );

create policy follow_ups_select on public.follow_ups for select to authenticated
  using (exists (select 1 from public.leads l where l.id = lead_id and l.tenant_id = follow_ups.tenant_id));
create policy follow_ups_insert on public.follow_ups for insert to authenticated
  with check (
    created_by = auth.uid()
    and exists (select 1 from public.leads l where l.id = lead_id and l.tenant_id = follow_ups.tenant_id)
  );
create policy follow_ups_update on public.follow_ups for update to authenticated
  using (exists (select 1 from public.leads l where l.id = lead_id and l.tenant_id = follow_ups.tenant_id))
  with check (exists (select 1 from public.leads l where l.id = lead_id and l.tenant_id = follow_ups.tenant_id));
create policy follow_ups_delete on public.follow_ups for delete to authenticated
  using (private.has_role(tenant_id, array['showroom_owner', 'manager']));

grant select, insert, update, delete on public.customers, public.leads, public.follow_ups to authenticated;
grant select, insert on public.lead_activities to authenticated;
