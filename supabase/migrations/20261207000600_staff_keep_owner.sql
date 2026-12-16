-- Staff management: a showroom always keeps at least one owner.

create function private.keep_an_owner() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.role = 'showroom_owner'
     and (tg_op = 'DELETE' or new.role <> 'showroom_owner')
     -- the whole showroom is being deleted (cascade): nothing to protect
     and exists (select 1 from public.tenants where id = old.tenant_id)
     and not exists (
       select 1 from public.memberships
        where tenant_id = old.tenant_id and role = 'showroom_owner' and id <> old.id)
  then
    raise exception 'A showroom needs at least one owner. Make someone else an owner first.'
      using errcode = 'P0001', hint = 'rule';
  end if;
  return coalesce(new, old);
end $$;

revoke all on function private.keep_an_owner() from public;

create trigger memberships_keep_owner_upd before update of role on public.memberships
  for each row execute function private.keep_an_owner();
create trigger memberships_keep_owner_del before delete on public.memberships
  for each row execute function private.keep_an_owner();
