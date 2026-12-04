import Link from "next/link";
import { requireProfile, STAFF } from "@/lib/auth";
import { addDays, fmt, mondayOf, today } from "@/lib/dates";
import { IssuePill } from "@/components/Issue";
import { pick } from "@/lib/pick";

export default async function Dashboard() {
  const { supabase } = await requireProfile(STAFF);
  const t = today();
  const weekStart = mondayOf(t);

  const [trainers, batches, weekSessions, conflicts, upcoming] = await Promise.all([
    supabase.from("trainers").select("trainer_id", { count: "exact", head: true }).eq("status", "Active"),
    supabase.from("batches").select("batch_id, status"),
    supabase.from("sessions").select("session_id", { count: "exact", head: true })
      .gte("date", weekStart).lte("date", addDays(weekStart, 6)).neq("status", "Cancelled"),
    supabase.from("session_conflicts").select("*").gte("date", t).order("date").order("slot"),
    supabase.from("sessions").select("session_id, date, slot, batch_id, trainer_id, trainers(name), venues(name), batches(courses(name))")
      .gte("date", t).neq("status", "Cancelled").order("date").order("slot").limit(8),
  ]);

  const allConflicts = conflicts.data ?? [];
  const conflictRows = allConflicts.filter((c) => !c.accepted);
  const acceptedRows = allConflicts.filter((c) => c.accepted);
  const conflictSessions = new Set(conflictRows.map((c) => c.session_id));
  const running = (batches.data ?? []).filter((b) => b.status === "In Progress").length;
  const planned = (batches.data ?? []).filter((b) => b.status === "Planned").length;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold">Dashboard</h1>
        <p className="muted">Today is {fmt(t, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</p>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <div className="metric"><p className="muted">Active trainers</p><p className="text-2xl font-semibold">{trainers.count ?? 0}</p></div>
        <div className="metric"><p className="muted">Batches running / planned</p><p className="text-2xl font-semibold">{running} / {planned}</p></div>
        <div className="metric"><p className="muted">Sessions this week</p><p className="text-2xl font-semibold">{weekSessions.count ?? 0}</p></div>
        <div className="metric"><p className="muted">Sessions with problems</p>
          <p className={`text-2xl font-semibold ${conflictSessions.size ? "text-red-700" : ""}`}>{conflictSessions.size}</p></div>
      </div>

      <section className="card">
        <h2 className="mb-3 font-semibold">Needs attention</h2>
        {conflictRows.length === 0 ? (
          <p className="muted">No scheduling problems in upcoming sessions.</p>
        ) : (
          <ul className="divide-y divide-gray-100">
            {conflictRows.map((c, i) => (
              <li key={i} className="flex flex-wrap items-center gap-3 py-2 text-sm">
                <IssuePill rule={c.rule} severity={c.severity} />
                <span className="text-gray-500">{fmt(c.date)} {c.slot} · {c.batch_id}</span>
                <span className="flex-1">{c.message}</span>
                <Link className="btn text-xs" href={`/admin/sessions/${c.session_id}`}>Fix</Link>
              </li>
            ))}
          </ul>
        )}
        {acceptedRows.length > 0 && (
          <details className="mt-3 border-t border-gray-100 pt-3">
            <summary className="muted cursor-pointer">Accepted warnings ({acceptedRows.length}): overridden by an admin with a reason</summary>
            <ul className="mt-2 divide-y divide-gray-100">
              {acceptedRows.map((c, i) => (
                <li key={i} className="flex flex-wrap items-center gap-3 py-2 text-sm text-gray-600">
                  <IssuePill rule={c.rule} severity={c.severity} accepted />
                  <span className="text-gray-500">{fmt(c.date)} {c.slot} · {c.batch_id}</span>
                  <span className="flex-1">{c.message}. Reason: {c.override_reason}</span>
                  <Link className="btn text-xs" href={`/admin/sessions/${c.session_id}`}>View</Link>
                </li>
              ))}
            </ul>
          </details>
        )}
      </section>

      <section className="card">
        <h2 className="mb-3 font-semibold">Next sessions</h2>
        <table className="w-full">
          <thead><tr><th className="th">Date</th><th className="th">Batch</th><th className="th">Course</th><th className="th">Trainer</th><th className="th">Venue</th></tr></thead>
          <tbody>
            {(upcoming.data ?? []).map((s) => (
              <tr key={s.session_id}>
                <td className="td">{fmt(s.date)} {s.slot}</td>
                <td className="td"><Link className="text-blue-700" href={`/admin/sessions/${s.session_id}`}>{s.batch_id}</Link>
                  {conflictSessions.has(s.session_id) && <span className="pill-block ml-2">Problem</span>}</td>
                <td className="td">{pick(s, "batches", "courses", "name")}</td>
                <td className="td">{pick(s, "trainers", "name")}</td>
                <td className="td">{pick(s, "venues", "name")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
