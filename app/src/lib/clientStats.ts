import type { SupabaseClient } from "@supabase/supabase-js";

type Tally = { present: number; total: number };

/**
 * Attendance totals for the given batches, computed in the database (view `attendance_summary`):
 * one row per trainee per batch, so large batches never hit the API's 1,000-row limit.
 * Row-level security still applies, so each viewer only gets totals they are allowed to see.
 */
export async function batchAttendance(supabase: SupabaseClient, batchIds: string[]) {
  const { data, error } = await supabase.from("attendance_summary")
    .select("batch_id, trainee_id, attended, total").in("batch_id", batchIds);
  if (error) throw new Error(`Couldn't load attendance totals: ${error.message}`);
  const perBatch = new Map<string, Tally>();
  const perTrainee = new Map<string, Tally>();
  for (const row of data ?? []) {
    for (const [map, key] of [[perBatch, row.batch_id], [perTrainee, row.trainee_id]] as const) {
      const r = map.get(key) ?? { present: 0, total: 0 };
      r.present += row.attended;
      r.total += row.total;
      map.set(key, r);
    }
  }
  return { perBatch, perTrainee };
}

export const pct = (r?: Tally) => (r && r.total ? `${Math.round((r.present / r.total) * 100)}%` : "–");
