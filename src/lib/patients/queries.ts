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
 */
export async function searchPatients(query: string, includeHidden: boolean) {
  const q = query.trim();
  const hiddenFilter = includeHidden ? {} : { archivedAt: null };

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
    where: { ...hiddenFilter, ...where },
    orderBy: q ? [{ fullName: "asc" }] : [{ updatedAt: "desc" }],
    take: SEARCH_LIMIT,
    select: {
      id: true,
      patientNumber: true,
      fullName: true,
      phone: true,
      dateOfBirth: true,
      archivedAt: true,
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
  hidden: boolean;
  reason: "phone" | "nameAndBirth";
};

/**
 * Possible duplicates: same phone, or same name (ignoring case and spaces)
 * and same date of birth. Hidden patients are included (flagged), so the
 * receptionist can restore one instead of creating a copy.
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
    hidden: p.archivedAt !== null,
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
