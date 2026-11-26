-- CreateTable
CREATE TABLE "clinic_logo" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "data" BYTEA,
    "content_type" TEXT,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "updated_by_id" TEXT NOT NULL,

    CONSTRAINT "clinic_logo_pkey" PRIMARY KEY ("id")
);

-- ---- Rules the database enforces itself (written by hand) ----

-- One row. A logo is a PNG, JPEG or WebP picture of at most 500 KB, and the
-- picture and its type are always set (or emptied) together.
ALTER TABLE "clinic_logo"
  ADD CONSTRAINT "clinic_logo_one_row" CHECK ("id" = 1),
  ADD CONSTRAINT "clinic_logo_type" CHECK ("content_type" IS NULL OR "content_type" IN ('image/png', 'image/jpeg', 'image/webp')),
  ADD CONSTRAINT "clinic_logo_size" CHECK ("data" IS NULL OR octet_length("data") BETWEEN 1 AND 512000),
  ADD CONSTRAINT "clinic_logo_both" CHECK (("data" IS NULL) = ("content_type" IS NULL));

INSERT INTO "clinic_logo" ("id", "updated_at", "updated_by_id") VALUES (1, CURRENT_TIMESTAMP, 'setup');

-- The row can be changed (by the admin) but never deleted.
CREATE TRIGGER "clinic_logo_no_delete" BEFORE DELETE ON "clinic_logo"
  FOR EACH ROW EXECUTE FUNCTION "refuse_delete"();
