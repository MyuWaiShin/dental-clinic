// The lengths a booking type can have. A fixed list (instead of typing
// minutes) means a length can't be mistyped, e.g. 300 instead of 30.

export const DURATION_CHOICES = [10, 15, 20, 30, 45, 60, 75, 90, 120, 150, 180, 240] as const;

export function isDurationChoice(minutes: number): boolean {
  return (DURATION_CHOICES as readonly number[]).includes(minutes);
}

/** 90 → { hours: 1, minutes: 30 }, for the "1 h 30 min" text. */
export function splitDuration(total: number): { hours: number; minutes: number } {
  return { hours: Math.floor(total / 60), minutes: total % 60 };
}

/** Which translation to use for a length: "30 min", "1 h" or "1 h 30 min". */
export function durationKey(total: number): "durationMinutes" | "durationHours" | "durationHoursMinutes" {
  const { hours, minutes } = splitDuration(total);
  if (hours === 0) return "durationMinutes";
  return minutes === 0 ? "durationHours" : "durationHoursMinutes";
}
