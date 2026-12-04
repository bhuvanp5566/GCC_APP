import { requireProfile } from "@/lib/auth";
import { pick } from "@/lib/pick";
import { batchAttendance } from "@/lib/clientStats";

/** CSV attendance report for one of the client's own batches. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase } = await requireProfile(["client"]);
  const { data: b } = await supabase.from("batches").select("batch_id").eq("batch_id", id).single();
  if (!b) return new Response("Not found", { status: 404 });
  const { data: enrolled } = await supabase.from("enrollments").select("trainees(trainee_id, name, employee_id, designation)").eq("batch_id", id);
  const { perTrainee } = await batchAttendance(supabase, [id]);
  const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
  const lines = [["Name", "Employee ID", "Designation", "Attended", "Total sessions", "Attendance %"].join(",")];
  const sorted = [...(enrolled ?? [])].sort((a, b) => pick(a, "trainees", "name").localeCompare(pick(b, "trainees", "name")));
  for (const e of sorted) {
    const a = perTrainee.get(pick(e, "trainees", "trainee_id"));
    lines.push([esc(pick(e, "trainees", "name")), esc(pick(e, "trainees", "employee_id")), esc(pick(e, "trainees", "designation")),
      a?.present ?? 0, a?.total ?? 0, a?.total ? Math.round((a.present / a.total) * 100) : ""].join(","));
  }
  return new Response(lines.join("\n"), {
    headers: { "Content-Type": "text/csv", "Content-Disposition": `attachment; filename="${id}-attendance.csv"` },
  });
}
