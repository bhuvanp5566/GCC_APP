// Database test: no Docker needed. Run with: npm run test:db
// Scheduling rules, accepted warnings and basic row-level security.
import { as, db, ok } from "./harness.mjs";

// 1. Rules engine finds exactly the planted problems
const conf = await as("admin@example.com", "select session_id, rule from session_conflicts order by session_id, rule");
console.log(conf);
const got = conf.map((r) => `${r.session_id}:${r.rule}`).join(" ");
ok(got === "S0029:R3 S0047:R2 S0047:R7 S0055:R1 S0060:R2 S0064:R5 S0069:R1 S0069:R5", `session_conflicts = ${got}`);

// 2. Proposed change check: move S0069 back to Farhan (TR009) -> no blocking issues
const fix = await as("admin@example.com", "select * from check_session('S0069','B06','2027-01-20','09:30','12:30','TR009','V07')");
ok(fix.length === 0, `S0069 with TR009 has no issues (${JSON.stringify(fix)})`);
const hol = await as("admin@example.com", "select rule from check_session('S0069','B06','2027-01-26','09:30','12:30','TR009','V07')");
ok(hol.some((r) => r.rule === "R4"), "Republic Day is blocked (R4)");

// 3. Candidates ranking
const cand = await as("admin@example.com", "select trainer_id, blocks, warnings from trainer_candidates('S0069') limit 3");
ok(cand[0].trainer_id === "TR009" && cand[0].blocks === 0, `top candidate for S0069 is TR009 (${JSON.stringify(cand)})`);

// 4. RLS
const cl = await as("client.cl02@example.com", "select batch_id from batches order by 1");
ok(cl.map((r) => r.batch_id).join() === "B02,B06", `Contoso client sees only B02,B06 (${cl.map((r) => r.batch_id)})`);
const clTr = await as("client.cl02@example.com", "select count(*)::int n from trainers");
ok(clTr[0].n === 0, "client cannot read trainer table (rates private)");
const clDir = await as("client.cl02@example.com", "select count(*)::int n from trainer_directory");
ok(clDir[0].n === 13, `client sees active trainer directory (${clDir[0].n})`);
let denied = false;
try { await as("client.cl02@example.com", "select * from session_conflicts"); } catch { denied = true; }
const clConf = denied ? [] : await as("client.cl02@example.com", "select * from session_conflicts");
ok(clConf.length === 0, "client gets no conflict data");
const trS = await as("rahul.deshpande@example.com", "select distinct batch_id from sessions order by 1");
ok(trS.map((r) => r.batch_id).join() === "B03,B04,B06", `Rahul sees own sessions only (${trS.map((r) => r.batch_id)})`);
const trAtt = await as("arjun.rao@example.com", "insert into attendance (session_id, trainee_id, status) values ('S0015', (select trainee_id from enrollments where batch_id='B01' limit 1), 'Present') on conflict (session_id, trainee_id) do update set status = excluded.status returning status");
ok(trAtt.length === 1, "Arjun can record attendance for his B01 session");
let blocked = false;
try { await as("rahul.deshpande@example.com", "insert into attendance (session_id, trainee_id, status) values ('S0015', 'TN0001', 'Present')"); } catch { blocked = true; }
ok(blocked, "Rahul cannot record attendance for Arjun's session");
const tn = await as("admin@example.com", "select email from profiles where role = 'trainee' limit 1");
const tnB = await as(tn[0].email, "select count(distinct batch_id)::int n from sessions");
ok(tnB[0].n === 1, "trainee sees only their batch's sessions");
const tnPeers = await as(tn[0].email, "select count(*)::int n from trainees");
ok(tnPeers[0].n === 1, "trainee sees only their own trainee record");
const anon = await as(null, "select count(*)::int n from batches").catch(() => [{ n: 0 }]);
ok(anon[0].n === 0, "no login -> no data");

// 5. Accepted warnings: an overridden warning is reported accepted; blocking rules never are
await db.exec(`update sessions set override_reason = 'Client approved', override_rules = '{R5}' where session_id = 'S0064';
               update sessions set override_reason = 'Trying to hide a clash', override_rules = '{R1}' where session_id = 'S0055';`);
const acc = await as("admin@example.com", "select session_id, rule, accepted, override_reason from session_conflicts where session_id in ('S0064','S0055') order by 1, 2");
ok(acc.find((r) => r.session_id === "S0064" && r.rule === "R5")?.accepted === true, "overridden skill gap (S0064 R5) is accepted");
ok(acc.find((r) => r.session_id === "S0055" && r.rule === "R1")?.accepted === false, "trainer clash (S0055 R1) cannot be accepted");
const open = await as("admin@example.com", "select count(distinct session_id)::int n from session_conflicts where not accepted");
ok(open[0].n === 5, `5 sessions still have open problems after accepting S0064 (${open[0].n})`);

// 6. Saving attendance marks a held session Completed (but never a future one)
await db.exec(`update sessions set date = (now() at time zone 'Asia/Kolkata')::date, status = 'Scheduled' where session_id = 'S0016';
               update sessions set date = (now() at time zone 'Asia/Kolkata')::date + 30, status = 'Scheduled' where session_id = 'S0017';`);
await as("arjun.rao@example.com", "insert into attendance (session_id, trainee_id, status) values ('S0016','TN0001','Present'), ('S0017','TN0001','Present')");
const st = (await db.query("select session_id, status from sessions where session_id in ('S0016','S0017') order by 1")).rows;
ok(st[0].status === "Completed", `attendance today marks S0016 Completed (${st[0].status})`);
ok(st[1].status === "Scheduled", `attendance on a future session leaves S0017 Scheduled (${st[1].status})`);

// 7. Attendance totals come from the database, per viewer's permissions
const raw = (await db.query("select count(*)::int n, count(*) filter (where a.status <> 'Absent')::int p from attendance a join sessions s using (session_id) where s.batch_id = 'B01'")).rows[0];
const nw = await as("client.cl01@example.com", "select sum(total)::int n, sum(attended)::int p, count(*)::int trainees from attendance_summary where batch_id = 'B01'");
ok(nw[0].n === raw.n && nw[0].p === raw.p && nw[0].trainees === 20, `Northwind B01 totals match raw marks (${nw[0].p}/${nw[0].n} over ${nw[0].trainees} trainees vs ${raw.p}/${raw.n})`);
const cs = await as("client.cl02@example.com", "select count(*)::int n from attendance_summary where batch_id = 'B01'");
ok(cs[0].n === 0, "Contoso gets no totals for Northwind's B01");
const me = await as("uday.patil1@example.com", "select trainee_id from attendance_summary");
ok(me.length === 1 && me[0].trainee_id === "TN0001", `trainee sees only own totals (${me.map((r) => r.trainee_id)})`);
const tr = await as("rahul.deshpande@example.com", "select count(*)::int n from attendance_summary where batch_id = 'B01'");
ok(tr[0].n === 0, "a trainer who doesn't teach B01 gets no B01 totals");

// 8. Payout totals come from the database and match a plain sum of completed sessions
const rawPay = (await db.query(`select to_char(s.date,'YYYY-MM') m, s.trainer_id, count(*)::int n,
    sum(extract(epoch from (s.end_time - s.start_time))/3600 * t.hourly_rate_inr)::numeric(12,2)::float amt
  from sessions s join trainers t using (trainer_id) where s.status = 'Completed' group by 1, 2 order by 1, 2`)).rows;
const viewPay = await as("admin@example.com", "select month m, trainer_id, sessions n, amount::float amt from payout_summary order by 1, 2");
ok(rawPay.length > 0 && JSON.stringify(rawPay) === JSON.stringify(viewPay), `admin payout_summary matches raw sums (${viewPay.length} trainer-months)`);
const nov = viewPay.find((r) => r.m === "2026-11" && r.trainer_id === "TR001");
ok(nov && nov.n === 11 && nov.amt === 82500, `Arjun, Nov 2026: 11 sessions = ₹82,500 (${nov?.n} / ${nov?.amt})`);
const trPay = await as("arjun.rao@example.com", "select distinct trainer_id from payout_summary");
ok(trPay.length === 1 && trPay[0].trainer_id === "TR001", `a trainer sees only their own payouts (${trPay.map((r) => r.trainer_id)})`);
const otherTr = await as("rahul.deshpande@example.com", "select count(*)::int n from payout_summary where trainer_id = 'TR001'");
ok(otherTr[0].n === 0, "another trainer can't see Arjun's payouts");
const clPay = await as("client.cl01@example.com", "select count(*)::int n from payout_summary");
const tnPay = await as("uday.patil1@example.com", "select count(*)::int n from payout_summary");
ok(clPay[0].n === 0 && tnPay[0].n === 0, "clients and trainees see no payouts");
