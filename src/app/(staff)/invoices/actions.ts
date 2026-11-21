"use server";
// Server actions for invoices. Any staff member can create and change them.
// Every action: 1) checks the login, 2) checks the input, 3) saves the
// invoice, its lines and the audit-log row together in one transaction.
// The database checks the totals add up when the transaction finishes.

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getStaff } from "@/lib/auth/staff";
import { prisma } from "@/lib/prisma";
import { writeAudit } from "@/lib/audit";
import { PG_CHECK, PG_UNIQUE, pgErrorCode } from "@/lib/db-errors";
import { formatKyat } from "@/lib/money";
import { priceRangesFor } from "@/lib/invoices/queries";
import { readInvoiceForm, validateInvoice, type InvoiceInput } from "@/lib/invoices/validation";
import type { InvoiceFormState } from "@/lib/invoices/form-state";
import { readFrom, withFrom } from "@/lib/back";
import { balanceOf, validatePayment, validateReversalReason, type PaymentError } from "@/lib/payments/payments";

/** An invoice can be made once the patient has arrived. */
const INVOICEABLE = ["ARRIVED", "IN_TREATMENT", "COMPLETED"] as const;

class ChangedElsewhere extends Error {}

/** The lines as one short text for the history, e.g. "Scaling 1 × 25,000; X-ray 1 × 15,000". */
function describeLines(items: { description: string; quantity: number; unitPrice: number }[]): string {
  return items.map((i) => `${i.description} ${i.quantity} × ${formatKyat(i.unitPrice)}`).join("; ");
}

/** The invoice's own fields (totals and discount) from checked input. */
function invoiceFields(data: InvoiceInput) {
  return {
    subtotal: data.subtotal,
    discountPercent: data.discountPercent,
    discountAmount: data.discountAmount,
    discountReason: data.discountReason,
    total: data.total,
  };
}

export async function createInvoiceAction(
  appointmentId: string,
  _prev: InvoiceFormState,
  formData: FormData,
): Promise<InvoiceFormState> {
  const staff = await getStaff();
  const values = readInvoiceForm(formData);

  const appointment = await prisma.appointment.findUnique({
    where: { id: appointmentId },
    select: { id: true, patientId: true, status: true, bookingTypeId: true, priceKind: true, priceMin: true, priceMax: true },
  });
  if (!appointment) return { values, formError: "notFound" };
  if (!(INVOICEABLE as readonly string[]).includes(appointment.status)) return { values, formError: "notAllowed" };
  const existing = await prisma.invoice.findUnique({ where: { appointmentId }, select: { id: true } });
  if (existing) return { values, formError: "alreadyInvoiced", existingInvoiceId: existing.id };

  const ranges = await priceRangesFor(
    values.items.map((i) => i.bookingTypeId),
    appointment,
  );
  const result = validateInvoice(values, ranges);
  if (!result.ok) return { values, errors: result.errors };
  const data = result.data;

  let id: string;
  try {
    id = await prisma.$transaction(async (tx) => {
      const invoice = await tx.invoice.create({
        data: {
          patientId: appointment.patientId,
          appointmentId: appointment.id,
          ...invoiceFields(data),
          createdById: staff.id,
          updatedById: staff.id,
        },
      });
      await tx.invoiceItem.createMany({
        data: data.items.map((item, position) => ({
          invoiceId: invoice.id,
          bookingTypeId: item.bookingTypeId,
          description: item.description,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          amount: item.quantity * item.unitPrice,
          position,
          createdById: staff.id,
        })),
      });
      await writeAudit(tx, staff, "CREATE", "invoices", invoice.id, {
        appointmentId: appointment.id,
        items: describeLines(data.items),
        subtotal: data.subtotal,
        discount: data.discountAmount,
        discountReason: data.discountReason,
        total: data.total,
      });
      return invoice.id;
    });
  } catch (err) {
    // Someone else made the invoice for this visit at the same moment.
    if (pgErrorCode(err) === PG_UNIQUE) {
      const other = await prisma.invoice.findUnique({ where: { appointmentId }, select: { id: true } });
      return { values, formError: "alreadyInvoiced", existingInvoiceId: other?.id };
    }
    console.error("Creating invoice failed:", err);
    return { values, formError: "saveFailed" };
  }

  revalidatePath(`/calendar/appointments/${appointmentId}`);
  redirect(withFrom(`/invoices/${id}?saved=created`, readFrom(formData.get("from"))));
}

/**
 * Changes an invoice's lines and discount. Lines that are gone are removed
 * (kept with archived_at), changed ones updated, new ones added; the totals
 * are worked out again. Every change goes into the history.
 */
export async function updateInvoiceAction(
  id: string,
  _prev: InvoiceFormState,
  formData: FormData,
): Promise<InvoiceFormState> {
  const staff = await getStaff();
  const values = readInvoiceForm(formData);

  const current = await prisma.invoice.findUnique({
    where: { id },
    include: {
      items: { where: { archivedAt: null }, orderBy: { position: "asc" } },
      appointment: { select: { bookingTypeId: true, priceKind: true, priceMin: true, priceMax: true } },
      payments: { select: { amount: true } },
    },
  });
  if (!current) return { values, formError: "notFound" };
  // Stop instead of overwriting a change someone else saved meanwhile.
  if (String(formData.get("version") ?? "") !== current.updatedAt.toISOString()) {
    return { values, formError: "changedElsewhere" };
  }

  const ranges = await priceRangesFor(
    values.items.map((i) => i.bookingTypeId),
    current.appointment ?? undefined,
  );
  const result = validateInvoice(values, ranges);
  if (!result.ok) return { values, errors: result.errors };
  const data = result.data;

  // The total can't go below what's already been paid (the database checks too).
  const { paid } = balanceOf(current.total, current.payments);
  if (data.total < paid) return { values, formError: "belowPaid", paid };

  const kept = new Set(data.items.map((i) => i.itemId).filter(Boolean));
  const removed = current.items.filter((i) => !kept.has(i.id));
  const before = describeLines(current.items);
  const after = describeLines(data.items);

  // What changed, for the history.
  const changes: Record<string, unknown> = {};
  if (before !== after) changes.items = [before, after];
  if (current.discountAmount !== data.discountAmount || (current.discountReason ?? null) !== data.discountReason) {
    changes.discount = [current.discountAmount, data.discountAmount];
    changes.discountReason = [current.discountReason, data.discountReason];
  }
  if (current.total !== data.total) changes.total = [current.total, data.total];
  if (Object.keys(changes).length === 0) redirect(`/invoices/${id}`);

  try {
    await prisma.$transaction(async (tx) => {
      const { count } = await tx.invoice.updateMany({
        where: { id, updatedAt: current.updatedAt },
        data: { ...invoiceFields(data), updatedById: staff.id },
      });
      if (count !== 1) throw new ChangedElsewhere();
      if (removed.length) {
        await tx.invoiceItem.updateMany({
          where: { id: { in: removed.map((r) => r.id) }, invoiceId: id },
          data: { archivedAt: new Date(), archivedById: staff.id },
        });
      }
      for (const [position, item] of data.items.entries()) {
        const fields = {
          bookingTypeId: item.bookingTypeId,
          description: item.description,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          amount: item.quantity * item.unitPrice,
          position,
        };
        const existing = item.itemId ? current.items.find((i) => i.id === item.itemId) : undefined;
        if (existing) await tx.invoiceItem.update({ where: { id: existing.id }, data: fields });
        else await tx.invoiceItem.create({ data: { ...fields, invoiceId: id, createdById: staff.id } });
      }
      await writeAudit(tx, staff, "UPDATE", "invoices", id, changes);
    });
  } catch (err) {
    if (err instanceof ChangedElsewhere) return { values, formError: "changedElsewhere" };
    // A payment was taken meanwhile, and the new total would be below it.
    if (isOverpaid(err)) return { values, formError: "belowPaid" };
    console.error("Changing invoice failed:", err);
    return { values, formError: "saveFailed" };
  }

  revalidatePath(`/invoices/${id}`);
  redirect(withFrom(`/invoices/${id}?saved=edited`, readFrom(formData.get("from"))));
}

// ---------------------------------------------------------------- payments ----

/** The database refused because the invoice would be paid more than its total. */
function isOverpaid(err: unknown): boolean {
  return (
    pgErrorCode(err) === PG_CHECK ||
    (err instanceof Error && err.message.includes("would be paid"))
  );
}

export type PaymentFormState = {
  values?: { amount: string; method: string; note: string };
  errors?: Partial<Record<"amount" | "method" | "note", PaymentError>>;
  formError?: "saveFailed" | "overpaid" | "notFound";
  /** Increases after each payment, so the form starts fresh */
  savedCount?: number;
  /** The payment just recorded, to offer its receipt */
  saved?: { id: string; receiptNumber: number };
};

/** Records money received for an invoice (any staff). Never more than what's owed. */
export async function recordPaymentAction(
  invoiceId: string,
  prev: PaymentFormState,
  formData: FormData,
): Promise<PaymentFormState> {
  const staff = await getStaff();
  const values = {
    amount: String(formData.get("amount") ?? ""),
    method: String(formData.get("method") ?? ""),
    note: String(formData.get("note") ?? ""),
  };
  const keep = { values, savedCount: prev.savedCount };

  const invoice = await prisma.invoice.findUnique({
    where: { id: invoiceId },
    select: { id: true, patientId: true, total: true, payments: { select: { amount: true } } },
  });
  if (!invoice) return { ...keep, formError: "notFound" };
  const { due } = balanceOf(invoice.total, invoice.payments);

  const result = validatePayment(values, due);
  if (!result.ok) return { ...keep, errors: result.errors };
  const data = result.data;

  let saved: { id: string; receiptNumber: number };
  try {
    saved = await prisma.$transaction(async (tx) => {
      const payment = await tx.payment.create({
        data: {
          invoiceId: invoice.id,
          patientId: invoice.patientId,
          kind: "PAYMENT",
          method: data.method,
          amount: data.amount,
          note: data.note,
          createdById: staff.id,
          createdByName: staff.name,
        },
      });
      await writeAudit(tx, staff, "CREATE", "payments", payment.id, {
        invoiceId: invoice.id,
        amount: data.amount,
        method: data.method,
        note: data.note,
      });
      return { id: payment.id, receiptNumber: payment.receiptNumber };
    });
  } catch (err) {
    // Someone else took a payment for this invoice a moment ago.
    if (isOverpaid(err)) return { ...keep, formError: "overpaid" };
    console.error("Recording payment failed:", err);
    return { ...keep, formError: "saveFailed" };
  }

  revalidatePath(`/invoices/${invoiceId}`);
  return { savedCount: (prev.savedCount ?? 0) + 1, saved };
}

export type ReverseState = {
  error?: "required" | "tooLong" | "alreadyReversed" | "notFound" | "saveFailed";
  reason?: string;
};

/**
 * Reverses one payment (any staff, with a reason): adds a matching minus
 * entry. The payment itself is never changed or deleted.
 */
export async function reversePaymentAction(paymentId: string, _prev: ReverseState, formData: FormData): Promise<ReverseState> {
  const staff = await getStaff();
  const reasonText = String(formData.get("reason") ?? "");
  const checked = validateReversalReason(reasonText);
  if (!checked.ok) return { error: checked.error, reason: reasonText };

  const original = await prisma.payment.findUnique({
    where: { id: paymentId },
    select: { id: true, kind: true, invoiceId: true, patientId: true, method: true, amount: true, reversedBy: { select: { id: true } } },
  });
  if (!original || original.kind !== "PAYMENT") return { error: "notFound", reason: reasonText };
  if (original.reversedBy) return { error: "alreadyReversed", reason: reasonText };

  try {
    await prisma.$transaction(async (tx) => {
      const reversal = await tx.payment.create({
        data: {
          invoiceId: original.invoiceId,
          patientId: original.patientId,
          kind: "REVERSAL",
          method: original.method,
          amount: -original.amount,
          reversesId: original.id,
          reason: checked.reason,
          createdById: staff.id,
          createdByName: staff.name,
        },
      });
      await writeAudit(tx, staff, "CREATE", "payments", reversal.id, {
        invoiceId: original.invoiceId,
        reverses: original.id,
        amount: -original.amount,
        reason: checked.reason,
      });
    });
  } catch (err) {
    // Someone else reversed it a moment ago.
    if (pgErrorCode(err) === PG_UNIQUE) return { error: "alreadyReversed", reason: reasonText };
    console.error("Reversing payment failed:", err);
    return { error: "saveFailed", reason: reasonText };
  }

  revalidatePath(`/invoices/${original.invoiceId}`);
  return {};
}
