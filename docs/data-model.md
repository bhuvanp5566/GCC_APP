# GCC Skill Development App — Data Model (v0.1, draft)

Built from the dummy dataset in [`data/GCC_Dummy_Data.xlsx`](../data/GCC_Dummy_Data.xlsx). Each sheet maps 1:1 to a database table.
Target: Next.js + Supabase (Postgres).

## Entity relationships

```mermaid
erDiagram
    CLIENT ||--o{ BATCH : "orders"
    CLIENT ||--o{ TRAINEE : "employs"
    CLIENT ||--o{ USER : "client viewers"
    COURSE ||--o{ BATCH : "delivered as"
    SKILL ||--o{ COURSE : "required by"
    SKILL ||--o{ TRAINER_SKILL : ""
    TRAINER ||--o{ TRAINER_SKILL : "has"
    TRAINER ||--o{ TRAINER_AVAILABILITY : "weekly pattern"
    TRAINER ||--o{ TRAINER_LEAVE : "takes"
    TRAINER ||--o{ BATCH : "leads"
    TRAINER ||--o{ SESSION : "teaches"
    VENUE ||--o{ SESSION : "hosts"
    BATCH ||--o{ SESSION : "consists of"
    BATCH ||--o{ ENROLLMENT : ""
    TRAINEE ||--o{ ENROLLMENT : ""
    SESSION ||--o{ ATTENDANCE : ""
    TRAINEE ||--o{ ATTENDANCE : ""
    TRAINEE ||--o{ FEEDBACK : "gives"
    TRAINER ||--o{ FEEDBACK : "receives"
```

## Tables

| Table | Key fields | Notes |
|---|---|---|
| **clients** | client_id, name, city, industry, contact_name, contact_email, status | The GCC companies being trained |
| **skills** | skill_id, name, category | Master list (Java, AWS, GenAI, Communication…) |
| **trainers** | trainer_id, name, email, phone, employment_type (Full-time/Freelance), city, hourly_rate_inr, experience_years, avg_rating, status | |
| **trainer_skills** | trainer_id, skill_id, proficiency (1–5), certified | Many-to-many |
| **trainer_availability** | trainer_id, day_of_week, slot (AM/PM), available | Weekly recurring pattern; freelancers are restricted |
| **trainer_leaves** | leave_id, trainer_id, from_date, to_date, reason, status (Pending/Approved/Rejected) | Only *Approved* leave blocks scheduling |
| **courses** | course_id, name, required_skill_id, duration_hours, level | |
| **venues** | venue_id, name, type (Classroom/Lab/Virtual), city, capacity, facilities | Virtual rooms are venues too, so they can't be double-booked |
| **holidays** | date, name | No sessions on these days |
| **batches** | batch_id, batch_code, client_id, course_id, start_date, end_date, mode, default_venue_id, lead_trainer_id, slot, planned_trainees, status | A course run for one client |
| **sessions** ⭐ | session_id, batch_id, day_no, topic, date, start_time, end_time, trainer_id, venue_id, status, notes | **Core scheduling table.** Trainer/venue can be overridden per session (substitutes, room changes) |
| **trainees** | trainee_id, name, email, client_id, employee_id, designation, experience_years | |
| **enrollments** | enrollment_id, trainee_id, batch_id, status | |
| **attendance** | attendance_id, session_id, trainee_id, status (Present/Late/Absent) | |
| **feedback** | feedback_id, batch_id, trainee_id, trainer_id, trainer_rating, content_rating, comment | |
| **users** | user_id, name, email, role, client_id | Roles: Admin, Program Manager, Coordinator, GCC Client, Trainer, Trainee. Trainers/trainees link to their own record |

## Scheduling rules (what the app must enforce)

When a session is created or edited, the app checks:

| # | Rule | Severity |
|---|---|---|
| R1 | Trainer is not in two sessions at overlapping times | ❌ Block |
| R2 | Venue is not booked twice at overlapping times | ❌ Block |
| R3 | Trainer is not on **approved** leave that day | ❌ Block |
| R4 | Date is not a weekend or holiday | ❌ Block (admin can override) |
| R5 | Trainer has the course's required skill | ⚠️ Warn (admin can override with reason) |
| R6 | Slot is inside trainer's weekly availability | ⚠️ Warn |
| R7 | Batch size ≤ venue capacity | ⚠️ Warn |
| R8 | Trainer is Active | ❌ Block |

**Accepted warnings.** When an admin saves over a warning (R5–R7) or a holiday (R4) with a written reason, the rules they accepted are stored on the session (`override_rules`, `override_reason`). Those items show greyed as *accepted* with the reason and drop out of the dashboard's problem count. Blocking rules (R1–R3, R8) can never be accepted. A warning that appears later (e.g. availability changes) is not covered by an old reason and shows again.

Later: max hours per trainer per day/week, travel buffer between cities, trainer pending leave as a warning.

## Test scenarios planted in the dummy data

The database rules engine flags exactly these 6 rule violations (4 planted rows, tested on 2026-12-04):

| Session | Batch / date | Violation |
|---|---|---|
| S0069 | B06, 2027-01-20 AM | R1 trainer clash: TR005 also teaches B04 AM; **and** R5: TR005 lacks Cybersecurity |
| S0047 | B03, 2027-01-19 PM | R2 venue clash: V02 is also used by B05; **and** R7: 30 trainees in a 25-seat room |
| S0029 | B02, 2027-01-15 | R3 leave clash: TR003 on approved leave |
| S0064 | B05, 2027-01-25 | R5 skill mismatch: TR002 has no Generative AI |

The real app's clash detection must flag these same items: this is our first acceptance test.

## Dataset size

4 clients · 12 skills · 14 trainers · 8 courses · 7 venues · 8 batches · 86 sessions · 178 trainees · 280 attendance records · 12 feedback rows · 7 users.
Dates run Nov 2026 – Feb 2027; batch B01 is in progress (as of 2026-12-04), the rest are planned.

## Decisions (v1 defaults, 2026-12-04 — change any time before build)

| # | Question | v1 decision | Later |
|---|---|---|---|
| 1 | Session length | Fixed AM (09:30–12:30) / PM (13:30–16:30) slots. Tables still store start/end time. | Custom times |
| 2 | Co-trainers | One trainer per session | Add `session_trainers` table |
| 3 | Trainer pay | Per hour (`hourly_rate_inr`); monthly **payout report** (hours × rate) | Invoices & payments |
| 4 | Client visibility | Batch totals **and** attendance % per trainee (their own employees only) | — |
