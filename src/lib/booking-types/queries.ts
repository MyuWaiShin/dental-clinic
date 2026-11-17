// Reading booking types from the database. Server only.
// Callers must check the login first (getStaff / requireAdmin).
import "server-only";
import { prisma } from "@/lib/prisma";

/** The dentists linked to a booking type (removed links left out). */
const linkedDentists = {
  where: { archivedAt: null },
  select: {
    dentist: { select: { id: true, name: true, color: true, active: true, archivedAt: true } },
  },
  orderBy: { dentist: { name: "asc" as const } },
};

/** All booking types that aren't deleted: active ones first, then by name. */
export async function listBookingTypes() {
  return prisma.bookingType.findMany({
    where: { archivedAt: null },
    orderBy: [{ active: "desc" }, { name: "asc" }],
    include: { dentists: linkedDentists },
  });
}

export async function getBookingType(id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  return prisma.bookingType.findUnique({ where: { id }, include: { dentists: linkedDentists } });
}

/** Dentists that can be ticked in the form: not deleted, active ones first. */
export async function listDentistChoices() {
  return prisma.dentist.findMany({
    where: { archivedAt: null },
    orderBy: [{ active: "desc" }, { name: "asc" }],
    select: { id: true, name: true, color: true, active: true },
  });
}

/** For the admin: deleted booking types, most recent first, with who deleted them. */
export async function listDeletedBookingTypes() {
  const types = await prisma.bookingType.findMany({
    where: { archivedAt: { not: null } },
    orderBy: { archivedAt: "desc" },
    take: 200,
    select: { id: true, name: true, color: true, archivedAt: true },
  });
  const logs = await prisma.auditLog.findMany({
    where: { entity: "booking_types", action: "ARCHIVE", entityId: { in: types.map((t) => t.id) } },
    orderBy: { at: "desc" },
    select: { entityId: true, actorName: true },
  });
  const deletedBy = new Map<string, string>();
  for (const log of logs) if (!deletedBy.has(log.entityId)) deletedBy.set(log.entityId, log.actorName);
  return types.map((t) => ({ ...t, deletedBy: deletedBy.get(t.id) ?? "—" }));
}

/** The last changes to one booking type, newest first. */
export async function getBookingTypeHistory(id: string) {
  return prisma.auditLog.findMany({
    where: { entity: "booking_types", entityId: id },
    orderBy: { at: "desc" },
    take: 20,
  });
}
