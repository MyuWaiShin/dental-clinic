// Tests for the leave / extra-shift and weekly-hours form checks. Run with `npm test`.
import { test } from "node:test";
import assert from "node:assert/strict";
import { validateException, validateShifts, validateDentist } from "./validation";

const TODAY = new Date(Date.UTC(2026, 10, 15)); // 15/11/2026
const base = { kind: "LEAVE", startDate: "", endDate: "", wholeDay: "on", startMinute: "", endMinute: "", note: "" };
const check = (v: Partial<typeof base>) => validateException({ ...base, ...v }, TODAY);
const errorsOf = (r: ReturnType<typeof check>) => (r.ok ? {} : r.errors);

test("one whole day of leave", () => {
  const r = check({ startDate: "20/11/2026" });
  assert.ok(r.ok);
  assert.equal(r.data.endDate.getTime(), r.data.startDate.getTime()); // empty last day = same day
  assert.equal(r.data.startMinute, null);
});

test("leave over several days", () => {
  const r = check({ startDate: "20/11/2026", endDate: "27/11/2026" });
  assert.ok(r.ok);
  assert.equal(r.data.endDate.toISOString().slice(0, 10), "2026-11-27");
});

test("leave that already started but hasn't ended is allowed", () => {
  assert.ok(check({ startDate: "10/11/2026", endDate: "16/11/2026" }).ok);
});

test("refused: first day missing, wrong format, impossible date", () => {
  assert.equal(errorsOf(check({})).startDate, "required");
  assert.equal(errorsOf(check({ startDate: "2026-11-20" })).startDate, "dateFormat");
  assert.equal(errorsOf(check({ startDate: "31/11/2026" })).startDate, "dateInvalid");
});

test("refused: last day before the first day", () => {
  assert.equal(errorsOf(check({ startDate: "20/11/2026", endDate: "19/11/2026" })).endDate, "endDateBeforeStart");
});

test("refused: leave entirely in the past (e.g. wrong year typed)", () => {
  assert.equal(errorsOf(check({ startDate: "20/11/2025" })).endDate, "dateInPast");
});

test("refused: more than two years ahead, or longer than a year", () => {
  assert.equal(errorsOf(check({ startDate: "20/11/2036" })).startDate, "dateTooFar");
  assert.equal(errorsOf(check({ startDate: "20/11/2026", endDate: "21/12/2027" })).endDate, "rangeTooLong");
});

test("part-day leave needs times, on one day only", () => {
  const ok = check({ startDate: "20/11/2026", wholeDay: "", startMinute: "600", endMinute: "720" });
  assert.ok(ok.ok);
  assert.equal(ok.data.startMinute, 600);
  assert.equal(errorsOf(check({ startDate: "20/11/2026", wholeDay: "" })).startMinute, "required");
  assert.equal(
    errorsOf(check({ startDate: "20/11/2026", endDate: "21/11/2026", wholeDay: "", startMinute: "600", endMinute: "720" })).endDate,
    "timesOneDay",
  );
});

test("extra shift: one day, with times; a 'last day' sent anyway is ignored", () => {
  const r = check({ kind: "EXTRA_SHIFT", startDate: "22/11/2026", endDate: "30/11/2026", wholeDay: "", startMinute: "540", endMinute: "780" });
  assert.ok(r.ok);
  assert.equal(r.data.endDate.getTime(), r.data.startDate.getTime());
  assert.equal(r.data.endMinute, 780);
});

test("refused: end time not after start time, or a time not on the list", () => {
  assert.equal(errorsOf(check({ kind: "EXTRA_SHIFT", startDate: "22/11/2026", startMinute: "780", endMinute: "780" })).endMinute, "endBeforeStart");
  assert.equal(errorsOf(check({ kind: "EXTRA_SHIFT", startDate: "22/11/2026", startMinute: "541", endMinute: "780" })).startMinute, "invalidChoice");
});

test("refused: unknown type, note too long", () => {
  assert.equal(errorsOf(check({ kind: "HOLIDAY", startDate: "20/11/2026" })).kind, "invalidChoice");
  assert.equal(errorsOf(check({ startDate: "20/11/2026", note: "x".repeat(201) })).note, "tooLong");
});

const shiftBase = { weekdays: ["1"], startMinute: "540", endMinute: "1020", validFrom: "", until: "none", untilDate: "" };
const shift = (v: Partial<typeof shiftBase>) => validateShifts({ ...shiftBase, ...v }, TODAY);
const shiftErrors = (r: ReturnType<typeof shift>) => (r.ok ? {} : r.errors);
const iso = (d: Date | null) => d && d.toISOString().slice(0, 10);

test("weekly hours: days and times checked", () => {
  const ok = shift({ weekdays: ["1", "3", "5"] });
  assert.ok(ok.ok);
  assert.deepEqual(ok.data.weekdays, [1, 3, 5]);
  assert.equal(shiftErrors(shift({ weekdays: [] })).weekdays, "chooseDay");
  const bad = shift({ weekdays: ["8"], startMinute: "1020", endMinute: "540" });
  assert.equal(shiftErrors(bad).weekdays, "invalidChoice");
  assert.equal(shiftErrors(bad).endMinute, "endBeforeStart");
});

test("weekly hours: start today, no end date by default", () => {
  const r = shift({});
  assert.ok(r.ok);
  assert.equal(iso(r.data.validFrom), "2026-11-15");
  assert.equal(r.data.validUntil, null);
});

test("weekly hours: for a period, from a chosen first day", () => {
  const month = shift({ until: "1m" });
  assert.ok(month.ok);
  assert.equal(iso(month.data.validUntil), "2026-12-14");
  const later = shift({ validFrom: "01/12/2026", until: "2w" });
  assert.ok(later.ok);
  assert.equal(iso(later.data.validFrom), "2026-12-01");
  assert.equal(iso(later.data.validUntil), "2026-12-14");
});

test("weekly hours: until a typed date", () => {
  const r = shift({ until: "date", untilDate: "31/01/2027" });
  assert.ok(r.ok);
  assert.equal(iso(r.data.validUntil), "2027-01-31");
  assert.equal(shiftErrors(shift({ until: "date" })).untilDate, "required");
  assert.equal(shiftErrors(shift({ until: "date", untilDate: "31/02/2027" })).untilDate, "dateInvalid");
  assert.equal(shiftErrors(shift({ validFrom: "01/12/2026", until: "date", untilDate: "30/11/2026" })).untilDate, "endDateBeforeStart");
  assert.equal(shiftErrors(shift({ until: "date", untilDate: "31/01/2037" })).untilDate, "untilTooFar");
});

test("weekly hours refused: start in the past, unknown 'until' choice", () => {
  assert.equal(shiftErrors(shift({ validFrom: "14/11/2026" })).validFrom, "dateInPast");
  assert.equal(shiftErrors(shift({ until: "5y" })).until, "invalidChoice");
  assert.equal(shiftErrors(shift({ until: "" })).until, "required");
});

test("dentist: name tidied, colour must be from the list", () => {
  const ok = validateDentist({ name: "  Dr.   Aye  Aye ", color: "#2563eb", active: "on" });
  assert.ok(ok.ok);
  assert.equal(ok.data.name, "Dr. Aye Aye");
  const bad = validateDentist({ name: "", color: "#ff0000", active: "" });
  assert.equal(bad.ok ? null : bad.errors.name, "required");
  assert.equal(bad.ok ? null : bad.errors.color, "invalidChoice");
});

test("dentist: orange is no longer a dentist colour (medical alerts are orange)", () => {
  const r = validateDentist({ name: "Dr. Test", color: "#ea580c", active: "on" });
  assert.equal(r.ok ? null : r.errors.color, "invalidChoice");
});
