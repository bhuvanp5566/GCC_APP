import Link from "next/link";
import { requireProfile, STAFF } from "@/lib/auth";
import { fmt } from "@/lib/dates";
import { pick } from "@/lib/pick";

export default async function Batches() {
  const { supabase } = await requireProfile(STAFF);
  const { data: batches } = await supabase.from("batches")
    .select("*, clients(name), courses(name), trainers(name), sessions(status)").order("start_date");
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">Batches</h1>
      <div className="card overflow-x-auto p-0">
        <table className="w-full">
          <thead><tr><th className="th">Batch</th><th className="th">Client</th><th className="th">Course</th><th className="th">Dates</th><th className="th">Lead trainer</th><th className="th">Progress</th><th className="th">Status</th></tr></thead>
          <tbody>
            {(batches ?? []).map((b) => {
              const total = b.sessions.length;
              const done = b.sessions.filter((s: { status: string }) => s.status === "Completed").length;
              return (
                <tr key={b.batch_id}>
                  <td className="td"><Link className="font-medium text-blue-700" href={`/admin/batches/${b.batch_id}`}>{b.batch_id}</Link><div className="text-xs text-gray-500">{b.batch_code}</div></td>
                  <td className="td">{pick(b, "clients", "name")}</td>
                  <td className="td">{pick(b, "courses", "name")}<div className="text-xs text-gray-500">{b.mode} · {b.slot} · {b.planned_trainees} trainees</div></td>
                  <td className="td whitespace-nowrap">{fmt(b.start_date, { day: "numeric", month: "short" })} – {fmt(b.end_date, { day: "numeric", month: "short", year: "2-digit" })}</td>
                  <td className="td">{pick(b, "trainers", "name")}</td>
                  <td className="td w-32"><div className="h-1.5 rounded bg-gray-100"><div className="h-1.5 rounded bg-blue-600" style={{ width: `${total ? (done / total) * 100 : 0}%` }} /></div><div className="text-xs text-gray-500">{done}/{total} sessions</div></td>
                  <td className="td"><span className={b.status === "In Progress" ? "pill-info" : b.status === "Completed" ? "pill-ok" : "pill-gray"}>{b.status}</span></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
