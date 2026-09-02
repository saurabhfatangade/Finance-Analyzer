# AI Finance Controller

An AI-assisted finance control layer prototype: converts financial events
(payments, settlements, refunds, disputes, payouts, invoices) into
explainable, approval-aware financial decisions.

This is an independent prototype inspired by publicly documented
payment-finance workflows. It does not access any real payment provider's
internal systems, confidential data, or private infrastructure. It runs
fully on synthetic/demo data by default, with optional Razorpay **Test
Mode** integration.

## Build status

Built incrementally, phase by phase, with real verification at each step
(typecheck, build, and — for pure logic — actual automated unit tests).

- [x] Phase 1 — Project foundation
- [x] Phase 2 — Database (full Prisma schema + synthetic data generator)
- [x] Phase 3 — Authentication + RBAC
- [x] Phase 4 — Financial event engine (ingestion + BullMQ pipeline)
- [x] Phase 5 — Payments / Settlements / Refunds / Disputes / Payouts
- [x] Phase 6 — Reconciliation engine (5 matching rules, unit-tested)
- [x] Phase 7 — Cash flow engine (30-day forecast, unit-tested bucketing)
- [x] Phase 8 — Risk / anomaly engine (all 8 rules, unit-tested)
- [x] Phase 9 — Claude AI integration (16 tools, tool-use loop, graceful no-key fallback)
- [x] Phase 10 — AI Decision Center
- [x] Phase 11 — Approval workflow
- [x] Phase 12 — Frontend pages (all 18 routes have real, working UIs)
- [x] Phase 13 — Scenario simulator (disclosed simplification: uniform shift, not a full re-simulation)
- [x] Phase 14 — Reports (JSON + on-demand data; **PDF export not implemented**)
- [x] Phase 15 — Audit log
- [x] Phase 16 — Testing (27 automated unit tests via `npm run test`; no integration/e2e tests)
- [x] Phase 17 — Razorpay Test Mode integration (webhook signature verification + idempotency; live payment/payout API calls not implemented, only webhook receipt)
- [x] Phase 18 — Final demo scenario (encoded in the Phase 2 seed script)

**What "done" means here, honestly:** every backend module typechecks,
builds, and — for anything that doesn't require a live database — has been
actually executed and verified (27 passing unit tests, standalone script
verification of the reconciliation and anomaly engines). What could **not**
be verified in the sandbox this was built in: anything requiring a live
Postgres connection, since `prisma generate` needs to reach
`binaries.prisma.sh`, which this sandbox's network egress doesn't allow.
Run the commands below in your own environment as the real first
end-to-end test, and please report back anything that breaks.

**Known gaps, disclosed rather than papered over:**
- CSV/XLSX bank-transaction import UI is not wired up (the data model supports it)
- Scenario simulator applies a uniform shift rather than a full day-by-day re-simulation
- No Playwright/integration test suite — only unit tests on pure logic
- Some thresholds remain fixed in code (decision approval routing, settlement date tolerance, refund spike %, dispute risk multiplier, duplicate invoice similarity) — see Settings page for the exact list
- Notification system (in-app notifications) is not implemented
- Razorpay webhook mapping (below) covers `payment.*`, `refund.*`, and `payout.*` events specifically — other event types (e.g. `settlement.*`, `order.*`) are received, verified, and stored, but not yet mapped into domain records

**Most recent round of fixes (closing previously-disclosed gaps):**
- **PDF export is now real.** Built with `pdfkit` (no headless browser needed). Found and fixed a genuine bug during verification: the ₹ symbol and ≥ character rendered as garbled glyphs under pdfkit's standard Helvetica font (which only supports WinAnsiEncoding, not those Unicode characters) — switched to "Rs." and "60+" instead. Verified three independent ways: `qpdf --check` (structural validity), `pdftotext` (correct text content), and a rendered PNG (visual correctness). `GET /reports/:id/pdf` and the "Download PDF" button both work.
- **Razorpay webhook → domain record mapping is now real**, not just received-and-logged. `payment.*`, `refund.*`, and `payout.*` events map into actual `Payment`/`Refund`/`Payout` records (idempotent via new `razorpayPaymentId`/`razorpayRefundId`/`razorpayPayoutId` unique fields). The pure status/method translation logic was extracted into `financial-engine/razorpayMapping.ts` specifically so it could be unit-tested without a database — 7 new passing tests.
- **Financial thresholds are now genuinely admin-editable**, not fixed constants. Added a `SystemSetting` table; the minimum-liquidity threshold and payout-approval threshold can be changed from Settings (Admin-only) and take effect immediately across cash-flow forecasting, risk scoring, anomaly detection, and payout approval — all 5 call sites that previously imported a hardcoded constant were refactored to read the dynamic value.

Test count after this round: **34 passing, 5 gracefully skipped** (up from 27).

**Since the first pass through all 18 phases, an audit found and fixed:**
- The Dashboard was still showing static Phase-1 demo numbers — now pulls live from cash-flow, risk, reconciliation, and decision endpoints
- The payout liquidity check (spec §14) was stubbed as "depends on Phase 7" even after Phase 7 was built — now performs a real check against current liquidity before releasing a payout
- No automatic link existed between the anomaly engine and the AI Decision Center — the architecture diagram's `DETECT ANOMALY → ASK CLAUDE → CREATE DECISION` loop was open. Now, after each anomaly-detection sweep, open HIGH/CRITICAL anomalies with no existing decision are sent to Claude for a structured recommendation, which becomes a real `Decision` (and its `Approval`) automatically. No-ops cleanly if `ANTHROPIC_API_KEY` isn't set.
- No `ErrorBoundary` existed anywhere in the client (explicitly listed in the spec's component library) — added, wrapping both the whole app and each routed page individually, so one broken page can't white-screen the sidebar/nav
- `CLAUDE_MODEL` was a real, used environment variable but wasn't documented in `.env.example`
- **A real RBAC gap**: `POST /api/ai/chat` had no role restriction, and the AI's `create_financial_decision`/`request_human_approval` tools called their services directly with no permission check — meaning a VIEWER or AUDITOR (who should be strictly read-only) could ask the AI Controller to create a real Decision + Approval, bypassing the same restriction correctly enforced on the equivalent REST routes. Fixed with a `requireRole()` check inside the tool executors themselves, verified with both an isolated logic test (7/7 pass) and a Prisma-dependent integration test (currently skips gracefully in this sandbox, will run for real — 4 more passing tests — once you've done `prisma generate`)
- `npm run lint` was defined in both `package.json` files but **no ESLint config existed at all** — added working configs for both client (TypeScript + React Hooks) and server (TypeScript), plus the missing plugin dependencies. Client currently reports 1 harmless stylistic warning; server reports zero issues.

## What Phase 1 includes

**Client** (`client/`) — React + Vite + TypeScript + Tailwind
- Routing for all 18 product pages (`react-router-dom`)
- `AppLayout` shell: sidebar navigation, topbar (search, date range, TEST
  MODE indicator, notifications, user menu)
- Working `Login` UI (auth wiring lands in Phase 3)
- Working `Dashboard` UI with KPI cards and an AI priority panel, populated
  with representative static data (backend wiring lands in Phase 12)
- Reusable component primitives: `KPICard`, `SeverityBadge`, `PageHeader`,
  `PhasePendingPage`
- `TanStack Query` provider wired up for future data fetching
- Design tokens (CSS variables) for a professional fintech look, dark-mode
  ready

**Server** (`server/`) — Node.js + TypeScript + Express + Prisma
- Express app with `helmet`, `cors`, rate limiting, JSON body parsing,
  request logging
- Centralized error-handling middleware (`AppError`, Zod validation errors,
  no stack traces leaked outside development)
- Environment validation via Zod (`src/config/env.ts`) — the app tells you
  exactly what's misconfigured instead of failing silently
- `GET /api/health` — reports whether Claude and Razorpay are configured,
  so the app self-reports demo-mode vs. integrated-mode
- Prisma configured against PostgreSQL, with a minimal `User`/`UserRole`
  model (full financial schema arrives in Phase 2)
- Folder structure for every planned service, controller, route,
  integration, and job, ready to be filled in phase by phase

**Infra**
- `docker-compose.yml` — Postgres 16 + Redis 7 for local development
- `.env.example` — every variable the app will need, with safe defaults and
  comments on what's optional
- The app is designed to run with **zero external credentials**: without
  `ANTHROPIC_API_KEY` or Razorpay keys, it runs entirely on synthetic data.

## Folder structure

```
ai-finance-controller/
  client/
    src/
      components/    KPICard, SeverityBadge, PageHeader, PhasePendingPage
      layouts/       AppLayout, Sidebar, Topbar
      pages/         Dashboard, Login, Transactions, Settlements, ... (18 pages)
      hooks/ services/ api/ types/ utils/ charts/ forms/ context/  (scaffolded, empty)
  server/
    src/
      config/        env.ts, prisma.ts
      middleware/     errorHandler.ts
      routes/        index.ts, health.routes.ts
      controllers/ services/ repositories/ validators/ ai/ integrations/
      financial-engine/ jobs/ webhooks/ utils/ types/  (scaffolded, empty)
    prisma/
      schema.prisma  minimal User model (Phase 2 adds full schema)
      seed.ts        placeholder (Phase 2 adds synthetic data generator)
  docs/
  .env.example
  docker-compose.yml
  docker-compose infra: Postgres 16, Redis 7
  README.md
```

## Running it

### 1. Install dependencies

```bash
cd client && npm install
cd ../server && npm install
```

### 2. Start infrastructure (Postgres + Redis)

```bash
docker compose up -d
```

> If you don't have Docker available, point `DATABASE_URL` in `server/.env`
> at any reachable PostgreSQL instance, and `REDIS_URL` at any reachable
> Redis instance.

### 3. Configure environment

```bash
cp .env.example server/.env
cp .env.example client/.env
```

Edit values as needed. `ANTHROPIC_API_KEY`, `RAZORPAY_KEY_ID`,
`RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET` can all be left blank
for now — the app runs on synthetic data and reports `not_configured`
status via `/api/health` when they're unset.

### 4. Generate the Prisma client & run migrations

```bash
cd server
npm run prisma:generate
npm run prisma:migrate
```

The schema has evolved across this build (most recently: `SystemSetting`
for editable thresholds, and `razorpayPaymentId`/`razorpayRefundId`/
`razorpayPayoutId` unique fields for idempotent webhook mapping). If you
ran `migrate` at an earlier point in this project's history, run it again
— Prisma will generate the incremental migration for you.

### 5. Run the app

In three terminals:

```bash
# terminal 1 - API server
cd server && npm run dev     # http://localhost:4000

# terminal 2 - background worker (reconciliation sweeps, anomaly detection,
# risk calculation, webhook processing all run here, not in the API process)
cd server && npm run worker

# terminal 3 - client
cd client && npm run dev     # http://localhost:5173
```

### 6. Run the automated test suite

```bash
cd server && npm run test
```

This runs 27 unit tests against the pure calculation logic (reconciliation
matching rules, anomaly detection rules, cash-forecast bucketing) — these
don't need a database and are the fastest way to confirm the core financial
logic is intact after any change. A 4th test file (AI tool RBAC enforcement)
will skip gracefully until you've run `prisma generate` — once you have, it
runs for real and you should see 31 passing tests total.

Visit `http://localhost:5173` — you'll land on `/login`, then `/dashboard`
after signing in with any of the demo accounts shown on screen
(`finance@demo.local`, `manager@demo.local`, `auditor@demo.local` — real
credential checking arrives in Phase 3).

Check `http://localhost:4000/api/health` to confirm the API is up and see
Claude/Razorpay configuration status.

## Next step

Phase 2 — Database: full Prisma schema (Payment, Settlement, Refund,
Dispute, Payout, Vendor, Invoice, FinancialEvent, Anomaly, RiskAssessment,
Decision, Approval, AIConversation, AuditLog, WebhookEvent, Report, etc.)
plus the synthetic data generator (50k payments, 3k settlements, 800
refunds, and so on, per the product spec) and seed script.
