import { Shell } from "@/components/Shell";
import { requireProfile } from "@/lib/auth";

export default async function TraineeLayout({ children }: { children: React.ReactNode }) {
  const { profile } = await requireProfile(["trainee"]);
  return <Shell profile={profile}>{children}</Shell>;
}
