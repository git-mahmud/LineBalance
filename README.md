# LineBalance

**Find the slowest sewing operation and replan when an operator is absent.**

Built by **StarkSolutions** for **SEU CS Spark 2026**.

| | |
|---|---|
| Domain | A: SDG 8, Decent Work and Economic Growth |
| UN target | 8.2: higher productivity through technology and innovation |
| Intended users | Line supervisors, time-study operators and admins in small and mid-sized garment factories in Bangladesh |
| Live app | `ADD_RENDER_LINK` |
| Documentation page | `ADD_RENDER_LINK/docs` |
| Demo video | `ADD_VIDEO_LINK` |

## Problem

A sewing line can only produce as fast as its slowest operation. When an operator is absent, the supervisor must rearrange work quickly. Our assumption, not yet confirmed with a factory, is that many smaller factories do this from experience without timing data.

Line-balancing software already exists. LineBalance aims to be simpler: phone-based timing, Bangla screens and skill-aware suggestions.

## Features

- Login with three roles, checked on the server
- Line setup: operations, machine types, operators and skills
- Phone stopwatch for cycle times (the app asks for at least 3 per operation)
- Station time chart with the bottleneck highlighted
- Attendance, daily target and takt time
- Suggested assignment with reasons, and estimated output before and after
- Supervisor can accept, edit or reject a suggestion
- Bangla and English, works on phones

## Demo logins

Password for all accounts: `demo123`

| Role | Email | Can do |
|---|---|---|
| Admin | `admin@demo.test` | Set up lines, operations, operators and skills |
| Line supervisor | `supervisor@demo.test` | Mark attendance, set target, run and decide plans |
| Time-study operator | `timer@demo.test` | Record cycle times |

## Try it in one minute

1. Log in as the supervisor.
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

## Setup

Requirements: Node.js 20 or newer.

```bash
git clone https://github.com/git-mahmud/LineBalance.git
cd LineBalance
npm ci
npm start
```

Open `http://localhost:3000`.

| Variable | Needed | Purpose |
|---|---|---|
| `DATABASE_URL` | Optional | PostgreSQL connection. Without it, data resets when the server restarts. |
| `PORT` | Optional | Server port (default 3000) |

No keys or private credentials are stored in this repository. The demo password is public on purpose.

## Tests

```bash
npm test
```

The tests cover the worked example (60 before, 80 after), an absent operator, a missing skill, rejected zero or negative timings and blocked access for the wrong role.

## Project structure

```
server.js      API, login and role checks
logic.js       Calculations and suggestion rules
seed.js        Made-up sample data
app.test.js    Tests
public/        Web app and /docs page
```

## Third-party libraries and services

| Item | Version | Use |
|---|---|---|
| Express | 5.3.0 | Web server and API |
| node-postgres (`pg`) | 8.23.1 | PostgreSQL connection |
| Render | hosted service | Deployment and database |

No external APIs, datasets or UI kits are used. The colour palette (posted by Uxintace) and a "Donezo" dashboard design image were used as visual references.

## AI tool disclosure

| Tool | What the tool did |
|---|---|
| Claude (Anthropic) | Helped draft the product specification; wrote the backend, calculation rules, tests and documentation; redesigned and extended the frontend; helped with video editing |
| ElevenLabs | AI voice-over for the demo video |

**What our team did:** the idea (Hafizur Rahman); deployment, database setup and testing (Md. Fahad Faisal); frontend and backend work with the AI help described above, the logo and the demo video (Mahmudur Rahman).

## Limitations

- Results depend on accurate timings and skill records.
- Fatigue, machine breakdowns, rework and material delays are not modelled.
- Estimated capacity can differ from real output.
- Users can be managed through the API only; there is no screen for it.
- Login sessions end when the server restarts, and there is no login rate limit.
- The app has not been tested in a real factory.

## Team

| Name | Role |
|---|---|
| Mahmudur Rahman | Frontend, backend, video, logo |
| Md. Fahad Faisal | Deployment, database, testing |
| Hafizur Rahman | Idea |

## License

MIT. See [LICENSE](LICENSE).
