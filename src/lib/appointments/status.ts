// What can happen to an appointment next. Pure rules (no database), tested
// in status.test.ts.
//
//   Booked ──→ Arrived ──→ In treatment ──→ Completed
//     │  ↖undo──┘   ↖──undo──┘     ↖──undo (reopen)──┘
//     ├──→ No-show (undo: back to Booked)
//     └──→ Cancelled (with a reason; final: book again instead)
//
// Arrived / In treatment / Completed / No-show can't be marked for an
// appointment on a later day (that would be a mistake). Undoing is always
// allowed. Only a Booked appointment can be rescheduled or changed.

export const STATUSES = ["BOOKED", "ARRIVED", "IN_TREATMENT", "COMPLETED", "NO_SHOW", "CANCELLED"] as const;
export type Status = (typeof STATUSES)[number];

/** A step forward, or an undo of the last step. */
export type StatusStep = { to: Status; kind: "forward" | "undo" };

const STEPS: Record<Status, StatusStep[]> = {
  BOOKED: [
    { to: "ARRIVED", kind: "forward" },
    { to: "NO_SHOW", kind: "forward" },
  ],
  ARRIVED: [
    { to: "IN_TREATMENT", kind: "forward" },
    { to: "BOOKED", kind: "undo" },
  ],
  IN_TREATMENT: [
    { to: "COMPLETED", kind: "forward" },
    { to: "ARRIVED", kind: "undo" },
  ],
  COMPLETED: [{ to: "IN_TREATMENT", kind: "undo" }],
  NO_SHOW: [{ to: "BOOKED", kind: "undo" }],
  CANCELLED: [],
};

/**
 * The status changes offered for an appointment. `appointmentDate` and
 * `today` are clinic dates; forward steps need the appointment to be today
 * or earlier.
 */
export function nextSteps(from: Status, appointmentDate: Date, today: Date): StatusStep[] {
  const notInFuture = appointmentDate.getTime() <= today.getTime();
  return STEPS[from].filter((s) => s.kind === "undo" || notInFuture);
}

/** Is this change allowed? (The server checks this before saving.) */
export function canChange(from: Status, to: Status, appointmentDate: Date, today: Date): boolean {
  return nextSteps(from, appointmentDate, today).some((s) => s.to === to);
}

/** Cancelling: before the patient is being treated. */
export function canCancel(status: Status): boolean {
  return status === "BOOKED" || status === "ARRIVED";
}

/** Rescheduling or changing the details: only while still just booked. */
export function canEdit(status: Status): boolean {
  return status === "BOOKED";
}
