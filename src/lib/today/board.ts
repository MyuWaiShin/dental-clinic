// Rules for the Today screen. Pure (no database); tested in board.test.ts.
//
// Late:     still Booked more than LATE_AFTER minutes after the start time.
// No-show?: still Booked NO_SHOW_AFTER minutes after the start: the screen
//           offers "No-show" (with "Are you sure?").
// Daily summary: today's payments added up per method; reversals counted
//           separately; the net total is what was really received.

import type { PaymentMethodCode } from "@/lib/payments/payments";

export const LATE_AFTER = 10;
export const NO_SHOW_AFTER = 30;

export type Arrival = { late: false } | { late: true; minutes: number; offerNoShow: boolean };

/** How late a patient is, for an appointment starting at `start` (minutes after midnight). */
export function arrivalState(status: string, start: number, now: number): Arrival {
  if (status !== "BOOKED") return { late: false };
  const minutes = now - start;
  if (minutes <= LATE_AFTER) return { late: false };
  return { late: true, minutes, offerNoShow: minutes >= NO_SHOW_AFTER };
}

export type MethodTotal = { method: PaymentMethodCode; count: number; amount: number };

/** Today's money: per method (payments only), reversals, and the net total. */
export function summarisePayments(rows: { kind: "PAYMENT" | "REVERSAL"; method: PaymentMethodCode; amount: number }[]) {
  const byMethod = new Map<PaymentMethodCode, MethodTotal>();
  let reversalCount = 0;
  let reversalAmount = 0;
  for (const r of rows) {
    if (r.kind === "REVERSAL") {
      reversalCount += 1;
      reversalAmount += r.amount; // negative
      continue;
    }
    const m = byMethod.get(r.method) ?? { method: r.method, count: 0, amount: 0 };
    m.count += 1;
    m.amount += r.amount;
    byMethod.set(r.method, m);
  }
  const methods = [...byMethod.values()].sort((a, b) => b.amount - a.amount);
  const received = methods.reduce((sum, m) => sum + m.amount, 0);
  return { methods, received, reversalCount, reversalAmount, net: received + reversalAmount };
}

/** Net per method after reversals (e.g. how much cash should be in the drawer). */
export function netByMethod(rows: { method: PaymentMethodCode; amount: number }[]): Map<PaymentMethodCode, number> {
  const net = new Map<PaymentMethodCode, number>();
  for (const r of rows) net.set(r.method, (net.get(r.method) ?? 0) + r.amount);
  return net;
}
