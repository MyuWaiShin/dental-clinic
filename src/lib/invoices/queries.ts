// Reading invoices from the database. Server only.
// Callers must check the login first (getStaff).
import "server-only";
import { prisma } from "@/lib/prisma";
import type { PriceRange } from "./validation";

/** One invoice with its lines (removed lines left out), patient and visit. */
export async function getInvoice(id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  return prisma.invoice.findUnique({
    where: { id },
    include: {
      items: { where: { archivedAt: null }, orderBy: { position: "asc" } },
      patient: { select: { id: true, fullName: true, patientNumber: true, phone: true } },
      // Every payment and reversal (reversals are shown on the payment they cancel).
      payments: {
        orderBy: { receivedAt: "asc" },
        include: { reversedBy: { select: { receiptNumber: true, receivedAt: true, createdByName: true, reason: true } } },
      },
      appointment: {
        select: {
          id: true,
          startsAt: true,
          durationMinutes: true,
          bookingTypeId: true,
          priceKind: true,
          priceMin: true,
          priceMax: true,
          dentist: { select: { name: true, color: true } },
          bookingType: { select: { name: true } },
        },
      },
    },
  });
}

/** The changes to one invoice, newest first (from the audit log). */
export async function getInvoiceHistory(id: string) {
  return prisma.auditLog.findMany({
    where: { entity: "invoices", entityId: id },
    orderBy: { at: "desc" },
    take: 30,
  });
}

/** The invoice for an appointment, if there is one. */
export async function getInvoiceForAppointment(appointmentId: string) {
  return prisma.invoice.findUnique({
    where: { appointmentId },
    select: { id: true, invoiceNumber: true, total: true, payments: { select: { amount: true } } },
  });
}

/**
 * The usual price of each booking type, to check prices typed on an invoice.
 * The appointment's own treatment uses the price it was booked with.
 */
export async function priceRangesFor(
  bookingTypeIds: string[],
  appointment?: { bookingTypeId: string } & PriceRange,
): Promise<Map<string, PriceRange>> {
  const ids = [...new Set(bookingTypeIds.filter((id) => /^[0-9a-f-]{36}$/i.test(id)))];
  const rows = ids.length
    ? await prisma.bookingType.findMany({
        where: { id: { in: ids } },
        select: { id: true, priceKind: true, priceMin: true, priceMax: true },
      })
    : [];
  const map = new Map<string, PriceRange>(rows.map((r) => [r.id, { priceKind: r.priceKind, priceMin: r.priceMin, priceMax: r.priceMax }]));
  if (appointment) {
    map.set(appointment.bookingTypeId, {
      priceKind: appointment.priceKind,
      priceMin: appointment.priceMin,
      priceMax: appointment.priceMax,
    });
  }
  return map;
}

/** One payment (or reversal) with everything its receipt shows. */
export async function getReceipt(paymentId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(paymentId)) return null;
  return prisma.payment.findUnique({
    where: { id: paymentId },
    include: {
      reversedBy: { select: { receiptNumber: true, receivedAt: true, createdByName: true, reason: true } },
      reverses: { select: { receiptNumber: true } },
      invoice: {
        include: {
          items: { where: { archivedAt: null }, orderBy: { position: "asc" } },
          patient: { select: { fullName: true, patientNumber: true, phone: true } },
          appointment: { select: { startsAt: true, dentist: { select: { name: true } } } },
          // For "paid so far" as of this receipt.
          payments: { select: { receiptNumber: true, amount: true } },
        },
      },
    },
  });
}

/** A patient's invoices, newest first, each with what's been paid. */
export async function getPatientInvoices(patientId: string) {
  return prisma.invoice.findMany({
    where: { patientId },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      invoiceNumber: true,
      total: true,
      createdAt: true,
      appointment: { select: { startsAt: true } },
      payments: { select: { amount: true } },
    },
  });
}

/**
 * Everyone who owes money: per patient, what remains on their invoices, how
 * many invoices aren't fully paid, and the oldest of those. Largest first.
 */
export async function listOwing() {
  const [invoices, paidByInvoice] = await Promise.all([
    prisma.invoice.findMany({
      select: {
        id: true,
        total: true,
        createdAt: true,
        patient: { select: { id: true, fullName: true, patientNumber: true, phone: true, archivedAt: true } },
      },
    }),
    prisma.payment.groupBy({ by: ["invoiceId"], _sum: { amount: true } }),
  ]);
  const paid = new Map(paidByInvoice.map((p) => [p.invoiceId, p._sum.amount ?? 0]));
  const byPatient = new Map<
    string,
    { patient: (typeof invoices)[number]["patient"]; remaining: number; invoices: number; oldest: Date }
  >();
  for (const inv of invoices) {
    const remaining = inv.total - (paid.get(inv.id) ?? 0);
    if (remaining <= 0) continue;
    const row = byPatient.get(inv.patient.id) ?? { patient: inv.patient, remaining: 0, invoices: 0, oldest: inv.createdAt };
    row.remaining += remaining;
    row.invoices += 1;
    if (inv.createdAt < row.oldest) row.oldest = inv.createdAt;
    byPatient.set(inv.patient.id, row);
  }
  return [...byPatient.values()].sort((a, b) => b.remaining - a.remaining);
}
