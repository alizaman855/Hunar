# Hunar CRM

Lead, outreach and order management for Hunar's three Instagram workspaces
(`thehunar.pk`, `thehunarleather`, `hunarinstruments`).

Next.js 15 (App Router, Server Actions) · TypeScript strict · Tailwind v4 + shadcn/ui ·
PostgreSQL + Prisma 6 · single-password login · Upstash QStash for cron.

> Status: **Phase 2** — leads table, Kanban pipeline, lead detail, activities, CSV/XLSX import & export.
> A full guide (Gmail app password, inbox polling, Resend, deployment) lands in phase 9.

## Local setup

```bash
npm install                     # also runs `prisma generate`
cp .env.example .env            # fill in the values below
npm run db:migrate              # applies migrations to DIRECT_URL
npm run db:seed                 # 3 workspaces, 4 templates each, default sequence (idempotent)
npm run dev                     # http://localhost:3000
```

Use a single `.env` file (Prisma CLI and Next.js both read it).

### Required env vars (phase 1)

| Var | Where it comes from |
| --- | --- |
| `DATABASE_URL` | Neon → Connection string, **pooled** (`-pooler` host) |
| `DIRECT_URL` | Neon → Connection string, **direct** (used by `prisma migrate`) |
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

The handlers are stubs until phases 3–4, so registering the schedules can wait until then.

## Scripts

| Script | |
| --- | --- |
| `npm run dev` | Dev server (Turbopack) |
| `npm run build` / `start` | Production build / serve |
| `npm run typecheck` / `lint` / `test` | tsc, ESLint, Vitest unit tests |
| `npm run test:integration` | Server actions against a throwaway in-memory Postgres (PGlite + migrations) |
| `npm run db:migrate` | `prisma migrate dev` |
| `npm run db:deploy` | `prisma migrate deploy` (CI/production) |
| `npm run db:seed` | Idempotent seed (never overwrites edits) |
| `npm run db:studio` | Prisma Studio |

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
src/server/        server-only code: env, db, auth guards, cron, (email, inbox, outreach, ai, pdf)
src/features/      per-feature actions, queries, schemas, components (from phase 2)
src/components/    shadcn/ui + layout
tests/             Vitest
```

**Workspace scoping rule:** every page and action calls `getWorkspaceContext(ws)` or
`requireWorkspace(ws)` from `src/server/auth/guards.ts`, and every query filters by the
returned `workspace.id`. Both re-check the session cookie on every request.
