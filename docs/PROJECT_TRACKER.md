# LineBalance — Detailed Project Tracker & Migration Documentation

> **Team:** StarkSolutions · **Event:** SEU CS Spark 2026 (Round 1 Preliminary)  
> **Domain:** Domain A — SDG 8 (Decent Work and Economic Growth) · **UN Target:** 8.2  
> **Target Stack:** Next.js (Full-Stack App Router) + Supabase Cloud (PostgreSQL & Security) + Vercel (Free Hobby Tier)  
> **Hard Submission & Commit Cutoff:** 31 December 2026, 6:00 PM BST (UTC+6)

---

## 1. Executive Summary & Architecture Shift

| Aspect | Current Baseline (`main` @ `c13c595`) | Target Production Architecture |
|---|---|---|
| **Backend Runtime** | Express `5.3.0` (`server.js`) long-lived Node server | Next.js App Router Route Handlers (`src/app/api/**/route.ts` or `.js`) on Vercel Serverless |
| **Frontend** | Static `public/index.html` (vanilla JS/CSS) + `public/docs.html` | Next.js React App (`src/app/page.tsx`, `src/app/docs/page.tsx`) preserving existing UI, EN/BN toggle, and mobile layout |
| **Database** | Optional single-row `app_state (id, data jsonb)` via `pg` or in-memory fallback | **Supabase Cloud (Managed PostgreSQL)** with normalized relational tables (`lines`, `operations`, `operators`, `operator_skills`, `timings`, `plans`, `users`) |
| **Auth & Sessions** | In-memory `Map()` tokens + `scrypt` hashes (lost on restart/serverless cold start) | **Stateless Signed Session / Supabase Auth + HTTP-only Cookie or Bearer JWT** verified server-side on every Route Handler |
| **Security** | Server-side `allow(...roles)` middleware only | **Defense in depth:** Server-side RBAC in Next.js Route Handlers + **Supabase Row Level Security (RLS)** + strict Zod/schema validation + env-only secrets |
| **Hosting** | Render (planned/placeholder) | **Vercel (Free Hobby Tier)** with automatic HTTPS & GitHub CI |

---

## 2. Deliverable & Compliance Status Dashboard

| Requirement (SEU CS Spark 2026) | Status | Target / Evidence | Notes |
|---|---|---|---|
| Fresh GitHub Repo & Progressive Commits | `[x]` Active | `https://github.com/git-mahmud/LineBalance` | Must freeze all commits by **31 Dec 2026, 6:00 PM BST** |
| Core Balancing Logic (`logic.js`) | `[x]` Verified | 4/4 `node --test` passing | Keep pure JS/TS module (`60 -> 80` pieces/hr, `77.8%` balance) |
| Next.js Full-Stack Migration | `[x]` Done | `src/app/` + `src/app/api/` | Merged via PR #10 (`f71fdc1`) |
| Supabase Cloud DB + RLS Security | `[x]` Done | Supabase project + `supabase/schema.sql` | Verified live (`storage: supabase`, `dbReachable: true`) |
| Frontend Adaptation + EN/BN Parity | `[x]` Done | `src/components/LineBalanceClient.jsx` | Preserved UI, stopwatch, chart, attendance, plan edit/accept/reject |
| Working `/docs` Route (Live Site) | `[x]` Done | `src/app/docs/page.jsx` | Overview, setup, 3 demo logins, libraries, AI disclosure, limitations |
| Demo Logins (All 3 Roles) | `[x]` Verified | `admin@demo.test`, `supervisor@demo.test`, `timer@demo.test` (`demo123`) | Verified live against Supabase Cloud |
| Vercel Free Live HTTPS Deployment | `[~]` Deployed (needs latest push) | `https://<project>.vercel.app` | User deployed; push latest `/api/health` + `/api/demo/reset` & test incognito |
| Automated Tests & Security Check | `[x]` Verified | `npm test` (`6/6`) + `npm run build` | No secrets committed; `.env.*` gitignored |
| Demo Video (<= 3:00 min, Public) | `[ ]` Pending | YouTube or Google Drive URL | Label all data as made-up/simulated |
| Official Portal Submission | `[ ]` Pending | `https://csspark.ieeecsseu.org/` | Team Leader submits once with exact final commit ID |

---

## 3. Master Work Breakdown & Phase Tracker

> Status legend: `[ ]` Not Started · `[~]` In Progress · `[x]` Done · `[!]` Blocked / Cut if short on time

### Phase 0 — Baseline Audit & Cloud Provisioning
- [x] **P0.1** Audit existing repository (`server.js`, `logic.js`, `seed.js`, `app.test.js`, `public/index.html`, `public/docs.html`, `README.md`)
- [x] **P0.2** Verify baseline tests pass (`npm test` -> 4/4 passed)
- [x] **P0.3** Create free **Supabase Cloud** project and record `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (keep strictly out of git)
- [x] **P0.4** Create/link free **Vercel** project to `git-mahmud/LineBalance` GitHub repository and verify empty/preview deployment pipeline

### Phase 1 — Supabase Cloud Database & Security Setup
- [x] **P1.1** Write `supabase/schema.sql` with normalized tables:
  - `app_users` (`id`, `name`, `email`, `password_hash`, `role`, `created_at`)
  - `lines` (`id`, `name`, `hours`, `target`, `rating`, `allowance`, `created_at`)
  - `operations` (`id`, `line_id`, `seq_order`, `name`, `machine`, `machines`, `created_at`)
  - `operators` (`id`, `line_id`, `code`, `present`, `created_at`)
  - `operator_skills` (`operator_id`, `operation_id`, `skill_order`) — *preserves main/first skill order for `before()` calculation!*
  - `timings` (`id`, `line_id`, `operation_id`, `operator_id`, `seconds`, `recorded_at`, `recorded_by`)
  - `plans` (`id`, `line_id`, `stations_json`, `missing_json`, `before_json`, `after_json`, `target`, `takt`, `status`, `decided_by`, `decided_at`, `created_at`)
- [x] **P1.2** Enable **Row Level Security (RLS)** on every Supabase table (`ALTER TABLE ... ENABLE ROW LEVEL SECURITY`)
- [x] **P1.3** Configure RLS policies:
  - Public `anon` key has **no direct write/read access** to sensitive user credentials (`password_hash`) or unauthenticated tables.
  - All mutations go through Next.js server-side Route Handlers using `SUPABASE_SERVICE_ROLE_KEY` (or verified Supabase Auth JWT claims) with explicit role checks.
- [x] **P1.4** Write `supabase/seed.sql` (and/or idempotent `/api/health` or `npm run seed` script) inserting the synthetic "Demo shirt line (made-up data)" and the 3 demo users (`admin@demo.test`, `supervisor@demo.test`, `timer@demo.test`).
- [x] **P1.5** Verify worked example baseline data in Supabase: `Collar (30s)`, `Sleeve (45s)`, `Side seam (60s)`, `Cuff (40s)`, `Hem (35s)` with 3 samples each, `OP-01`..`OP-06` skills, `hours=8`, `target=600`.

### Phase 2 — Next.js Backend & Stateless Auth Migration
- [x] **P2.1** Initialize Next.js (App Router, JS or TypeScript, ESLint) alongside/replacing Express `server.js`
- [x] **P2.2** Port `logic.js` to `src/lib/logic.js` (or `.ts`) cleanly with zero breaking changes to `avg`, `standard`, `measure`, `before`, `suggest`, `valid`
- [x] **P2.3** Create Supabase server client (`src/lib/supabaseServer.js`) reading `process.env.NEXT_PUBLIC_SUPABASE_URL` and `process.env.SUPABASE_SERVICE_ROLE_KEY` (server-only)
- [x] **P2.4** Implement stateless auth helper (`src/lib/auth.js`):
  - Option A (Recommended): **Stateless HMAC-SHA256 / JWT signed token** (`AUTH_SECRET` env var) + `scrypt` password hash verification against `app_users` (keeps exact `POST /api/login` `{ email, password } -> { token, role }` contract and zero email-confirmation friction for judges!)
  - Option B: Supabase Auth (`supabase.auth.signInWithPassword`) with pre-confirmed demo accounts + `user_metadata.role`
  - Enforce `requireRole(req, ...roles)` returning `401` if unauthenticated and `403` if wrong role
- [x] **P2.5** Implement Next.js API Route Handlers matching the agreed API contract (see Section 4):
  - `POST /api/login`
  - `GET / POST /api/users`
  - `GET / POST /api/lines`
  - `GET /api/lines/[id]`
  - `PUT /api/lines/[id]/setup`
  - `POST /api/timings`
  - `PUT /api/lines/[id]/attendance`
  - `POST /api/lines/[id]/plan`
  - `PATCH /api/plans/[id]`
  - `GET /api/health` (optional DB connectivity check for verification)
- [x] **P2.6** Add a "Reset Demo Data" endpoint (`POST /api/demo/reset`, admin-only) and Admin UI button so shared demo tests remain repeatable if judges edit data

### Phase 3 — Frontend Adaptation & `/docs` Page
- [x] **P3.1** Preserve visual design tokens (`#0F2A1D`, `#375534`, `#6B9071`, `#AEC3B0`, `#E3EED4`, `#eef2ea`), Donezo-inspired layout, and SVG/PNG logo
- [x] **P3.2** Build Next.js App Router pages & client components:
  - `/` (`src/app/page.tsx`): Login screen (with visible demo credentials + quick-fill demo role buttons optional) & Role-gated Dashboard
  - `/docs` (`src/app/docs/page.tsx`): Complete live documentation page matching competition rubric
- [x] **P3.3** Migrate/adapt interactive frontend modules to talk to Next.js `/api/*` and persist token safely (e.g., `sessionStorage` or HTTP-only cookie + header):
  - Summary KPI cards (Slowest task, Standard time, Operators present, Pieces per hour)
  - Product/Line selector dropdown
  - Bottleneck station time bar chart (highlighting slowest station)
  - **Admin view**: Add product, line parameters (`hours`, `rating`, `allowance`), tasks CRUD, operator & skill checkboxes, save changes
  - **Time-study operator view**: Task + operator selectors, live 0.1s precision stopwatch, save timing (`> 0` and `<= 3600` validation)
  - **Line supervisor view**: Attendance checkboxes, daily target input, "Suggest a plan", before/after comparison, takt time check, editable assignment dropdowns, Accept / Reject plan
- [x] **P3.4** Preserve **Bangla (`বাংলা`) / English** language toggle across all labels, messages, and dynamic plan reasons
- [ ] **P3.5** Verify mobile viewport responsiveness (`360px`–`480px` small phone screen — all main actions usable without horizontal clipping)

### Phase 4 — Testing, Verification & Security Audit
- [x] **P4.1** Update/expand automated test suite (`npm test`) covering:
  - Worked example: `60` pieces/hr before, `80` pieces/hr after, `77.8%` balance rate
  - Absent operator (`OP-05`) is never assigned; Cuff + Hem combined
  - Missing skill (`OP-01` absent) returns clear `missing: ["Collar"]` warning and no invalid plan
  - Zero or negative timing (`0`, `-5`) rejected with HTTP `400`
  - Wrong role (`timer` calling `POST /api/lines`, or `supervisor` calling `/setup`) rejected with HTTP `403`
  - Unauthenticated API call rejected with HTTP `401`
- [x] **P4.2** Run `npm test` (`6/6`) and `npm run build` locally with zero errors (note: ESLint script is optional/not configured)
- [x] **P4.3** Security & Compliance Audit:
  - Verify `git status` and `git diff` contain zero secrets, `.env*` files, or service role keys
  - Verify Supabase RLS is enabled on all tables
  - Verify all demo data is synthetic/made-up (`OP-01`..`OP-06`, no real factory/NID/phone numbers)

### Phase 5 — Vercel Free Deployment & Production Smoke Test
- [ ] **P5.1** Set Environment Variables in Vercel Dashboard (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `AUTH_SECRET`) for Production & Preview
- [ ] **P5.2** Deploy to Vercel and confirm live HTTPS URL loads cleanly
- [ ] **P5.3** Incognito / Signed-Out Smoke Test on live Vercel URL:
  - Log in as `admin@demo.test` -> view/edit line setup -> verify persistence across page reload (confirming Supabase Cloud works)
  - Log in as `timer@demo.test` -> record a timing -> verify chart updates & persists
  - Log in as `supervisor@demo.test` -> run "Suggest a plan" (60 -> 80), untick `OP-05` and re-run, accept plan, verify persistence
  - Open `/docs` while signed out -> verify all sections render cleanly
  - Test on mobile device / DevTools `375x667` viewport

### Phase 6 — Final Documentation, Demo Video & Submission (Before 6:00 PM BST)
- [ ] **P6.1** Update `README.md` with:
  - Live Vercel HTTPS link, `/docs` link, Demo Video link
  - Exact setup & run instructions (`npm ci`, env vars `.env.example`, `npm run dev`, `npm test`)
  - Updated Third-Party Libraries & Services table (Next.js, React, `@supabase/supabase-js`, Vercel, Supabase Cloud)
  - Updated AI Tool Disclosure (separating AI assistance vs team contributions)
  - Updated Limitations section
- [ ] **P6.2** Sync `src/app/docs/page.tsx` with `README.md` disclosures & demo credentials
- [ ] **P6.3** Record & upload <= 3:00 min Demo Video (Public YouTube or Google Drive) showing live Vercel deployment, problem, stopwatch, bottleneck, absent-operator replanning, and clearly labeling simulated data
- [ ] **P6.4** Make GitHub repository **Public**, push final commit **before 31 Dec 2026, 6:00 PM BST**, copy exact commit SHA
- [ ] **P6.5** Team Leader submits once on `https://csspark.ieeecsseu.org/` (Domain A, UN Target 8.2, all links & credentials verified)

---

## 4. API Route Contract & Migration Matrix

| Route | Method | Allowed Roles | Current (`server.js`) | Target Next.js Handler (`src/app/api/...`) | Supabase Tables Touched |
|---|---|---|---|---|---|
| `/api/login` | `POST` | Everyone | `sessions.set(token, user)` | `src/app/api/login/route.ts` (returns signed stateless token + sets cookie optional) | `app_users` |
| `/api/users` | `GET`, `POST` | `admin` | Reads/pushes in-memory `users` + `save()` | `src/app/api/users/route.ts` | `app_users` |
| `/api/lines` | `GET` | All signed in | Maps `state.lines` | `src/app/api/lines/route.ts` | `lines` |
| `/api/lines` | `POST` | `admin` | Pushes new line + `save()` | `src/app/api/lines/route.ts` | `lines` |
| `/api/lines/[id]` | `GET` | All signed in | `view(findLine(id))` | `src/app/api/lines/[id]/route.ts` | `lines`, `operations`, `operators`, `operator_skills`, `timings` |
| `/api/lines/[id]/setup` | `PUT` | `admin` | Replaces ops & operators + `save()` | `src/app/api/lines/[id]/setup/route.ts` | `lines`, `operations`, `operators`, `operator_skills`, `timings` |
| `/api/timings` | `POST` | `timer` | Validates `(0, 3600]`, pushes sample + `save()` | `src/app/api/timings/route.ts` | `operations`, `operators`, `timings` |
| `/api/lines/[id]/attendance` | `PUT` | `supervisor` | Updates `p.present` + `save()` | `src/app/api/lines/[id]/attendance/route.ts` | `operators` |
| `/api/lines/[id]/plan` | `POST` | `supervisor` | Runs `before()` & `suggest()` + `measure()` | `src/app/api/lines/[id]/plan/route.ts` | `lines`, `operations`, `operators`, `operator_skills`, `timings`, `plans` |
| `/api/plans/[id]` | `PATCH` | `supervisor` | Validates `valid()`, sets `accepted`/`rejected` | `src/app/api/plans/[id]/route.ts` | `plans`, `lines`, `operations`, `operators`, `operator_skills` |

---

## 5. Supabase Database Schema & Security Design

### Relational Tables (replacing single JSONB blob)
1. **`app_users`**: `id (serial PK)`, `name`, `email (unique)`, `password_hash`, `role ('admin' | 'supervisor' | 'timer')`, `created_at`
2. **`lines`**: `id (serial PK)`, `name`, `hours (numeric)`, `target (int)`, `rating (numeric)`, `allowance (numeric)`, `created_at`
3. **`operations`**: `id (serial PK)`, `line_id (FK -> lines.id ON DELETE CASCADE)`, `seq_order (int)`, `name`, `machine`, `machines (int)`
4. **`operators`**: `id (serial PK)`, `line_id (FK -> lines.id ON DELETE CASCADE)`, `code`, `present (boolean)`
5. **`operator_skills`**: `operator_id (FK -> operators.id ON DELETE CASCADE)`, `operation_id (FK -> operations.id ON DELETE CASCADE)`, `skill_order (int)`, `PRIMARY KEY (operator_id, operation_id)`  
   *(Note: `skill_order` is critical so `skills[0]` remains deterministic for the `before()` main-skill baseline calculation.)*
6. **`timings`**: `id (serial PK)`, `line_id (FK)`, `operation_id (FK ON DELETE CASCADE)`, `operator_id (FK ON DELETE SET NULL)`, `seconds (numeric CHECK (seconds > 0 AND seconds <= 3600))`, `recorded_at (timestamptz)`
7. **`plans`**: `id (serial PK)`, `line_id (FK ON DELETE CASCADE)`, `stations (jsonb)`, `missing (jsonb)`, `before_metrics (jsonb)`, `after_metrics (jsonb)`, `target (int)`, `takt (numeric)`, `status ('suggested' | 'accepted' | 'rejected')`, `decided_by`, `decided_at`, `created_at`

### Security Layers
- **Database Level (Supabase RLS):** Enable RLS on all 7 tables. Keep no permissive public policies on `app_users` or write tables, preventing direct browser abuse via the public `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
- **Server Level (Next.js Route Handlers):** Verify HMAC-signed session token (or Supabase Auth JWT), enforce role (`admin` / `supervisor` / `timer`), validate all numeric ranges (`seconds > 0`, `machines 1..20`, `hours 1..24`, `rating 50..150`, `allowance 0..100`), and use `SUPABASE_SERVICE_ROLE_KEY` exclusively inside server-side code.
- **Repository Hygiene:** Keep `.env.local` in `.gitignore`. Commit only `.env.example` with empty placeholder keys.

---

## 6. Verification & Test Matrix

| Test ID | Scenario | Expected Result | Verification Type |
|---|---|---|---|
| **T1** | Worked example (`Demo shirt line`) | Before: `60` pcs/hr; After: `80` pcs/hr, `77.8%` balance | Automated (`npm test`) + Live UI |
| **T2** | Absent operator (`OP-05` unticked) | `OP-05` excluded; Cuff + Hem combined cleanly | Automated (`npm test`) + Live UI |
| **T3** | Missing skill (`OP-01` unticked) | Warning names `"Collar"`; no invalid plan saved | Automated (`npm test`) + Live UI |
| **T4** | Invalid timing (`0` or `-5` seconds) | HTTP `400` rejected; not stored in Supabase | Automated (`npm test`) + DB check |
| **T5** | Unauthorized role (`timer` -> `/api/lines` POST) | HTTP `403` Access denied | Automated (`npm test`) + Live UI |
| **T6** | Unauthenticated API call | HTTP `401` Please log in | Automated (`npm test`) |
| **T7** | Stateless persistence across requests | Reloading page after saving timing/plan shows Supabase data | Live Vercel smoke test |
| **T8** | Small phone screen (`375px` width) | Login, stopwatch, chart, attendance, plan usable | Browser DevTools / Phone test |

---

## 7. Risk Register & Time-Boxed Contingency (Deadline: 6:00 PM BST)

| Risk | Impact | Mitigation / Fallback |
|---|---|---|
| **Time overrun during full React rewrite** | High (Missed 6:00 PM cutoff) | Port the existing UI cleanly into 1–2 cohesive Next.js client components (`LineBalanceApp.tsx`) preserving exact DOM structure & CSS first, rather than over-engineering 20 tiny components. |
| **Supabase Auth email verification blocking judges** | High (Tier 2 Compliance zero) | Use `app_users` table + signed stateless token in `/api/login` (or pre-confirm Supabase Auth users via Admin API) so `admin@demo.test`, `supervisor@demo.test`, `timer@demo.test` log in instantly with zero verification. |
| **Vercel cold start / `DATABASE_URL` SSL issues** | Medium | Use `@supabase/supabase-js` over HTTPS (REST/PostgREST) instead of raw TCP `pg` pools so serverless connections never exhaust or fail SSL on Vercel. |
| **Shared demo data altered by judges/visitors** | Low–Medium | Seed deterministic sample data (`Line 1`), and optionally add an Admin "Reset Demo Line" button or keep Line 1 easy to inspect. |
| **Commit pushed after 6:00 PM BST** | Disqualification | Freeze code by **5:15 PM BST**; use 5:15–5:45 PM strictly for final README commit, video upload, repo public toggle, and portal submission. |

---

## 8. Team Ownership & Tier 2 Roadmap

### Tier 1 Real-Workflow Completion Log
- [x] **T1.1** Guard `valid()` against deleted operation IDs (`src/lib/logic.js`)
- [x] **T1.2** Persist and load active accepted plan + decision history (`GET /api/lines/[id]/plans`, `#history`, Station vs Operation chart toggle)
- [x] **T1.3** Timing audit & undo + manual entry (`GET /api/timings`, `DELETE /api/timings/[id]`)
- [x] **T1.4** Admin completeness: editable operator codes, primary skill (`★`) reordering, line rename/delete (`PATCH/DELETE /api/lines/[id]`), and User Accounts UI (`DELETE /api/users/[id]`)
- [x] **T1.5** Single-skilled operation risk badge & supervisor stale-plan attendance notice

### Tier 2 Future Roadmap (Post-Round 1)
- [ ] Offline stopwatch queue (`localStorage`/IndexedDB) with background sync
- [ ] Style templates reused across repeat orders
- [ ] Hourly actual vs. target output log
- [ ] Shift handoff CSV/print export

| Role / Member | Primary Migration Ownership |
|---|---|
| **Backend & Database** (`Md. Fahad Faisal` / Backend lead) | Supabase Cloud provisioning, `schema.sql`, RLS policies, `seed.sql`, Next.js `/api/*` Route Handlers, Vercel env setup, `npm test` |
| **Frontend, Docs & Video** (`Mahmudur Rahman` / Frontend lead) | Next.js UI adaptation (`/` & `/docs`), EN/BN parity, mobile check, `README.md` updates, 3-minute demo video |
| **Domain / QA & Portal Submission** (`Hafizur Rahman` / Team coordination) | Spec verification against T1–T8, final incognito smoke test, official portal submission before 6:00 PM BST |

**Commit Rule:** Commit after every working milestone (`chore: init nextjs`, `feat: supabase schema and rls`, `feat: nextjs api routes and auth`, `feat: frontend and docs page`, `test: verify core rules and api`, `docs: update readme and submission info`). Never commit `.env` or secrets.
