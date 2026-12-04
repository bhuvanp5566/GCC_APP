# GCC Skills: trainer management and scheduling

Next.js 15 + Supabase (Postgres, Auth, row-level security). Mobile-friendly web app (installable as a PWA).

Design docs: [`../docs/data-model.md`](../docs/data-model.md) · Dummy data: [`../data/GCC_Dummy_Data.xlsx`](../data/GCC_Dummy_Data.xlsx)

## Run locally

Needs Node 20+, Python 3, and **Docker Desktop running** (local Supabase runs in Docker).

```powershell
npm install
npx supabase start          # first run downloads images (several minutes)
npx supabase status         # copy API URL + anon/publishable key
copy .env.example .env.local   # then paste the key into .env.local
npx supabase db reset       # applies migrations + seed (dummy data and demo logins)
npm run dev                 # http://localhost:3000
```

Demo logins are listed on the login page. Their shared password is in `scripts/xlsx_to_seed.py` (`DEMO_PASSWORD`, local only).

## Hosted Supabase

- **New project:** `npm run seed -- --hosted` writes `supabase/hosted_setup.sql` (all migrations + data). Paste it into SQL Editor once.
- **Existing project:** when a new file appears in `supabase/migrations/`, paste just that file into SQL Editor and run it. Do this **before** deploying app code that depends on it, otherwise pages that use the new tables or views fail until the migration runs.

## Useful commands

| Command | What it does |
|---|---|
| `npm run test:db` | Runs migrations + seed in an in-memory Postgres and checks every scheduling rule and security policy. **No Docker needed.** |
| `npm run test:security` | Attack suite: tries 100+ ways for a trainer, trainee or GCC client to read or change data they should not directly through the database API. Every attack must be refused. **No Docker needed.** |
| `npm run seed` | Regenerates `supabase/seed.sql` from the Excel workbook |
| `npm run build` | Production build (type check + lint) |

## Where things live

| Path | What |
|---|---|
| `supabase/migrations/…_schema.sql` | Tables |
| `supabase/migrations/…_scheduling_rules.sql` | Rules engine R1–R8: `check_session`, `session_conflicts`, `trainer_candidates` |
| `supabase/migrations/…_security.sql` | Row-level security per role |
| `src/app/admin/*` | Staff: dashboard, scheduler, session editor, trainers, batches, payouts |
| `src/app/trainer/*` | Trainer: my sessions, attendance, availability and leave |
| `src/app/client/*` | GCC client portal (read-only, own batches) + CSV report |
| `src/app/trainee/*` | Trainee schedule and attendance |

## Scheduling rules

Saving a session runs every rule. **Blocked** rules (trainer/room double-booking, approved leave, inactive trainer) stop the save.
Holidays/weekends and **warnings** (skill gap, outside availability, room capacity) can be overridden with a written reason, which is stored on the session.
Accepted warnings are shown greyed with the reason and no longer count as problems.
