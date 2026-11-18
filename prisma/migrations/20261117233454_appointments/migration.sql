-- CreateEnum
CREATE TYPE "AppointmentStatus" AS ENUM ('BOOKED', 'ARRIVED', 'IN_TREATMENT', 'COMPLETED', 'NO_SHOW', 'CANCELLED');

-- CreateTable
CREATE TABLE "appointments" (
    "id" UUID NOT NULL,
    "patient_id" UUID NOT NULL,
    "dentist_id" UUID NOT NULL,
    "booking_type_id" UUID NOT NULL,
    "starts_at" TIMESTAMPTZ(3) NOT NULL,
    "ends_at" TIMESTAMPTZ(3) NOT NULL,
    "duration_minutes" INTEGER NOT NULL,
    "price_kind" "PriceKind" NOT NULL,
    "price_min" INTEGER NOT NULL,
    "price_max" INTEGER,
    "status" "AppointmentStatus" NOT NULL DEFAULT 'BOOKED',
    "outside_hours" BOOLEAN NOT NULL DEFAULT false,
    "notes" TEXT,
    "cancel_reason" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by_id" TEXT NOT NULL,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "updated_by_id" TEXT NOT NULL,

    CONSTRAINT "appointments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "appointments_starts_at_idx" ON "appointments"("starts_at");

-- CreateIndex
CREATE INDEX "appointments_dentist_id_starts_at_idx" ON "appointments"("dentist_id", "starts_at");

-- CreateIndex
CREATE INDEX "appointments_patient_id_starts_at_idx" ON "appointments"("patient_id", "starts_at");

-- AddForeignKey
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "patients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_dentist_id_fkey" FOREIGN KEY ("dentist_id") REFERENCES "dentists"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_booking_type_id_fkey" FOREIGN KEY ("booking_type_id") REFERENCES "booking_types"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ---- Rules the database enforces itself (written by hand) ----

ALTER TABLE "appointments"
  -- The end is exactly the start plus the length; lengths 5 min to 8 h in steps of 5.
  ADD CONSTRAINT "appointments_duration" CHECK ("duration_minutes" BETWEEN 5 AND 480 AND "duration_minutes" % 5 = 0),
  ADD CONSTRAINT "appointments_end_matches" CHECK ("ends_at" = "starts_at" + make_interval(mins => "duration_minutes")),
  -- Start times fall on 15-minute steps (Myanmar is UTC+06:30, so this is the same in UTC).
  ADD CONSTRAINT "appointments_start_step" CHECK (extract(epoch FROM "starts_at")::bigint % 900 = 0),
  -- The copied price follows the same rules as booking types.
  ADD CONSTRAINT "appointments_price_min" CHECK ("price_min" BETWEEN 0 AND 100000000),
  ADD CONSTRAINT "appointments_price_max" CHECK ("price_max" IS NULL OR ("price_max" > "price_min" AND "price_max" <= 100000000)),
  ADD CONSTRAINT "appointments_fixed_has_no_max" CHECK ("price_kind" <> 'FIXED' OR "price_max" IS NULL),
  -- A cancelled appointment always says why.
  ADD CONSTRAINT "appointments_cancel_reason" CHECK ("status" <> 'CANCELLED' OR length(btrim(coalesce("cancel_reason", ''))) > 0),
  ADD CONSTRAINT "appointments_notes_length" CHECK ("notes" IS NULL OR length("notes") <= 500),
  -- NO DOUBLE BOOKINGS: the same dentist can't have two overlapping appointments,
  -- and neither can the same patient. Cancelled and no-show appointments don't count.
  -- ('[)' means an appointment ending at 10:00 doesn't clash with one starting at 10:00.)
  ADD CONSTRAINT "appointments_dentist_no_overlap" EXCLUDE USING gist (
    "dentist_id" WITH =,
    tstzrange("starts_at", "ends_at", '[)') WITH &&
  ) WHERE ("status" NOT IN ('CANCELLED', 'NO_SHOW')),
  ADD CONSTRAINT "appointments_patient_no_overlap" EXCLUDE USING gist (
    "patient_id" WITH =,
    tstzrange("starts_at", "ends_at", '[)') WITH &&
  ) WHERE ("status" NOT IN ('CANCELLED', 'NO_SHOW'));

-- Appointments are cancelled, never deleted (refuse_delete was created in the patients migration).
CREATE TRIGGER "appointments_no_delete" BEFORE DELETE ON "appointments"
  FOR EACH ROW EXECUTE FUNCTION "refuse_delete"();
