-- Phase 6: sales and finance — expenses, sales, payments, invoices.
-- Money is numeric(14,2) throughout; totals and profit are computed in SQL.
-- Errors raised with hint 'rule' surface as 400, hint 'frozen' as 409.

-- ── Tables ────────────────────────────────────────────────────────────────

create table public.document_counters (
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  kind text not null check (kind in ('invoice', 'receipt')),
  year int not null,
  next_value int not null default 1,
  primary key (tenant_id, kind, year)
);

create table public.vehicle_expenses (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  vehicle_id uuid not null,
  category text not null check (category in
    ('repair', 'maintenance', 'detailing', 'transport', 'registration', 'commission', 'other')),
  amount_pkr numeric(14, 2) not null check (amount_pkr > 0),
  incurred_on date not null default current_date,
  vendor text check (length(vendor) <= 120),
  note text check (length(note) <= 500),
  created_by uuid not null,
  created_at timestamptz not null default now(),
  voided_at timestamptz,
  voided_by uuid,
  void_reason text check (length(void_reason) between 3 and 300),
  check ((voided_at is null) = (void_reason is null)),
  foreign key (tenant_id, vehicle_id) references public.vehicles (tenant_id, id) on delete restrict
);
create index on public.vehicle_expenses (tenant_id, vehicle_id);
create index on public.vehicle_expenses (tenant_id, incurred_on);

create table public.sales (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  vehicle_id uuid not null,
  customer_id uuid not null,
  lead_id uuid,
  salesperson_id uuid not null,
  status text not null default 'draft' check (status in ('draft', 'finalized', 'cancelled')),
  sale_price_pkr numeric(14, 2) not null check (sale_price_pkr > 0),
  sale_date date not null default current_date,
  notes text check (length(notes) <= 1000),
  created_by uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  finalized_at timestamptz,
  finalized_by uuid,
  cancelled_at timestamptz,
  cancelled_by uuid,
  cancel_reason text check (length(cancel_reason) between 3 and 300),
  check ((status = 'cancelled') = (cancelled_at is not null)),
  check (status <> 'cancelled' or cancel_reason is not null),
  check ((finalized_at is null) = (finalized_by is null)),
  unique (tenant_id, id),
  foreign key (tenant_id, vehicle_id) references public.vehicles (tenant_id, id) on delete restrict,
  foreign key (tenant_id, customer_id) references public.customers (tenant_id, id) on delete restrict,
  foreign key (tenant_id, lead_id) references public.leads (tenant_id, id) on delete set null (lead_id)
);
-- One live deal per car.
create unique index sales_one_active_per_vehicle on public.sales (vehicle_id) where status <> 'cancelled';
create index on public.sales (tenant_id, status, sale_date desc);
create index on public.sales (tenant_id, salesperson_id);
create index on public.sales (customer_id);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  sale_id uuid not null,
  kind text not null check (kind in ('token', 'advance', 'instalment', 'final', 'refund')),
  method text not null check (method in ('cash', 'bank_transfer', 'cheque', 'card', 'other')),
  amount_pkr numeric(14, 2) not null check (amount_pkr > 0),
  received_on date not null default current_date,
  reference text check (length(reference) <= 120),
  note text check (length(note) <= 500),
  receipt_number text not null,
  received_by uuid not null,
  created_at timestamptz not null default now(),
  voided_at timestamptz,
  voided_by uuid,
  void_reason text check (length(void_reason) between 3 and 300),
  check ((voided_at is null) = (void_reason is null)),
  unique (tenant_id, receipt_number),
  foreign key (tenant_id, sale_id) references public.sales (tenant_id, id) on delete restrict
);
create index on public.payments (tenant_id, sale_id);
create index on public.payments (tenant_id, received_on);

create table public.invoices (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  sale_id uuid not null unique,
  number text not null,
  issued_at timestamptz not null default now(),
  issued_by uuid,
  total_pkr numeric(14, 2) not null,
  snapshot jsonb not null,
  unique (tenant_id, number),
  foreign key (tenant_id, sale_id) references public.sales (tenant_id, id) on delete restrict
);

-- ── Helpers ───────────────────────────────────────────────────────────────

/** Next gap-free document number; the counter row stays locked until the transaction ends. */
create function private.next_document_number(p_tenant uuid, p_kind text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  y int := extract(year from (now() at time zone 'Asia/Karachi'))::int;
  n int;
begin
  -- Receipts run continuously; invoices restart each year.
  if p_kind = 'receipt' then y := 0; end if;
  insert into public.document_counters as dc (tenant_id, kind, year, next_value)
       values (p_tenant, p_kind, y, 2)
  on conflict (tenant_id, kind, year) do update set next_value = dc.next_value + 1
  returning next_value - 1 into n;
  return case p_kind
    when 'invoice' then 'INV-' || y || '-' || lpad(n::text, 4, '0')
    else 'RCT-' || lpad(n::text, 6, '0')
  end;
end $$;
revoke all on function private.next_document_number(uuid, text) from public;

/** Amount received on a sale so far (payments minus refunds, voids excluded). */
create function private.sale_received(p_sale uuid) returns numeric
language sql stable security definer set search_path = '' as $$
  select coalesce(sum(case when kind = 'refund' then -amount_pkr else amount_pkr end), 0)
    from public.payments where sale_id = p_sale and voided_at is null
$$;
revoke all on function private.sale_received(uuid) from public;
grant execute on function private.sale_received(uuid) to authenticated;

/** Finds the showroom's customer with this phone, or creates one. For finance and sales roles only. */
create function private.customer_for_sale(p_tenant uuid, p_name text, p_phone text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare cid uuid;
begin
  if not private.has_role(p_tenant, array['showroom_owner', 'manager', 'accountant', 'sales_rep']) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  select id into cid from public.customers
   where tenant_id = p_tenant and phone_key = private.phone_key(p_phone);
  if cid is null then
    insert into public.customers (tenant_id, name, phone, source)
         values (p_tenant, p_name, p_phone, 'walk_in') returning id into cid;
  end if;
  return cid;
end $$;
revoke all on function private.customer_for_sale(uuid, text, text) from public;
grant execute on function private.customer_for_sale(uuid, text, text) to authenticated;

/** The car's sale is finalized: its costs are closed. */
create function private.vehicle_closed(p_vehicle uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.sales where vehicle_id = p_vehicle and status = 'finalized')
$$;
revoke all on function private.vehicle_closed(uuid) from public;
grant execute on function private.vehicle_closed(uuid) to authenticated;

-- ── Audit (inside the database so no code path can skip it) ──────────────

create function private.audit_finance() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.audit_logs (tenant_id, actor_id, action, entity, entity_id, before, after)
  values (new.tenant_id, auth.uid(),
          tg_table_name || '.' || case
            when tg_op = 'INSERT' then 'create'
            when tg_table_name = 'sales' and (to_jsonb(old) ->> 'status') is distinct from (to_jsonb(new) ->> 'status')
              then to_jsonb(new) ->> 'status'
            when to_jsonb(new) ? 'voided_at' and (to_jsonb(old) ->> 'voided_at') is null
                 and (to_jsonb(new) ->> 'voided_at') is not null then 'void'
            else 'update' end,
          tg_table_name, new.id::text,
          case when tg_op = 'UPDATE' then to_jsonb(old) end, to_jsonb(new));
  return null;
end $$;

create trigger sales_audit after insert or update on public.sales
  for each row execute function private.audit_finance();
create trigger payments_audit after insert or update on public.payments
  for each row execute function private.audit_finance();
create trigger expenses_audit after insert or update on public.vehicle_expenses
  for each row execute function private.audit_finance();
create trigger invoices_audit after insert on public.invoices
  for each row execute function private.audit_finance();

/** Invoices and the counter are never edited or deleted by users. */
create function private.no_finance_delete() returns trigger
language plpgsql set search_path = '' as $$
begin
  -- Cascades from deleting a whole showroom are allowed.
  if pg_trigger_depth() > 1 then return old; end if;
  raise exception '% cannot be deleted', tg_table_name using errcode = 'P0001', hint = 'frozen';
end $$;

-- ── Rules ─────────────────────────────────────────────────────────────────

/** Sales: checks on creation, draft-only edits, who may finalize/cancel, timestamps. */
create function private.sale_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v record;
begin
  if tg_op = 'INSERT' then
    if new.status <> 'draft' then
      raise exception 'A sale starts as a draft' using errcode = 'P0001', hint = 'rule';
    end if;
    select status into v from public.vehicles where id = new.vehicle_id and tenant_id = new.tenant_id;
    if v.status not in ('draft', 'available', 'reserved') then
      raise exception 'This car is % and cannot be sold', v.status using errcode = 'P0001', hint = 'rule';
    end if;
    if not exists (select 1 from public.memberships where tenant_id = new.tenant_id
                     and user_id = new.salesperson_id
                     and role in ('showroom_owner', 'manager', 'sales_rep')) then
      raise exception 'Salesperson is not a sales member of this showroom' using errcode = 'P0001', hint = 'rule';
    end if;
    if new.lead_id is not null and not exists (
      select 1 from public.leads where id = new.lead_id and customer_id = new.customer_id) then
      raise exception 'The lead belongs to a different customer' using errcode = 'P0001', hint = 'rule';
    end if;
    return new;
  end if;

  -- UPDATE
  if old.status = 'cancelled' then
    raise exception 'A cancelled sale cannot be changed' using errcode = 'P0001', hint = 'frozen';
  end if;
  if old.status = 'finalized' then
    if new.status <> 'cancelled'
       or (to_jsonb(new) - array['status', 'cancelled_at', 'cancelled_by', 'cancel_reason', 'updated_at'])
          is distinct from (to_jsonb(old) - array['status', 'cancelled_at', 'cancelled_by', 'cancel_reason', 'updated_at']) then
      raise exception 'A finalized sale is locked; only the owner can cancel it'
        using errcode = 'P0001', hint = 'frozen';
    end if;
    if auth.uid() is not null and not private.has_role(new.tenant_id, array['showroom_owner']) then
      raise exception 'Only the owner can cancel a finalized sale' using errcode = '42501';
    end if;
  end if;
  if old.status = 'draft' then
    if new.vehicle_id <> old.vehicle_id then
      raise exception 'Cancel this draft and start a new one to change the car' using errcode = 'P0001', hint = 'rule';
    end if;
    if new.status = 'finalized' and auth.uid() is not null
       and not private.has_role(new.tenant_id, array['showroom_owner', 'manager', 'accountant']) then
      raise exception 'Only the owner, a manager or the accountant can finalize a sale' using errcode = '42501';
    end if;
  end if;
  if new.status = 'finalized' and old.status = 'draft' then
    new.finalized_at := now();
    new.finalized_by := auth.uid();
  end if;
  if new.status = 'cancelled' then
    new.cancelled_at := now();
    new.cancelled_by := auth.uid();
  end if;
  new.updated_at := now();
  return new;
end $$;

create trigger sales_rules before insert or update on public.sales
  for each row execute function private.sale_rules();

/** Car, lead and invoice follow the sale. */
create function private.sale_effects() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  back text;
begin
  if tg_op = 'INSERT' then
    update public.vehicles set status = 'reserved', updated_at = now()
     where id = new.vehicle_id and status in ('draft', 'available');
    return null;
  end if;
  if new.status = old.status then return null; end if;

  if new.status = 'finalized' then
    update public.vehicles set status = 'sold', updated_at = now() where id = new.vehicle_id;
    if new.lead_id is not null then
      update public.leads set status = 'converted' where id = new.lead_id and status <> 'converted';
    end if;
    insert into public.invoices (tenant_id, sale_id, number, issued_by, total_pkr, snapshot)
    select new.tenant_id, new.id, private.next_document_number(new.tenant_id, 'invoice'), auth.uid(),
           new.sale_price_pkr,
           jsonb_build_object(
             'showroom', jsonb_build_object('name', t.name, 'phone', b.phone,
               'email', b.email, 'address', b.address, 'city', b.city),
             'customer', jsonb_build_object('name', c.name, 'phone', c.phone, 'email', c.email, 'city', c.city),
             'vehicle', jsonb_build_object('year', v.model_year, 'make', v.make, 'model', v.model,
               'variant', v.variant, 'colour', v.exterior_color, 'mileageKm', v.mileage_km,
               'registrationNumber', v.registration_number, 'chassisNumber', v.chassis_number,
               'engineNumber', v.engine_number),
             'salePricePkr', new.sale_price_pkr::text,
             'saleDate', new.sale_date,
             'notes', new.notes)
      from public.tenants t
      left join public.tenant_branding b on b.tenant_id = t.id,
           public.customers c, public.vehicles v
     where t.id = new.tenant_id and c.id = new.customer_id and v.id = new.vehicle_id;
  elsif new.status = 'cancelled' then
    select case when asking_price_pkr is null then 'draft' else 'available' end into back
      from public.vehicles where id = new.vehicle_id;
    update public.vehicles set status = back, updated_at = now()
     where id = new.vehicle_id and status in ('reserved', 'sold');
    if new.lead_id is not null then
      insert into public.lead_activities (tenant_id, lead_id, kind, body, actor_id)
      values (new.tenant_id, new.lead_id, 'note',
              'Sale cancelled: ' || new.cancel_reason, auth.uid());
    end if;
  end if;
  return null;
end $$;

create trigger sales_effects after insert or update of status on public.sales
  for each row execute function private.sale_effects();

/** Payments: only void fields may change; amounts within balance; numbering. */
create function private.payment_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  s record;
  received numeric;
begin
  if tg_op = 'UPDATE' then
    if old.voided_at is not null
       or (to_jsonb(new) - array['voided_at', 'voided_by', 'void_reason'])
          is distinct from (to_jsonb(old) - array['voided_at', 'voided_by', 'void_reason']) then
      raise exception 'Payments cannot be edited; void it and record it again'
        using errcode = 'P0001', hint = 'frozen';
    end if;
    new.voided_at := now();
    new.voided_by := auth.uid();
    if new.kind <> 'refund' and private.sale_received(new.sale_id) - new.amount_pkr < 0 then
      raise exception 'Void the refund first: it would leave more refunded than received'
        using errcode = 'P0001', hint = 'rule';
    end if;
    return new;
  end if;

  -- INSERT: lock the sale so concurrent payments see each other.
  select status, sale_price_pkr into s from public.sales where id = new.sale_id for update;
  received := private.sale_received(new.sale_id);
  if new.kind = 'refund' then
    if new.amount_pkr > received then
      raise exception 'Refund is more than the % PKR received', received using errcode = 'P0001', hint = 'rule';
    end if;
  else
    if s.status = 'cancelled' then
      raise exception 'This sale is cancelled; only refunds can be recorded' using errcode = 'P0001', hint = 'rule';
    end if;
    if received + new.amount_pkr > s.sale_price_pkr then
      raise exception 'This is more than the balance of % PKR', s.sale_price_pkr - received
        using errcode = 'P0001', hint = 'rule';
    end if;
  end if;
  new.voided_at := null;
  new.voided_by := null;
  new.void_reason := null;
  new.receipt_number := private.next_document_number(new.tenant_id, 'receipt');
  return new;
end $$;

create trigger payments_rules before insert or update on public.payments
  for each row execute function private.payment_rules();
create trigger payments_no_delete before delete on public.payments
  for each row execute function private.no_finance_delete();

/** A token moves an open CRM lead forward to "Token received". */
create function private.payment_effects() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.kind in ('token', 'advance') then
    update public.leads l set status = 'token_received'
      from public.sales s
     where s.id = new.sale_id and l.id = s.lead_id
       and l.status in ('new', 'contacted', 'interested', 'negotiation', 'visit_scheduled');
  end if;
  return null;
end $$;
create trigger payments_effects after insert on public.payments
  for each row execute function private.payment_effects();

/** Expenses: void only; closed once the car's sale is finalized. */
create function private.expense_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if private.vehicle_closed(new.vehicle_id) then
    raise exception 'This car''s sale is finalized; its costs are closed' using errcode = 'P0001', hint = 'frozen';
  end if;
  if tg_op = 'UPDATE' then
    if old.voided_at is not null
       or (to_jsonb(new) - array['voided_at', 'voided_by', 'void_reason'])
          is distinct from (to_jsonb(old) - array['voided_at', 'voided_by', 'void_reason']) then
      raise exception 'Expenses cannot be edited; void it and record it again'
        using errcode = 'P0001', hint = 'frozen';
    end if;
    new.voided_at := now();
    new.voided_by := auth.uid();
  else
    new.voided_at := null;
    new.voided_by := null;
    new.void_reason := null;
  end if;
  return new;
end $$;

create trigger expenses_rules before insert or update on public.vehicle_expenses
  for each row execute function private.expense_rules();

create trigger invoices_frozen before update or delete on public.invoices
  for each row execute function private.no_finance_delete();
create trigger expenses_no_delete before delete on public.vehicle_expenses
  for each row execute function private.no_finance_delete();
create trigger sales_no_delete before delete on public.sales
  for each row execute function private.no_finance_delete();

/** Purchase price is fixed once the car's sale is finalized; a car in a deal keeps its deal status. */
create function private.vehicle_finance_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
declare active text;
begin
  if new.purchase_price_pkr is distinct from old.purchase_price_pkr and private.vehicle_closed(new.id) then
    raise exception 'This car''s sale is finalized; its purchase price is locked'
      using errcode = 'P0001', hint = 'frozen';
  end if;
  if new.status is distinct from old.status then
    select status into active from public.sales where vehicle_id = new.id and status <> 'cancelled';
    if active = 'draft' and new.status not in ('reserved', 'sold') then
      raise exception 'This car has a sale in progress; cancel the sale first' using errcode = 'P0001', hint = 'rule';
    end if;
    if active = 'finalized' and new.status not in ('sold', 'archived') then
      raise exception 'This car is sold; cancel the sale first' using errcode = 'P0001', hint = 'rule';
    end if;
  end if;
  return new;
end $$;

create trigger vehicles_finance_rules before update on public.vehicles
  for each row execute function private.vehicle_finance_rules();

-- ── RLS ───────────────────────────────────────────────────────────────────

alter table public.document_counters enable row level security; -- no policies: definer functions only
alter table public.vehicle_expenses enable row level security;
alter table public.sales enable row level security;
alter table public.payments enable row level security;
alter table public.invoices enable row level security;

create policy expenses_select on public.vehicle_expenses for select to authenticated
  using (private.has_role(tenant_id, array['showroom_owner', 'manager', 'inventory_manager', 'accountant']));
create policy expenses_insert on public.vehicle_expenses for insert to authenticated
  with check (created_by = auth.uid()
              and private.has_role(tenant_id, array['showroom_owner', 'manager', 'inventory_manager', 'accountant']));
create policy expenses_update on public.vehicle_expenses for update to authenticated
  using (private.has_role(tenant_id, array['showroom_owner', 'manager', 'accountant']))
  with check (private.has_role(tenant_id, array['showroom_owner', 'manager', 'accountant']));

create policy sales_select on public.sales for select to authenticated
  using (private.has_role(tenant_id, array['showroom_owner', 'manager', 'accountant'])
         or (salesperson_id = auth.uid() and private.has_role(tenant_id, array['sales_rep'])));
create policy sales_insert on public.sales for insert to authenticated
  with check (created_by = auth.uid() and (
    private.has_role(tenant_id, array['showroom_owner', 'manager', 'accountant'])
    or (salesperson_id = auth.uid() and private.has_role(tenant_id, array['sales_rep']))));
create policy sales_update on public.sales for update to authenticated
  using (private.has_role(tenant_id, array['showroom_owner', 'manager', 'accountant'])
         or (salesperson_id = auth.uid() and status = 'draft' and private.has_role(tenant_id, array['sales_rep'])))
  with check (private.has_role(tenant_id, array['showroom_owner', 'manager', 'accountant'])
              or (salesperson_id = auth.uid() and private.has_role(tenant_id, array['sales_rep'])));

-- Payments and invoices follow the visibility of their sale (sales RLS applies in the subquery).
create policy payments_select on public.payments for select to authenticated
  using (exists (select 1 from public.sales s where s.id = sale_id and s.tenant_id = payments.tenant_id));
create policy payments_insert on public.payments for insert to authenticated
  with check (received_by = auth.uid()
              and private.has_role(tenant_id, array['showroom_owner', 'manager', 'accountant']));
create policy payments_update on public.payments for update to authenticated
  using (private.has_role(tenant_id, array['showroom_owner', 'manager', 'accountant']))
  with check (private.has_role(tenant_id, array['showroom_owner', 'manager', 'accountant']));

create policy invoices_select on public.invoices for select to authenticated
  using (exists (select 1 from public.sales s where s.id = sale_id and s.tenant_id = invoices.tenant_id));

-- Buyers on a visible sale are visible (the accountant has no other customer access).
create policy customers_select_via_sale on public.customers for select to authenticated
  using (exists (select 1 from public.sales s where s.customer_id = customers.id and s.tenant_id = customers.tenant_id));

grant select, insert, update on public.vehicle_expenses, public.sales, public.payments to authenticated;
grant select on public.invoices to authenticated;
