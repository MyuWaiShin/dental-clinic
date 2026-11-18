// Tests for the booking form checks. Run with `npm test`.
import { test } from "node:test";
import assert from "node:assert/strict";
import { validateAppointment, type AppointmentFormValues } from "./validation";

const TODAY = new Date(Date.UTC(2026, 10, 18)); // 18/11/2026
const ID = "11111111-1111-4111-8111-111111111111";
const base: AppointmentFormValues = {
  patientMode: "existing",
  patientId: ID,
  bookingTypeId: ID,
  date: "20/11/2026",
  startMinute: "540",
  dentistId: ID,
  outsideOk: "",
  notes: "",
};
const check = (v: Partial<AppointmentFormValues>) => validateAppointment({ ...base, ...v }, TODAY);
const errorsOf = (r: ReturnType<typeof check>) => (r.ok ? {} : r.errors);

test("a normal booking", () => {
  const r = check({ notes: "  Bring X-rays " });
  assert.ok(r.ok);
  assert.equal(r.data.date.toISOString().slice(0, 10), "2026-11-20");
  assert.equal(r.data.startMinute, 540);
  assert.equal(r.data.notes, "Bring X-rays");
  assert.equal(r.data.outsideOk, false);
});

test("today is allowed (e.g. a walk-in)", () => {
  assert.ok(check({ date: "18/11/2026" }).ok);
});

test("refused: missing patient, booking type, dentist, date or time", () => {
  const e = errorsOf(check({ patientId: "", bookingTypeId: "", dentistId: "", date: "", startMinute: "" }));
  assert.deepEqual(e, { patientId: "required", bookingTypeId: "required", dentistId: "required", date: "required", startMinute: "required" });
});

test("refused: date in the past, too far ahead, impossible", () => {
  assert.equal(errorsOf(check({ date: "17/11/2026" })).date, "dateInPast");
  assert.equal(errorsOf(check({ date: "20/11/2030" })).date, "dateTooFar");
  assert.equal(errorsOf(check({ date: "31/11/2026" })).date, "dateInvalid");
});

test("refused: start time not on the 15-minute list, or not a known id", () => {
  assert.equal(errorsOf(check({ startMinute: "545" })).startMinute, "invalidChoice");
  assert.equal(errorsOf(check({ startMinute: "1320" })).startMinute, "invalidChoice"); // 22:00 is the end of the list
  assert.equal(errorsOf(check({ dentistId: "abc" })).dentistId, "invalidChoice");
});

test("refused: notes too long", () => {
  assert.equal(errorsOf(check({ notes: "x".repeat(501) })).notes, "tooLong");
});

test("a new patient on the same form: no patient id needed yet", () => {
  const r = validateAppointment({ ...base, patientMode: "new", patientId: "" }, TODAY, { newPatient: true });
  assert.ok(r.ok);
});
