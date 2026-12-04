import type { SupabaseClient } from "@supabase/supabase-js";

/** Attendance summary for the batches a client can see (RLS limits it to their own). */
export async function batchAttendance(supabase: SupabaseClient, batchIds: string[]) {
  const { data } = await supabase.from("attendance")
    .select("trainee_id, status, sessions!inner(batch_id)").in("sessions.batch_id", batchIds);
  const perBatch = new Map<string, { present: number; total: number }>();
  const perTrainee = new Map<string, { present: number; total: number }>();
  for (const a of data ?? []) {
    const s = a.sessions as unknown as { batch_id: string } | { batch_id: string }[];
    const batchId = Array.isArray(s) ? s[0]?.batch_id : s?.batch_id;
    for (const [map, key] of [[perBatch, batchId], [perTrainee, a.trainee_id]] as const) {
      const r = map.get(key) ?? { present: 0, total: 0 };
      r.total++;
      if (a.status !== "Absent") r.present++;
      map.set(key, r);
    }
  }
  return { perBatch, perTrainee };
}

export const pct = (r?: { present: number; total: number }) => (r && r.total ? `${Math.round((r.present / r.total) * 100)}%` : "–");
