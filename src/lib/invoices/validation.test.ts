// Tests for invoice totals and the invoice form checks. Run with `npm test`.
import { test } from "node:test";
import assert from "node:assert/strict";
import { computeTotals, invoiceLabel } from "./totals";
import { validateInvoice, type InvoiceFormValues, type ItemValues, type PriceRange } from "./validation";

const BRACE = "11111111-1111-4111-8111-111111111111";
const RANGES = new Map<string, PriceRange>([[BRACE, { priceKind: "RANGE", priceMin: 1_000_000, priceMax: 3_000_000 }]]);
const line = (v: Partial<ItemValues>): ItemValues => ({
  itemId: "",
  bookingTypeId: "",
  description: "Scaling",
  quantity: "1",
  unitPrice: "25,000",
  rangeOk: "",
  ...v,
});
const form = (v: Partial<InvoiceFormValues>): InvoiceFormValues => ({
  items: [line({})],
  discountKind: "none",
  discountValue: "",
  discountReason: "",
  ...v,
});
const check = (v: Partial<InvoiceFormValues>) => validateInvoice(form(v), RANGES);
const errorsOf = (r: ReturnType<typeof check>) => (r.ok ? {} : r.errors);

test("totals: subtotal, discount (amount or percent), total", () => {
  const lines = [
    { quantity: 2, unitPrice: 25000 },
    { quantity: 1, unitPrice: 15000 },
  ];
  assert.deepEqual(computeTotals(lines, { kind: "none" }), { subtotal: 65000, discountAmount: 0, discountPercent: null, total: 65000 });
  assert.deepEqual(computeTotals(lines, { kind: "amount", amount: 5000 }), {
    subtotal: 65000,
    discountAmount: 5000,
    discountPercent: null,
    total: 60000,
  });
  // 10% of 65,000 = 6,500
  assert.deepEqual(computeTotals(lines, { kind: "percent", percent: 10 }), {
    subtotal: 65000,
    discountAmount: 6500,
    discountPercent: 10,
    total: 58500,
  });
  // Percentages round to the nearest whole Kyat: 15% of 33,333 = 4,999.95 → 5,000
  assert.equal(computeTotals([{ quantity: 1, unitPrice: 33333 }], { kind: "percent", percent: 15 }).discountAmount, 5000);
});

test("a normal invoice: lines are tidied and totalled", () => {
  const r = check({ items: [line({ description: "  Scaling  ", quantity: "2" }), line({ description: "X-ray", unitPrice: "15000" })] });
  assert.ok(r.ok);
  assert.equal(r.data.items[0].description, "Scaling");
  assert.equal(r.data.subtotal, 65000);
  assert.equal(r.data.total, 65000);
});

test("empty rows are ignored; at least one line is needed", () => {
  const r = check({ items: [line({}), line({ description: "", unitPrice: "" })] });
  assert.ok(r.ok);
  assert.equal(r.data.items.length, 1);
  assert.equal(errorsOf(check({ items: [line({ description: "", unitPrice: "" })] })).form, "noItems");
});

test("refused: missing description or price, bad quantity, bad price", () => {
  const e = errorsOf(
    check({
      items: [line({ description: "" }), line({ quantity: "0" }), line({ unitPrice: "25.50" }), line({ unitPrice: "" })],
    }),
  );
  assert.deepEqual(e.items, {
    0: { description: "required" },
    1: { quantity: "quantityInvalid" },
    2: { unitPrice: "priceInvalid" },
    3: { unitPrice: "required" },
  });
});

test("range-priced treatment: inside the range is fine, outside needs confirming", () => {
  assert.ok(check({ items: [line({ bookingTypeId: BRACE, unitPrice: "2,000,000" })] }).ok);
  assert.deepEqual(errorsOf(check({ items: [line({ bookingTypeId: BRACE, unitPrice: "500,000" })] })).items, {
    0: { unitPrice: "priceOutsideRange" },
  });
  assert.ok(check({ items: [line({ bookingTypeId: BRACE, unitPrice: "500,000", rangeOk: "on" })] }).ok);
});

test("discount: needs a value; the reason is optional; can't be more than the subtotal", () => {
  assert.equal(errorsOf(check({ discountKind: "amount", discountValue: "" })).discount, "required");
  const noReason = check({ discountKind: "amount", discountValue: "5000" });
  assert.ok(noReason.ok);
  assert.equal(noReason.data.discountReason, null);
  assert.equal(noReason.data.total, 20000);
  const ok = check({ discountKind: "amount", discountValue: "5,000", discountReason: "Regular patient" });
  assert.ok(ok.ok);
  assert.equal(ok.data.total, 20000);
  assert.equal(errorsOf(check({ discountKind: "amount", discountValue: "30000", discountReason: "x" })).discount, "discountTooBig");
  assert.equal(errorsOf(check({ discountKind: "percent", discountValue: "150", discountReason: "x" })).discount, "percentInvalid");
  const pct = check({ discountKind: "percent", discountValue: "100", discountReason: "Free check-up" });
  assert.ok(pct.ok);
  assert.equal(pct.data.total, 0);
});

test("invoice numbers look like INV-000012", () => {
  assert.equal(invoiceLabel(12), "INV-000012");
});
