const LABEL: Record<string, string> = {
  R1: "Trainer clash", R2: "Room clash", R3: "On leave", R4: "Holiday/weekend",
  R5: "Skill gap", R6: "Availability", R7: "Capacity", R8: "Inactive trainer",
};

/** Rule badge: red = blocked, amber = warning, grey = warning an admin accepted with a reason. */
export function IssuePill({ rule, severity, accepted }: { rule: string; severity: string; accepted?: boolean }) {
  const label = LABEL[rule] ?? rule;
  if (accepted) return <span className="pill-gray" title="Accepted with a reason">✓ {label} (accepted)</span>;
  return <span className={severity === "block" ? "pill-block" : "pill-warn"}>{label}</span>;
}
