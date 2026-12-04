import Link from "next/link";
import { notFound } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireProfile, STAFF } from "@/lib/auth";
import { fmt, today } from "@/lib/dates";
import { pick } from "@/lib/pick";

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri"];

async function setLeaveStatus(form: FormData) {
  "use server";
  const { supabase } = await requireProfile(STAFF);
  await supabase.from("trainer_leaves").update({ status: String(form.get("status")) }).eq("leave_id", String(form.get("leave_id")));
  revalidatePath("/admin", "layout");
}

async function setTrainerStatus(form: FormData) {
  "use server";
  const { supabase } = await requireProfile(STAFF);
  await supabase.from("trainers").update({ status: String(form.get("status")) }).eq("trainer_id", String(form.get("trainer_id")));
  revalidatePath("/admin", "layout");
}

export default async function TrainerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase } = await requireProfile(STAFF);
  const { data: t } = await supabase.from("trainers")
    .select("*, trainer_skills(proficiency, certified, skills(name)), trainer_availability(*), trainer_leaves(*)")
    .eq("trainer_id", id).single();
  if (!t) notFound();
  const { data: sessions } = await supabase.from("sessions")
    .select("session_id, date, slot, batch_id, venues(name)").eq("trainer_id", id).gte("date", today())
    .neq("status", "Cancelled").order("date").order("slot").limit(15);
  const avail = new Map<string, boolean>(t.trainer_availability.map((a: { day_of_week: number; slot: string; available: boolean }) => [`${a.day_of_week}${a.slot}`, a.available]));

  return (
    <div className="space-y-5">
      <Link href="/admin/trainers" className="text-sm text-blue-700">← All trainers</Link>
      <div className="flex flex-wrap items-start gap-4">
        <div className="flex-1">
          <h1 className="text-xl font-semibold">{t.name}</h1>
          <p className="muted">{t.trainer_id} · {t.employment_type} · {t.city} · {t.experience_years} yrs · rating {t.avg_rating} · ₹{Number(t.hourly_rate_inr).toLocaleString("en-IN")}/hr</p>
          <p className="muted">{t.email} · {t.phone}</p>
        </div>
        <form action={setTrainerStatus} className="flex items-center gap-2">
          <input type="hidden" name="trainer_id" value={t.trainer_id} />
          <span className={t.status === "Active" ? "pill-ok" : "pill-gray"}>{t.status}</span>
          <button className="btn text-xs" name="status" value={t.status === "Active" ? "Inactive" : "Active"}>
            Mark {t.status === "Active" ? "inactive" : "active"}
          </button>
        </form>
      </div>

      <div className="grid gap-5 md:grid-cols-2">
        <section className="card">
          <h2 className="mb-2 font-semibold">Skills</h2>
          <ul className="space-y-1 text-sm">
            {t.trainer_skills.map((s: unknown, i: number) => (
              <li key={i}>{pick(s, "skills", "name")} · {pick(s, "proficiency")}/5 {pick(s, "certified") === "true" && <span className="pill-ok">Certified</span>}</li>
            ))}
          </ul>
        </section>
        <section className="card">
          <h2 className="mb-2 font-semibold">Weekly availability</h2>
          <table className="text-sm">
            <thead><tr><th></th>{DAYS.map((d) => <th key={d} className="th">{d}</th>)}</tr></thead>
            <tbody>
              {["AM", "PM"].map((slot) => (
                <tr key={slot}><td className="pr-2 text-xs text-gray-500">{slot}</td>
                  {DAYS.map((_, i) => (
                    <td key={i} className="p-1">{avail.get(`${i + 1}${slot}`) ? <span className="pill-ok">Yes</span> : <span className="pill-gray">No</span>}</td>
                  ))}</tr>
              ))}
            </tbody>
          </table>
        </section>
        <section className="card">
          <h2 className="mb-2 font-semibold">Leave</h2>
          {t.trainer_leaves.length === 0 ? <p className="muted">No leave recorded.</p> : (
            <ul className="space-y-2 text-sm">
              {t.trainer_leaves.map((l: { leave_id: string; from_date: string; to_date: string; reason: string; status: string }) => (
                <li key={l.leave_id} className="flex flex-wrap items-center gap-2">
                  <span>{fmt(l.from_date)} – {fmt(l.to_date)} · {l.reason}</span>
                  <span className={l.status === "Approved" ? "pill-ok" : l.status === "Pending" ? "pill-warn" : "pill-gray"}>{l.status}</span>
                  {l.status === "Pending" && (
                    <form action={setLeaveStatus} className="flex gap-1">
                      <input type="hidden" name="leave_id" value={l.leave_id} />
                      <button className="btn text-xs" name="status" value="Approved">Approve</button>
                      <button className="btn text-xs" name="status" value="Rejected">Reject</button>
                    </form>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="card">
          <h2 className="mb-2 font-semibold">Upcoming sessions</h2>
          {(sessions ?? []).length === 0 ? <p className="muted">None scheduled.</p> : (
            <ul className="space-y-1 text-sm">
              {(sessions ?? []).map((s) => (
                <li key={s.session_id}><Link className="text-blue-700" href={`/admin/sessions/${s.session_id}`}>{fmt(s.date)} {s.slot}</Link> · {s.batch_id} · {pick(s, "venues", "name")}</li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
