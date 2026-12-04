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
