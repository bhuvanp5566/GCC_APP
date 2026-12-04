import { Shell } from "@/components/Shell";
import { requireProfile } from "@/lib/auth";

export default async function TrainerLayout({ children }: { children: React.ReactNode }) {
  const { profile } = await requireProfile(["trainer"]);
  return <Shell profile={profile}>{children}</Shell>;
}
