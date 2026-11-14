-- CreateEnum
CREATE TYPE "Gender" AS ENUM ('FEMALE', 'MALE', 'OTHER');

-- CreateEnum
CREATE TYPE "MedicalAlertKind" AS ENUM ('ALLERGY', 'CONDITION', 'MEDICATION', 'OTHER');

-- CreateEnum
CREATE TYPE "AuditAction" AS ENUM ('CREATE', 'UPDATE', 'ARCHIVE', 'RESTORE');

-- CreateTable
CREATE TABLE "patients" (
    "id" UUID NOT NULL,
    "patient_number" SERIAL NOT NULL,
    "full_name" TEXT NOT NULL,
    "date_of_birth" DATE,
    "gender" "Gender",
    "phone" TEXT NOT NULL,
    "address" TEXT,
    "emergency_contact_name" TEXT,
    "emergency_contact_phone" TEXT,
    "notes" TEXT,
    "archived_at" TIMESTAMPTZ(3),
    "archived_by_id" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by_id" TEXT NOT NULL,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "updated_by_id" TEXT NOT NULL,

    CONSTRAINT "patients_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "medical_alerts" (
    "id" UUID NOT NULL,
    "patient_id" UUID NOT NULL,
    "kind" "MedicalAlertKind" NOT NULL,
    "details" TEXT NOT NULL,
    "archived_at" TIMESTAMPTZ(3),
    "archived_by_id" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by_id" TEXT NOT NULL,

    CONSTRAINT "medical_alerts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_log" (
    "id" BIGSERIAL NOT NULL,
    "at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actor_id" TEXT NOT NULL,
    "actor_name" TEXT NOT NULL,
    "action" "AuditAction" NOT NULL,
    "entity" TEXT NOT NULL,
    "entity_id" TEXT NOT NULL,
    "changes" JSONB,

    CONSTRAINT "audit_log_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "patients_patient_number_key" ON "patients"("patient_number");

-- CreateIndex
CREATE INDEX "patients_phone_idx" ON "patients"("phone");

-- CreateIndex
CREATE INDEX "patients_archived_at_full_name_idx" ON "patients"("archived_at", "full_name");

-- CreateIndex
CREATE INDEX "medical_alerts_patient_id_idx" ON "medical_alerts"("patient_id");

-- CreateIndex
CREATE INDEX "audit_log_entity_entity_id_idx" ON "audit_log"("entity", "entity_id");

-- CreateIndex
CREATE INDEX "audit_log_at_idx" ON "audit_log"("at");

-- AddForeignKey
ALTER TABLE "medical_alerts" ADD CONSTRAINT "medical_alerts_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "patients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ---------------------------------------------------------------------------
-- Safety rules enforced by the database itself (written by hand).
-- Even if the app has a bug, the database refuses bad data.
-- ---------------------------------------------------------------------------

-- Patients: a real name, Myanmar phone numbers stored as 09 + 7 to 9 digits,
-- and "hidden" always records who hid it.
ALTER TABLE "patients"
  ADD CONSTRAINT "patients_full_name_not_blank" CHECK (length(btrim("full_name")) BETWEEN 1 AND 200),
  ADD CONSTRAINT "patients_phone_format" CHECK ("phone" ~ '^09[0-9]{7,9}$'),
  ADD CONSTRAINT "patients_emergency_phone_format" CHECK ("emergency_contact_phone" IS NULL OR "emergency_contact_phone" ~ '^09[0-9]{7,9}$'),
  ADD CONSTRAINT "patients_archived_by_set" CHECK (("archived_at" IS NULL) = ("archived_by_id" IS NULL));

ALTER TABLE "medical_alerts"
  ADD CONSTRAINT "medical_alerts_details_not_blank" CHECK (length(btrim("details")) BETWEEN 1 AND 500),
  ADD CONSTRAINT "medical_alerts_archived_by_set" CHECK (("archived_at" IS NULL) = ("archived_by_id" IS NULL));

-- Records are hidden, never deleted.
CREATE FUNCTION "refuse_delete"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Rows in % cannot be deleted. Hide them (archived_at) instead.', TG_TABLE_NAME
    USING ERRCODE = 'restrict_violation';
END;
$$;

CREATE TRIGGER "patients_no_delete" BEFORE DELETE ON "patients"
  FOR EACH ROW EXECUTE FUNCTION "refuse_delete"();
CREATE TRIGGER "medical_alerts_no_delete" BEFORE DELETE ON "medical_alerts"
  FOR EACH ROW EXECUTE FUNCTION "refuse_delete"();

-- The audit log can only be added to: no changes, no deletes, no emptying.
CREATE FUNCTION "refuse_change"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Rows in % can only be added, never changed or deleted.', TG_TABLE_NAME
    USING ERRCODE = 'restrict_violation';
END;
$$;

CREATE TRIGGER "audit_log_append_only" BEFORE UPDATE OR DELETE ON "audit_log"
  FOR EACH ROW EXECUTE FUNCTION "refuse_change"();
CREATE TRIGGER "audit_log_no_truncate" BEFORE TRUNCATE ON "audit_log"
  FOR EACH STATEMENT EXECUTE FUNCTION "refuse_change"();
