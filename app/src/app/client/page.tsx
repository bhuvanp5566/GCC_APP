import Link from "next/link";
import { requireProfile } from "@/lib/auth";
import { fmt } from "@/lib/dates";
import { pick } from "@/lib/pick";
import { batchAttendance, pct } from "@/lib/clientStats";

export default async function ClientHome() {
  const { supabase, profile } = await requireProfile(["client"]);
  const [{ data: client }, { data: batches }, { data: directory }] = await Promise.all([
    supabase.from("clients").select("name").eq("client_id", profile.client_id!).single(),
    supabase.from("batches").select("*, courses(name), sessions(status)").eq("client_id", profile.client_id!).order("start_date"),
    supabase.from("trainer_directory").select("trainer_id, name, avg_rating"),
  ]);
  const trainers = new Map((directory ?? []).map((t) => [t.trainer_id, t]));
  const { perBatch } = await batchAttendance(supabase, (batches ?? []).map((b) => b.batch_id));

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <h1 className="text-xl font-semibold">{client?.name}</h1><span className="pill-info">Read-only</span>
      </div>
      <p className="muted">Training batches for your employees</p>
      <div className="grid gap-4 md:grid-cols-2">
        {(batches ?? []).map((b) => {
          const total = b.sessions.length;
          const done = b.sessions.filter((s: { status: string }) => s.status === "Completed").length;
          const lead = trainers.get(b.lead_trainer_id);
          return (
            <Link key={b.batch_id} href={`/client/batches/${b.batch_id}`} className="card block hover:border-blue-300">
              <div className="flex justify-between"><span className="font-medium">{pick(b, "courses", "name")}</span>
                <span className={b.status === "In Progress" ? "pill-info" : b.status === "Completed" ? "pill-ok" : "pill-gray"}>{b.status}</span></div>
              <p className="muted">{b.batch_id} · {b.planned_trainees} trainees · {b.mode} · {fmt(b.start_date, { day: "numeric", month: "short" })} – {fmt(b.end_date, { day: "numeric", month: "short", year: "numeric" })}</p>
              <div className="mt-3 h-1.5 rounded bg-gray-100"><div className="h-1.5 rounded bg-blue-600" style={{ width: `${total ? (done / total) * 100 : 0}%` }} /></div>
              <p className="mt-1 text-xs text-gray-500">Day {done} of {total} · attendance {pct(perBatch.get(b.batch_id))} · trainer {lead?.name ?? "–"}{lead ? ` (${lead.avg_rating})` : ""}</p>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
