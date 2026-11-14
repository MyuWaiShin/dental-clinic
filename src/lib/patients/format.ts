/** The short patient number staff see, e.g. 12 → "P-000012". */
export function patientLabel(patientNumber: number): string {
  return `P-${String(patientNumber).padStart(6, "0")}`;
}
