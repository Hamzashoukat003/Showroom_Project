-- Phase 7: social publishing — accounts, posts, persisted publishing jobs and logs.
--

create table public.social_accounts (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  provider text not null check (provider in ('facebook', 'instagram', 'tiktok', 'x', 'olx', 'sandbox')),
  external_account_id text not null check (length(external_account_id) <= 200),
  display_name text not null check (length(display_name) <= 200),
  status text not null default 'connected' check (status in ('connected', 'expired', 'revoked', 'error')),
  scopes text[] not null default '{}',
  -- AES-256-GCM ciphertext produced by the API; never granted to user roles.
  access_token_enc text,
  refresh_token_enc text,
  token_expires_at timestamptz,
  last_error text check (length(last_error) <= 500),
  connected_by uuid,
  connected_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, provider, external_account_id),
  unique (tenant_id, id)
);

create table public.social_posts (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  vehicle_id uuid not null,
  image_ids uuid[] not null default '{}' check (cardinality(image_ids) <= 10),
  created_by uuid not null,
  created_at timestamptz not null default now(),
  unique (tenant_id, id),
  foreign key (tenant_id, vehicle_id) references public.vehicles (tenant_id, id) on delete cascade
);
create index on public.social_posts (tenant_id, created_at desc);

create table public.publishing_jobs (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  post_id uuid not null,
  provider text not null check (provider in ('facebook', 'instagram', 'tiktok', 'x', 'olx', 'sandbox')),
  account_id uuid,
  caption text not null check (length(caption) between 1 and 5000),
  status text not null default 'pending' check (status in
    ('draft', 'pending', 'processing', 'published', 'failed', 'manual_action_required', 'cancelled')),
  scheduled_at timestamptz not null default now(),
  attempts int not null default 0 check (attempts between 0 and 10),
  max_attempts int not null default 3 check (max_attempts between 1 and 10),
  next_attempt_at timestamptz not null default now(),
  locked_at timestamptz,
  external_id text check (length(external_id) <= 300),
  external_url text check (length(external_url) <= 1000),
  published_manually boolean not null default false,
  last_error text check (length(last_error) <= 1000),
  published_at timestamptz,
  created_by uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (post_id, provider),
  foreign key (tenant_id, post_id) references public.social_posts (tenant_id, id) on delete cascade,
  foreign key (tenant_id, account_id) references public.social_accounts (tenant_id, id) on delete set null (account_id)
);
create index publishing_jobs_due on public.publishing_jobs (next_attempt_at) where status = 'pending';
create index on public.publishing_jobs (tenant_id, created_at desc);

create table public.publishing_logs (
  id bigint generated always as identity primary key,
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  job_id uuid not null references public.publishing_jobs (id) on delete cascade,
  event text not null check (length(event) <= 60),
  detail jsonb not null default '{}',
  actor_id uuid,
  created_at timestamptz not null default now()
);
create index on public.publishing_logs (job_id, id);

-- Published jobs keep their proof: id/url cannot be changed afterwards.
create function private.publishing_job_rules() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.status = 'published' and (
       new.status <> 'published' or new.external_id is distinct from old.external_id
       or new.external_url is distinct from old.external_url) then
    raise exception 'A published job cannot be changed' using errcode = 'P0001', hint = 'frozen';
  end if;
  if new.status = 'published' and old.status <> 'published' then
    if new.external_id is null and new.external_url is null then
      raise exception 'Published needs the platform''s post id or URL' using errcode = 'P0001', hint = 'rule';
    end if;
    new.published_at := now();
  end if;
  new.updated_at := now();
  return new;
end $$;
create trigger publishing_jobs_rules before update on public.publishing_jobs
  for each row execute function private.publishing_job_rules();

-- ── RLS: owner and manager only ──────────────────────────────────────────

alter table public.social_accounts enable row level security;
alter table public.social_posts enable row level security;
alter table public.publishing_jobs enable row level security;
alter table public.publishing_logs enable row level security;

create policy social_accounts_all on public.social_accounts for all to authenticated
  using (private.has_role(tenant_id, array['showroom_owner', 'manager']))
  with check (private.has_role(tenant_id, array['showroom_owner', 'manager']));
create policy social_posts_all on public.social_posts for all to authenticated
  using (private.has_role(tenant_id, array['showroom_owner', 'manager']))
  with check (private.has_role(tenant_id, array['showroom_owner', 'manager']));
create policy publishing_jobs_all on public.publishing_jobs for all to authenticated
  using (private.has_role(tenant_id, array['showroom_owner', 'manager']))
  with check (private.has_role(tenant_id, array['showroom_owner', 'manager']));
create policy publishing_logs_select on public.publishing_logs for select to authenticated
  using (private.has_role(tenant_id, array['showroom_owner', 'manager']));
create policy publishing_logs_insert on public.publishing_logs for insert to authenticated
  with check (actor_id = auth.uid() and private.has_role(tenant_id, array['showroom_owner', 'manager']));

-- Token columns are deliberately left out: only the API's system connection reads them.
grant select (id, tenant_id, provider, external_account_id, display_name, status, scopes,
              token_expires_at, last_error, connected_by, connected_at, updated_at)
  on public.social_accounts to authenticated;
grant update (status, last_error, updated_at) on public.social_accounts to authenticated;
grant delete on public.social_accounts to authenticated;
grant select, insert, delete on public.social_posts to authenticated;
grant select, insert, update on public.publishing_jobs to authenticated;
grant select, insert on public.publishing_logs to authenticated;
