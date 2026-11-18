// Reading patients from the database. Server only.
// Callers must check the login first (getStaff) before using these.
import "server-only";
import { prisma } from "@/lib/prisma";
import { phoneSearchPrefix } from "@/lib/phone";
import type { PatientSort } from "./sort";

const SEARCH_LIMIT = 50;

export type PatientListItem = Awaited<ReturnType<typeof searchPatients>>[number];

const ORDER: Record<PatientSort, { [field: string]: "asc" | "desc" }[]> = {
  updated: [{ updatedAt: "desc" }],
  newest: [{ createdAt: "desc" }],
  oldest: [{ createdAt: "asc" }],
  // The patient number breaks ties, so the order never changes between visits.
  name: [{ fullName: "asc" }, { patientNumber: "asc" }],
  // These two are sorted after reading (by appointment dates); A–Z first.
  lastVisit: [{ fullName: "asc" }, { patientNumber: "asc" }],
  nextVisit: [{ fullName: "asc" }, { patientNumber: "asc" }],
};

/** How many patients are read to sort by visit dates (far more than a small clinic has). */
const VISIT_SORT_LIMIT = 5000;

/**
 * For each patient: their last visit (the latest appointment they came to:
 * Arrived, In treatment or Completed) and their next appointment (the
 * soonest one still on, from now).
 */
async function visitDates(ids: string[]) {
  if (ids.length === 0) return { last: new Map<string, Date>(), next: new Map<string, Date>() };
  const now = new Date();
  const [past, future] = await Promise.all([
    prisma.appointment.groupBy({
      by: ["patientId"],
      where: { patientId: { in: ids }, startsAt: { lt: now }, status: { in: ["ARRIVED", "IN_TREATMENT", "COMPLETED"] } },
      _max: { startsAt: true },
    }),
    prisma.appointment.groupBy({
      by: ["patientId"],
      where: { patientId: { in: ids }, startsAt: { gte: now }, status: { in: ["BOOKED", "ARRIVED", "IN_TREATMENT"] } },
      _min: { startsAt: true },
    }),
  ]);
  return {
    last: new Map(past.filter((p) => p._max.startsAt).map((p) => [p.patientId, p._max.startsAt!])),
    next: new Map(future.filter((p) => p._min.startsAt).map((p) => [p.patientId, p._min.startsAt!])),
  };
}

/**
 * Search by name, phone, or patient number (e.g. "P-12" or "#12"), sorted
 * as chosen, optionally only patients with medical alerts.
 * Deleted patients never appear here.
 */
export async function searchPatients(
  query: string,
  { sort = "updated", alertsOnly = false }: { sort?: PatientSort; alertsOnly?: boolean } = {},
) {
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

  const byVisit = sort === "lastVisit" || sort === "nextVisit";
  const rows = await prisma.patient.findMany({
    where: {
      archivedAt: null,
      ...where,
      ...(alertsOnly ? { medicalAlerts: { some: { archivedAt: null } } } : {}),
    },
    orderBy: ORDER[sort],
    // Sorting by visit dates needs everyone matching; otherwise the first 50.
    take: byVisit ? VISIT_SORT_LIMIT : SEARCH_LIMIT,
    select: {
      id: true,
      patientNumber: true,
      fullName: true,
      phone: true,
      dateOfBirth: true,
      createdAt: true,
      updatedAt: true,
      // Only the kind of each alert: enough to count them and pick the colour.
      medicalAlerts: { where: { archivedAt: null }, select: { kind: true } },
    },
  });

  const visits = await visitDates(rows.map((r) => r.id));
  const withVisits = rows.map((r) => ({
    ...r,
    lastVisit: visits.last.get(r.id) ?? null,
    nextVisit: visits.next.get(r.id) ?? null,
  }));
  if (!byVisit) return withVisits;

  // Last visit: most recent first. Next appointment: soonest first.
  // Patients without one go last, still A–Z (the sort keeps the read order).
  const key = (p: (typeof withVisits)[number]) => (sort === "lastVisit" ? p.lastVisit : p.nextVisit);
  return withVisits
    .sort((a, b) => {
      const x = key(a);
      const y = key(b);
      if (!x || !y) return x ? -1 : y ? 1 : 0;
      return sort === "lastVisit" ? y.getTime() - x.getTime() : x.getTime() - y.getTime();
    })
    .slice(0, SEARCH_LIMIT);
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
