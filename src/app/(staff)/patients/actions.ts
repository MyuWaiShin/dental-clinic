"use server";
// Server actions for patients and their medical alerts.
// Every action: 1) checks the login, 2) checks the input, 3) saves the change
// and its audit-log row together in one transaction.

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getStaff, requireAdmin } from "@/lib/auth/staff";
import { prisma } from "@/lib/prisma";
import { diff, snapshot, writeAudit } from "@/lib/audit";
import { findDuplicates } from "@/lib/patients/queries";
import {
  readPatientForm,
  validateAlert,
  validatePatient,
} from "@/lib/patients/validation";
import type { AlertFormState, PatientFormState } from "@/lib/patients/form-state";
import type { MedicalAlertKind } from "@/generated/prisma/enums";

/** Ids of the duplicates the receptionist ticked "I have checked" for. */
function acknowledged(formData: FormData): Set<string> {
  return new Set(
    String(formData.get("acknowledgedDuplicates") ?? "")
      .split(",")
      .filter(Boolean),
  );
}

// ---------------------------------------------------------------- create ----

export async function createPatientAction(
  _prev: PatientFormState,
  formData: FormData,
): Promise<PatientFormState> {
  const staff = await getStaff();
  const values = readPatientForm(formData);

  const result = validatePatient(values);
  if (!result.ok) return { values, errors: result.errors };
  const data = result.data;

  // Possible duplicate? Show it, and only continue once it has been checked.
  const duplicates = await findDuplicates(data);
  const ack = acknowledged(formData);
  if (duplicates.some((d) => !ack.has(d.id))) return { values, duplicates };

  let id: string;
  try {
    id = await prisma.$transaction(async (tx) => {
      const patient = await tx.patient.create({
        data: { ...data, createdById: staff.id, updatedById: staff.id },
      });
      await writeAudit(tx, staff, "CREATE", "patients", patient.id, snapshot(data));
      return patient.id;
    });
  } catch (err) {
    console.error("Creating patient failed:", err);
    return { values, formError: "saveFailed" };
  }

  redirect(`/patients/${id}`);
}

// ------------------------------------------------------------------ edit ----

export async function updatePatientAction(
  patientId: string,
  _prev: PatientFormState,
  formData: FormData,
): Promise<PatientFormState> {
  const staff = await getStaff();
  const values = readPatientForm(formData);

  const current = await prisma.patient.findUnique({ where: { id: patientId } });
  if (!current) return { values, formError: "notFound" };
  if (current.archivedAt) return { values, formError: "isDeleted" };

  // The form remembers when it was opened. If someone else saved the patient
  // since then, stop instead of silently overwriting their change.
  const openedVersion = String(formData.get("version") ?? "");
  if (openedVersion !== current.updatedAt.toISOString()) {
    return { values, formError: "changedElsewhere" };
  }

  const result = validatePatient(values);
  if (!result.ok) return { values, errors: result.errors };
  const data = result.data;

  const changes = diff(current, data);
  if (Object.keys(changes).length === 0) redirect(`/patients/${patientId}`);

  // Only check for duplicates if something that identifies the patient changed.
  if (changes.fullName || changes.phone || changes.dateOfBirth) {
    const duplicates = await findDuplicates(data, patientId);
    const ack = acknowledged(formData);
    if (duplicates.some((d) => !ack.has(d.id))) return { values, duplicates };
  }

  try {
    await prisma.$transaction(async (tx) => {
      // "where updatedAt" makes the version check safe even at the same instant.
      const { count } = await tx.patient.updateMany({
        where: { id: patientId, updatedAt: current.updatedAt, archivedAt: null },
        data: { ...data, updatedById: staff.id },
      });
      if (count !== 1) throw new ChangedElsewhere();
      await writeAudit(tx, staff, "UPDATE", "patients", patientId, changes);
    });
  } catch (err) {
    if (err instanceof ChangedElsewhere) return { values, formError: "changedElsewhere" };
    console.error("Updating patient failed:", err);
    return { values, formError: "saveFailed" };
  }

  redirect(`/patients/${patientId}`);
}

class ChangedElsewhere extends Error {}

// ------------------------------------------------------ delete / restore ----
// "Delete" removes the patient from every screen and search. The record is
// kept in the database (archived_at is set), so payments and history stay
// correct and the admin can restore it. Any staff member can delete.

export async function deletePatientAction(patientId: string): Promise<void> {
  const staff = await getStaff();
  await prisma.$transaction(async (tx) => {
    const { count } = await tx.patient.updateMany({
      where: { id: patientId, archivedAt: null },
      data: { archivedAt: new Date(), archivedById: staff.id, updatedById: staff.id },
    });
    if (count === 1) await writeAudit(tx, staff, "ARCHIVE", "patients", patientId);
  });
  revalidatePath("/patients");
  redirect("/patients");
}

/** Only the admin can bring a deleted patient back. */
export async function restorePatientAction(patientId: string): Promise<void> {
  const staff = await requireAdmin();
  await prisma.$transaction(async (tx) => {
    const { count } = await tx.patient.updateMany({
      where: { id: patientId, archivedAt: { not: null } },
      data: { archivedAt: null, archivedById: null, updatedById: staff.id },
    });
    if (count === 1) await writeAudit(tx, staff, "RESTORE", "patients", patientId);
  });
  revalidatePath(`/patients/${patientId}`);
  revalidatePath("/admin/deleted-patients");
}

// -------------------------------------------------------- medical alerts ----

export async function addMedicalAlertAction(
  patientId: string,
  prev: AlertFormState,
  formData: FormData,
): Promise<AlertFormState> {
  const staff = await getStaff();
  const result = validateAlert(formData);
  if (!result.ok) return { errors: result.errors, savedCount: prev.savedCount };

  try {
    await prisma.$transaction(async (tx) => {
      const patient = await tx.patient.findUnique({ where: { id: patientId } });
      if (!patient || patient.archivedAt) throw new Error("Patient missing or deleted");
      const alert = await tx.medicalAlert.create({
        data: {
          patientId,
          kind: result.data.kind as MedicalAlertKind,
          details: result.data.details,
          createdById: staff.id,
        },
      });
      await writeAudit(tx, staff, "CREATE", "medical_alerts", alert.id, {
        patientId,
        ...snapshot(result.data),
      });
    });
  } catch (err) {
    console.error("Adding medical alert failed:", err);
    return { formError: "saveFailed", savedCount: prev.savedCount };
  }

  revalidatePath(`/patients/${patientId}`);
  return { savedCount: (prev.savedCount ?? 0) + 1 };
}

export async function removeMedicalAlertAction(
  patientId: string,
  alertId: string,
): Promise<void> {
  const staff = await getStaff();
  await prisma.$transaction(async (tx) => {
    const { count } = await tx.medicalAlert.updateMany({
      where: { id: alertId, patientId, archivedAt: null },
      data: { archivedAt: new Date(), archivedById: staff.id },
    });
    if (count === 1) {
      await writeAudit(tx, staff, "ARCHIVE", "medical_alerts", alertId, { patientId });
    }
  });
  revalidatePath(`/patients/${patientId}`);
}
