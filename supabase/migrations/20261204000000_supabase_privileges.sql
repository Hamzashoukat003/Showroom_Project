-- Real Supabase grants anon and authenticated ALL on every new table, sequence and function
-- in schema public (default privileges of the role that runs migrations). These migrations grant
-- exactly what each table needs in the migrations that follow, and RLS limits the rows.
-- Remove those automatic grants first so the hosted project gets the same privileges the
-- test suites verify. On local Postgres there are no such defaults, so this changes nothing.
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon')
     and exists (select 1 from pg_roles where rolname = 'authenticated') then
    alter default privileges in schema public revoke all on tables from anon, authenticated;
    alter default privileges in schema public revoke all on sequences from anon, authenticated;
    alter default privileges in schema public revoke all on functions from anon, authenticated;
  end if;
end $$;
