import { requireProfile } from "@/lib/auth";
import { fmt, today } from "@/lib/dates";
import { pick } from "@/lib/pick";

export default async function TraineeHome() {
  const { supabase, profile } = await requireProfile(["trainee"]);
  const { data: enrol } = await supabase.from("enrollments").select("batch_id").eq("trainee_id", profile.trainee_id!);
  const batchIds = (enrol ?? []).map((e) => e.batch_id);
  const [{ data: sessions }, { data: att }, { data: directory }] = await Promise.all([
    supabase.from("sessions").select("session_id, date, slot, start_time, end_time, topic, trainer_id, venues(name)")
      .in("batch_id", batchIds).neq("status", "Cancelled").order("date"),
    supabase.from("attendance").select("session_id, status").eq("trainee_id", profile.trainee_id!),
    supabase.from("trainer_directory").select("trainer_id, name"),
  ]);
  const status = new Map((att ?? []).map((a) => [a.session_id, a.status]));
  const names = new Map((directory ?? []).map((t) => [t.trainer_id, t.name]));
  const t = today();
  const attended = (att ?? []).filter((a) => a.status !== "Absent").length;

  return (
    <div className="mx-auto max-w-xl space-y-4">
      <h1 className="text-xl font-semibold">My schedule</h1>
      {(att ?? []).length > 0 && <p className="muted">Attendance so far: {attended} of {(att ?? []).length} sessions</p>}
      <ul className="space-y-2">
        {(sessions ?? []).map((s) => (
          <li key={s.session_id} className={`card p-4 ${s.date < t ? "opacity-70" : ""}`}>
            <div className="flex justify-between gap-2">
              <span className="text-xs text-gray-500">{fmt(s.date, { weekday: "long", day: "numeric", month: "short" })} · {s.start_time.slice(0, 5)}–{s.end_time.slice(0, 5)}</span>
              {status.get(s.session_id) && <span className={status.get(s.session_id) === "Absent" ? "pill-block" : "pill-ok"}>{status.get(s.session_id)}</span>}
            </div>
            <p className="font-medium">{s.topic}</p>
            <p className="muted">{pick(s, "venues", "name")} · {names.get(s.trainer_id) ?? ""}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}
