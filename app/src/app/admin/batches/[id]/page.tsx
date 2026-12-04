import Link from "next/link";
import { notFound } from "next/navigation";
import { requireProfile, STAFF } from "@/lib/auth";
import { fmt } from "@/lib/dates";
import { pick } from "@/lib/pick";
import { IssuePill } from "@/components/Issue";

export default async function BatchPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase } = await requireProfile(STAFF);
  const { data: b } = await supabase.from("batches").select("*, clients(name), courses(name, duration_hours), trainers(name), venues(name)").eq("batch_id", id).single();
  if (!b) notFound();
  const [{ data: sessions }, { data: conflicts }, { data: enrolled }, { data: att }] = await Promise.all([
    supabase.from("sessions").select("*, trainers(name), venues(name)").eq("batch_id", id).order("date"),
    supabase.from("session_conflicts").select("session_id, rule, severity, accepted").eq("batch_id", id),
    supabase.from("enrollments").select("trainees(trainee_id, name, designation)").eq("batch_id", id),
    supabase.from("attendance").select("trainee_id, status, sessions!inner(batch_id)").eq("sessions.batch_id", id),
  ]);
  const byTrainee = new Map<string, { p: number; n: number }>();
  for (const a of att ?? []) {
    const r = byTrainee.get(a.trainee_id) ?? { p: 0, n: 0 };
    r.n++; if (a.status !== "Absent") r.p++;
    byTrainee.set(a.trainee_id, r);
  }

  return (
    <div className="space-y-5">
      <Link href="/admin/batches" className="text-sm text-blue-700">← All batches</Link>
      <div>
        <h1 className="text-xl font-semibold">{b.batch_id} · {pick(b, "courses", "name")}</h1>
        <p className="muted">{pick(b, "clients", "name")} · {b.batch_code} · {b.mode} · {b.slot} slot · {pick(b, "venues", "name")} · lead {pick(b, "trainers", "name")} · {b.status}</p>
      </div>
      <section className="card overflow-x-auto p-0">
        <table className="w-full">
          <thead><tr><th className="th">Day</th><th className="th">Date</th><th className="th">Trainer</th><th className="th">Venue</th><th className="th">Status</th><th className="th">Problems</th></tr></thead>
          <tbody>
            {(sessions ?? []).map((s) => (
              <tr key={s.session_id}>
                <td className="td">{s.day_no}</td>
                <td className="td"><Link className="text-blue-700" href={`/admin/sessions/${s.session_id}`}>{fmt(s.date)} {s.slot}</Link></td>
                <td className="td">{pick(s, "trainers", "name")}</td>
                <td className="td">{pick(s, "venues", "name")}</td>
                <td className="td">{s.status}</td>
                <td className="td"><div className="flex gap-1">{(conflicts ?? []).filter((c) => c.session_id === s.session_id).map((c, i) => <IssuePill key={i} rule={c.rule} severity={c.severity} accepted={c.accepted} />)}</div></td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <section className="card">
        <h2 className="mb-2 font-semibold">Trainees ({(enrolled ?? []).length})</h2>
        <div className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2 lg:grid-cols-3">
          {(enrolled ?? []).map((e, i) => {
            const tid = pick(e, "trainees", "trainee_id");
            const r = byTrainee.get(tid);
            return <div key={i} className="flex justify-between border-b border-gray-50 py-1"><span>{pick(e, "trainees", "name")}</span>
              <span className="text-gray-500">{r ? `${Math.round((r.p / r.n) * 100)}%` : "–"}</span></div>;
          })}
        </div>
      </section>
    </div>
  );
}
