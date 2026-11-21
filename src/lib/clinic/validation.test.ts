// Tests for the Clinic details form. Run with `npm test`.
import { test } from "node:test";
import assert from "node:assert/strict";
import { validateClinic } from "./validation";

const base = { name: "Smile Dental", address: "", phone: "", openingHours: "", receiptFooter: "" };

test("name is required; the rest is optional and empty means none", () => {
  const ok = validateClinic(base);
  assert.ok(ok.ok);
  assert.deepEqual(ok.data, { name: "Smile Dental", address: null, phone: null, openingHours: null, receiptFooter: null });
  const bad = validateClinic({ ...base, name: "  " });
  assert.equal(bad.ok ? null : bad.errors.name, "required");
});

test("phone: landlines and several numbers are fine; letters are not", () => {
  const ok = validateClinic({ ...base, phone: "01 234 567, 09-123-456-789" });
  assert.ok(ok.ok);
  assert.equal(ok.data.phone, "01 234 567, 09-123-456-789");
  const bad = validateClinic({ ...base, phone: "call us" });
  assert.equal(bad.ok ? null : bad.errors.phone, "phoneInvalid");
});

test("address keeps its lines; too long is refused", () => {
  const ok = validateClinic({ ...base, address: " No. 12, Pyay Road\nYangon " });
  assert.ok(ok.ok);
  assert.equal(ok.data.address, "No. 12, Pyay Road\nYangon");
  const bad = validateClinic({ ...base, receiptFooter: "x".repeat(201) });
  assert.equal(bad.ok ? null : bad.errors.receiptFooter, "tooLong");
});

test("opening hours: optional, kept as typed", () => {
  const ok = validateClinic({ ...base, openingHours: " Mon–Sat 9:00–18:00 " });
  assert.ok(ok.ok);
  assert.equal(ok.data.openingHours, "Mon–Sat 9:00–18:00");
});
