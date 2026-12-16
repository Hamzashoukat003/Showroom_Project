# Launch checklist

For whoever puts GULF MOTORS live. Do the steps in order; each says where it is done.

## How the pieces fit

```
Visitors and staff ──► GULF MOTORS website (this project, Vercel)
                              │  server only, with the signed-in person's token
                              ▼
                        AUTONEX API (F:\AutoCar\apps\api, Vercel)
                              │
                              ▼
                        Supabase project "AutoCar": database, sign-in, photo and document storage
```

- The website and the staff area (`/staff`) are **one** Vercel project: this one.
- The AUTONEX API is a **second** Vercel project. The website never talks to the database directly; every
  read and change goes through the API, which checks the person's role, and then through the database's own
  row-level rules. Both projects can live in the same Vercel account.
- Both use the **same** Supabase project. There is no second database.

## 1. Supabase (dashboard of the "AutoCar" project)

- [ ] Authentication, Settings: turn on **leaked password protection** (the security advisor flags it).
- [ ] Authentication, URL Configuration: add `https://<website>/auth/confirm` to the redirect URLs.
- [ ] Authentication, Email Templates: invite and recovery links as described in the README.
- [ ] Database, Backups: confirm daily backups are on. For a business with money records, add
      **point-in-time recovery** (paid add-on) so any minute of the last days can be restored.
- [ ] Storage: `vehicle-media` public (car photos), `vehicle-documents` private. Already so.

Checked on 2026-12-15: row-level security is on for every table, and the documents bucket is private.
The live project has **no showroom registered yet**: no cars, staff or domain.

## 2. AUTONEX API (Vercel project for `apps/api`)

- [ ] Deploy it with its own settings: `DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_JWT_SECRET`,
      `SUPABASE_SERVICE_ROLE_KEY` (only here, never in the website), `TOKEN_ENCRYPTION_KEY` (32 random bytes,
      hex), `CRON_SECRET` (16+ random characters), `ROOT_DOMAIN`, `API_PUBLIC_URL`, `IP_HASH_SALT`,
      `NEXT_PUBLIC_MEDIA_BASE_URL`. Leave `LOCAL_AUTH`, `SOCIAL_SANDBOX` and `PUBLISHING_LOCAL_RUNNER` unset.
- [ ] Its `vercel.json` already runs the publishing job every 5 minutes (scheduled posts and retries).
- [ ] Register the GULF MOTORS showroom in AUTONEX, set its name to **GULF MOTORS**, and verify the website's
      domain. Invoices, receipts and suggested post text use the name stored there.

## 3. This website (Vercel project for `F:\Showroom_Project`)

- [ ] Settings from `.env.example`: `NEXT_PUBLIC_SITE_URL` (https), `SHOWROOM_API_URL` (the API above),
      `SHOWROOM_DOMAIN` (the verified domain), `SHOWROOM_MEDIA_URL`, `SUPABASE_URL`,
      `SUPABASE_PUBLISHABLE_KEY` (publishable key only). Do **not** set `STAFF_LOCAL_LOGIN` or
      `ENABLE_ADMIN_PREVIEW`.
- [ ] The name, phone and WhatsApp number are GULF MOTORS / 0335 6711113 unless `NEXT_PUBLIC_SHOWROOM_NAME`,
      `NEXT_PUBLIC_PHONE` or `NEXT_PUBLIC_WHATSAPP` say otherwise.
- [ ] Point the domain at Vercel. With an `https://` site address the site sends HSTS and upgrades any
      plain-http request.

## 4. First day

- [ ] Owner signs in at `https://<website>/staff` (or **Staff login** at the bottom of any page), adds the
      staff under **Staff and roles**, and hands out `docs/STAFF-GUIDE.md`.
- [ ] Add one real car, publish it, open it on the website from a phone, send a test inquiry and a WhatsApp
      message, and check the lead appears.
- [ ] Review the privacy policy, terms, questions and services pages (drafts until the owner approves them).

## Still waiting on outside parties

- Instagram and Facebook Page posting: a Meta developer app approved for Page and Instagram publishing,
  and a Meta sign-in step in AUTONEX to connect the accounts.
- OLX and Facebook Marketplace stay assisted: neither lets a showroom post automatically.
