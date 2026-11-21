// Tests for balances and the payment forms. Run with `npm test`.
import { test } from "node:test";
import assert from "node:assert/strict";
import { balanceOf, receiptLabel, validatePayment, validateReversalReason } from "./payments";

test("balance: unpaid, part paid, paid; reversals count", () => {
  assert.deepEqual(balanceOf(100000, []), { paid: 0, due: 100000, status: "UNPAID" });
  assert.deepEqual(balanceOf(100000, [{ amount: 40000 }]), { paid: 40000, due: 60000, status: "PART_PAID" });
  assert.deepEqual(balanceOf(100000, [{ amount: 40000 }, { amount: 60000 }]), { paid: 100000, due: 0, status: "PAID" });
  // A payment and its reversal: back to unpaid
  assert.deepEqual(balanceOf(100000, [{ amount: 40000 }, { amount: -40000 }]), { paid: 0, due: 100000, status: "UNPAID" });
  // A free visit (total 0) is paid
  assert.equal(balanceOf(0, []).status, "PAID");
});

test("record payment: up to what's owed, with a method", () => {
  const ok = validatePayment({ amount: "40,000", method: "KBZPAY", note: " ref 123 " }, 100000);
  assert.ok(ok.ok);
  assert.deepEqual(ok.data, { amount: 40000, method: "KBZPAY", note: "ref 123" });
  const bad = (v: Partial<{ amount: string; method: string; note: string }>) => {
    const r = validatePayment({ amount: "1000", method: "CASH", note: "", ...v }, 100000);
    return r.ok ? {} : r.errors;
  };
  assert.equal(bad({ amount: "" }).amount, "required");
  assert.equal(bad({ amount: "0" }).amount, "amountZero");
  assert.equal(bad({ amount: "100,001" }).amount, "moreThanDue");
  assert.equal(bad({ amount: "-5" }).amount, "priceInvalid");
  assert.equal(bad({ method: "" }).method, "required");
  assert.equal(bad({ method: "BITCOIN" }).method, "invalidChoice");
  assert.equal(bad({ note: "x".repeat(201) }).note, "tooLong");
});

test("reversal needs a reason", () => {
  assert.deepEqual(validateReversalReason("  "), { ok: false, error: "required" });
  assert.deepEqual(validateReversalReason(" Wrong patient "), { ok: true, reason: "Wrong patient" });
});

test("receipt numbers look like R-000012", () => {
  assert.equal(receiptLabel(12), "R-000012");
});
