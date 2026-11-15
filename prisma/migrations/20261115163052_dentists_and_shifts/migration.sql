-- CreateEnum
CREATE TYPE "DentistExceptionKind" AS ENUM ('LEAVE', 'EXTRA_SHIFT');

-- CreateTable
CREATE TABLE "dentists" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "color" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "archived_at" TIMESTAMPTZ(3),
    "archived_by_id" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by_id" TEXT NOT NULL,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "updated_by_id" TEXT NOT NULL,

    CONSTRAINT "dentists_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "dentist_shifts" (
    "id" UUID NOT NULL,
    "dentist_id" UUID NOT NULL,
    "weekday" INTEGER NOT NULL,
    "start_minute" INTEGER NOT NULL,
    "end_minute" INTEGER NOT NULL,
    "archived_at" TIMESTAMPTZ(3),
    "archived_by_id" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by_id" TEXT NOT NULL,

    CONSTRAINT "dentist_shifts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "dentist_exceptions" (
    "id" UUID NOT NULL,
    "dentist_id" UUID NOT NULL,
    "kind" "DentistExceptionKind" NOT NULL,
    "start_date" DATE NOT NULL,
    "end_date" DATE NOT NULL,
    "start_minute" INTEGER,
    "end_minute" INTEGER,
    "note" TEXT,
    "archived_at" TIMESTAMPTZ(3),
    "archived_by_id" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by_id" TEXT NOT NULL,

    CONSTRAINT "dentist_exceptions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "dentists_archived_at_name_idx" ON "dentists"("archived_at", "name");

-- CreateIndex
CREATE INDEX "dentist_shifts_dentist_id_idx" ON "dentist_shifts"("dentist_id");

-- CreateIndex
CREATE INDEX "dentist_exceptions_dentist_id_start_date_idx" ON "dentist_exceptions"("dentist_id", "start_date");

-- CreateIndex
CREATE INDEX "dentist_exceptions_start_date_end_date_idx" ON "dentist_exceptions"("start_date", "end_date");

-- AddForeignKey
ALTER TABLE "dentist_shifts" ADD CONSTRAINT "dentist_shifts_dentist_id_fkey" FOREIGN KEY ("dentist_id") REFERENCES "dentists"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dentist_exceptions" ADD CONSTRAINT "dentist_exceptions_dentist_id_fkey" FOREIGN KEY ("dentist_id") REFERENCES "dentists"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ---------------------------------------------------------------------------
-- Safety rules enforced by the database itself (written by hand).
-- ---------------------------------------------------------------------------

-- Lets one rule compare "same dentist" and "overlapping times" together.
CREATE EXTENSION IF NOT EXISTS btree_gist;

-- Dentists: a real name, a colour like #2563eb, and "deleted" records who did it.
ALTER TABLE "dentists"
  ADD CONSTRAINT "dentists_name_not_blank" CHECK (length(btrim("name")) BETWEEN 1 AND 100),
  ADD CONSTRAINT "dentists_color_format" CHECK ("color" ~ '^#[0-9a-f]{6}$'),
  ADD CONSTRAINT "dentists_archived_by_set" CHECK (("archived_at" IS NULL) = ("archived_by_id" IS NULL));

-- Two dentists (not deleted) can't have the same name, ignoring case and spaces.
CREATE UNIQUE INDEX "dentists_name_unique" ON "dentists" (lower(btrim("name"))) WHERE "archived_at" IS NULL;

-- Weekly shifts: a real weekday (1 = Monday … 7 = Sunday) and a start before the end,
-- both within the day (0 = midnight, 1440 = the next midnight).
ALTER TABLE "dentist_shifts"
  ADD CONSTRAINT "dentist_shifts_weekday" CHECK ("weekday" BETWEEN 1 AND 7),
  ADD CONSTRAINT "dentist_shifts_times" CHECK ("start_minute" >= 0 AND "end_minute" <= 1440 AND "start_minute" < "end_minute"),
  ADD CONSTRAINT "dentist_shifts_archived_by_set" CHECK (("archived_at" IS NULL) = ("archived_by_id" IS NULL)),
  -- The same dentist can't have two overlapping shifts on the same weekday.
  ADD CONSTRAINT "dentist_shifts_no_overlap" EXCLUDE USING gist (
    "dentist_id" WITH =,
    "weekday" WITH =,
    int4range("start_minute", "end_minute") WITH &&
  ) WHERE ("archived_at" IS NULL);

-- Leave and extra shifts.
ALTER TABLE "dentist_exceptions"
  ADD CONSTRAINT "dentist_exceptions_dates" CHECK ("end_date" >= "start_date" AND "end_date" - "start_date" <= 366),
  ADD CONSTRAINT "dentist_exceptions_times_pair" CHECK (("start_minute" IS NULL) = ("end_minute" IS NULL)),
  ADD CONSTRAINT "dentist_exceptions_times" CHECK ("start_minute" IS NULL OR ("start_minute" >= 0 AND "end_minute" <= 1440 AND "start_minute" < "end_minute")),
  -- Times only make sense on a single day.
  ADD CONSTRAINT "dentist_exceptions_times_one_day" CHECK ("start_minute" IS NULL OR "start_date" = "end_date"),
  -- An extra shift is always one day with a start and end time.
  ADD CONSTRAINT "dentist_exceptions_extra_has_times" CHECK ("kind" <> 'EXTRA_SHIFT' OR "start_minute" IS NOT NULL),
  ADD CONSTRAINT "dentist_exceptions_note_length" CHECK ("note" IS NULL OR length("note") <= 200),
  ADD CONSTRAINT "dentist_exceptions_archived_by_set" CHECK (("archived_at" IS NULL) = ("archived_by_id" IS NULL)),
  -- The same dentist can't have two overlapping extra shifts on the same date.
  ADD CONSTRAINT "dentist_exceptions_extra_no_overlap" EXCLUDE USING gist (
    "dentist_id" WITH =,
    "start_date" WITH =,
    int4range("start_minute", "end_minute") WITH &&
  ) WHERE ("archived_at" IS NULL AND "kind" = 'EXTRA_SHIFT');

-- Records are hidden, never deleted (refuse_delete was created in the patients migration).
CREATE TRIGGER "dentists_no_delete" BEFORE DELETE ON "dentists"
  FOR EACH ROW EXECUTE FUNCTION "refuse_delete"();
CREATE TRIGGER "dentist_shifts_no_delete" BEFORE DELETE ON "dentist_shifts"
  FOR EACH ROW EXECUTE FUNCTION "refuse_delete"();
CREATE TRIGGER "dentist_exceptions_no_delete" BEFORE DELETE ON "dentist_exceptions"
  FOR EACH ROW EXECUTE FUNCTION "refuse_delete"();
