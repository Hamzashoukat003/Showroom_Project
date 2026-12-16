# GULF MOTORS showroom platform

Public car showroom site plus an admin system for stock, inspections, customers, sales and accounts.
The name, phone, WhatsApp number and logo are set in `src/lib/site.ts` and `public/gulf-motors-logo.png`, and
always win. Email, address, hours and social links come from the live showroom's settings when they are set.

## Run it

    npm install
    npm run dev        # http://localhost:3000
    npm run build && npm start

With no settings the site runs on sample cars, shows a banner, and is hidden from search engines.

## Connect the live showroom

The database, staff workspace, CRM and accounts belong to the AUTONEX app in `F:\AutoCar`. This site is a
front end for one of its showrooms: the public website and the staff area at `/staff`. It calls that app's API
from the server and never touches the database directly, so it holds no database keys.

1. Register the showroom in AUTONEX and approve it, so that its domain is verified and it is active.
2. Run or host the AUTONEX API (`apps/api`).
3. Copy `.env.example` to `.env.local`, fill in `SHOWROOM_API_URL`, `SHOWROOM_DOMAIN` and `SHOWROOM_MEDIA_URL`,
   then rebuild. The API must be reachable during the build.

Cars, photos, approved inspections, name, logo and contact details then come from AUTONEX. Changes appear
within a minute or two. Inquiries are saved there and become customers and leads.

## Status

| Phase | Scope | State |
|---|---|---|
| 1 | Design system, public pages, admin design | Done |
| 2 | Live listings, saved inquiries, remaining public pages, SEO | Built and tested against a local AUTONEX; not connected to the real project yet |
| 3 | Staff sign-in, roles, dashboard | Built and tested against a local AUTONEX with a stand-in for Supabase sign-in; not connected to the real project yet |
| 4 | Inventory, photos, documents, inspections, printable reports, publishing | Built and tested against a local AUTONEX; not connected to the real project yet |
| 5 | Leads pipeline, customers, follow-ups, call notes, conversion report | Built and tested against a local AUTONEX; not connected to the real project yet |
| 6 | Sales, payments, receipts, invoices, car costs, purchases register, accounts, Excel exports | Built and tested against a local AUTONEX; not connected to the real project yet |
| 7 | Social media: composer, per-platform text and previews, publishing status, retry, scheduling, OLX and Marketplace kits | Built and tested against a local AUTONEX with its test channel; Instagram and Facebook wait on a Meta app and on OAuth in AUTONEX |
| 8 | Security, performance, launch | Security and permission tests, security headers, staff guide and launch checklist done; deployment waits for approval |

Not in AUTONEX yet: purchases from sellers, party ledgers, cash and bank books, general expenses, journals,
featured flag, drive type, seats, doors, tyre tread, interior and document checks.

Phase 3 items the AUTONEX API cannot do yet: deactivate a person without removing them, staff names, last
sign-in, an activity log, Sales manager and Marketing manager roles, money owed to sellers, two-step sign-in.

Phase 4 items the AUTONEX API cannot store yet: seller name, phone and CNIC, purchase location and type, minimum
approved price, status history, "shower" paint, rust and accident history, separate engine noise, leak, clutch
and exhaust checks, interior and paperwork checks, and a choice of which inspection results buyers see.
"Under inspection" and "Ready for sale" are worked out from the car's record, not stored.

Phase 5 items the AUTONEX API cannot store yet: a separate WhatsApp number, customer type (buyer, seller,
dealer), "Referral" as a lead source, a "Follow-up required" stage, deleting a customer or lead, adding a
customer without a lead, and follow-ups more than seven days ahead in the calendar view (they are saved and
shown on the lead). Leads, customers and follow-ups are only for the owner, general managers and sales
executives; a sales executive only sees leads assigned to them or to nobody, which the database enforces.

Phase 6 items the AUTONEX API cannot do yet: party ledgers (sellers, dealers, brokers, agents) with opening
balances, money owed to sellers and part-payments for purchases, the seller and payment method of a purchase,
cash book and bank accounts, showroom running costs (rent, salaries, bills, marketing) and other income,
double-entry journals, a separate discount or commission field on a sale (commission and transfer charges are
recorded as the car's costs; the discount is worked out from the asking price), receipts and invoices uploaded
against a cost, and a list of all payments across sales. So the profit shown is profit on cars sold, before
running costs. Sales, payments, invoices and car costs are never deleted: they are voided or cancelled with a
reason, and the database records each change in its audit log. A sale counts only once it is finalised; only
the owner can cancel a finalised sale. Sales executives see only their own sales and never purchase prices or
profit; inventory managers see and add car costs but cannot void them.

Phase 7: only the owner and general managers use social media, which the AUTONEX API also enforces. A post is
written from the car's public listing only, links to the car on this website, and never changes the listing:
a failed post leaves the car as it was. Each platform succeeds or fails on its own; a failure shows the reason
and can be tried again or cancelled, and a passing problem such as a rate limit is retried by AUTONEX after a
few minutes. Access tokens stay in AUTONEX, encrypted, and never reach the browser.
What is not possible yet:
- Instagram and Facebook Page publishing need a Meta developer app approved for `instagram_content_publish` and
  `pages_manage_posts`, and AUTONEX needs a Meta sign-in to connect the accounts. Neither exists yet, so both
  show "Not connected". TikTok and X need their own developer accounts.
- OLX Pakistan offers no publishing access to showrooms. The site prepares the text and photos, staff post it
  on OLX and paste the listing address back (only `https://` addresses on olx.com.pk are accepted).
- Facebook Marketplace cannot be published through the Page API. Each post has a kit: text to copy, the
  photos, and a button that opens Marketplace. Nothing is automated in a browser.
- Scheduled posts and automatic retries are run by AUTONEX's publishing job, which must be scheduled (Vercel
  Cron calling `/internal/publishing/run` with `CRON_SECRET`) on the live API.
- The test channel exists only where AUTONEX runs with `SOCIAL_SANDBOX=true`.

Only the owner and the general manager can publish a car from this site. The AUTONEX API itself also lets an
inventory manager do it, so someone using the AUTONEX app is not held to this rule.

## Connect the staff area

1. Connect the live showroom first, then set `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`.
2. In Supabase, under Authentication, URL Configuration, allow `<NEXT_PUBLIC_SITE_URL>/auth/confirm`.
3. The Supabase invite and recovery emails must link to
   `{{ .RedirectTo }}?token_hash={{ .TokenHash }}&type=invite` (or `type=recovery`).
4. Sign-ins reach Supabase from this server's address, so its per-address limits are shared by all staff.
   Check Authentication, Rate Limits if the team is large.

Roles are enforced by the AUTONEX API and the database on every request. Lists in `src/lib/staff/roles.ts` only
decide which links and panels a page offers.

## Where things are

- `src/app/globals.css`: colours, type and radius tokens
- `src/lib/data/vehicles.ts`: the only way public pages read cars, live or sample
- `src/lib/data/showroom-api.ts`: the AUTONEX client and the mapping to this site's types
- `src/lib/inquiry.ts`, `src/app/actions.ts`: form rules, and the server action that re-checks and saves
- `src/lib/staff/session.ts`: `requireStaff()`, called by every staff page and action, and the API client for staff
- `src/lib/staff/dashboard.ts`: every dashboard figure and where it comes from
- `src/app/staff`: staff pages and their server actions. `src/proxy.ts` renews sessions
- `src/lib/staff/car-fields.ts`: every car field, its rules, and what a car needs before it can be published
- `src/lib/inspection.ts`: panel and check names, and how stored results become the public report
- `src/app/staff/(portal)/inventory`: stock list, car pages, inspection, printable report, and their server actions
- `src/lib/staff/crm.ts`, `src/lib/staff/crm-fields.ts`: leads and customers from the API, their names and checks
- `src/app/staff/(portal)/leads`, `customers`, `follow-ups`: the CRM pages and their server actions
- `src/lib/staff/finance.ts`, `src/lib/staff/finance-fields.ts`, `src/lib/staff/period.ts`: sales, costs and the report from the API, money and date rules
- `src/app/staff/(portal)/sales`, `receipts`, `purchases`, `accounts`, `inventory/[id]/costs`: the money pages, their server actions and the CSV export
- `src/lib/staff/social.ts`, `src/lib/staff/social-fields.ts`, `src/app/staff/(portal)/social`: social media pages, their server actions, platform names and statuses
- `src/app/preview/design-system`: colours and components. Returns 404 in production unless `ENABLE_ADMIN_PREVIEW=1`

## Guides

- `docs/STAFF-GUIDE.md`: how staff use the system, by job
- `docs/LAUNCH.md`: how the website, the AUTONEX API and Supabase fit together, and the launch checklist

## Rule for protected pages

Check access where confidential data is read, not only in a layout. Next.js renders a page alongside its
layout, so a layout-only check can return 404 and still send the page's data in the response.

## Before launch

- The owner must review the privacy policy, terms, common questions, services and inspection pages. They are drafts
- Set `NEXT_PUBLIC_SITE_URL` to the real address
- Replace the sample photos in `public/sample`, then remove the `/credits` page
- Confirm the licence of `public/models/hero-car.glb` (from the three.js examples, by vicent091036), or replace it
