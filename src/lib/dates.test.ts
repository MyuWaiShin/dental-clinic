// Tests for the clinic date and time helpers. Run with `npm test`.
import { test } from "node:test";
import assert from "node:assert/strict";
import { clinicDateAndMinute, clinicMoment, formatMoment } from "./dates";

const date = (y: number, m: number, d: number) => new Date(Date.UTC(y, m - 1, d));

test("clinicMoment: 09:00 in Yangon is 02:30 UTC", () => {
  assert.equal(clinicMoment(date(2026, 11, 20), 540).toISOString(), "2026-11-20T02:30:00.000Z");
  // 05:00 in Yangon is still the previous evening in UTC
  assert.equal(clinicMoment(date(2026, 11, 20), 300).toISOString(), "2026-11-19T22:30:00.000Z");
  assert.equal(formatMoment(clinicMoment(date(2026, 11, 20), 540)), "20/11/2026 09:00");
});

test("clinicDateAndMinute: back again, including just after midnight", () => {
  assert.deepEqual(clinicDateAndMinute(new Date("2026-11-20T02:30:00Z")), { date: date(2026, 11, 20), minute: 540 });
  // 18:00 UTC on the 19th is 00:30 on the 20th in Yangon
  assert.deepEqual(clinicDateAndMinute(new Date("2026-11-19T18:00:00Z")), { date: date(2026, 11, 20), minute: 30 });
});
