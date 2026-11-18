// Tests for Myanmar phone numbers. Run with `npm test`.
import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizeMyanmarPhone, phoneCallHref } from "./phone";

test("phone numbers are stored as 09…", () => {
  assert.equal(normalizeMyanmarPhone("09 123 456 789"), "09123456789");
  assert.equal(normalizeMyanmarPhone("+959123456789"), "09123456789");
  assert.equal(normalizeMyanmarPhone("12345"), null);
});

test("call link uses the international form", () => {
  assert.equal(phoneCallHref("09123456789"), "tel:+959123456789");
});
