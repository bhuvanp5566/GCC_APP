import Link from "next/link";
import { requireProfile, STAFF } from "@/lib/auth";
import { addDays, fmt, mondayOf, today } from "@/lib/dates";
import { pick } from "@/lib/pick";

type View = "slot" | "trainer" | "venue";
type Search = Promise<{ week?: string; view?: string }>;

export default async function Scheduler({ searchParams }: { searchParams: Search }) {
  const sp = await searchParams;
  const { supabase } = await requireProfile(STAFF);
  const week = mondayOf(sp.week && /^\d{4}-\d{2}-\d{2}$/.test(sp.week) ? sp.week : today());
  const view: View = sp.view === "trainer" || sp.view === "venue" ? sp.view : "slot";
  const days = [0, 1, 2, 3, 4].map((i) => addDays(week, i));
  const end = addDays(week, 6);

  const [{ data: sessions }, { data: conflicts }, { data: nextSession }] = await Promise.all([
    supabase.from("sessions")
      .select("session_id, batch_id, date, slot, trainer_id, venue_id, status, trainers(name), venues(name), batches(courses(name))")
      .gte("date", week).lte("date", end).neq("status", "Cancelled").order("slot"),
    supabase.from("session_conflicts").select("session_id, severity, message, accepted").gte("date", week).lte("date", end),
    supabase.from("sessions").select("date").gt("date", end).order("date").limit(1),
  ]);

  const severity = new Map<string, string>();
  const reasons = new Map<string, string[]>();
  for (const c of conflicts ?? []) {
    reasons.set(c.session_id, [...(reasons.get(c.session_id) ?? []), c.accepted ? `Accepted: ${c.message}` : c.message]);
    if (c.accepted) continue; // overridden with a reason: not highlighted
    if (severity.get(c.session_id) !== "block") severity.set(c.session_id, c.severity);
  }

  const list = sessions ?? [];
  const rows: { key: string; label: string }[] =
    view === "slot" ? [{ key: "AM", label: "AM 09:30" }, { key: "PM", label: "PM 13:30" }]
    : view === "trainer"
      ? [...new Map(list.map((s) => [s.trainer_id, pick(s, "trainers", "name")])).entries()]
          .sort((a, b) => a[1].localeCompare(b[1])).map(([key, label]) => ({ key, label }))
      : [...new Map(list.map((s) => [s.venue_id, pick(s, "venues", "name")])).entries()]
          .sort((a, b) => a[1].localeCompare(b[1])).map(([key, label]) => ({ key, label }));
  const rowKey = (s: (typeof list)[number]) => (view === "slot" ? s.slot : view === "trainer" ? s.trainer_id : s.venue_id);
  const link = (w: string, v: View = view) => `/admin/schedule?week=${w}&view=${v}`;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="mr-auto text-xl font-semibold">
          {fmt(week, { day: "numeric", month: "short" })} – {fmt(addDays(week, 4), { day: "numeric", month: "short", year: "numeric" })}
        </h1>
        <Link className="btn" href={link(addDays(week, -7))}>← Prev</Link>
        <Link className="btn" href={link(mondayOf(today()))}>This week</Link>
        <Link className="btn" href={link(addDays(week, 7))}>Next →</Link>
        {nextSession?.[0] && list.length === 0 && (
          <Link className="btn-primary" href={link(mondayOf(nextSession[0].date))}>Jump to next sessions</Link>
        )}
      </div>

      <div className="flex gap-2 text-sm">
        <span className="muted self-center">View by:</span>
        {(["slot", "trainer", "venue"] as View[]).map((v) => (
          <Link key={v} href={link(week, v)} className={v === view ? "pill-info" : "pill-gray"}>
            {v === "slot" ? "Time slot" : v === "trainer" ? "Trainer" : "Venue"}
          </Link>
        ))}
        <span className="ml-auto flex gap-2"><span className="pill-block">Blocked rule</span><span className="pill-warn">Warning</span></span>
      </div>

      <div className="card overflow-x-auto p-3">
        {list.length === 0 ? (
          <p className="muted p-4">No sessions this week.</p>
        ) : (
          <table className="w-full min-w-[720px] table-fixed border-separate border-spacing-1">
            <thead>
              <tr>
                <th className="th w-36"></th>
                {days.map((d) => <th key={d} className="th text-center">{fmt(d)}</th>)}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.key}>
                  <td className="align-top text-xs font-medium text-gray-600">{r.label}</td>
                  {days.map((d) => (
                    <td key={d} className="align-top">
                      <div className="space-y-1">
                        {list.filter((s) => s.date === d && rowKey(s) === r.key).map((s) => {
                          const sev = severity.get(s.session_id);
                          const cls = sev === "block" ? "border-red-300 bg-red-50 text-red-800"
                            : sev === "warn" ? "border-amber-300 bg-amber-50 text-amber-900"
                            : "border-gray-200 bg-gray-50 text-gray-800";
                          return (
                            <Link key={s.session_id} href={`/admin/sessions/${s.session_id}`}
                              title={(reasons.get(s.session_id) ?? []).join("\n")}
                              className={`block rounded-md border px-2 py-1 text-xs leading-snug hover:brightness-95 ${cls}`}>
                              <span className="font-medium">{s.batch_id}</span> {pick(s, "batches", "courses", "name").split(" ").slice(0, 2).join(" ")}
                              <br />
                              {view !== "trainer" && pick(s, "trainers", "name")}
                              {view === "trainer" && `${s.slot} · ${pick(s, "venues", "name")}`}
                              {view === "slot" && <> · {pick(s, "venues", "name").replace(" Centre", "")}</>}
                              {view === "venue" && ` · ${s.slot}`}
                            </Link>
                          );
                        })}
                      </div>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
