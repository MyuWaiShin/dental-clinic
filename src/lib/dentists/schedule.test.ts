// Tests for the working-hours rules. Run with `npm test`.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  calendarHourRange,
  formatMinutes,
  isWorkingDuring,
  isoWeekday,
  mergeIntervals,
  parseTimeOfDay,
  periodEnd,
  weeksOfMonth,
  startOfWeek,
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

test("startOfWeek: any day goes back to that week's Monday", () => {
  assert.deepEqual(startOfWeek(MON), MON);
  assert.deepEqual(startOfWeek(TUE), MON);
  assert.deepEqual(startOfWeek(SUN), MON);
  // Across a month and a year end: Thu 01/01/2026 → Mon 29/12/2025
  assert.deepEqual(startOfWeek(date(2026, 1, 1)), date(2025, 12, 29));
});

test("calendarHourRange: whole hours, at least 08:00-18:00", () => {
  assert.deepEqual(calendarHourRange([]), { start: 480, end: 1080 });
  assert.deepEqual(calendarHourRange([{ start: 540, end: 1020 }]), { start: 480, end: 1080 });
  // 07:30-19:15 widens to 07:00-20:00
  assert.deepEqual(calendarHourRange([{ start: 450, end: 600 }, { start: 900, end: 1155 }]), { start: 420, end: 1200 });
});
test("weekly hours only count between their first and last day", () => {
  const limited: WeeklyShift[] = [
    { weekday: 1, startMinute: 540, endMinute: 1020, validFrom: date(2026, 11, 16), validUntil: date(2026, 11, 30) },
  ];
  assert.deepEqual(workingIntervals(date(2026, 11, 9), limited, []), []); // before the first day
  assert.deepEqual(workingIntervals(MON, limited, []), [{ start: 540, end: 1020 }]); // first day
  assert.deepEqual(workingIntervals(date(2026, 11, 30), limited, []), [{ start: 540, end: 1020 }]); // last day
  assert.deepEqual(workingIntervals(date(2026, 12, 7), limited, []), []); // after the last day
  // No end date: keeps going
  const open: WeeklyShift[] = [{ ...limited[0], validUntil: null }];
  assert.deepEqual(workingIntervals(date(2027, 6, 7), open, []), [{ start: 540, end: 1020 }]);
});

test("periodEnd: last day of 1 week / months / a year", () => {
  assert.deepEqual(periodEnd(MON, "1w"), SUN);
  assert.deepEqual(periodEnd(MON, "2w"), date(2026, 11, 29));
  assert.deepEqual(periodEnd(MON, "1m"), date(2026, 12, 15));
  assert.deepEqual(periodEnd(MON, "3m"), date(2027, 2, 15));
  assert.deepEqual(periodEnd(MON, "1y"), date(2027, 11, 15));
  assert.deepEqual(periodEnd(date(2026, 1, 1), "1m"), date(2026, 1, 31));
  // 31 January + 1 month: February has no 31st, so the last day is 28/02
  assert.deepEqual(periodEnd(date(2026, 1, 31), "1m"), date(2026, 2, 28));
  assert.equal(periodEnd(MON, "none"), null);
});

test("weeksOfMonth: Mondays of every week touching the month", () => {
  // November 2026 starts on a Sunday, so the first week starts Mon 26/10.
  assert.deepEqual(weeksOfMonth(2026, 11).map((d) => d.getUTCDate()), [26, 2, 9, 16, 23, 30]);
});
