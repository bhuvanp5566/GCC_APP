import Link from "next/link";
import type { Profile } from "@/lib/auth";
import { signOut } from "@/app/login/actions";

const NAV: Record<string, [string, string][]> = {
  staff: [["/admin", "Dashboard"], ["/admin/schedule", "Scheduler"], ["/admin/trainers", "Trainers"], ["/admin/batches", "Batches"], ["/admin/payouts", "Payouts"]],
  trainer: [["/trainer", "My sessions"], ["/trainer/availability", "Availability and leave"]],
  trainee: [["/trainee", "My schedule"]],
  client: [["/client", "Our batches"]],
};

const ROLE_LABEL: Record<string, string> = {
  admin: "Admin", program_manager: "Program manager", coordinator: "Coordinator",
  trainer: "Trainer", trainee: "Trainee", client: "GCC client",
};

export function Shell({ profile, children }: { profile: Profile; children: React.ReactNode }) {
  const key = ["admin", "program_manager", "coordinator"].includes(profile.role) ? "staff" : profile.role;
  return (
    <div className="min-h-screen">
      <header className="border-b border-gray-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
          <Link href="/" className="font-semibold text-blue-800">GCC Skills</Link>
          <nav className="flex flex-wrap gap-4 text-sm">
            {NAV[key].map(([href, label]) => (
              <Link key={href} href={href} className="text-gray-700 hover:text-blue-700">{label}</Link>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-3 text-sm">
            <span className="text-gray-600">{profile.name} · {ROLE_LABEL[profile.role]}</span>
            <form action={signOut}><button className="btn text-xs">Sign out</button></form>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6">{children}</main>
    </div>
  );
}
