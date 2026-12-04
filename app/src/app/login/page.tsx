import { LoginForm } from "./LoginForm";

export default function LoginPage() {
  const isLocal = process.env.NEXT_PUBLIC_SHOW_DEMO_LOGINS === "true";
  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <div className="card w-full max-w-sm">
        <h1 className="text-lg font-semibold">GCC Skills</h1>
        <p className="muted mb-5">Trainer management and scheduling</p>
        <LoginForm showDemo={isLocal} />
      </div>
    </main>
  );
}
