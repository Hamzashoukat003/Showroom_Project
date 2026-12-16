-- The website's own database login (DATABASE_URL), with only what src/server needs. It is not the
-- all-powerful postgres login. The password is set once by hand, never in a file:
--   alter role gulf_app password '<long random value>';
--
-- What it can do:
-- - become `authenticated` for staff requests, so row-level security applies (db.asUser);
-- - bypass row-level security for public pages and lookups before a person is known (db.system),
--   and for the publishing job;
-- - read staff ids and emails in auth.users. It cannot read passwords or change sign-in data.
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'gulf_app') then
    create role gulf_app login bypassrls;
  end if;
end $$;

-- Inherit `authenticated` for the auth schema: the postgres login cannot grant that schema itself.
-- It adds nothing a signed-in staff member does not already have.
grant authenticated to gulf_app with inherit true;

grant usage on schema public, private, public_site to gulf_app;
grant select, insert, update, delete on all tables in schema public to gulf_app;
grant usage, select on all sequences in schema public to gulf_app;
grant execute on all functions in schema private to gulf_app;
grant select on all tables in schema public_site to gulf_app;

grant select (id, email) on auth.users to gulf_app;

-- Tables, sequences and views added by later migrations.
alter default privileges in schema public grant select, insert, update, delete on tables to gulf_app;
alter default privileges in schema public grant usage, select on sequences to gulf_app;
alter default privileges in schema public_site grant select on tables to gulf_app;
alter default privileges in schema private grant execute on functions to gulf_app;
