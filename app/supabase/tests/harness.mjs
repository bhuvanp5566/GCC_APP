// Shared test harness: real migrations + seed in an in-memory Postgres (PGlite) with a stubbed Supabase "auth" schema.
// `as(email, sql)` runs a query as that logged-in user (role "authenticated", auth.uid() = their id), like PostgREST would.
import { PGlite } from "@electric-sql/pglite";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const APP = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
export const db = new PGlite();
export const ok = (c, m) => { console.log(`${c ? "PASS" : "FAIL"}  ${m}`); if (!c) process.exitCode = 1; };

await db.exec(`
  create role anon nologin; create role authenticated nologin;
  create schema auth; create schema extensions;
  create table auth.users (instance_id uuid, id uuid primary key, aud text, role text, email text, encrypted_password text,
    email_confirmed_at timestamptz, raw_app_meta_data jsonb, raw_user_meta_data jsonb, created_at timestamptz, updated_at timestamptz,
    confirmation_token text, email_change text, email_change_token_new text, recovery_token text);
  create table auth.identities (id uuid, user_id uuid, identity_data jsonb, provider text, provider_id text,
    last_sign_in_at timestamptz, created_at timestamptz, updated_at timestamptz);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
  create function extensions.crypt(text, text) returns text language sql as $$ select 'hash' $$;
  create function extensions.gen_salt(text) returns text language sql as $$ select 'salt' $$;
  grant usage on schema public, auth, extensions to authenticated, anon;
  grant execute on function auth.uid() to authenticated, anon;
  alter default privileges in schema public grant all on tables to authenticated, anon;
  alter default privileges in schema public grant execute on functions to authenticated, anon;
`);

for (const f of fs.readdirSync(path.join(APP, "migrations")).sort()) {
  await db.exec(fs.readFileSync(path.join(APP, "migrations", f), "utf8"));
  console.log("applied", f);
}
await db.exec(fs.readFileSync(path.join(APP, "seed.sql"), "utf8"));
console.log("seed applied");

export const uid = async (email) => (await db.query("select user_id from profiles where email = $1", [email])).rows[0].user_id;
export const as = async (email, sql, params = []) => {
  await db.exec("reset role");
  await db.query("select set_config('test.uid', $1, false)", [email ? await uid(email) : ""]);
  await db.exec("set role authenticated");
  try { return (await db.query(sql, params)).rows; } finally { await db.exec("reset role"); }
};
