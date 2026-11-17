-- Weekly hours get a first day and an optional last day, so a dentist who
-- works here for a limited time drops off the calendar after their last day.

-- 1. Add the columns. valid_from starts empty so existing rows can be filled in.
ALTER TABLE "dentist_shifts"
  ADD COLUMN "valid_from" DATE,
  ADD COLUMN "valid_until" DATE;

-- 2. Hours entered before this change apply from the day they were added
--    (in Myanmar time), with no end date.
UPDATE "dentist_shifts"
  SET "valid_from" = ("created_at" AT TIME ZONE 'Asia/Yangon')::date;

-- 3. From now on every row must have a first day, and the last day can't be
--    before it.
ALTER TABLE "dentist_shifts"
  ALTER COLUMN "valid_from" SET NOT NULL,
  ADD CONSTRAINT "dentist_shifts_valid_dates" CHECK ("valid_until" IS NULL OR "valid_until" >= "valid_from");

-- 4. The overlap rule now also looks at the dates: the same dentist can't have
--    two overlapping shifts on the same weekday during the same period.
--    (An empty valid_until means "no end", which daterange treats as forever.)
ALTER TABLE "dentist_shifts" DROP CONSTRAINT "dentist_shifts_no_overlap";
ALTER TABLE "dentist_shifts"
  ADD CONSTRAINT "dentist_shifts_no_overlap" EXCLUDE USING gist (
    "dentist_id" WITH =,
    "weekday" WITH =,
    int4range("start_minute", "end_minute") WITH &&,
    daterange("valid_from", "valid_until", '[]') WITH &&
  ) WHERE ("archived_at" IS NULL);
