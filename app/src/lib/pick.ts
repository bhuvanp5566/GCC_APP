/** Read a value through nested Supabase relations, e.g. pick(session, "batches", "courses", "name"). */
export function pick(obj: unknown, ...path: string[]): string {
  let cur: unknown = obj;
  for (const key of path) {
    if (Array.isArray(cur)) cur = cur[0];
    if (cur == null || typeof cur !== "object") return "";
    cur = (cur as Record<string, unknown>)[key];
  }
  return cur == null ? "" : String(cur);
}
