# Hunar CRM

A private CRM for Hunar's three Instagram pages (`thehunar.pk`, `thehunarleather`, `hunarinstruments`):
find and import B2B leads, reach them by email sequences and Instagram DMs, catch their replies, send
quotes and samples, track orders and profit, plan Instagram content, and see it all on one dashboard.
It runs on your own computer with one password; nothing is posted or sent on Instagram for you.

Next.js 15 · TypeScript · Tailwind + shadcn/ui · PostgreSQL (Neon) + Prisma · Gmail SMTP/IMAP.

---

## Run it

```bash
npm install                 # once (also generates the Prisma client)
cp .env.example .env        # once, then fill it in (see below)
npm run db:deploy           # applies database migrations (safe to re-run)
npm run db:seed             # workspaces, starter templates, default sequence (never overwrites edits)
npm run start:prod          # builds, then runs the app + the background worker → http://localhost:3000
```

`start:prod` runs two things side by side: the web app and a small worker that every few minutes sends
queued emails (2 min), checks Gmail for replies (5 min) and moves sequences forward (15 min). Keep it
running while you work; if it's off, nothing is lost: jobs catch up one step at a time when it's back.

Use `start:prod` for everyday work: it is several times faster. `npm run start:all` does the same in
development mode (recompiles on every code change, much slower pages); use it only while changing code.
The database is in Neon's US-East region, so every query costs ~250 ms from here; that, not the
app, sets the floor (about 1-3 s per page in production mode).

Other commands: `npm run dev` (app only) · `npm run start:all:dry` (worker in dry-run) ·
`npm run password:reset` · `npm test` · `npm run test:integration` · `npm run typecheck` · `npm run lint` ·
`npm run db:studio` (browse the database).

## `.env`, line by line

| Variable | What it is |
| --- | --- |
| `APP_URL` | Where the app runs: `http://localhost:3000` locally, your public URL when deployed. |
| `DATABASE_URL` | Neon → Connection string, **pooled** (host has `-pooler`). End it with `&connect_timeout=15`: Neon sleeps after ~5 idle minutes and needs a few seconds to wake; without it the first page after a pause can fail with P1001 "Can't reach database server". |
| `DIRECT_URL` | Neon → Connection string, **direct** (no `-pooler`), also with `&connect_timeout=15`. Used only for migrations. |
| `ADMIN_PASSWORD` | The login password (min 8 characters). Once you set a password on the Settings page, that one is used instead; `npm run password:reset` returns to this one. Changing this value signs everyone out. |
| `SESSION_SECRET` | Random string (min 32 chars) that signs the 30-day login cookie: `openssl rand -hex 32`. |
| `CRON_SECRET` | Random string the local worker uses to call the job routes: `openssl rand -hex 32`. |
| `QSTASH_TOKEN`, `QSTASH_CURRENT_SIGNING_KEY`, `QSTASH_NEXT_SIGNING_KEY` | Only when deployed (Upstash → QStash → keys). Empty locally. |
| `EMAIL_PROVIDER` | `smtp` (Gmail). `resend` only after you set up a domain with Resend. |
| `SMTP_USER` | The Gmail address everything is sent from and replies are read from. |
| `SMTP_PASS` | A Gmail **App password** (Google Account → Security → 2-Step Verification → App passwords), not your normal password. Also used to read the inbox (read-only). |
| `RESEND_API_KEY` | Only with `EMAIL_PROVIDER=resend`. |
| `AI_PROVIDER` | `anthropic` or `openai`. |
| `AI_API_KEY` | Optional. Without it the AI buttons are hidden and everything else works. |
| `AI_MODEL` | Optional override. Default `claude-opus-5-5` (Anthropic) or `gpt-5-mini` (OpenAI); `claude-haiku-5-5` is much cheaper. |

Everything else (sending limits, window, warm-up, dry run, exchange rate, WhatsApp number on quotes,
unsubscribe line, From names, signatures, DM limits, password) is on the **Settings** page.

## Daily workflow

1. **Import leads**: Leads → Import your tracker (`.xlsx`/`.csv`). Preview shows new / duplicate / invalid
   rows; choose Create, Merge or Skip. Or add leads by hand.
2. **Personalize and enroll**: on a lead, write (or AI-generate) the personal first line, then
   **Enroll in sequence**, or select many leads in the table → Enroll. Emails go out inside the lead's
   local 9–17 window, a few minutes apart, within your daily limit.
3. **DM tasks**: Outreach → DM tasks lists today's Instagram DMs (from sequence steps or "Add DM task").
   Open the profile, Copy the message, send it yourself, press **Mark as sent**. Watch the daily counter.
4. **Replies**: the 🔔 menu, the dashboard and the lead page show new replies; the sequence has already
   stopped. Answer from the lead page (Send email, or AI **Draft reply**), then **Mark as handled**.
   Replies that couldn't be matched wait in Outreach → Unassigned inbox.
5. **Quotes and samples**: **Create quote** → Download PDF or **Email quote** (PDF attached). Mark it
   Accepted when they agree. **Mark sample sent** records courier and tracking; mark it delivered with
   feedback on the Samples page.
6. **Orders**: from the accepted quote → **Create order**. Pick supplier products for costs, record the
   advance and balance, move it through In production → QC → Shipped → Delivered.
7. **Content**: plan posts on the Content calendar, upload the media, Copy caption + hashtags when you post,
   Mark as posted, and fill in likes/comments/DMs later.
8. **Dashboard**: the Today panel is your to-do list; KPIs and charts show how outreach is going.

## Backups

All your data is in the Neon database (plus uploaded content media in the local `uploads/` folder).

- Neon keeps point-in-time history (restore from the Neon console → Branches → Restore). Check your plan's
  history window.
- For your own copy, once a week: `pg_dump "$DIRECT_URL" -Fc -f hunar-$(date +%F).dump` (restore with
  `pg_restore -d <url> hunar-YYYY-MM-DD.dump`). Install the PostgreSQL client tools for `pg_dump`.
- Copy the `uploads/` folder along with it; it isn't in Git or the database.

## Deploying later (Vercel + QStash)

1. Push to GitHub, import the repo in Vercel, and add the same environment variables (with `APP_URL` set to
   the Vercel URL, `NODE_ENV` is set by Vercel). Build command: `npm run build`.
2. Run `npm run db:deploy` against the production database (or keep using the same Neon database).
3. Vercel Hobby only runs crons once a day, so the jobs are called by **Upstash QStash**: create an Upstash
   account, put the three `QSTASH_*` values in Vercel, redeploy, then run `npm run qstash:schedules` locally
   with `APP_URL` pointing at the deployed URL. It creates the 2 / 5 / 15-minute schedules
   (`npm run qstash:schedules -- --list` to check). The local worker is not needed then.
4. Content media: Vercel's file system isn't permanent, so uploads made on the deployed app are lost on
   the next deploy. Keep using the content planner locally, or add cloud storage before relying on it there.

---

# Reference

## Login and security

One password, no user accounts. `/login` sets a signed, `httpOnly` cookie valid for 30 days; every page and
action re-checks it on the server. Five wrong passwords lock the login for a minute. Changing the password
on the Settings page signs out every other browser (the cookie carries a session number that must match
`Settings.sessionEpoch`). `/api/cron/*` is authenticated with `CRON_SECRET` or a QStash signature instead.
Uploaded media is served only to a logged-in session.

## Settings

- **Email sending**: daily email limit (shared by one-off sends and sequences), sending window (hours in the
  lead's timezone), min/max gap between emails, **warm-up** (start at N emails/day and add M each week,
  never above the daily limit; counted from when you switch it on), and **dry run** (background jobs only
  plan and report; nothing is sent or changed. Emails you send yourself with Undo still go out).
- **Business**: USD→PKR rate (margins and new orders; existing orders keep theirs), WhatsApp number printed
  on quote PDFs, the unsubscribe line added to every email.
- **Pages**: From name, signature (`{{signature}}`) and daily DM limit per workspace.
- **Login password**: change it; forgot it → `npm run password:reset`.

## Leads and import

- Table and board views with filters, bulk status/tag/enroll/export/delete, inline editing on the lead page,
  activity timeline, duplicate warnings (same email, Instagram or website across all pages).
- **Import** (`.xlsx`, `.xls`, `.ods`, `.csv`): tabs named after a page map to that workspace; the header
  row is detected; calculated tracker columns are ignored; values are normalized (Instagram handle, website
  domain, country code, dates read day-first); preview marks new / duplicate / invalid; Create, Merge
  (fills empty fields only) or Skip per row. Export writes the same columns, so files round-trip.

## Email, templates and sequences

- Templates per workspace with `{{contactPerson}}`, `{{businessName}}`, `{{productInterest}}`,
  `{{personalLine}}`, `{{signature}}` and a live preview. An empty `{{personalLine}}` or an unknown variable
  blocks sending. "Send test to myself" sends to `SMTP_USER` (marked `[TEST]`, not counted).
- **Send email** waits 10 s with **Undo**, then sends once (double clicks and the worker can't send twice).
  Every email has a plain text and a plain-looking HTML part (no images, tracking or links added) ending
  with the unsubscribe line, plus a `List-Unsubscribe` header. Each page sends with its own From name and
  signature from the same mailbox.
- Leads that are suppressed, do-not-contact, bounced or without email are refused, and checked again just
  before sending. After a send: `EMAIL_SENT` activity, Not contacted → Messaged, follow-up in 3 days.
- **Sequences**: each step is due `delayDays` after the previous step was actually sent; one step per lead
  per run, so a stopped worker never sends a burst. Follow-ups reply in the same Gmail thread. An enrollment
  stops on reply, do-not-contact, suppression, bounce or when the lead moves to Replied or later; it pauses
  (with the reason) when a template can't render or Gmail rejects a send. Pause / Resume / Stop on the
  sequence page. `DM_TASK` steps create a DM task and wait until it's marked sent or skipped.
- **Email log** shows every outgoing email with the exact content and any error; "Send now" for leftovers.

## Replies (Gmail, read-only)

The inbox is opened read-only (nothing is marked read, moved or changed); the first check looks back
14 days. Replies are matched by thread headers, then by sender address. A reply: saved on the lead,
`EMAIL_REPLY` logged, Not contacted/Messaged → Replied, sequences stopped. Opt-out words ("stop",
"unsubscribe", "remove me", "not interested", "no thanks") suppress the address and mark the lead do not
contact. Bounces flag the lead and stop its sequence. Out-of-office replies change nothing. Unmatched
personal emails go to the Unassigned inbox (Link to lead / Create lead / Dismiss); newsletters are ignored.

## Instagram DM tasks

Instagram is never automated. Tasks due today or overdue show the lead, a link to the profile, the message
(editable, or filled from a DM template), Copy, **Mark as sent** (logs `DM_SENT`, Not contacted → Messaged,
follow-up +3 days, advances the sequence) and **Skip** (logs nothing; a sequence moves on). The counter
("12 of 20 DMs today") counts every DM logged today per page and warns at the page's limit. DM templates
use the same variables as email templates.

## AI helpers (optional)

**Generate first line** (lead page) and **First lines** for up to 25 selected leads use only what's stored
on the lead (name, website, Instagram handle, product interest, notes); you edit and approve before it's
saved. **Draft reply** drafts an answer to an inbound email from your templates' prices, MOQ and sample
terms (gaps become `[fill in: …]`) and opens it in the compose dialog; nothing is sent automatically.
**Write caption** (content planner) suggests a caption and hashtags. Results are cached, so the same input
never costs twice.

## Sales: suppliers, quotes, samples, orders

Lead status only moves forward from these actions (Quoted → Sample sent → Order).

- **Suppliers** (shared): contact details with a WhatsApp button, quality rating, products with prices at
  50 / 100 / 300 pcs (PKR), sample cost and lead time. The **margin calculator** shows cost, profit per
  piece, total profit and margin for a product, your USD price and a quantity.
- **Quotes**: line items, terms, valid-until date; numbered `Q-2026-0001` (atomic, restarts yearly). Download
  the PDF or **Email quote** with it attached. Draft / Sent / Accepted / Rejected; a quote becomes Sent when
  the email goes out (lead → Quoted). Only drafts can be edited.
- **Samples**: product, supplier, cost, courier, tracking, sent date (lead → Sample sent); delivered date and
  feedback; "In transit" filter.
- **Orders**: from an accepted quote or the lead page; numbered `HO-2026-0001`; supplier product and cost per
  line; the USD→PKR rate is frozen on the order; advance and balance payments with dates, outstanding;
  Confirmed → In production → QC → Shipped → Delivered (or Cancelled); courier, tracking, due date. Orders
  can't be deleted, only cancelled. The Orders page filters by status and shows profit per order.

## Content planner

Month and week calendars (Monday first) and a list, per page or all pages. Posts have date, page, type,
product, caption, hashtags, status (Idea / Ready / Posted), likes, comments, DMs received, notes and
uploaded images/videos (stored in `uploads/`, up to 100 MB each). **Copy caption + hashtags**, **Mark as
posted** (sets the posted time). **Import** reads the tracker's "Content Plan" tab (Date, Page, Post Type,
Product, Caption, Hashtags, Status, Likes, Comments, DMs Received) with a preview; re-importing skips posts
that are already there.

## Dashboard

Per page or all pages, all computed with database aggregates. **Today**: follow-ups due, DM tasks due, new
replies, samples in transit, orders due within a week, posts planned today, each linked. **KPIs**: total
leads, messaged, replied, reply rate, quoted, samples, orders, order value, profit, outstanding payments
(cancelled orders excluded). **Pipeline by status**, **leads by country**, and charts of emails per day,
replies per week and DMs per day (business timezone), each with a table view.

## Developer notes

- Layout: `prisma/` (schema, migrations, seed) · `src/app/` (pages and routes; `[ws]` = workspace slug or
  `all`) · `src/features/` (per-feature actions, queries, components) · `src/server/` (env, db, auth, email,
  inbox, cron, AI, uploads) · `tests/` (Vitest; `tests/integration` runs against an in-memory Postgres).
- Every page and action resolves the workspace with `getWorkspaceContext` / `requireWorkspace` and filters by
  its id.
- Two constraints live in raw SQL in the migrations (Prisma can't express them):
  `SequenceEnrollment_one_active_per_lead` and `Suppression_email_or_domain`. `tests/migrations.test.ts`
  fails if either goes missing; check generated migrations for a `DROP` of them.
- Job routes: `POST /api/cron/send-queue`, `/api/cron/poll-inbox`, `/api/cron/run-sequences` with
  `Authorization: Bearer $CRON_SECRET` (add `?dryRun=1` to plan only). Each run is logged in `CronRun`.
- `npm audit` reports advisories in `deepmerge-ts` inside the Prisma CLI (build-time only, not in the running
  app); fixing it needs the Prisma 7 upgrade.
