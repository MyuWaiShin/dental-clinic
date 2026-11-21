// Payments: the methods, the balance of an invoice, and checking the
// payment and reversal forms. Pure (no database); tested in payments.test.ts.
import { parseKyat } from "@/lib/money";

export const PAYMENT_METHODS = ["CASH", "KBZPAY", "WAVEPAY", "AYAPAY", "CBPAY", "CARD", "BANK_TRANSFER", "OTHER"] as const;
export type PaymentMethodCode = (typeof PAYMENT_METHODS)[number];

/** R-000012 */
export function receiptLabel(n: number): string {
  return `R-${String(n).padStart(6, "0")}`;
}

export type PaymentStatus = "UNPAID" | "PART_PAID" | "PAID";

/**
 * What's been paid on an invoice (payments minus reversals), what's still
 * owed, and the status. An invoice of 0 counts as paid.
 */
export function balanceOf(total: number, payments: { amount: number }[]) {
  const paid = payments.reduce((sum, p) => sum + p.amount, 0);
  const due = total - paid;
  const status: PaymentStatus = due <= 0 ? "PAID" : paid > 0 ? "PART_PAID" : "UNPAID";
  return { paid, due, status };
}

export type PaymentError = "required" | "priceInvalid" | "priceTooHigh" | "amountZero" | "moreThanDue" | "invalidChoice" | "tooLong";

/** Checks "Record payment": an amount from 1 up to what's still owed, a method, an optional note. */
export function validatePayment(
  values: { amount: string; method: string; note: string },
  due: number,
):
  | { ok: true; data: { amount: number; method: PaymentMethodCode; note: string | null } }
  | { ok: false; errors: Partial<Record<"amount" | "method" | "note", PaymentError>> } {
  const errors: Partial<Record<"amount" | "method" | "note", PaymentError>> = {};
  let amount = 0;
  if (!values.amount.trim()) errors.amount = "required";
  else {
    const parsed = parseKyat(values.amount);
    if (!parsed.ok) errors.amount = parsed.error;
    else if (parsed.value === 0) errors.amount = "amountZero";
    else if (parsed.value > due) errors.amount = "moreThanDue";
    else amount = parsed.value;
  }
  const method = values.method as PaymentMethodCode;
  if (!(PAYMENT_METHODS as readonly string[]).includes(method)) errors.method = values.method ? "invalidChoice" : "required";
  const note = values.note.trim();
  if (note.length > 200) errors.note = "tooLong";
  if (Object.keys(errors).length) return { ok: false, errors };
  return { ok: true, data: { amount, method, note: note || null } };
}

/** Checks "Reverse payment": a reason is required. */
export function validateReversalReason(reason: string): { ok: true; reason: string } | { ok: false; error: "required" | "tooLong" } {
  const r = reason.trim();
  if (!r) return { ok: false, error: "required" };
  if (r.length > 300) return { ok: false, error: "tooLong" };
  return { ok: true, reason: r };
}
