import { Shell } from "@/components/Shell";
import { requireProfile, STAFF } from "@/lib/auth";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const { profile } = await requireProfile(STAFF);
  return <Shell profile={profile}>{children}</Shell>;
}
