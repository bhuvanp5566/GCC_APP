import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireProfile } from "@/lib/auth";
import { fmt } from "@/lib/dates";
import { pick } from "@/lib/pick";

const STATUSES = ["Present", "Late", "Absent"] as const;

async function saveAttendance(sessionId: string, form: FormData) {
  "use server";
  const { supabase } = await requireProfile(["trainer"]);
  const rows = [...form.entries()]
    .filter(([k]) => k.startsWith("t:"))
    .map(([k, v]) => ({ session_id: sessionId, trainee_id: k.slice(2), status: String(v) }));
  const { error } = await supabase.from("attendance").upsert(rows, { onConflict: "session_id,trainee_id" });
  if (error) throw new Error(error.message);
  revalidatePath(`/trainer/sessions/${sessionId}`);
  redirect(`/trainer/sessions/${sessionId}?saved=1`);
}

export default async function Attendance({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string }>;
}) {
  const { id } = await params;
  const { saved } = await searchParams;
  const { supabase } = await requireProfile(["trainer"]);
  const { data: s } = await supabase.from("sessions").select("*, venues(name)").eq("session_id", id).single();
  if (!s) notFound(); // RLS: not your session
  const [{ data: enrolled }, { data: marked }] = await Promise.all([
    supabase.from("enrollments").select("trainees(trainee_id, name)").eq("batch_id", s.batch_id),
    supabase.from("attendance").select("trainee_id, status").eq("session_id", id),
  ]);
  const current = new Map((marked ?? []).map((a) => [a.trainee_id, a.status]));
  const trainees = (enrolled ?? []).map((e) => ({ id: pick(e, "trainees", "trainee_id"), name: pick(e, "trainees", "name") }))
    .sort((a, b) => a.name.localeCompare(b.name));

  return (
    <div className="mx-auto max-w-xl space-y-4">
      <Link href="/trainer" className="text-sm text-blue-700">← Your sessions</Link>
      <div>
        <h1 className="text-xl font-semibold">Attendance</h1>
        <p className="muted">{s.topic} · {fmt(s.date)} {s.slot} · {pick(s, "venues", "name")}</p>
      </div>
      {saved && <p className="rounded-lg bg-green-50 p-3 text-sm text-green-800">Attendance saved.</p>}
      <form action={saveAttendance.bind(null, id)} className="card space-y-1 p-3">
        {trainees.map((t) => (
          <fieldset key={t.id} className="flex flex-wrap items-center gap-2 border-b border-gray-50 py-2 text-sm">
            <legend className="sr-only">{t.name}</legend>
            <span className="flex-1">{t.name}</span>
            {STATUSES.map((st) => (
              <label key={st} className="flex items-center gap-1">
                <input type="radio" name={`t:${t.id}`} value={st} defaultChecked={(current.get(t.id) ?? "Present") === st} />{st}
              </label>
            ))}
          </fieldset>
        ))}
        <button className="btn-primary mt-3 w-full justify-center py-2">Save attendance</button>
      </form>
    </div>
  );
}
