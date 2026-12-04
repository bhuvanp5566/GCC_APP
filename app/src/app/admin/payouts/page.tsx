import { requireProfile, STAFF } from "@/lib/auth";
import { pick } from "@/lib/pick";

/** Trainer payout report: completed hours × hourly rate, per month. */
export default async function Payouts({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const { supabase } = await requireProfile(STAFF);
  const sp = await searchParams;
  const { data: sessions } = await supabase.from("sessions")
    .select("date, start_time, end_time, trainer_id, trainers(name, hourly_rate_inr, employment_type)").eq("status", "Completed");
  const months = [...new Set((sessions ?? []).map((s) => s.date.slice(0, 7)))].sort().reverse();
  const month = sp.month && months.includes(sp.month) ? sp.month : months[0];
  const hours = (a: string, b: string) => (Number(b.slice(0, 2)) * 60 + Number(b.slice(3, 5)) - Number(a.slice(0, 2)) * 60 - Number(a.slice(3, 5))) / 60;
  const rows = new Map<string, { name: string; type: string; rate: number; sessions: number; hours: number }>();
  for (const s of (sessions ?? []).filter((x) => x.date.startsWith(month ?? ""))) {
    const r = rows.get(s.trainer_id) ?? { name: pick(s, "trainers", "name"), type: pick(s, "trainers", "employment_type"),
      rate: Number(pick(s, "trainers", "hourly_rate_inr")), sessions: 0, hours: 0 };
    r.sessions++; r.hours += hours(s.start_time, s.end_time);
    rows.set(s.trainer_id, r);
  }
  const inr = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;
  const total = [...rows.values()].reduce((a, r) => a + r.hours * r.rate, 0);

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">Trainer payouts</h1>
      <div className="flex flex-wrap gap-2 text-sm">
        {months.map((m) => <a key={m} href={`/admin/payouts?month=${m}`} className={m === month ? "pill-info" : "pill-gray"}>{m}</a>)}
      </div>
      {!month ? <p className="muted">No completed sessions yet.</p> : (
        <div className="card overflow-x-auto p-0">
          <table className="w-full">
            <thead><tr><th className="th">Trainer</th><th className="th">Type</th><th className="th">Sessions</th><th className="th">Hours</th><th className="th">Rate</th><th className="th">Amount</th></tr></thead>
            <tbody>
              {[...rows.entries()].map(([id, r]) => (
                <tr key={id}><td className="td">{r.name}</td><td className="td">{r.type}</td><td className="td">{r.sessions}</td>
                  <td className="td">{r.hours}</td><td className="td">{inr(r.rate)}</td><td className="td font-medium">{inr(r.hours * r.rate)}</td></tr>
              ))}
              <tr><td className="td font-semibold" colSpan={5}>Total for {month}</td><td className="td font-semibold">{inr(total)}</td></tr>
            </tbody>
          </table>
        </div>
      )}
      <p className="muted">Counts completed sessions only. Full-time trainers are listed for cost tracking.</p>
    </div>
  );
}
