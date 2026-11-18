// Saving a new patient together with their medical alerts. Used by the New
// patient page and by "New patient" on the booking form, so both save the
// same way. Must run inside a transaction (pass `tx`), so the patient, the
// alerts and their audit rows are all saved, or none of them.
import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import type { MedicalAlertKind } from "@/generated/prisma/enums";
import { snapshot, writeAudit } from "@/lib/audit";
import type { Staff } from "@/lib/auth/staff";
import type { PatientInput } from "./validation";

export async function createPatientRecord(
  tx: Prisma.TransactionClient,
  staff: Staff,
  data: PatientInput,
  alerts: { kind: string; details: string }[],
): Promise<string> {
  const patient = await tx.patient.create({
    data: { ...data, createdById: staff.id, updatedById: staff.id },
  });
  await writeAudit(tx, staff, "CREATE", "patients", patient.id, snapshot(data));
  await addAlerts(tx, staff, patient.id, alerts);
  return patient.id;
}

/** Adds medical alerts to a patient, each with its audit row (inside a transaction). */
export async function addAlerts(
  tx: Prisma.TransactionClient,
  staff: Staff,
  patientId: string,
  alerts: { kind: string; details: string }[],
) {
  for (const a of alerts) {
    const alert = await tx.medicalAlert.create({
      data: { patientId, kind: a.kind as MedicalAlertKind, details: a.details, createdById: staff.id },
    });
    await writeAudit(tx, staff, "CREATE", "medical_alerts", alert.id, { patientId, ...snapshot(a) });
  }
}

/**
 * Removes medical alerts from a patient (the rows are kept, with archived_at,
 * so they stay in the history), each with its audit row. Only alerts that
 * belong to this patient and are still shown are touched.
 */
export async function removeAlerts(tx: Prisma.TransactionClient, staff: Staff, patientId: string, ids: string[]) {
  if (ids.length === 0) return;
  const current = await tx.medicalAlert.findMany({
    where: { id: { in: ids }, patientId, archivedAt: null },
    select: { id: true },
  });
  for (const { id } of current) {
    await tx.medicalAlert.update({ where: { id }, data: { archivedAt: new Date(), archivedById: staff.id } });
    await writeAudit(tx, staff, "ARCHIVE", "medical_alerts", id, { patientId });
  }
}
