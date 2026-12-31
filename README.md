# LineBalance

**Find the slowest sewing operation and replan when an operator is absent.**

Built by **StarkSolutions** for **SEU CS Spark 2026**.

| | |
|---|---|
| Domain | A: SDG 8, Decent Work and Economic Growth |
| UN target | 8.2: higher productivity through technology and innovation |
| Intended users | Line supervisors, time-study operators and admins in small and mid-sized garment factories in Bangladesh |
| Live app | `https://line-balance-opal.vercel.app` |
| Documentation page | `https://line-balance-opal.vercel.app/docs` |
| Demo video | `https://youtu.be/W5azMXkIpX8` |

## Problem

A sewing line can only produce as fast as its slowest operation. When an operator is absent, the supervisor must rearrange work quickly. Our assumption, not yet confirmed with a factory, is that many smaller factories do this from experience without timing data.

Line-balancing software already exists. LineBalance aims to be simpler: phone-based timing, Bangla screens and skill-aware suggestions.

## Features

- Role-based login with stateless signed tokens (`HMAC-SHA256`) checked on Next.js API Route Handlers
- Line setup: create/rename/delete lines, operations, machine types, editable operator codes, primary-skill markers, and user account management
- Phone stopwatch and manual entry for cycle times with recent timing log & undo
- Station time chart toggling between raw operation times (with single-skilled risk warnings) and effective post-replan station times
- Attendance, daily target and takt time
- Suggested assignment with reasons, estimated output before and after, and persisted plan decision history
- Supervisor can accept, edit or reject a suggestion
- Bangla and English toggle, works on mobile phones

## Demo logins

Password for all accounts: `demo123`

| Role | Email | Can do |
|---|---|---|
| Admin | `admin@demo.test` | Set up lines, operations, operators and skills |
| Line supervisor | `supervisor@demo.test` | Mark attendance, set target, run and decide plans |
| Time-study operator | `timer@demo.test` | Record cycle times |

## Try it in one minute

1. Log in as the supervisor (`supervisor@demo.test` / `demo123`).
2. Click **Suggest a plan**. With the starting sample data, output goes from 60 to 80 pieces per hour.
3. Untick **OP-05** and click **Suggest a plan** again. Cuff and Hem are combined under one operator.

The demo is shared, so saved changes by other visitors may change these numbers.

## Simulated data

All lines, operators, skills and timings are **made up**. No real factory or personal data is used. Output figures are **estimates**, not measured results.

## Calculations

| Measure | Formula |
|---|---|
| Observed time | Average of recorded timings |
| Standard time | Observed time × performance rating × (1 + allowance) |
| Takt time | Available working time ÷ required pieces |
| Capacity per hour | 3600 ÷ longest station time in seconds |
| Balance rate | Total standard time ÷ (operators × longest station time) × 100 |

"Before" means each present operator stays on their main (first) skill.

## Suggestion method

The app uses clear rules, **not AI**:

1. Only present operators are used.
2. Operations with the fewest skilled operators are filled first.
3. A neighbouring step with the same machine type can be combined.
4. Spare operators help the bottleneck if they have the skill and a machine is free.
5. If no valid plan exists, the app names the uncovered operation.

It finds a workable plan, not always the best one.

## Setup (Local & Vercel + Supabase Cloud)

Requirements: Node.js 20 or newer.

### 1. Supabase Cloud Setup

1. Create a free project on [Supabase](https://supabase.com/).
2. Open the **SQL Editor** and run `supabase/schema.sql` to create the relational tables and enable Row Level Security (RLS).
3. Run `supabase/seed.sql` in the SQL Editor to insert the 3 demo accounts and synthetic "Demo shirt line (made-up data)".

### 2. Local Development

```bash
git clone https://github.com/git-mahmud/LineBalance.git
cd LineBalance
npm ci
cp .env.example .env.local
# Fill NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY, AUTH_SECRET in .env.local
npm run dev
```

Open `http://localhost:3000` (or `http://localhost:3000/docs`).

| Variable | Needed | Purpose |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Required for Supabase | Supabase Cloud project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Required for Supabase | Supabase public anon key (RLS blocks direct table access) |
| `SUPABASE_SERVICE_ROLE_KEY` | Required for Supabase | Server-only key used exclusively in Next.js Route Handlers |
| `AUTH_SECRET` | Recommended | Secret used to sign stateless HMAC-SHA256 session tokens |

If Supabase env variables are omitted locally, the app falls back to an in-memory seeded store for quick local evaluation and automated tests.

### 3. Deploy on Vercel (Free Hobby Tier)

1. Import the GitHub repository in Vercel (framework preset: **Next.js**).
2. Add `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, and `AUTH_SECRET` in Vercel **Project Settings -> Environment Variables**.
3. Deploy.

No keys or private credentials are stored in this repository. The demo password is public on purpose.

## Tests

```bash
npm test
```

The tests run in isolated in-memory mode against synthetic seed data and cover:
- Worked example (`60` pieces before, `80` after, `77.8%` balance rate)
- Absent operator exclusion and adjacent step combination
- Missing skill warning (`"Collar"`)
- Rejected zero or negative timings (`400`)
- Role-based access control (`401` unauthenticated, `403` wrong role)
- End-to-end supervisor attendance, replanning, and plan acceptance API flow

## Project structure

```
src/app/             Next.js App Router pages (/, /docs) and API Route Handlers (/api/*)
src/components/      Bilingual interactive React client UI
src/lib/             Balancing rules (logic.js), stateless auth (auth.js), Supabase/memory store (store.js)
supabase/            schema.sql (tables + RLS) and seed.sql (synthetic demo data)
docs/                Detailed project tracker documentation (PROJECT_TRACKER.md)
app.test.js          Automated unit & API tests
```

## Third-party libraries and services

| Item | Version | Use |
|---|---|---|
| Next.js | ^16.5.3 | Full-stack web framework, App Router UI and serverless API Route Handlers |
| React / React DOM | ^19.3.1 | Frontend UI components |
| `@supabase/supabase-js` | ^2.121.0 | Server-side client for Supabase Cloud PostgreSQL |
| Supabase Cloud | hosted service | Managed PostgreSQL database and Row Level Security (RLS) |
| Vercel | hosted service | Free-tier HTTPS deployment and serverless hosting |

No external AI APIs, datasets or UI kits are used. The colour palette (posted by Uxintace) and a "Donezo" dashboard design image were used as visual references.

## AI tool disclosure

| Tool | What the tool did |
|---|---|
| Claude (Anthropic) | Helped draft the product specification; wrote the initial Express backend, calculation rules, tests and documentation; designed the frontend; wrote the faster data loading and sample-product SQL; helped edit the demo video |
| Antigravity / Gemini | Migrated the backend to Next.js App Router Route Handlers, designed the Supabase Cloud schema & RLS security, ported the frontend to React, updated tests, and authored `docs/PROJECT_TRACKER.md` |
| ElevenLabs | AI voice-over for the demo video |

**What our team did:** the idea (Hafizur Rahman); deployment, Supabase/Vercel setup and testing (Md. Fahad Faisal); frontend and backend work with the AI help described above, the logo and the demo video (Mahmudur Rahman).

## Limitations

- Results depend on accurate timings and skill records.
- Fatigue, machine breakdowns, rework and material delays are not modelled.
- Estimated capacity can differ from real output.
- No login rate limiting is implemented in this version.
- The app has not been tested in a real factory.

## Team

| Name | Role |
|---|---|
| Mahmudur Rahman | Frontend, backend, video, logo |
| Md. Fahad Faisal | Deployment, database, testing |
| Hafizur Rahman | Idea |

## License

MIT. See [LICENSE](LICENSE).
