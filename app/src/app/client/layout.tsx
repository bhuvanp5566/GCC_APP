import { Shell } from "@/components/Shell";
import { requireProfile } from "@/lib/auth";

export default async function ClientLayout({ children }: { children: React.ReactNode }) {
  const { profile } = await requireProfile(["client"]);
  return <Shell profile={profile}>{children}</Shell>;
}
