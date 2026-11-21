// Tests for the Today screen rules. Run with `npm test`.
import { test } from "node:test";
import assert from "node:assert/strict";
import { arrivalState, netByMethod, summarisePayments } from "./board";

test("late: only Booked, only after 10 minutes; no-show offered after 30", () => {
  const nine = 540;
  assert.deepEqual(arrivalState("BOOKED", nine, 545), { late: false }); // 5 min: not late yet
  assert.deepEqual(arrivalState("BOOKED", nine, 550), { late: false }); // exactly 10: not yet
  assert.deepEqual(arrivalState("BOOKED", nine, 555), { late: true, minutes: 15, offerNoShow: false });
  assert.deepEqual(arrivalState("BOOKED", nine, 570), { late: true, minutes: 30, offerNoShow: true });
  assert.deepEqual(arrivalState("ARRIVED", nine, 600), { late: false }); // here already
  assert.deepEqual(arrivalState("BOOKED", nine, 500), { late: false }); // not started yet
});

test("daily summary: per method, reversals apart, net total", () => {
  const s = summarisePayments([
    { kind: "PAYMENT", method: "CASH", amount: 50000 },
    { kind: "PAYMENT", method: "KBZPAY", amount: 200000 },
    { kind: "PAYMENT", method: "CASH", amount: 30000 },
    { kind: "REVERSAL", method: "CASH", amount: -30000 },
  ]);
  assert.deepEqual(s.methods, [
    { method: "KBZPAY", count: 1, amount: 200000 },
    { method: "CASH", count: 2, amount: 80000 },
  ]);
  assert.equal(s.received, 280000);
  assert.equal(s.reversalCount, 1);
  assert.equal(s.reversalAmount, -30000);
  assert.equal(s.net, 250000);
});

test("net per method: cash in the drawer after a reversal", () => {
  const net = netByMethod([
    { method: "CASH", amount: 50000 },
    { method: "CASH", amount: 30000 },
    { method: "CASH", amount: -30000 },
  ]);
  assert.equal(net.get("CASH"), 50000);
});

test("no payments: everything is zero", () => {
  const s = summarisePayments([]);
  assert.deepEqual(s, { methods: [], received: 0, reversalCount: 0, reversalAmount: 0, net: 0 });
});
