# Hunar CRM

Lead, outreach and order management for Hunar's three Instagram workspaces
(`thehunar.pk`, `thehunarleather`, `hunarinstruments`).

Next.js 15 (App Router, Server Actions) · TypeScript strict · Tailwind v4 + shadcn/ui ·
PostgreSQL + Prisma 6 · single-password login · Upstash QStash for cron.

> Status: **Phase 8**: dashboard, and the content planner (phase 7), on top of quotes/samples/orders/suppliers (phase 6), DM tasks
> and AI helpers (phase 5) and sequences, reply detection and the local worker (phase 4).
> A full guide (Gmail app password, inbox polling, Resend, deployment) lands in phase 9.

## Local setup

```bash
npm install                     # also runs `prisma generate`
cp .env.example .env            # fill in the values below
npm run db:migrate              # applies migrations to DIRECT_URL
npm run db:seed                 # 3 workspaces, 4 templates each, default sequence (idempotent)
npm run start:all               # dev server + background worker (http://localhost:3000)
```

`npm run dev` runs only the web app. Use `start:all` when you want sequences to send and
replies to be detected.

Use a single `.env` file (Prisma CLI and Next.js both read it).

Neon suspends an idle database after ~5 minutes and takes a few seconds to wake up. Prisma's default
connect timeout is 5 s, so the first request after a pause can fail with **P1001 "Can't reach database
server"**. `connect_timeout=15` on both URLs gives it time to wake.

### Required env vars (phase 1)

| Var | Where it comes from |
| --- | --- |
| `DATABASE_URL` | Neon → Connection string, **pooled** (`-pooler` host), plus `&connect_timeout=15` |
| `DIRECT_URL` | Neon → Connection string, **direct** (used by `prisma migrate`), plus `&connect_timeout=15` |
| `ADMIN_PASSWORD` | The one password for the app (min 8 chars). Changing it signs out all sessions. |
| `SESSION_SECRET` | Signs the session cookie, min 32 chars: `openssl rand -hex 32` |
| `APP_URL` | `http://localhost:3000` locally, your public URL in production |
| `CRON_SECRET` | Any long random string (`openssl rand -hex 32`) |

## Login

Single user, single password. `/login` asks for `ADMIN_PASSWORD`; a correct password sets a
signed, `httpOnly` session cookie valid for 30 days (HMAC-SHA256, `src/lib/session.ts`).
Middleware protects every page except `/login`; `/api/cron/*` is excluded and authenticates with
QStash signatures / `CRON_SECRET` instead. Server code re-checks the cookie (`requireUser`) on
every request. After 5 wrong passwords the login locks for a minute.

## Running locally: the worker

QStash can't reach `localhost`, so `scripts/worker.mjs` calls the cron routes on a timer
with `CRON_SECRET`:

| Job | Every | What it does |
| --- | --- | --- |
| `send-queue` | 2 min | Sends queued emails whose time has come (sequence steps, leftover one-off sends) |
| `poll-inbox` | 5 min | Reads new Gmail inbox mail (read-only) and records replies, opt-outs, bounces |
| `run-sequences` | 15 min | Moves each due enrollment forward one step (queues an email or creates a DM task) |

```bash
npm run start:all       # web + worker (one command)
npm run worker          # worker only, against an already running server
npm run start:all:dry   # web + worker in DRY-RUN mode
npm run worker:dry
```

**Dry run** (`--dry-run`, or `?dryRun=1` on a cron route): the jobs plan, match and report
what they *would* do (which lead gets which step and when, how each inbox email is classified),
but nothing is sent and nothing changes except the `CronRun` log row. The inbox cursor
doesn't move either.

## Sequences

- Enroll from a lead page (**Enroll in sequence**) or in bulk from the leads table.
- **Timing:** step 1 is due when the lead is enrolled. Each later step is due `delayDays` after the
  previous email was actually sent. Each run moves an enrollment forward at most one step, so a
  late or stopped worker never sends a burst of overdue emails.
- **Sending rules:** emails go out within `Settings.sendWindowStartHour`–`sendWindowEndHour` in
  the lead's timezone. That's the lead's `timezone`, otherwise the main timezone of its country,
  otherwise UTC. Emails are spaced `minGapMinutes`–`maxGapMinutes` (2–6) apart at random and share
  `dailyEmailLimit` with one-off sends.
- **Threading:** follow-ups reply in the same Gmail thread: subject `Re: <first subject>`, plus
  `In-Reply-To` and `References` headers.
- **Stops and pauses:** an enrollment stops by itself when the lead replies, is marked do not
  contact, is suppressed, bounces, has no email, or moves to Replied/Quoted/Sample sent/Order/Lost.
  It pauses, with the reason shown, when the template can't render (for example an empty
  `{{personalLine}}`) or when Gmail rejects the send.
- **DM_TASK steps** create a DM task. The enrollment waits until the task is marked sent or skipped
  on the DM tasks page; the next step is then timed from that moment.
- The sequence page lists enrolled leads with their current step and next send time, and has
  Pause, Resume and Stop. Resume keeps the real gap after the last send.

## Instagram DM tasks

Instagram is never automated: the app reminds you, you send each DM yourself.

- **Outreach → DM tasks** (per workspace, and in the All view) lists pending tasks due today or overdue.
  Tasks come from sequence `DM_TASK` steps, or from **Add DM task** on a lead page (due today or a
  later date).
- Each task shows the lead, a link to its Instagram profile (new tab), the message (editable, or filled
  from a DM template), **Copy**, **Mark as sent** and **Skip**.
- **Mark as sent** logs a `DM_SENT` activity with the message, sets last/first contact, moves
  Not contacted → Messaged, sets the follow-up to 3 days later and advances the task's sequence. A
  double click logs one DM (the task is claimed `PENDING → SENT` atomically).
- **Skip** logs nothing and changes nothing on the lead, but a sequence moves on to its next step.
- **Daily counter** per workspace: "12 of 20 DMs today", using `Workspace.dmDailyLimit`. It counts every
  `DM_SENT` today (tasks and **Log DM**), in `Settings.businessTimezone`. At the limit the page shows a
  warning; it doesn't block you.
- **Outreach → DM templates** (per workspace): name + message, same `{{variables}}` as email templates,
  with a preview. `npm run db:seed` adds two starters (idempotent).

## AI helpers (optional)

The app works fully without an API key; without one the AI buttons are hidden and the lead page says
"Add an API key in .env to enable AI".

```bash
AI_PROVIDER=anthropic        # or openai
AI_API_KEY=sk-...
AI_MODEL=                    # optional; default claude-opus-5-5 (anthropic) / gpt-5-mini (openai)
```

Restart the server after changing these. For lower cost on Anthropic, `AI_MODEL=claude-haiku-5-5`.

- **Generate first line** (lead page → Personal first line): uses business name, website, Instagram
  handle, product interest and notes, nothing else (no scraping), and suggests one specific opening
  sentence. Edit it and **Approve** to save it to `Lead.personalLine` (`{{personalLine}}`); **Try again**
  asks for a new one. You can also type the line by hand.
- **First lines** in the leads table bulk bar: suggestions for up to 25 selected leads in a review list.
  Edit, tick and approve. Leads that already have a line start unticked.
- **Draft reply** on inbound emails (lead page → Emails): drafts a reply using your active email templates
  as the source for prices, MOQ and samples; anything they don't cover becomes `[fill in: …]`. It opens
  in the normal compose dialog (preview, Undo, daily limit). Nothing is sent automatically. The reply
  threads onto the customer's email (`In-Reply-To`/`References`).
- **Cache:** every result is stored in `AiGeneration`, keyed by a hash of the kind, provider, model and
  exact prompt. The same input never costs twice; changing the lead's fields or templates makes a new
  request.

## Sales: suppliers, quotes, samples, orders

Lead status only moves **forward** from these actions (Quoted → Sample sent → Order); a lead that is
already further along keeps its status. A Lost lead moves back into the pipeline.

**Suppliers** (Sales → Suppliers, shared by all workspaces, also in the All view)
- Name, contact person, phone (stored as +92…, with a WhatsApp button), location, quality rating 1–5, notes.
- Products per supplier: name, category, MOQ, price at 50 / 100 / 300 pcs (PKR), sample cost, lead time.
- **Margin calculator** (Suppliers page): pick a product, enter your USD price and quantity. It uses the
  price tier for that quantity (300 tier from 300 pcs, 100 tier from 100, else 50) and
  `Settings.usdToPkrRate`, and shows cost per piece, profit per piece, total profit and margin %.

**Quotes** (lead page → **Create quote**, list under Sales → Quotes)
- Line items (product, description, qty, USD unit price), terms (prefilled: MOQ, lead time, 50% advance /
  50% before shipping), valid-until date (default +30 days).
- Numbered `Q-2026-0001` on creation by one atomic `INSERT … ON CONFLICT … RETURNING` on `Counter`, so two
  quotes can never share a number. Numbering restarts each year (business timezone).
- **Download PDF**: A4, workspace name, your email (`SMTP_USER`) and WhatsApp (`BUSINESS_WHATSAPP` in
  `.env`, optional), lead details, items, total, terms. Generated on demand with `pdf-lib`.
- **Email quote** opens the compose dialog (your `Quote` template if you have one) with the PDF attached.
  "Send test to myself" includes the attachment too.
- Status: Draft / Sent / Accepted / Rejected. A quote is marked **Sent** when the email actually goes out
  (or when you pick Sent by hand): `QUOTE_SENT` activity, lead → Quoted. Only drafts can be edited; a
  sent quote is what the customer has.

**Samples** (lead page → **Mark sample sent**, list under Sales → Samples)
- Product, supplier, cost (PKR), courier, tracking number, sent date. Logs `SAMPLE_SENT`, lead → Sample sent.
- Samples page: All / **In transit** (sent, not delivered). **Delivered** sets the delivery date and feedback.

**Orders** (accepted quote → **Create order**, or lead page → **Create order**; list under Sales → Orders)
- Line items with supplier product (picking one fills the supplier cost for the quantity) and supplier
  cost (PKR/pc). Numbered `HO-2026-0001`. Today's `usdToPkrRate` is saved on the order, so its profit
  doesn't change when the rate changes later. Lead → Order.
- Only an **accepted** quote can become an order.
- Payments: advance paid + date, balance paid + date (together at most the total); outstanding is shown.
- Status: Confirmed → In production → QC → Shipped → Delivered, or Cancelled. Courier, tracking, due date.
  `shippedAt` / `deliveredAt` are stamped the first time.
- **No delete**: orders can only be cancelled (leads with orders can't be deleted either).
- Orders page: filter by All / Open / each status; shows total, profit + margin and outstanding per order,
  with totals (excluding cancelled orders).

## Dashboard

Per workspace and for All. Every number is counted or summed in Postgres (`count`, `groupBy`, and SQL
`GROUP BY` for the per-day series and for order profit from the JSON line items), so it stays fast as data grows.

- **Today**: follow-ups due (not Lost/Order/do-not-contact), DM tasks due, new replies waiting, samples in
  transit, orders due within 7 days (or overdue), posts planned today. Each item links to its lead,
  order, DM tasks or the content week.
- **KPIs**: total leads, messaged (first contact made), replied (status Replied or later, or any inbound
  email), reply rate (replied ÷ messaged), quoted (leads with a quote), samples, orders, order value,
  profit (at each order's frozen rate) and outstanding payments. Cancelled orders are excluded.
- **Pipeline by status**: where every lead is now; click a row to open the leads table filtered by it.
- **Charts**: emails sent per day (30 days, test emails excluded), replies per week (12 weeks), DMs per
  day (30 days), leads by country (top 8 + Other). Days and weeks are in `Settings.businessTimezone`.
  Hover a bar for its value; "Show table" lists every value.

## Content planner

Marketing → **Content** (per workspace, and all pages together in the All view).

- **Month** and **week** calendars (Monday first) plus a **list** of every post. Ideas without a date sit
  beside the calendar. Click a day's **+** or **New post**; click a post to edit it.
- Fields: date, page, type (Image / Carousel / Reel / Story), product, caption, hashtags (normalized to
  `#lowercase`), status (Idea / Ready / Posted), likes, comments, DMs received, notes.
- **Upload images / videos** (JPG, PNG, WebP, GIF, HEIC, MP4, MOV, WebM, up to 100 MB each). Files are
  stored on this computer in `uploads/content/<post>/` (git-ignored) and served only to a logged-in
  session. A new post is saved first so its files have a home. Deleting a post deletes its files.
- **Copy caption + hashtags** puts both on the clipboard. **Mark as posted** sets `postedAt`; enter likes,
  comments and DMs later.
- **Write caption** (only with `AI_API_KEY`): a caption plus hashtags from the page, type, product and
  notes. Cached like the other AI helpers.
- **Import**: upload `Hunar_Business_Tracker.xlsx` (or a CSV). The “Content Plan” tab (or the first tab
  with those headers) is read: Date, Page, Post Type, Product, Caption, Hashtags, Status, Likes, Comments,
  DMs Received. Page is matched to a workspace by handle; an empty Page uses the current workspace.
  Preview first; rows already in the planner (same page, date and caption) are skipped, so importing
  twice is safe. Unknown types/statuses become Image/Idea with a warning.

## Reply detection (Gmail IMAP)

Uses the same `SMTP_USER` and App password. INBOX is opened read-only and messages are fetched
with `BODY.PEEK`, so Gmail messages are never marked read, moved or changed. The first poll looks
back 14 days. After that, a UID cursor (`InboxCursor`) picks up only new mail.

- **Matching:** an email's `In-Reply-To`/`References` are matched against Message-IDs we sent.
  If that fails, the sender address is matched against lead emails.
- **Reply:** the email is saved on the lead, an `EMAIL_REPLY` activity is logged, Not contacted
  or Messaged becomes Replied, sequences stop (unsent steps are cancelled), and the reply shows in
  the 🔔 menu, on the dashboard ("Replies waiting") and as a banner on the lead page until you
  click *Mark as handled*.
- **Opt-out wording** ("stop", "unsubscribe", "remove me", "not interested", "no thanks"; only in
  the reply's own text, not the quoted original): the address is added to Suppression, the lead is
  marked Do not contact, and all queued mail is cancelled.
- **Bounces** (mailer-daemon/postmaster, delivery reports): the original email becomes `BOUNCED`,
  the lead is flagged as bounced, and its sequence stops.
- **Out-of-office replies** are saved on the lead but don't change anything.
- **Unmatched personal emails** go to **Outreach → Unassigned inbox**, with *Link to lead*,
  *Create lead* and *Dismiss*. Newsletters, notifications (`List-Id`/`List-Unsubscribe`,
  `noreply@`…) and our own sent mail are ignored.

## Cron (Vercel Hobby + Upstash QStash)

Vercel Hobby crons run only once a day, so QStash calls the job routes instead:

| Route | Schedule |
| --- | --- |
| `/api/cron/send-queue` | every 2 min |
| `/api/cron/poll-inbox` | every 5 min |
| `/api/cron/run-sequences` | every 15 min |

Every request must carry a valid `Upstash-Signature` (QStash) **or**
`Authorization: Bearer $CRON_SECRET` (manual and local runs). Each run is logged in `CronRun`.

```bash
# trigger locally
curl -X POST -H "Authorization: Bearer $CRON_SECRET" http://localhost:3000/api/cron/send-queue

# create/update the QStash schedules (after deploying; needs QSTASH_TOKEN and a public APP_URL)
npm run qstash:schedules
npm run qstash:schedules -- --list
```

This is only needed once the app is deployed. Locally, the worker does the same job.

## Scripts

| Script | |
| --- | --- |
| `npm run dev` | Dev server (Turbopack) |
| `npm run build` / `start` | Production build / serve |
| `npm run typecheck` / `lint` / `test` | tsc, ESLint, Vitest unit tests |
| `npm run test:integration` | Server actions (leads, import, email sending) against a throwaway in-memory Postgres (PGlite + migrations) |
| `npm run db:migrate` | `prisma migrate dev` |
| `npm run db:deploy` | `prisma migrate deploy` (CI/production) |
| `npm run db:seed` | Idempotent seed (never overwrites edits) |
| `npm run db:studio` | Prisma Studio |

## Email (Gmail SMTP)

1. Turn on 2-Step Verification for the sending Google account, then create an App password
   (Google Account → Security → 2-Step Verification → App passwords).
2. In `.env`: `SMTP_USER=thehunar.official@gmail.com`, `SMTP_PASS=<16-character app password>`
   (spaces optional), `EMAIL_PROVIDER=smtp`. Restart `npm run dev`.

How sending works:

- **Templates** (Outreach → Templates, per workspace) use `{{contactPerson}}`, `{{businessName}}`,
  `{{productInterest}}`, `{{personalLine}}` and `{{signature}}`. The live preview renders them with a
  real lead. Empty `{{contactPerson}}` falls back to "there". Other empty variables show a warning.
  An empty `{{personalLine}}` or an unknown `{{variable}}` blocks sending.
- **Send test to myself** (template editor and compose dialog) sends to `SMTP_USER` right away. It
  is marked `[TEST]`, isn't linked to a lead and doesn't count toward the daily limit.
- **Send email** on a lead: pick a template, edit it, preview it, send. The email waits 10 s
  (**Undo** toast), then goes out. One compose window sends at most one email (idempotency key),
  and each queued email is claimed atomically (`QUEUED → SENDING`), so double clicks, the
  timer, "Send now" and the cron can't send it twice.
- Each workspace has its own From name and signature (TheHunar / TheHunar Leather / Hunar
  Instruments), all from the same mailbox, with Reply-To set to it. Every email has a text and an
  HTML part. The HTML is plain looking: no images, no tracking, no generated links. Every email
  ends with `Settings.unsubscribeText` and carries a `List-Unsubscribe: mailto:` header.
- Leads that are suppressed, do not contact, bounced or have no email are refused with the reason.
  They are checked again just before sending, in case they changed during the Undo window.
- `Settings.dailyEmailLimit` applies to one-off sends ("X of Y sent today"). "Today" is measured
  in `Settings.businessTimezone`.
- After a successful send: an `EMAIL_SENT` activity is logged, `lastContactAt` is set,
  `NOT_CONTACTED → MESSAGED`, and `nextFollowUpAt` is set to 3 days later.
- If the tab closes during the Undo window, the email stays `QUEUED`. Send it from **Email
  log → Send now**, or let `/api/cron/send-queue` pick it up.
- **Email log** (Outreach → Email log, also in the All workspaces view) lists outgoing mail with
  filters and shows the exact HTML and text sent, plus any error.

Switch to Resend later with `EMAIL_PROVIDER=resend` and `RESEND_API_KEY` (`src/server/email/resend.ts`).

## Importing the tracker

Leads → **Import** accepts `.xlsx`, `.xls`, `.ods` and `.csv`.

- Tabs named after a page (`thehunar.pk`, `thehunarleather`, `hunarinstruments`) map to that workspace
  automatically. Other tabs (Dashboard, Content Plan, Suppliers) are skipped.
- The header row is detected automatically (row 4 in the tracker). Calculated columns (`#`, `Follow-up 1–3`,
  `Order Value (USD)`) are ignored, and so are rows with no data outside them.
- Values are normalized: Instagram → lowercase handle, website → domain, country → ISO-2 (UK→GB, USA→US,
  UAE→AE …), labels → enums, Excel dates → calendar dates (no timezone shift). Ambiguous text dates are read
  day-first (05/03/2026 = 5 March).
- The **preview** (nothing saved yet) marks each row **new / duplicate / invalid**. Duplicates are matched on
  email, Instagram or domain across **all** workspaces and within the file. Rows on the Suppression list are
  flagged. The template's example rows are set to skip.
- For each row choose **Create**, **Merge** (fills empty fields only, never overwrites) or **Skip**. Duplicate
  checks run again at commit time.
- Imported `Messaged` leads get `nextFollowUpAt = first contact + 3 days`.
- Export (bulk bar → Export) writes the same columns and labels, so a file can be re-imported.

## Dependency audit

`npm audit` reports 3 high-severity advisories, all from one transitive package:
`deepmerge-ts < 8` used by `@prisma/config` inside the **Prisma CLI**. The CLI runs only at
development and build time (`prisma generate`, `migrate`, `db seed`). It isn't part of the running
app, which uses `@prisma/client`, and it only merges our own config files, so the
stack-exhaustion bug isn't reachable from outside. The fix needs Prisma 7 (a major upgrade with a
new config format), so it's deferred to a later dedicated upgrade.

Fixed without major upgrades, via `overrides` in `package.json`:
- `postcss` 8.4.31 → 8.5.34 (Next.js's bundled copy, used at build time for CSS)
- `effect` 3.21.0 → 3.22.5 (inside the Prisma CLI)

The `prisma` CLI and `shadcn` are now devDependencies.

## Database notes

Two constraints are written in raw SQL in the migrations, because Prisma's schema language
can't express them:

- `SequenceEnrollment_one_active_per_lead`: `UNIQUE ("leadId") WHERE status = 'ACTIVE'`
- `Suppression_email_or_domain`: `CHECK (email IS NOT NULL OR domain IS NOT NULL)`

`tests/migrations.test.ts` applies every migration to an in-process Postgres (PGlite) and
fails if either constraint is missing or broken. After `prisma migrate dev --create-only`,
check the generated SQL for a `DROP` of these and remove it if present.

## Project layout

```
prisma/            schema, migrations, seed
src/app/(auth)     password login
src/app/(app)/[ws] workspace-scoped pages; ws = workspace slug | "all"
src/app/api        cron routes
src/server/        server-only code: env, db, auth guards, cron, email, inbox, outreach, ai
src/features/      per-feature actions, queries, schemas, components (from phase 2)
src/components/    shadcn/ui + layout
tests/             Vitest
```

**Workspace scoping rule:** every page and action calls `getWorkspaceContext(ws)` or
`requireWorkspace(ws)` from `src/server/auth/guards.ts`, and every query filters by the
returned `workspace.id`. Both re-check the session cookie on every request.
