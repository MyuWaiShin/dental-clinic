// Tests for choosing a dentist. Run with `npm test`.
import { test } from "node:test";
import assert from "node:assert/strict";
import { rankDentists, type DentistCandidate } from "./availability";

const NINE_TO_FIVE = [{ start: 540, end: 1020 }];
const dr = (id: string, extra: Partial<DentistCandidate> = {}): DentistCandidate => ({
  id,
  name: `Dr ${id}`,
  color: "#2563eb",
  working: NINE_TO_FIVE,
  busy: [],
  allowed: true,
  bookingsThatDay: 0,
  ...extra,
});
// The appointment being booked: 10:00-10:30
const START = 600;
const END = 630;

test("suggests the dentist with the fewest bookings that day", () => {
  const r = rankDentists([dr("A", { bookingsThatDay: 3 }), dr("B", { bookingsThatDay: 1 })], START, END, null);
  assert.deepEqual(r.map((x) => [x.id, x.status, x.suggested]), [
    ["B", "available", true],
    ["A", "available", false],
  ]);
});

test("the patient's usual dentist comes first when available", () => {
  const r = rankDentists([dr("A", { bookingsThatDay: 3 }), dr("B")], START, END, "A");
  assert.equal(r[0].id, "A");
  assert.ok(r[0].suggested && r[0].usual);
});

test("busy, outside hours and not allowed are never suggested, and come last", () => {
  const r = rankDentists(
    [
      dr("Busy", { busy: [{ start: 615, end: 645 }] }), // overlaps 10:15
      dr("Late", { working: [{ start: 780, end: 1020 }] }), // starts 13:00
      dr("NoCanDo", { allowed: false }),
      dr("Free"),
    ],
    START,
    END,
    "Busy", // even the usual dentist isn't suggested when busy
  );
  assert.deepEqual(r.map((x) => [x.id, x.status]), [
    ["Free", "available"],
    ["Late", "outsideHours"],
    ["Busy", "busy"],
    ["NoCanDo", "notAllowed"],
  ]);
  assert.deepEqual(r.map((x) => x.suggested), [true, false, false, false]);
});

test("back-to-back is fine: an appointment ending at 10:00 doesn't block 10:00", () => {
  const r = rankDentists([dr("A", { busy: [{ start: 570, end: 600 }] })], START, END, null);
  assert.equal(r[0].status, "available");
});

test("must be working for the whole appointment, not just the start", () => {
  // Works until 10:15, appointment runs to 10:30
  const r = rankDentists([dr("A", { working: [{ start: 540, end: 615 }] })], START, END, null);
  assert.equal(r[0].status, "outsideHours");
});

test("nobody available: nothing is suggested", () => {
  const r = rankDentists([dr("A", { working: [] })], START, END, null);
  assert.equal(r[0].status, "outsideHours");
  assert.equal(r[0].suggested, false);
});
