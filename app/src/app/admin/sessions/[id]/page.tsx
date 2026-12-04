import Link from "next/link";
import { notFound } from "next/navigation";
import { requireProfile, STAFF } from "@/lib/auth";
import { fmt, mondayOf } from "@/lib/dates";
import { pick } from "@/lib/pick";
import { IssuePill } from "@/components/Issue";
import { SessionForm } from "./SessionForm";

export default async function SessionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase } = await requireProfile(STAFF);
  const { data: s } = await supabase.from("sessions")
    .select("*, batches(batch_code, planned_trainees, clients(name), courses(name, skills(name)))")
    .eq("session_id", id).single();
  if (!s) notFound();

  const [{ data: issues }, { data: trainers }, { data: venues }, { data: candidates }] = await Promise.all([
    supabase.from("session_conflicts").select("rule, severity, message, accepted").eq("session_id", id),
    supabase.from("trainers").select("trainer_id, name, status").order("name"),
    supabase.from("venues").select("venue_id, name, capacity").order("venue_id"),
    supabase.rpc("trainer_candidates", { p_session_id: id }),
  ]);

  const open = (issues ?? []).filter((i) => !i.accepted);
  const accepted = (issues ?? []).filter((i) => i.accepted);

  return (
    <div className="space-y-5">
      <div>
        <Link href={`/admin/schedule?week=${mondayOf(s.date)}`} className="text-sm text-blue-700">← Back to scheduler</Link>
        <h1 className="mt-1 text-xl font-semibold">{s.session_id} · {s.topic}</h1>
        <p className="muted">
          {fmt(s.date, { weekday: "long", day: "numeric", month: "long", year: "numeric" })} · {s.slot} {s.start_time.slice(0, 5)}–{s.end_time.slice(0, 5)} ·{" "}
          <Link className="text-blue-700" href={`/admin/batches/${s.batch_id}`}>{s.batch_id}</Link> for {pick(s, "batches", "clients", "name")} ·
          needs skill <b>{pick(s, "batches", "courses", "skills", "name")}</b>
        </p>
        {s.notes && <p className="mt-1 text-xs text-gray-500">Note: {s.notes}</p>}
      </div>

      {open.length > 0 && (
        <div className="card border-red-200 bg-red-50/40">
          <h2 className="mb-2 font-semibold text-red-800">Current problems</h2>
          <ul className="space-y-1 text-sm">
            {open.map((i, k) => <li key={k} className="flex gap-2"><IssuePill rule={i.rule} severity={i.severity} />{i.message}</li>)}
          </ul>
        </div>
      )}
      {accepted.length > 0 && (
        <div className="card bg-gray-50">
          <h2 className="mb-2 font-semibold text-gray-700">Accepted warnings</h2>
          <ul className="space-y-1 text-sm text-gray-600">
            {accepted.map((i, k) => <li key={k} className="flex gap-2"><IssuePill rule={i.rule} severity={i.severity} accepted />{i.message}</li>)}
          </ul>
          <p className="mt-2 text-sm text-gray-600">Reason: {s.override_reason}</p>
        </div>
      )}

      <SessionForm
        sessionId={id}
        initial={{ date: s.date, slot: s.slot, trainer_id: s.trainer_id, venue_id: s.venue_id, status: s.status, override_reason: s.override_reason }}
        trainers={(trainers ?? []).map((t) => ({ id: t.trainer_id, label: `${t.name}${t.status !== "Active" ? " (inactive)" : ""}` }))}
        venues={(venues ?? []).map((v) => ({ id: v.venue_id, label: `${v.name} (${v.capacity})` }))}
        candidates={candidates ?? []}
      />
    </div>
  );
}
