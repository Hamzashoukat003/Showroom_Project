# Launch checklist

For whoever puts GULF MOTORS live. Do the steps in order; each says where it is done.

## How the pieces fit

```
Visitors and staff ──► GULF MOTORS website (this project, Vercel project "gulf-motors")
                              │  server code in src/server, with the signed-in person's identity
                              ▼
                        Supabase project "gulf-motors": database, sign-in, photo and document storage
```

- GULF MOTORS stands on its own. It has its own Vercel project and its own Supabase project; it does not
  use the AUTONEX app or its database.
- The website and the staff area (`/staff`) are one Vercel project. Every staff read and change runs in this
  project's server code: it checks the person's sign-in and role, then runs the query as that person so the
  database's row-level rules apply too. The browser never talks to the database.
- The secret (service role) key is used only on the server, for storage and staff invites.

## 1. Supabase (dashboard of the "gulf-motors" project)

Done on 2026-12-16:

- [x] Project created in Mumbai (ap-south-1).
- [x] Every file in `supabase/migrations` applied in order. Row-level security is on for every table.
- [x] Storage: `vehicle-media` public (car photos), `vehicle-documents` private (opened through 5-minute links).
- [x] `supabase/setup-showroom.sql` run: the GULF MOTORS showroom, a no-limits plan, phone and WhatsApp.

Still to do:

- [ ] Authentication, Users: **Add user** for the owner (tick "Auto Confirm User"), then run the last part of
      `supabase/setup-showroom.sql` with their email to make them the owner.
- [ ] Authentication, URL Configuration: Site URL `https://<website>`, and add `https://<website>/auth/confirm`
      to the redirect URLs.
- [ ] Authentication, Settings: turn on **leaked password protection**.
- [ ] Database, Backups: confirm daily backups are on. For a business with money records, add
      **point-in-time recovery** (paid add-on) so any minute of the last days can be restored.

## 2. This website (Vercel project "gulf-motors")

Settings (Project Settings, Environment Variables); the names are explained in `.env.example`:

- [x] `NEXT_PUBLIC_SITE_URL`, `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SHOWROOM_MEDIA_URL`, `SHOWROOM_SLUG`.
- [x] `TOKEN_ENCRYPTION_KEY`, `CRON_SECRET`, `IP_HASH_SALT`: random values, already set.
- [ ] `DATABASE_URL`: Supabase, **Connect**, Transaction pooler, with the database password. Mark it Sensitive.
- [x] `SUPABASE_SERVICE_ROLE_KEY`: the Supabase secret key (sb_secret_...), set as Sensitive on 2026-12-17.
- [ ] Do **not** set `STAFF_LOCAL_LOGIN`, `SUPABASE_JWT_SECRET`, `STORAGE_DRIVER`, `SOCIAL_SANDBOX` or
      `ENABLE_ADMIN_PREVIEW`.
- [ ] Redeploy after changing settings.
- [ ] `vercel.json` runs the publishing job (scheduled posts and retries) once a day at 09:00 Pakistan time,
      the most the free Vercel plan allows. On a paid plan change the schedule to every 5 minutes.
- [ ] Point the domain at Vercel, then change `NEXT_PUBLIC_SITE_URL` and the Supabase URLs above to it.
      With an `https://` site address the site sends HSTS and upgrades any plain-http request.

## 3. First day

- [ ] Owner signs in at `https://<website>/staff` (or **Staff login** at the bottom of any page), adds the
      staff under **Staff and roles**, and hands out `docs/STAFF-GUIDE.md`.
- [ ] Add one real car, publish it, open it on the website from a phone, send a test inquiry and a WhatsApp
      message, and check the lead appears.
- [ ] Review the privacy policy, terms, questions and services pages (drafts until the owner approves them).

## Still waiting on outside parties

- Instagram and Facebook Page posting: a Meta developer app approved for Page and Instagram publishing,
  and a Meta sign-in step to connect the accounts. Until then the share pop-up opens each platform for the
  staff member to post themselves.
- OLX and Facebook Marketplace stay assisted: neither lets a showroom post automatically.
