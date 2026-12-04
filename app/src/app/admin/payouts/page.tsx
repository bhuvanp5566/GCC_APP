import { requireProfile, STAFF } from "@/lib/auth";

/** Trainer payout report: completed hours × hourly rate, per month. */
export default async function Payouts({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const { supabase } = await requireProfile(STAFF);
  const sp = await searchParams;
  // Totals are computed in the database (view payout_summary): one row per trainer per month.
  const { data: monthRows, error: monthErr } = await supabase.from("payout_summary").select("month");
  if (monthErr) throw new Error(`Couldn't load payouts: ${monthErr.message}`);
  const months = [...new Set((monthRows ?? []).map((r) => r.month as string))].sort().reverse();
  const month = sp.month && months.includes(sp.month) ? sp.month : months[0];
  const { data: summary, error } = month
    ? await supabase.from("payout_summary").select("*").eq("month", month).order("name")
    : { data: [], error: null };
  if (error) throw new Error(`Couldn't load payouts: ${error.message}`);
  const rows = new Map((summary ?? []).map((r) => [r.trainer_id as string, {
    name: r.name as string, type: r.employment_type as string, rate: Number(r.rate),
    sessions: Number(r.sessions), hours: Number(r.hours), amount: Number(r.amount),
  }]));
  const inr = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;
  const total = [...rows.values()].reduce((a, r) => a + r.amount, 0);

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
                  <td className="td">{r.hours}</td><td className="td">{inr(r.rate)}</td><td className="td font-medium">{inr(r.amount)}</td></tr>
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
