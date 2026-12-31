# LineBalance
LineBalance helps garment line supervisors find the slowest sewing operation and replan when operators are absent. Built by StarkSolutions for SEU CS Spark 2026 (SDG 8.2).

## Run
1. Install Node.js 20 or newer.
2. `npm install`
3. `npm start`, then open http://localhost:3000
4. Tests: `npm test`

Set `DATABASE_URL` (PostgreSQL) to keep data after restarts. Without it, data is kept in memory.

## Demo logins (password `demo123`)
admin@demo.test, supervisor@demo.test, timer@demo.test

## Files
`server.js` API and role checks, `logic.js` calculations and rules, `seed.js` made-up sample data, `public/` web pages.

## Libraries
Express, pg.

## AI use
Claude helped draft the specification and write the code, design and tests.

## Limitations
Results depend on correct timings and skills. Fatigue, breakdowns, rework and delays are not modelled. No user management screen. Full details at `/docs`.
