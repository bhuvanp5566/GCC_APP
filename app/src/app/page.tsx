import { redirect } from "next/navigation";
import { HOME, requireProfile } from "@/lib/auth";

export default async function Home() {
  const { profile } = await requireProfile();
  redirect(HOME[profile.role]);
}
