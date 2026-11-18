// How the patient list can be sorted. Kept apart from the database code so
// the screen can use the same list of choices.

export const PATIENT_SORTS = ["updated", "newest", "oldest", "name", "lastVisit", "nextVisit"] as const;
export type PatientSort = (typeof PATIENT_SORTS)[number];

/**
 * Reads ?sort=… from the address; anything unknown falls back to "recently
 * changed first". The list is always in the order the dropdown shows.
 */
export function readPatientSort(raw: unknown): PatientSort {
  if (typeof raw === "string" && (PATIENT_SORTS as readonly string[]).includes(raw)) return raw as PatientSort;
  return "updated";
}
