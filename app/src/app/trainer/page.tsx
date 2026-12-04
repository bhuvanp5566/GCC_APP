import Link from "next/link";
import { requireProfile } from "@/lib/auth";
import { fmt, today } from "@/lib/dates";
import { pick } from "@/lib/pick";

export default async function TrainerHome() {
  const { supabase, profile } = await requireProfile(["trainer"]);
  const t = today();
  const base = () => supabase.from("sessions")
    .select("session_id, date, slot, start_time, end_time, topic, batch_id, status, venues(name), batches(planned_trainees)")
    .eq("trainer_id", profile.trainer_id!).neq("status", "Cancelled");
  const [{ data: upcoming }, { data: recent }] = await Promise.all([
    base().gte("date", t).order("date").order("slot").limit(20),
    base().lt("date", t).order("date", { ascending: false }).limit(5),
  ]);

  const Item = ({ s, past }: { s: NonNullable<typeof upcoming>[number]; past?: boolean }) => (
    <li className="card p-4">
      <p className="text-xs text-gray-500">{fmt(s.date, { weekday: "long", day: "numeric", month: "short" })} · {s.start_time.slice(0, 5)}–{s.end_time.slice(0, 5)}</p>
      <p className="font-medium">{s.topic}</p>
      <p className="muted">{s.batch_id} · {pick(s, "venues", "name")} · {pick(s, "batches", "planned_trainees")} trainees</p>
      {(past || s.date === t) && <Link href={`/trainer/sessions/${s.session_id}`} className="btn-primary mt-2">Mark attendance</Link>}
    </li>
  );

  return (
    <div className="mx-auto max-w-xl space-y-5">
      <div>
        <p className="muted">Hi {profile.name.split(" ")[0]}</p>
        <h1 className="text-xl font-semibold">Your sessions</h1>
      </div>
      {(upcoming ?? []).length === 0 ? <p className="muted">No upcoming sessions.</p> :
        <ul className="space-y-3">{(upcoming ?? []).map((s) => <Item key={s.session_id} s={s} />)}</ul>}
      {(recent ?? []).length > 0 && (
        <>
          <h2 className="pt-2 font-semibold">Recent</h2>
          <ul className="space-y-3">{(recent ?? []).map((s) => <Item key={s.session_id} s={s} past />)}</ul>
        </>
      )}
    </div>
  );
}
