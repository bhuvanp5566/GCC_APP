/** Date helpers. All dates are plain ISO strings (YYYY-MM-DD) in local calendar terms. */

export const iso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export const parse = (s: string) => {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
};

export const addDays = (s: string, n: number) => {
  const d = parse(s);
  d.setDate(d.getDate() + n);
  return iso(d);
};

export const today = () => iso(new Date());

/** Monday of the week containing the given date. */
export const mondayOf = (s: string) => {
  const d = parse(s);
  const dow = (d.getDay() + 6) % 7; // Mon = 0
  d.setDate(d.getDate() - dow);
  return iso(d);
};

export const fmt = (s: string, opts: Intl.DateTimeFormatOptions = { weekday: "short", day: "numeric", month: "short" }) =>
  parse(s).toLocaleDateString("en-IN", opts);

export const SLOT_TIMES = { AM: ["09:30", "12:30"], PM: ["13:30", "16:30"] } as const;
export type Slot = keyof typeof SLOT_TIMES;
