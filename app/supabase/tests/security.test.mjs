// Security test: tries to break into admin-only data as a trainer and as a trainee, the way an attacker would:
// by calling the database API directly with their own login (the app's API key is public in every browser).
// Every attack must fail (error or 0 rows). Run with: npm run test:security
import { as, ok } from "./harness.mjs";

const TRAINER = "rahul.deshpande@example.com"; // TR005
const TRAINER_B01 = "arjun.rao@example.com";   // TR001, teaches B01
const TRAINEE = "uday.patil1@example.com";      // TN0001, enrolled in B01

/** Run as a user; returns { rows } or { error }. */
const attempt = async (email, sql) => {
  try { return { rows: await as(email, sql) }; } catch (e) { return { error: e.message }; }
};
/** An attack is blocked if it errors or touches/returns no rows. */
const blocked = (r) => !!r.error || r.rows.length === 0;
const expectBlocked = async (who, label, sql) => {
  const r = await attempt(who, sql);
  ok(blocked(r), `${who.split("@")[0]} cannot ${label}${r.error ? "  [error: " + r.error.slice(0, 60) + "]" : r.rows.length ? `  [GOT ${r.rows.length} rows]` : ""}`);
};
const expectCount = async (who, label, sql, n) => {
  const r = await attempt(who, sql);
  ok(!r.error && r.rows.length === n, `${who.split("@")[0]} ${label} (expected ${n}, got ${r.error ? "error: " + r.error : r.rows.length})`);
};

for (const who of [TRAINER, TRAINEE]) {
  console.log(`\n=== Attacks as ${who} ===`);
  // Becoming admin
  await expectBlocked(who, "promote own profile to admin", "update profiles set role = 'admin' where user_id = auth.uid() returning *");
  await expectBlocked(who, "create an admin profile", "insert into profiles (user_id, name, email, role) values (gen_random_uuid(), 'x', 'x@x', 'admin') returning *");
  await expectBlocked(who, "link own profile to a client", "update profiles set client_id = 'CL01' where user_id = auth.uid() returning *");
  await expectCount(who, "sees only own profile", "select * from profiles", 1);

  // Admin scheduling data and tools
  await expectBlocked(who, "read the problem list", "select * from session_conflicts");
  await expectBlocked(who, "run schedule checks", "select * from check_session('S0001','B01','2026-11-16','09:30','12:30','TR001','V01')");
  await expectBlocked(who, "get trainer suggestions", "select * from trainer_candidates('S0069')");
  await expectBlocked(who, "call internal rules function", "select * from _session_rules('S0001','B01','2026-11-16','09:30','12:30','TR001','V01')");
  await expectBlocked(who, "reassign a session", "update sessions set trainer_id = 'TR009' returning *");
  await expectBlocked(who, "cancel sessions", "update sessions set status = 'Cancelled' returning *");
  await expectBlocked(who, "delete sessions", "delete from sessions returning *");
  await expectBlocked(who, "create a session", "insert into sessions (session_id, batch_id, day_no, date, slot, start_time, end_time, trainer_id, venue_id) values ('SX','B01',99,'2027-03-01','AM','09:30','12:30','TR001','V01') returning *");
  await expectBlocked(who, "edit batches", "update batches set status = 'Cancelled' returning *");
  await expectBlocked(who, "create a batch", "insert into batches (batch_id, batch_code, client_id, course_id, start_date, end_date, mode, slot) values ('BX','BX','CL01','C01','2027-03-01','2027-03-05','Online','AM') returning *");

  // Trainer master data, pay and leave
  await expectBlocked(who, "read other trainers' pay rates", "select hourly_rate_inr from trainers where trainer_id <> coalesce(my_trainer_id(), '')");
  await expectBlocked(who, "change a pay rate", "update trainers set hourly_rate_inr = 99999 returning *");
  await expectBlocked(who, "deactivate trainers", "update trainers set status = 'Inactive' returning *");
  await expectBlocked(who, "add a trainer", "insert into trainers (trainer_id, name, email, employment_type) values ('TRX','x','x@x','Freelance') returning *");
  await expectBlocked(who, "add a skill to a trainer", "insert into trainer_skills (trainer_id, skill_id, proficiency) values ('TR005','SK07',5) returning *");
  await expectBlocked(who, "approve leave", "update trainer_leaves set status = 'Approved' returning *");
  await expectBlocked(who, "file pre-approved leave", "insert into trainer_leaves (leave_id, trainer_id, from_date, to_date, status) values ('LVX', coalesce(my_trainer_id(),'TR005'), '2027-04-01', '2027-04-02', 'Approved') returning *");
  await expectBlocked(who, "file leave for another trainer", "insert into trainer_leaves (leave_id, trainer_id, from_date, to_date, status) values ('LVY', 'TR009', '2027-04-01', '2027-04-02', 'Pending') returning *");
  await expectBlocked(who, "change another trainer's availability", "update trainer_availability set available = false where trainer_id = 'TR009' returning *");

  // Reference data and clients
  await expectBlocked(who, "add a holiday", "insert into holidays (date, name) values ('2027-05-01','x') returning *");
  await expectBlocked(who, "edit a course", "update courses set duration_hours = 1 returning *");
  await expectBlocked(who, "edit a venue", "update venues set capacity = 999 returning *");
  await expectBlocked(who, "read client companies", "select * from clients");
  await expectBlocked(who, "read payouts source (all completed sessions with rates)", "select s.session_id, t.hourly_rate_inr from sessions s join trainers t using (trainer_id) where t.trainer_id <> coalesce(my_trainer_id(),'')");
}

console.log("\n=== Trainer-specific ===");
await expectCount(TRAINER, "sees only own trainer record", "select * from trainers", 1);
await expectBlocked(TRAINER, "move own availability row to another trainer", "update trainer_availability set trainer_id = 'TR009' where trainer_id = 'TR005' returning *");
await expectBlocked(TRAINER, "read attendance of a session they don't teach", "select * from attendance where session_id = 'S0001'");
await expectBlocked(TRAINER, "mark attendance on a session they don't teach", "insert into attendance (session_id, trainee_id, status) values ('S0015','TN0001','Absent') returning *");
await expectBlocked(TRAINER_B01, "mark attendance for a trainee not in that batch", "insert into attendance (session_id, trainee_id, status) values ('S0016','TN0100','Present') returning *");
await expectBlocked(TRAINER, "read other trainers' leave", "select * from trainer_leaves where trainer_id <> 'TR005'");
await expectBlocked(TRAINER, "read feedback about other trainers", "select * from feedback where trainer_id <> 'TR005'");

console.log("\n=== Trainee-specific ===");
await expectCount(TRAINEE, "sees only own trainee record", "select * from trainees", 1);
await expectBlocked(TRAINEE, "read trainer table", "select * from trainers");
await expectBlocked(TRAINEE, "mark own attendance", "insert into attendance (session_id, trainee_id, status) values ('S0016','TN0001','Present') returning *");
await expectBlocked(TRAINEE, "change own past attendance", "update attendance set status = 'Present' where trainee_id = 'TN0001' returning *");
await expectBlocked(TRAINEE, "read classmates' attendance", "select * from attendance where trainee_id <> 'TN0001'");
await expectBlocked(TRAINEE, "read classmates' enrollments", "select * from enrollments where trainee_id <> 'TN0001'");
await expectBlocked(TRAINEE, "see other batches' sessions", "select * from sessions where batch_id <> 'B01'");
await expectBlocked(TRAINEE, "post feedback as someone else", "insert into feedback (feedback_id, batch_id, trainee_id, trainer_id, trainer_rating) values ('FBX','B01','TN0002','TR001',1) returning *");

console.log("\n=== Allowed actions still work ===");
await expectCount(TRAINER_B01, "can mark attendance for own trainee", "insert into attendance (session_id, trainee_id, status) values ('S0016','TN0001','Present') on conflict (session_id, trainee_id) do update set status = excluded.status returning *", 1);
await expectCount(TRAINER, "can request own leave", "insert into trainer_leaves (leave_id, trainer_id, from_date, to_date, status) values ('LVZ','TR005','2027-04-01','2027-04-02','Pending') returning *", 1);
await expectCount(TRAINEE, "can give own feedback", "insert into feedback (feedback_id, batch_id, trainee_id, trainer_id, trainer_rating) values ('FBY','B01','TN0001','TR001',5) returning *", 1);
