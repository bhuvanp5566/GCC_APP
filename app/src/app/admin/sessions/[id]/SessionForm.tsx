"use client";
import { useActionState, useState } from "react";
import { saveSession, type SaveResult } from "./actions";
import { IssuePill } from "@/components/Issue";

type Opt = { id: string; label: string };
type Candidate = { trainer_id: string; name: string; proficiency: number | null; certified: boolean;
  blocks: number; warnings: number; issues: string[] };

export function SessionForm(props: {
  sessionId: string;
  initial: { date: string; slot: string; trainer_id: string; venue_id: string; status: string; override_reason: string | null };
  trainers: Opt[]; venues: Opt[]; candidates: Candidate[];
}) {
  const [state, action, pending] = useActionState<SaveResult, FormData>(saveSession.bind(null, props.sessionId), null);
  const [trainer, setTrainer] = useState(props.initial.trainer_id);

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_1.2fr]">
      <form action={action} className="card space-y-3">
        <h2 className="font-semibold">Edit session</h2>
        <label className="block text-sm">Date<input name="date" type="date" defaultValue={props.initial.date} className="input mt-1" required /></label>
        <label className="block text-sm">Slot
          <select name="slot" defaultValue={props.initial.slot} className="input mt-1">
            <option value="AM">AM · 09:30–12:30</option><option value="PM">PM · 13:30–16:30</option>
          </select></label>
        <label className="block text-sm">Trainer
          <select name="trainer_id" value={trainer} onChange={(e) => setTrainer(e.target.value)} className="input mt-1">
            {props.trainers.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
          </select></label>
        <label className="block text-sm">Venue
          <select name="venue_id" defaultValue={props.initial.venue_id} className="input mt-1">
            {props.venues.map((v) => <option key={v.id} value={v.id}>{v.label}</option>)}
          </select></label>
        <label className="block text-sm">Status
          <select name="status" defaultValue={props.initial.status} className="input mt-1">
            <option>Scheduled</option><option>Completed</option><option>Cancelled</option>
          </select></label>
        <label className="block text-sm">Override reason (needed only to accept warnings)
          <input name="override_reason" defaultValue={props.initial.override_reason ?? ""} className="input mt-1"
            placeholder="Client approved substitute trainer" /></label>
        <button className="btn-primary" disabled={pending}>{pending ? "Checking…" : "Check and save"}</button>
        {state && (
          <div className={`rounded-lg p-3 text-sm ${state.ok ? "bg-green-50 text-green-800" : "bg-red-50 text-red-800"}`}>
            <p className="font-medium">{state.message}</p>
            <ul className="mt-2 space-y-1">
              {state.issues.map((i, k) => <li key={k} className="flex gap-2"><IssuePill rule={i.rule} severity={i.severity} />{i.message}</li>)}
            </ul>
          </div>
        )}
      </form>

      <div className="card">
        <h2 className="font-semibold">Suggested trainers</h2>
        <p className="muted mb-3">Ranked by fewest problems, then skill level. Pick one, then check and save.</p>
        <ul className="divide-y divide-gray-100">
          {props.candidates.filter((c) => c.proficiency !== null || c.trainer_id === trainer).slice(0, 8).map((c) => (
            <li key={c.trainer_id} className="flex items-start gap-3 py-2 text-sm">
              <div className="flex-1">
                <p className="font-medium">{c.name} {c.trainer_id === trainer && <span className="pill-info ml-1">Selected</span>}</p>
                <p className="text-xs text-gray-500">
                  {c.proficiency ? `Skill ${c.proficiency}/5${c.certified ? " · certified" : ""}` : "Doesn't have this skill"}
                </p>
                {c.issues.map((m, k) => <p key={k} className="text-xs text-gray-600">• {m}</p>)}
              </div>
              {c.blocks ? <span className="pill-block">Blocked</span> : c.warnings ? <span className="pill-warn">Warnings</span> : <span className="pill-ok">Available</span>}
              <button type="button" className="btn text-xs" onClick={() => setTrainer(c.trainer_id)}>Use</button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
