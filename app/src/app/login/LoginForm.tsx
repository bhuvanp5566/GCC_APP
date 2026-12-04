"use client";
import { useActionState, useRef } from "react";
import { signIn } from "./actions";

const DEMO = [
  ["Admin", "admin@example.com"],
  ["Coordinator", "coordinator@example.com"],
  ["Trainer (Rahul)", "rahul.deshpande@example.com"],
  ["Trainer (Arjun)", "arjun.rao@example.com"],
  ["GCC client (Contoso)", "client.cl02@example.com"],
  ["GCC client (Northwind)", "client.cl01@example.com"],
  ["Trainee (Uday)", "uday.patil1@example.com"],
];

export function LoginForm({ showDemo }: { showDemo: boolean }) {
  const [error, action, pending] = useActionState(signIn, null);
  const email = useRef<HTMLInputElement>(null);
  return (
    <form action={action} className="space-y-3">
      <input ref={email} name="email" type="email" required placeholder="name@company.com" className="input" />
      <input name="password" type="password" required placeholder="Password" className="input" />
      {error && <p className="text-sm text-red-700">{error}</p>}
      <button className="btn-primary w-full justify-center py-2" disabled={pending}>
        {pending ? "Signing in…" : "Sign in"}
      </button>
      {showDemo && (
        <div className="pt-3">
          <p className="muted mb-2">Demo accounts (password: DEMO_PASSWORD in .env.local)</p>
          <div className="flex flex-wrap gap-2">
            {DEMO.map(([label, addr]) => (
              <button key={addr} type="button" className="btn text-xs"
                onClick={() => { if (email.current) email.current.value = addr; }}>
                {label}
              </button>
            ))}
          </div>
        </div>
      )}
    </form>
  );
}
