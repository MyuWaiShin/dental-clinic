// The colours a dentist can have on the calendar. A fixed list (instead of
// any colour) keeps them easy to tell apart and readable with white text.
// Red is left out on purpose: red means "medical alert" in this app.
export const DENTIST_COLORS = [
  { key: "blue", value: "#2563eb" },
  { key: "green", value: "#16a34a" },
  { key: "purple", value: "#9333ea" },
  { key: "orange", value: "#ea580c" },
  { key: "pink", value: "#db2777" },
  { key: "teal", value: "#0d9488" },
  { key: "indigo", value: "#4f46e5" },
  { key: "brown", value: "#92400e" },
  { key: "olive", value: "#4d7c0f" },
  { key: "grey", value: "#57534e" },
] as const;

export type DentistColorKey = (typeof DENTIST_COLORS)[number]["key"];

export function isDentistColor(value: string): boolean {
  return DENTIST_COLORS.some((c) => c.value === value);
}
