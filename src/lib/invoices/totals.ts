// Working out an invoice's totals. Pure calculations (no database), used
// both in the browser (live totals while typing) and on the server (what is
// actually saved), so the two always agree. Tested in totals.test.ts.
//
//   subtotal = sum of (quantity × unit price) for each line
//   discount = an amount in Kyat, or a percentage of the subtotal
//              (rounded to the nearest whole Kyat)
//   total    = subtotal − discount

export type Discount = { kind: "none" } | { kind: "amount"; amount: number } | { kind: "percent"; percent: number };

export function lineAmount(quantity: number, unitPrice: number): number {
  return quantity * unitPrice;
}

export function computeTotals(lines: { quantity: number; unitPrice: number }[], discount: Discount) {
  const subtotal = lines.reduce((sum, l) => sum + lineAmount(l.quantity, l.unitPrice), 0);
  let discountAmount = 0;
  if (discount.kind === "amount") discountAmount = discount.amount;
  if (discount.kind === "percent") discountAmount = Math.round((subtotal * discount.percent) / 100);
  return {
    subtotal,
    discountAmount,
    discountPercent: discount.kind === "percent" ? discount.percent : null,
    total: subtotal - discountAmount,
  };
}

/** INV-000012 */
export function invoiceLabel(n: number): string {
  return `INV-${String(n).padStart(6, "0")}`;
}
