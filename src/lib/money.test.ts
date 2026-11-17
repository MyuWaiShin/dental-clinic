// Tests for reading and showing Kyat amounts. Run with `npm test`.
import { test } from "node:test";
import assert from "node:assert/strict";
import { formatKyat, parseKyat } from "./money";

test("parseKyat: plain numbers and thousands separators", () => {
  assert.deepEqual(parseKyat("25000"), { ok: true, value: 25000 });
  assert.deepEqual(parseKyat("25,000"), { ok: true, value: 25000 });
  assert.deepEqual(parseKyat(" 1 500 000 "), { ok: true, value: 1500000 });
  assert.deepEqual(parseKyat("0"), { ok: true, value: 0 });
});

test("parseKyat: refuses decimals, minus, letters, empty, too high", () => {
  for (const bad of ["25.50", "-5000", "25k", "", "MMK 100", "1e6"]) {
    assert.deepEqual(parseKyat(bad), { ok: false, error: "priceInvalid" }, bad);
  }
  assert.deepEqual(parseKyat("100,000,001"), { ok: false, error: "priceTooHigh" });
  assert.deepEqual(parseKyat("100,000,000"), { ok: true, value: 100000000 });
});

test("formatKyat: thousands separators, no decimals", () => {
  assert.equal(formatKyat(25000), "25,000");
  assert.equal(formatKyat(0), "0");
  assert.equal(formatKyat(1500000), "1,500,000");
});
