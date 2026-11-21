-- CreateTable
CREATE TABLE "clinic_settings" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "name" TEXT NOT NULL,
    "address" TEXT,
    "phone" TEXT,
    "receipt_footer" TEXT,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "updated_by_id" TEXT NOT NULL,

    CONSTRAINT "clinic_settings_pkey" PRIMARY KEY ("id")
);

-- ---- Rules the database enforces itself (written by hand) ----

-- Exactly one row: the clinic. It starts with the name "Dental Clinic".
ALTER TABLE "clinic_settings"
  ADD CONSTRAINT "clinic_settings_one_row" CHECK ("id" = 1),
  ADD CONSTRAINT "clinic_settings_name" CHECK (length(btrim("name")) BETWEEN 1 AND 100),
  ADD CONSTRAINT "clinic_settings_address" CHECK ("address" IS NULL OR length("address") <= 300),
  ADD CONSTRAINT "clinic_settings_phone" CHECK ("phone" IS NULL OR length("phone") <= 60),
  ADD CONSTRAINT "clinic_settings_footer" CHECK ("receipt_footer" IS NULL OR length("receipt_footer") <= 200);

INSERT INTO "clinic_settings" ("id", "name", "receipt_footer", "updated_at", "updated_by_id")
VALUES (1, 'Dental Clinic', 'Thank you.', CURRENT_TIMESTAMP, 'setup');

-- The row can be changed (by the admin) but never deleted.
CREATE TRIGGER "clinic_settings_no_delete" BEFORE DELETE ON "clinic_settings"
  FOR EACH ROW EXECUTE FUNCTION "refuse_delete"();
