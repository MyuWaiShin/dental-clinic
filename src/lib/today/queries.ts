// Reading what the Today screen shows. Server only.
// Callers must check the login first (getStaff).
import "server-only";
import { prisma } from "@/lib/prisma";
import { addDays, clinicMoment } from "@/lib/dates";
import { getRoster } from "@/lib/dentists/queries";
import { minutesOf } from "@/lib/appointments/queries";

/**
 * Today's appointments (not cancelled), with what the front desk needs on
 * one line: the patient's alerts and phone, the invoice and what's paid,
 * plus each dentist working today, and each patient's unpaid balance from
 * other invoices (earlier visits).
 */
export async function getTodayBoard(date: Date) {
  const [roster, appointments] = await Promise.all([
    getRoster(date),
    prisma.appointment.findMany({
      where: {
        startsAt: { gte: clinicMoment(date, 0), lt: clinicMoment(addDays(date, 1), 0) },
        status: { not: "CANCELLED" },
      },
      orderBy: { startsAt: "asc" },
      select: {
        id: true,
        status: true,
        startsAt: true,
        durationMinutes: true,
        updatedAt: true,
        dentistId: true,
        patient: {
          select: {
            id: true,
            fullName: true,
            patientNumber: true,
            phone: true,
            medicalAlerts: { where: { archivedAt: null }, select: { kind: true, details: true }, orderBy: { createdAt: "asc" } },
          },
        },
        dentist: { select: { id: true, name: true, color: true } },
        bookingType: { select: { name: true, color: true } },
        invoice: { select: { id: true, total: true, payments: { select: { amount: true } } } },
      },
    }),
  ]);

  // Unpaid balances from other invoices (not today's visits), per patient.
  const patientIds = [...new Set(appointments.map((a) => a.patient.id))];
  const todayInvoiceIds = new Set(appointments.map((a) => a.invoice?.id).filter((x): x is string => !!x));
  const earlier = patientIds.length
    ? await prisma.invoice.findMany({
        where: { patientId: { in: patientIds }, id: { notIn: [...todayInvoiceIds] } },
        select: { patientId: true, total: true, payments: { select: { amount: true } } },
      })
    : [];
  const owedBefore = new Map<string, number>();
  for (const inv of earlier) {
    const due = inv.total - inv.payments.reduce((s, p) => s + p.amount, 0);
    if (due > 0) owedBefore.set(inv.patientId, (owedBefore.get(inv.patientId) ?? 0) + due);
  }

  // Dentist sections: everyone working today, plus anyone with appointments anyway.
  const dentists = roster
    .filter((r) => r.intervals.length > 0 || appointments.some((a) => a.dentistId === r.id))
    .map((r) => ({ id: r.id, name: r.name, color: r.color, intervals: r.intervals }));
  for (const a of appointments) {
    if (!dentists.some((d) => d.id === a.dentistId)) {
      dentists.push({ id: a.dentist.id, name: a.dentist.name, color: a.dentist.color, intervals: [] });
    }
  }

  return {
    dentists,
    appointments: appointments.map((a) => ({ ...a, ...minutesOf(a), owedBefore: owedBefore.get(a.patient.id) ?? 0 })),
  };
}

export type TodayAppointment = Awaited<ReturnType<typeof getTodayBoard>>["appointments"][number];

/** Every payment and reversal received on one clinic day. */
export async function paymentsOn(date: Date) {
  return prisma.payment.findMany({
    where: { receivedAt: { gte: clinicMoment(date, 0), lt: clinicMoment(addDays(date, 1), 0) } },
    orderBy: { receivedAt: "asc" },
    select: {
      id: true,
      kind: true,
      method: true,
      amount: true,
      receiptNumber: true,
      receivedAt: true,
      createdByName: true,
      reason: true,
      patient: { select: { fullName: true, patientNumber: true } },
      invoice: { select: { id: true, invoiceNumber: true } },
    },
  });
}
