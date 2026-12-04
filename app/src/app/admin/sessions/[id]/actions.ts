"use server";
import { revalidatePath } from "next/cache";
import { requireProfile, STAFF } from "@/lib/auth";
import { SLOT_TIMES, type Slot } from "@/lib/dates";

export type Issue = { rule: string; severity: "block" | "warn"; message: string };
export type SaveResult = { ok: boolean; message: string; issues: Issue[] } | null;

/** Save a session after running every scheduling rule against the proposed values. */
export async function saveSession(sessionId: string, _prev: SaveResult, form: FormData): Promise<SaveResult> {
  const { supabase } = await requireProfile(STAFF);
  const slot = String(form.get("slot")) as Slot;
  const values = {
    date: String(form.get("date")),
    slot,
    start_time: SLOT_TIMES[slot][0],
    end_time: SLOT_TIMES[slot][1],
    trainer_id: String(form.get("trainer_id")),
    venue_id: String(form.get("venue_id")),
    status: String(form.get("status")),
  };
  const reason = String(form.get("override_reason") ?? "").trim();
  const { data: batch } = await supabase.from("sessions").select("batch_id").eq("session_id", sessionId).single();
  if (!batch) return { ok: false, message: "Session not found.", issues: [] };

  let issues: Issue[] = [];
  if (values.status !== "Cancelled") {
    const { data, error } = await supabase.rpc("check_session", {
      p_session_id: sessionId, p_batch_id: batch.batch_id, p_date: values.date,
      p_start: values.start_time, p_end: values.end_time,
      p_trainer_id: values.trainer_id, p_venue_id: values.venue_id,
    });
    if (error) return { ok: false, message: error.message, issues: [] };
    issues = (data ?? []) as Issue[];
  }

  // Hard rules block the save; only a holiday/weekend (R4) can be overridden, and only with a reason.
  const hard = issues.filter((i) => i.severity === "block" && !(i.rule === "R4" && reason));
  if (hard.length) return { ok: false, message: "Not saved: fix the blocked items below.", issues };
  const warns = issues.filter((i) => i.severity === "warn" || i.rule === "R4");
  if (warns.length && !reason) {
    return { ok: false, message: "Not saved: these warnings need a reason before you can override them.", issues };
  }

  const { error } = await supabase.from("sessions").update({
    ...values,
    override_reason: warns.length ? reason : null,
    override_rules: [...new Set(warns.map((w) => w.rule))],
    updated_at: new Date().toISOString(),
  }).eq("session_id", sessionId);
  if (error) return { ok: false, message: error.message, issues };

  revalidatePath("/admin", "layout");
  return { ok: true, message: warns.length ? "Saved with override." : "Saved. No problems.", issues };
}
