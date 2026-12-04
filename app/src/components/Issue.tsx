const LABEL: Record<string, string> = {
  R1: "Trainer clash", R2: "Room clash", R3: "On leave", R4: "Holiday/weekend",
  R5: "Skill gap", R6: "Availability", R7: "Capacity", R8: "Inactive trainer",
};

export function IssuePill({ rule, severity }: { rule: string; severity: string }) {
  return <span className={severity === "block" ? "pill-block" : "pill-warn"}>{LABEL[rule] ?? rule}</span>;
}
