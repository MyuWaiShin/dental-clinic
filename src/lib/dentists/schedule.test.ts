// Tests for the working-hours rules. Run with `npm test`.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  formatMinutes,
  isWorkingDuring,
  isoWeekday,
  mergeIntervals,
  parseTimeOfDay,
  subtractIntervals,
  workingIntervals,
  type ScheduleException,
  type WeeklyShift,
} from "./schedule";

const date = (y: number, m: number, d: number) => new Date(Date.UTC(y, m - 1, d));
// 16/11/2026 is a Monday, 22/11/2026 a Sunday.
const MON = date(2026, 11, 16);
const TUE = date(2026, 11, 17);
const SUN = date(2026, 11, 22);

// Dr. A: Mon/Wed/Fri 09:00-17:00, with a lunch break on Monday (two blocks).
const shifts: WeeklyShift[] = [
  { weekday: 1, startMinute: 540, endMinute: 720 },
  { weekday: 1, startMinute: 780, endMinute: 1020 },
  { weekday: 3, startMinute: 540, endMinute: 1020 },
  { weekday: 5, startMinute: 540, endMinute: 1020 },
];

const leave = (start: Date, end: Date, from: number | null = null, to: number | null = null): ScheduleException => ({
  kind: "LEAVE",
  startDate: start,
  endDate: end,
  startMinute: from,
  endMinute: to,
});
const extra = (on: Date, from: number, to: number): ScheduleException => ({
  kind: "EXTRA_SHIFT",
  startDate: on,
  endDate: on,
  startMinute: from,
  endMinute: to,
});

test("weekday numbers: Monday is 1, Sunday is 7", () => {
  assert.equal(isoWeekday(MON), 1);
  assert.equal(isoWeekday(TUE), 2);
  assert.equal(isoWeekday(SUN), 7);
});

test("a normal Monday uses the weekly blocks, lunch break kept", () => {
  assert.deepEqual(workingIntervals(MON, shifts, []), [
    { start: 540, end: 720 },
    { start: 780, end: 1020 },
  ]);
});

test("a day without a weekly shift is a day off", () => {
  assert.deepEqual(workingIntervals(TUE, shifts, []), []);
});

test("whole-day leave removes the whole day", () => {
  assert.deepEqual(workingIntervals(MON, shifts, [leave(MON, MON)]), []);
});

test("leave over several days covers each of them, and only them", () => {
  const twoWeeks = leave(date(2026, 11, 10), date(2026, 11, 18));
  assert.deepEqual(workingIntervals(MON, shifts, [twoWeeks]), []);
  assert.deepEqual(workingIntervals(date(2026, 11, 18), shifts, [twoWeeks]), []); // last day included
  assert.deepEqual(workingIntervals(date(2026, 11, 20), shifts, [twoWeeks]), [{ start: 540, end: 1020 }]);
});

test("part-day leave cuts out just those hours", () => {
  // Leave 10:00-11:00 on Monday morning.
  assert.deepEqual(workingIntervals(MON, shifts, [leave(MON, MON, 600, 660)]), [
    { start: 540, end: 600 },
    { start: 660, end: 720 },
    { start: 780, end: 1020 },
  ]);
});

test("an extra shift adds hours on a day off", () => {
  assert.deepEqual(workingIntervals(TUE, shifts, [extra(TUE, 600, 840)]), [{ start: 600, end: 840 }]);
});

test("an extra shift that joins a weekly block becomes one longer block", () => {
  // Stays late on Monday: 17:00-19:00.
  assert.deepEqual(workingIntervals(MON, shifts, [extra(MON, 1020, 1140)]), [
    { start: 540, end: 720 },
    { start: 780, end: 1140 },
  ]);
});

test("leave wins over an extra shift on the same day", () => {
  assert.deepEqual(workingIntervals(TUE, shifts, [extra(TUE, 600, 840), leave(TUE, TUE)]), []);
});

test("an extra shift on another date changes nothing", () => {
  assert.deepEqual(workingIntervals(TUE, shifts, [extra(date(2026, 11, 24), 600, 840)]), []);
});

test("merging joins overlapping and touching blocks", () => {
  assert.deepEqual(
    mergeIntervals([
      { start: 780, end: 900 },
      { start: 540, end: 720 },
      { start: 720, end: 800 },
    ]),
    [{ start: 540, end: 900 }],
  );
});

test("subtracting a time that covers everything leaves nothing", () => {
  assert.deepEqual(subtractIntervals([{ start: 540, end: 600 }], [{ start: 0, end: 1440 }]), []);
});

test("is the dentist working for the whole appointment?", () => {
  const mon = workingIntervals(MON, shifts, []);
  assert.equal(isWorkingDuring(mon, 540, 570), true); // 09:00-09:30
  assert.equal(isWorkingDuring(mon, 690, 720), true); // ends exactly at lunch
  assert.equal(isWorkingDuring(mon, 700, 730), false); // runs into lunch
  assert.equal(isWorkingDuring(mon, 1000, 1030), false); // runs past 17:00
  assert.equal(isWorkingDuring([], 540, 570), false);
});

test("times are shown and read as HH:mm", () => {
  assert.equal(formatMinutes(540), "09:00");
  assert.equal(formatMinutes(1050), "17:30");
  assert.equal(formatMinutes(1440), "24:00");
  assert.equal(parseTimeOfDay("9:00"), 540);
  assert.equal(parseTimeOfDay("17:30"), 1050);
  assert.equal(parseTimeOfDay("24:00"), 1440);
  assert.equal(parseTimeOfDay("24:15"), null);
  assert.equal(parseTimeOfDay("12:60"), null);
  assert.equal(parseTimeOfDay("noon"), null);
});
