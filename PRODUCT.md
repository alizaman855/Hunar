# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

One person: the owner of Hunar, a Sialkot, Pakistan manufacturer of handcrafted leather jackets, boxing/MMA gloves and barber/dental instruments. They use the CRM every day, on a laptop and on a phone, to find B2B buyers and move them from first contact to order. Nobody else uses the app; buyers only ever see what it sends out (emails, quote PDFs).

## Product Purpose

A private sales desk for Hunar's three Instagram pages (`thehunar.pk`, `thehunarleather`, `hunarinstruments`). It holds leads, Instagram DM tasks, email sequences and replies, quotes, samples, orders with profit, suppliers, and an Instagram content plan, with one dashboard over all of it.

Success is a short daily routine: open the app, clear today's follow-ups, DMs and unread replies, and be done. Speed through that list matters more than anything else; pipeline and profit views come second.

## Positioning

Built around one manufacturer's real workflow rather than a generic CRM: workspaces are the three Instagram pages, the pipeline is Pakistan-export B2B (not contacted → messaged → replied → quoted → sample sent → order / lost), prices are quoted in USD against supplier costs in PKR, and DMs are logged by hand because Instagram is never automated.

## Operating Context

- Used daily at a laptop and on a phone, often in short sessions between other work.
- Lead types: gyms, brands, shops, distributors, Amazon sellers, fitness studios, barber shops, salons.
- Channels: Instagram DM (sent manually, tracked here), email (Gmail SMTP/IMAP, sequences with a daily limit and warm-up), WhatsApp and phone (logged).
- Documents: numbered quotes (Q-…) as PDFs emailed to buyers; numbered orders (HO-…) with payments and profit.
- Data source: an Excel tracker (`Hunar_Business_Tracker.xlsx`) imported for leads and the content plan.
- The database is remote (Neon, US-East); every query costs ~250 ms, so screens should need few round trips.

## Capabilities and Constraints

- Next.js 15 App Router, Tailwind v4 + shadcn/ui, Prisma + Postgres. Runs locally (`npm run start:prod`); one password, no accounts.
- Every view is scoped to one workspace or "All".
- Nothing is ever posted or sent on Instagram by the app.
- AI helpers (first lines, reply drafts, captions) are optional and hidden without an API key.
- Uploaded media is stored locally.
- Orders cannot be deleted; lead status only moves forward.

## Brand Commitments

Binding, from the owner:

- Feel: crafted, premium, calm and workmanlike, like a well-made leather workshop ledger, not a generic SaaS dashboard.
- Brand colours: deep charcoal `#1C1C1C`, muted gold `#B8975A`, warm off-white, leather-brown accents.
- Serif for headings (e.g. Cormorant or Playfair), clean sans for data.
- Dense but readable tables; clear status colours.
- Never: purple gradients, glassmorphism, emoji-heavy UI, generic hero cards.

## Evidence on Hand

- Real data: the owner's leads, templates and sequences in the database; the Excel tracker for imports.
- No logo file, product photography, testimonials or customer names are in the repo; do not invent any.

## Product Principles

1. Today first: the next thing to do is always one tap away, on laptop and phone.
2. Density with calm: show a lot, quietly; colour is reserved for status and the gold accent.
3. Honest numbers: money, counts and statuses come straight from the data, never estimated for show.
4. Few round trips: every screen and save is designed around a slow, distant database.
5. Manual where it must be: the app prepares and tracks; the owner sends DMs themselves.

## Accessibility & Inclusion

WCAG AA contrast; no special needs beyond that. Must work at 375 px wide.
