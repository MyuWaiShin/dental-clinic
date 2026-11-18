"use server";
// Server actions for patients and their medical alerts.
// Every action: 1) checks the login, 2) checks the input, 3) saves the change
// and its audit-log row together in one transaction.

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getStaff, requireAdmin } from "@/lib/auth/staff";
import { prisma } from "@/lib/prisma";
import { diff, writeAudit } from "@/lib/audit";
import { findDuplicates } from "@/lib/patients/queries";
import { readAlertRows, readPatientForm, validateAlertRows, validatePatient } from "@/lib/patients/validation";
import { addAlerts, createPatientRecord, removeAlerts } from "@/lib/patients/create";
import type { PatientFormState } from "@/lib/patients/form-state";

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
  const alerts = readAlertRows(formData);

  const result = validatePatient(values);
  const alertResult = validateAlertRows(alerts);
  if (!result.ok || !alertResult.ok) {
    return {
      values,
      alerts,
      errors: result.ok ? undefined : result.errors,
      alertErrors: alertResult.ok ? undefined : alertResult.errors,
    };
  }
  const data = result.data;

  // Possible duplicate? Show it, and only continue once it has been checked.
  const duplicates = await findDuplicates(data);
  const ack = acknowledged(formData);
  if (duplicates.some((d) => !ack.has(d.id))) return { values, alerts, duplicates };

  let id: string;
  try {
    // The patient and their alerts are saved together: all or nothing.
    id = await prisma.$transaction((tx) => createPatientRecord(tx, staff, data, alertResult.data));
  } catch (err) {
    console.error("Creating patient failed:", err);
    return { values, alerts, formError: "saveFailed" };
  }

  // To the patient's page to check the details (it says "added"; Done goes back to the list).
  revalidatePath("/patients");
  redirect(`/patients/${id}?saved=added`);
}

// ------------------------------------------------------------------ edit ----

export async function updatePatientAction(
  patientId: string,
  _prev: PatientFormState,
  formData: FormData,
): Promise<PatientFormState> {
  const staff = await getStaff();
  const values = readPatientForm(formData);
  // Medical alerts on the Edit form: ones to remove, and new ones to add.
  const alerts = readAlertRows(formData);
  const removeAlertIds = formData
    .getAll("removeAlertId")
    .map(String)
    .filter((id) => /^[0-9a-f-]{36}$/i.test(id));
  const keep = { values, alerts, removeAlertIds };

  const current = await prisma.patient.findUnique({ where: { id: patientId } });
  if (!current) return { ...keep, formError: "notFound" };
  if (current.archivedAt) return { ...keep, formError: "isDeleted" };

  // The form remembers when it was opened. If someone else saved the patient
  // since then, stop instead of silently overwriting their change.
  const openedVersion = String(formData.get("version") ?? "");
  if (openedVersion !== current.updatedAt.toISOString()) {
    return { ...keep, formError: "changedElsewhere" };
  }

  const result = validatePatient(values);
  const alertResult = validateAlertRows(alerts);
  if (!result.ok || !alertResult.ok) {
    return {
      ...keep,
      errors: result.ok ? undefined : result.errors,
      alertErrors: alertResult.ok ? undefined : alertResult.errors,
    };
  }
  const data = result.data;
  const newAlerts = alertResult.data;

  const changes = diff(current, data);
  const alertsChanged = removeAlertIds.length > 0 || newAlerts.length > 0;
  if (Object.keys(changes).length === 0 && !alertsChanged) redirect(`/patients/${patientId}`);

  // Only check for duplicates if something that identifies the patient changed.
  if (changes.fullName || changes.phone || changes.dateOfBirth) {
    const duplicates = await findDuplicates(data, patientId);
    const ack = acknowledged(formData);
    if (duplicates.some((d) => !ack.has(d.id))) return { ...keep, duplicates };
  }

  try {
    // The details and the alert changes are saved together, or not at all.
    await prisma.$transaction(async (tx) => {
      // "where updatedAt" makes the version check safe even at the same instant.
      const { count } = await tx.patient.updateMany({
        where: { id: patientId, updatedAt: current.updatedAt, archivedAt: null },
        data: { ...data, updatedById: staff.id },
      });
      if (count !== 1) throw new ChangedElsewhere();
      if (Object.keys(changes).length > 0) await writeAudit(tx, staff, "UPDATE", "patients", patientId, changes);
      await removeAlerts(tx, staff, patientId, removeAlertIds);
      await addAlerts(tx, staff, patientId, newAlerts);
    });
  } catch (err) {
    if (err instanceof ChangedElsewhere) return { ...keep, formError: "changedElsewhere" };
    console.error("Updating patient failed:", err);
    return { ...keep, formError: "saveFailed" };
  }

  // To the patient's page to check the details (it says "saved"; Done goes back to the list).
  revalidatePath("/patients");
  redirect(`/patients/${patientId}?saved=edited`);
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
