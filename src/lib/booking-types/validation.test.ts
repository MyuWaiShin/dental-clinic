// Tests for the booking-type form checks. Run with `npm test`.
import { test } from "node:test";
import assert from "node:assert/strict";
import { validateBookingType, type BookingTypeFormValues } from "./validation";
import { durationKey, splitDuration } from "./durations";

const DR_A = "11111111-1111-4111-8111-111111111111";
const base: BookingTypeFormValues = {
  name: "Scaling",
  durationMinutes: "30",
  priceKind: "FIXED",
  priceMin: "25,000",
  priceMax: "",
  color: "#2563eb",
  active: "on",
  restricted: "any",
  dentistIds: [],
};
const check = (v: Partial<BookingTypeFormValues>) => validateBookingType({ ...base, ...v });
const errorsOf = (r: ReturnType<typeof check>) => (r.ok ? {} : r.errors);

test("a normal booking type", () => {
  const r = check({ name: "  Root   canal " });
  assert.ok(r.ok);
  assert.equal(r.data.name, "Root canal");
  assert.equal(r.data.durationMinutes, 30);
  assert.equal(r.data.priceMin, 25000);
  assert.equal(r.data.priceMax, null);
  assert.equal(r.data.restricted, false);
  assert.deepEqual(r.data.dentistIds, []);
});

test("free treatment (price 0) is allowed", () => {
  const r = check({ priceMin: "0" });
  assert.ok(r.ok);
  assert.equal(r.data.priceMin, 0);
});

test("refused: missing name, length or price", () => {
  const e = errorsOf(check({ name: " ", durationMinutes: "", priceMin: "" }));
  assert.equal(e.name, "required");
  assert.equal(e.durationMinutes, "required");
  assert.equal(e.priceMin, "required");
});

test("refused: length not on the list, price with decimals or too high", () => {
  assert.equal(errorsOf(check({ durationMinutes: "35" })).durationMinutes, "invalidChoice");
  assert.equal(errorsOf(check({ durationMinutes: "300" })).durationMinutes, "invalidChoice");
  assert.equal(errorsOf(check({ priceMin: "25000.50" })).priceMin, "priceInvalid");
  assert.equal(errorsOf(check({ priceMin: "-100" })).priceMin, "priceInvalid");
  assert.equal(errorsOf(check({ priceMin: "200,000,000" })).priceMin, "priceTooHigh");
});

test("refused: colour not from the list", () => {
  assert.equal(errorsOf(check({ color: "#ff0000" })).color, "invalidChoice");
});

test("only some dentists: at least one must be ticked", () => {
  assert.equal(errorsOf(check({ restricted: "some" })).dentistIds, "chooseDentist");
  const r = check({ restricted: "some", dentistIds: [DR_A, DR_A] });
  assert.ok(r.ok);
  assert.equal(r.data.restricted, true);
  assert.deepEqual(r.data.dentistIds, [DR_A]); // duplicates removed
  assert.equal(errorsOf(check({ restricted: "some", dentistIds: ["not-an-id"] })).dentistIds, "invalidChoice");
});

test("any dentist: ticked boxes are ignored", () => {
  const r = check({ restricted: "any", dentistIds: [DR_A] });
  assert.ok(r.ok);
  assert.deepEqual(r.data.dentistIds, []);
});

test("length text: 30 min, 1 h, 1 h 30 min", () => {
  assert.equal(durationKey(30), "durationMinutes");
  assert.equal(durationKey(60), "durationHours");
  assert.equal(durationKey(90), "durationHoursMinutes");
  assert.deepEqual(splitDuration(150), { hours: 2, minutes: 30 });
});

test("price range: from and to", () => {
  const r = check({ priceKind: "RANGE", priceMin: "1,500,000", priceMax: "4,000,000" });
  assert.ok(r.ok);
  assert.equal(r.data.priceKind, "RANGE");
  assert.equal(r.data.priceMin, 1500000);
  assert.equal(r.data.priceMax, 4000000);
});

test("price range with no upper limit ('from …')", () => {
  const r = check({ priceKind: "RANGE", priceMin: "3,000,000", priceMax: "" });
  assert.ok(r.ok);
  assert.equal(r.data.priceMax, null);
});

test("price range refused: 'to' not above 'from', or not a number", () => {
  assert.equal(errorsOf(check({ priceKind: "RANGE", priceMin: "50000", priceMax: "50000" })).priceMax, "priceMaxNotAbove");
  assert.equal(errorsOf(check({ priceKind: "RANGE", priceMin: "50000", priceMax: "40000" })).priceMax, "priceMaxNotAbove");
  assert.equal(errorsOf(check({ priceKind: "RANGE", priceMin: "50000", priceMax: "lots" })).priceMax, "priceInvalid");
});

test("fixed price: a 'to' amount sent anyway is ignored; unknown price type refused", () => {
  const r = check({ priceKind: "FIXED", priceMax: "90000" });
  assert.ok(r.ok);
  assert.equal(r.data.priceMax, null);
  assert.equal(errorsOf(check({ priceKind: "FREE" })).priceKind, "invalidChoice");
});

test("booking types can still be orange (dentists can't: see dentists validation)", () => {
  assert.ok(check({ color: "#ea580c" }).ok);
});
