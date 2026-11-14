// Reading patients from the database. Server only.
// Callers must check the login first (getStaff) before using these.
import "server-only";
import { prisma } from "@/lib/prisma";
import { phoneSearchPrefix } from "@/lib/phone";

const SEARCH_LIMIT = 50;

export type PatientListItem = Awaited<ReturnType<typeof searchPatients>>[number];

/**
 * Search by name, phone, or patient number (e.g. "P-12" or "#12").
 * Empty search shows the most recently updated patients.
 * Deleted patients never appear here.
 */
export async function searchPatients(query: string) {
  const q = query.trim();

  let where = {};
  const numberMatch = q.match(/^(?:p-?|#)(\d+)$/i);
  const phonePrefix = phoneSearchPrefix(q);
  if (numberMatch) {
    where = { patientNumber: Number(numberMatch[1]) };
  } else if (phonePrefix) {
    where = {
      OR: [
        { phone: { startsWith: phonePrefix } },
        { phone: { contains: phonePrefix } },
      ],
    };
  } else if (q) {
    where = { fullName: { contains: q, mode: "insensitive" as const } };
  }

  return prisma.patient.findMany({
    where: { archivedAt: null, ...where },
    orderBy: q ? [{ fullName: "asc" }] : [{ updatedAt: "desc" }],
    take: SEARCH_LIMIT,
    select: {
      id: true,
      patientNumber: true,
      fullName: true,
      phone: true,
      dateOfBirth: true,
      _count: { select: { medicalAlerts: { where: { archivedAt: null } } } },
    },
  });
}

export async function getPatient(id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  return prisma.patient.findUnique({
    where: { id },
    include: {
      medicalAlerts: {
        where: { archivedAt: null },
        orderBy: { createdAt: "asc" },
      },
    },
  });
}

export type DuplicateMatch = {
  id: string;
  patientNumber: number;
  fullName: string;
  phone: string;
  dateOfBirth: string | null; // ISO, for sending to the browser
  deleted: boolean;
  reason: "phone" | "nameAndBirth";
};

/**
 * Possible duplicates: same phone, or same name (ignoring case and spaces)
 * and same date of birth. Deleted patients are included (flagged), so a
 * patient deleted by mistake can be restored instead of registered twice.
 */
export async function findDuplicates(
  input: { fullName: string; phone: string; dateOfBirth: Date | null },
  excludeId?: string,
): Promise<DuplicateMatch[]> {
  const name = input.fullName.trim().replace(/\s+/g, " ");
  const rows = await prisma.patient.findMany({
    where: {
      id: excludeId ? { not: excludeId } : undefined,
      OR: [
        { phone: input.phone },
        ...(input.dateOfBirth
          ? [{ fullName: { equals: name, mode: "insensitive" as const }, dateOfBirth: input.dateOfBirth }]
          : []),
      ],
    },
    orderBy: { patientNumber: "asc" },
    take: 10,
  });
  return rows.map((p) => ({
    id: p.id,
    patientNumber: p.patientNumber,
    fullName: p.fullName,
    phone: p.phone,
    dateOfBirth: p.dateOfBirth?.toISOString() ?? null,
    deleted: p.archivedAt !== null,
    reason: p.phone === input.phone ? "phone" : "nameAndBirth",
  }));
}

/** The last changes to a patient and their medical alerts, newest first. */
export async function getPatientHistory(patientId: string) {
  // Include removed (hidden) alerts too, so their history still shows.
  const alerts = await prisma.medicalAlert.findMany({
    where: { patientId },
    select: { id: true },
  });
  const alertIds = alerts.map((a) => a.id);
  return prisma.auditLog.findMany({
    where: {
      OR: [
        { entity: "patients", entityId: patientId },
        ...(alertIds.length ? [{ entity: "medical_alerts", entityId: { in: alertIds } }] : []),
      ],
    },
    orderBy: { at: "desc" },
    take: 15,
  });
}

/** For the admin: deleted patients, most recent first, with who deleted them. */
export async function listDeletedPatients() {
  const patients = await prisma.patient.findMany({
    where: { archivedAt: { not: null } },
    orderBy: { archivedAt: "desc" },
    take: 200,
    select: { id: true, patientNumber: true, fullName: true, phone: true, archivedAt: true },
  });
  // Who deleted each one comes from the audit log (latest "delete" entry).
  const logs = await prisma.auditLog.findMany({
    where: { entity: "patients", action: "ARCHIVE", entityId: { in: patients.map((p) => p.id) } },
    orderBy: { at: "desc" },
    select: { entityId: true, actorName: true },
  });
  const deletedBy = new Map<string, string>();
  for (const log of logs) if (!deletedBy.has(log.entityId)) deletedBy.set(log.entityId, log.actorName);
  return patients.map((p) => ({ ...p, deletedBy: deletedBy.get(p.id) ?? "—" }));
}
