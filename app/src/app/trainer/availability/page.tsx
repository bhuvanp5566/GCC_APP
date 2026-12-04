import { revalidatePath } from "next/cache";
import { requireProfile } from "@/lib/auth";
import { fmt } from "@/lib/dates";

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri"];

async function toggle(form: FormData) {
  "use server";
  const { supabase, profile } = await requireProfile(["trainer"]);
  await supabase.from("trainer_availability")
    .update({ available: form.get("available") === "true" })
    .eq("trainer_id", profile.trainer_id!).eq("day_of_week", Number(form.get("day"))).eq("slot", String(form.get("slot")));
  revalidatePath("/trainer/availability");
}

async function requestLeave(form: FormData) {
  "use server";
  const { supabase, profile } = await requireProfile(["trainer"]);
  const from = String(form.get("from")), to = String(form.get("to") || form.get("from"));
  if (!from || to < from) return;
  await supabase.from("trainer_leaves").insert({
    leave_id: `LV${Date.now().toString(36).toUpperCase()}`, trainer_id: profile.trainer_id!,
    from_date: from, to_date: to, reason: String(form.get("reason") || "Leave"), status: "Pending",
  });
  revalidatePath("/trainer/availability");
}

export default async function Availability() {
  const { supabase, profile } = await requireProfile(["trainer"]);
  const [{ data: avail }, { data: leaves }] = await Promise.all([
    supabase.from("trainer_availability").select("*").eq("trainer_id", profile.trainer_id!),
    supabase.from("trainer_leaves").select("*").eq("trainer_id", profile.trainer_id!).order("from_date", { ascending: false }),
  ]);
  const map = new Map((avail ?? []).map((a) => [`${a.day_of_week}${a.slot}`, a.available as boolean]));

  return (
    <div className="mx-auto max-w-xl space-y-5">
      <h1 className="text-xl font-semibold">Availability and leave</h1>
      <section className="card">
        <h2 className="mb-1 font-semibold">Usual weekly availability</h2>
        <p className="muted mb-3">Tap a slot to switch it on or off.</p>
        <table className="text-sm">
          <thead><tr><th></th>{DAYS.map((d) => <th key={d} className="th">{d}</th>)}</tr></thead>
          <tbody>
            {["AM", "PM"].map((slot) => (
              <tr key={slot}><td className="pr-2 text-xs text-gray-500">{slot}</td>
                {DAYS.map((_, i) => {
                  const on = map.get(`${i + 1}${slot}`) ?? false;
                  return (
                    <td key={i} className="p-1">
                      <form action={toggle}>
                        <input type="hidden" name="day" value={i + 1} /><input type="hidden" name="slot" value={slot} />
                        <input type="hidden" name="available" value={String(!on)} />
                        <button className={on ? "pill-ok" : "pill-gray"}>{on ? "Yes" : "No"}</button>
                      </form>
                    </td>
                  );
                })}</tr>
            ))}
          </tbody>
        </table>
      </section>
      <section className="card">
        <h2 className="mb-3 font-semibold">Request leave</h2>
        <form action={requestLeave} className="grid gap-2 sm:grid-cols-2">
          <label className="text-sm">From<input name="from" type="date" required className="input mt-1" /></label>
          <label className="text-sm">To<input name="to" type="date" className="input mt-1" /></label>
          <input name="reason" placeholder="Family function" className="input sm:col-span-2" />
          <button className="btn-primary sm:col-span-2 justify-center">Send request</button>
        </form>
        <ul className="mt-4 space-y-1 text-sm">
          {(leaves ?? []).map((l) => (
            <li key={l.leave_id}>{fmt(l.from_date)} – {fmt(l.to_date)} · {l.reason}{" "}
              <span className={l.status === "Approved" ? "pill-ok" : l.status === "Pending" ? "pill-warn" : "pill-gray"}>{l.status}</span></li>
          ))}
        </ul>
      </section>
    </div>
  );
}
