// Tests for the medical alert rows on the New patient form. Run with `npm test`.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readAlertRows, validateAlertRows } from "./validation";

test("empty rows are skipped; filled rows are kept, trimmed", () => {
  const r = validateAlertRows([
    { kind: "", details: "" },
    { kind: "ALLERGY", details: "  Penicillin: rash " },
    { kind: "", details: "   " },
  ]);
  assert.ok(r.ok);
  assert.deepEqual(r.data, [{ kind: "ALLERGY", details: "Penicillin: rash" }]);
});

test("half-filled rows are refused, with the row number", () => {
  const r = validateAlertRows([
    { kind: "MEDICATION", details: "" },
    { kind: "", details: "Diabetes" },
    { kind: "SOMETHING", details: "x" },
  ]);
  assert.ok(!r.ok);
  assert.deepEqual(r.errors, { 0: { details: "required" }, 1: { kind: "required" }, 2: { kind: "invalidChoice" } });
});

test("details longer than 500 characters are refused", () => {
  const r = validateAlertRows([{ kind: "OTHER", details: "x".repeat(501) }]);
  assert.ok(!r.ok);
  assert.equal(r.errors[0].details, "tooLong");
});

test("readAlertRows pairs each type with its details", () => {
  const f = new FormData();
  f.append("alertKind", "ALLERGY");
  f.append("alertDetails", "Latex");
  f.append("alertKind", "CONDITION");
  f.append("alertDetails", "Asthma");
  assert.deepEqual(readAlertRows(f), [
    { kind: "ALLERGY", details: "Latex" },
    { kind: "CONDITION", details: "Asthma" },
  ]);
});
