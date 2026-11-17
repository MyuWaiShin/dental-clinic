// Tests for the booking-type form checks. Run with `npm test`.
import { test } from "node:test";
import assert from "node:assert/strict";
import { validateBookingType, type BookingTypeFormValues } from "./validation";
import { durationKey, splitDuration } from "./durations";

const DR_A = "11111111-1111-4111-8111-111111111111";
const base: BookingTypeFormValues = {
  name: "Scaling",
  durationMinutes: "30",
  price: "25,000",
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
  assert.equal(r.data.price, 25000);
  assert.equal(r.data.restricted, false);
  assert.deepEqual(r.data.dentistIds, []);
});

test("free treatment (price 0) is allowed", () => {
  const r = check({ price: "0" });
  assert.ok(r.ok);
  assert.equal(r.data.price, 0);
});

test("refused: missing name, length or price", () => {
  const e = errorsOf(check({ name: " ", durationMinutes: "", price: "" }));
  assert.equal(e.name, "required");
  assert.equal(e.durationMinutes, "required");
  assert.equal(e.price, "required");
});

test("refused: length not on the list, price with decimals or too high", () => {
  assert.equal(errorsOf(check({ durationMinutes: "35" })).durationMinutes, "invalidChoice");
  assert.equal(errorsOf(check({ durationMinutes: "300" })).durationMinutes, "invalidChoice");
  assert.equal(errorsOf(check({ price: "25000.50" })).price, "priceInvalid");
  assert.equal(errorsOf(check({ price: "-100" })).price, "priceInvalid");
  assert.equal(errorsOf(check({ price: "200,000,000" })).price, "priceTooHigh");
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
