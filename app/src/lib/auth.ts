import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type Role = "admin" | "program_manager" | "coordinator" | "trainer" | "trainee" | "client";
export type Profile = {
  user_id: string;
  name: string;
  email: string;
  role: Role;
  trainer_id: string | null;
  trainee_id: string | null;
  client_id: string | null;
};

export const STAFF: Role[] = ["admin", "program_manager", "coordinator"];

export const HOME: Record<Role, string> = {
  admin: "/admin",
  program_manager: "/admin",
  coordinator: "/admin",
  trainer: "/trainer",
  trainee: "/trainee",
  client: "/client",
};

/** Current user's profile, or redirect to /login. Optionally restrict to some roles. */
export async function requireProfile(allowed?: Role[]) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: profile } = await supabase.from("profiles").select("*").eq("user_id", user.id).single<Profile>();
  if (!profile) redirect("/login?error=no-profile");
  if (allowed && !allowed.includes(profile.role)) redirect(HOME[profile.role]);
  return { supabase, profile };
}
