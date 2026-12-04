import Link from "next/link";
import { notFound } from "next/navigation";
import { requireProfile } from "@/lib/auth";
import { pick } from "@/lib/pick";
import { batchAttendance, pct } from "@/lib/clientStats";

export default async function ClientBatch({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase } = await requireProfile(["client"]);
  const { data: b } = await supabase.from("batches").select("*, courses(name)").eq("batch_id", id).single();
  if (!b) notFound(); // RLS hides other clients' batches
  const { data: enrolled } = await supabase.from("enrollments").select("trainees(trainee_id, name, employee_id, designation)").eq("batch_id", id);
  const { perTrainee } = await batchAttendance(supabase, [id]);
  const rows = (enrolled ?? []).map((e) => ({
    id: pick(e, "trainees", "trainee_id"), name: pick(e, "trainees", "name"),
    emp: pick(e, "trainees", "employee_id"), role: pick(e, "trainees", "designation"),
  })).sort((a, b) => a.name.localeCompare(b.name));

  return (
    <div className="space-y-4">
      <Link href="/client" className="text-sm text-blue-700">← Our batches</Link>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="mr-auto text-xl font-semibold">{b.batch_id} · {pick(b, "courses", "name")}</h1>
        <a className="btn" href={`/client/batches/${id}/report`}>Download report (CSV)</a>
      </div>
      <div className="card overflow-x-auto p-0">
        <table className="w-full">
          <thead><tr><th className="th">Employee</th><th className="th">Employee ID</th><th className="th">Designation</th><th className="th">Sessions attended</th><th className="th">Attendance</th></tr></thead>
          <tbody>
            {rows.map((r) => {
              const a = perTrainee.get(r.id);
              return <tr key={r.id}><td className="td">{r.name}</td><td className="td">{r.emp}</td><td className="td">{r.role}</td>
                <td className="td">{a ? `${a.present} / ${a.total}` : "–"}</td><td className="td">{pct(a)}</td></tr>;
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
