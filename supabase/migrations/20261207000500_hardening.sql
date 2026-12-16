-- Phase 8: hardening.
-- When a car is sold or archived, stop promoting it: cancel social jobs that have not been published.

create function private.cancel_social_for_unlisted() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  with cancelled as (
    update public.publishing_jobs j
       set status = 'cancelled', last_error = 'Car is no longer for sale', locked_at = null
      from public.social_posts p
     where p.id = j.post_id
       and p.tenant_id = new.tenant_id
       and p.vehicle_id = new.id
       and j.tenant_id = new.tenant_id
       and j.status in ('draft', 'pending', 'manual_action_required')
    returning j.id, j.tenant_id
  )
  insert into public.publishing_logs (tenant_id, job_id, event, detail, actor_id)
  select tenant_id, id, 'cancelled_sold', jsonb_build_object('status', new.status), auth.uid()
    from cancelled;
  return null;
end $$;

revoke all on function private.cancel_social_for_unlisted() from public;

create trigger vehicles_cancel_social after update of status on public.vehicles
  for each row
  when (new.status in ('sold', 'archived') and old.status is distinct from new.status)
  execute function private.cancel_social_for_unlisted();

-- Foreign keys whose child rows had no index to find them by (found by the Phase 8 audit).
-- Used by the trigger above, by per-car pages, and by cascades when a branch or user is removed.
create index social_posts_vehicle on public.social_posts (vehicle_id);
create index inquiries_vehicle on public.inquiries (vehicle_id) where vehicle_id is not null;
create index leads_vehicle on public.leads (vehicle_id) where vehicle_id is not null;
create index leads_assigned_to on public.leads (assigned_to) where assigned_to is not null;
create index follow_ups_assigned_to on public.follow_ups (assigned_to) where assigned_to is not null;
create index sales_lead on public.sales (lead_id) where lead_id is not null;
create index publishing_jobs_account on public.publishing_jobs (account_id) where account_id is not null;
create index vehicles_branch on public.vehicles (branch_id) where branch_id is not null;
create index memberships_branch on public.memberships (branch_id) where branch_id is not null;
