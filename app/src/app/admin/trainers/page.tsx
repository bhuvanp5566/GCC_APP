import Link from "next/link";
import { requireProfile, STAFF } from "@/lib/auth";
import { pick } from "@/lib/pick";

export default async function Trainers({ searchParams }: { searchParams: Promise<{ skill?: string }> }) {
  const { skill } = await searchParams;
  const { supabase } = await requireProfile(STAFF);
  const [{ data: trainers }, { data: skills }] = await Promise.all([
    supabase.from("trainers").select("*, trainer_skills(proficiency, certified, skill_id, skills(name))").order("name"),
    supabase.from("skills").select("skill_id, name").order("name"),
  ]);
  const list = (trainers ?? []).filter((t) => !skill || t.trainer_skills.some((s: { skill_id: string }) => s.skill_id === skill));

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">Trainers</h1>
      <div className="flex flex-wrap gap-2 text-sm">
        <Link href="/admin/trainers" className={!skill ? "pill-info" : "pill-gray"}>All</Link>
        {(skills ?? []).map((s) => (
          <Link key={s.skill_id} href={`/admin/trainers?skill=${s.skill_id}`} className={skill === s.skill_id ? "pill-info" : "pill-gray"}>{s.name}</Link>
        ))}
      </div>
      <div className="card overflow-x-auto p-0">
        <table className="w-full">
          <thead><tr><th className="th">Trainer</th><th className="th">Skills</th><th className="th">Type</th><th className="th">City</th><th className="th">Rate / hr</th><th className="th">Rating</th><th className="th">Status</th></tr></thead>
          <tbody>
            {list.map((t) => (
              <tr key={t.trainer_id}>
                <td className="td"><Link className="font-medium text-blue-700" href={`/admin/trainers/${t.trainer_id}`}>{t.name}</Link><div className="text-xs text-gray-500">{t.trainer_id}</div></td>
                <td className="td"><div className="flex flex-wrap gap-1">
                  {t.trainer_skills.map((s: unknown, i: number) => (
                    <span key={i} className="pill-gray">{pick(s, "skills", "name")} {pick(s, "proficiency")}/5{pick(s, "certified") === "true" ? " ✓" : ""}</span>
                  ))}</div></td>
                <td className="td">{t.employment_type}</td>
                <td className="td">{t.city}</td>
                <td className="td">₹{Number(t.hourly_rate_inr).toLocaleString("en-IN")}</td>
                <td className="td">{t.avg_rating}</td>
                <td className="td"><span className={t.status === "Active" ? "pill-ok" : "pill-gray"}>{t.status}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="muted">✓ = certified</p>
    </div>
  );
}
