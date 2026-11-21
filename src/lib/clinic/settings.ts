// The clinic's own details (name, address, phone, receipt message). Server only.
import "server-only";
import { prisma } from "@/lib/prisma";

/** The clinic's details. Falls back to "Dental Clinic" if the row is missing. */
export async function getClinicSettings() {
  const row = await prisma.clinicSettings.findUnique({ where: { id: 1 } });
  return (
    row ?? {
      id: 1,
      name: "Dental Clinic",
      address: null,
      phone: null,
      openingHours: null,
      receiptFooter: null,
      updatedAt: new Date(0),
      updatedById: "",
    }
  );
}

/** The changes to the clinic's details, newest first (from the audit log). */
export async function getClinicHistory() {
  return prisma.auditLog.findMany({
    where: { entity: "clinic_settings", entityId: "1" },
    orderBy: { at: "desc" },
    take: 20,
  });
}
