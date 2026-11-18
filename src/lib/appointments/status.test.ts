// Tests for the appointment status rules. Run with `npm test`.
import { test } from "node:test";
import assert from "node:assert/strict";
import { canCancel, canChange, canEdit, nextSteps } from "./status";

const date = (y: number, m: number, d: number) => new Date(Date.UTC(y, m - 1, d));
const TODAY = date(2026, 11, 18);
const TOMORROW = date(2026, 11, 19);
const YESTERDAY = date(2026, 11, 17);

test("the normal day: Booked → Arrived → In treatment → Completed", () => {
  assert.ok(canChange("BOOKED", "ARRIVED", TODAY, TODAY));
  assert.ok(canChange("ARRIVED", "IN_TREATMENT", TODAY, TODAY));
  assert.ok(canChange("IN_TREATMENT", "COMPLETED", TODAY, TODAY));
});

test("no skipping steps", () => {
  assert.ok(!canChange("BOOKED", "COMPLETED", TODAY, TODAY));
  assert.ok(!canChange("BOOKED", "IN_TREATMENT", TODAY, TODAY));
  assert.ok(!canChange("ARRIVED", "COMPLETED", TODAY, TODAY));
});

test("every step can be undone, one at a time", () => {
  assert.ok(canChange("ARRIVED", "BOOKED", TODAY, TODAY));
  assert.ok(canChange("IN_TREATMENT", "ARRIVED", TODAY, TODAY));
  assert.ok(canChange("COMPLETED", "IN_TREATMENT", TODAY, TODAY));
  assert.ok(canChange("NO_SHOW", "BOOKED", TODAY, TODAY));
});

test("a future appointment can't be marked arrived, completed or no-show", () => {
  assert.deepEqual(nextSteps("BOOKED", TOMORROW, TODAY), []);
  assert.ok(!canChange("BOOKED", "NO_SHOW", TOMORROW, TODAY));
  // ...but yesterday's can (e.g. marking a no-show the next morning)
  assert.ok(canChange("BOOKED", "NO_SHOW", YESTERDAY, TODAY));
});

test("cancelled is final", () => {
  assert.deepEqual(nextSteps("CANCELLED", TODAY, TODAY), []);
});

test("cancel only before treatment; edit only while booked", () => {
  assert.deepEqual(
    (["BOOKED", "ARRIVED", "IN_TREATMENT", "COMPLETED", "NO_SHOW", "CANCELLED"] as const).map(canCancel),
    [true, true, false, false, false, false],
  );
  assert.ok(canEdit("BOOKED"));
  assert.ok(!canEdit("ARRIVED"));
});
