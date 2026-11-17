-- CreateTable
CREATE TABLE "booking_types" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "duration_minutes" INTEGER NOT NULL,
    "price" INTEGER NOT NULL,
    "color" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "restricted" BOOLEAN NOT NULL DEFAULT false,
    "archived_at" TIMESTAMPTZ(3),
    "archived_by_id" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by_id" TEXT NOT NULL,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "updated_by_id" TEXT NOT NULL,

    CONSTRAINT "booking_types_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "booking_type_dentists" (
    "id" UUID NOT NULL,
    "booking_type_id" UUID NOT NULL,
    "dentist_id" UUID NOT NULL,
    "archived_at" TIMESTAMPTZ(3),
    "archived_by_id" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by_id" TEXT NOT NULL,

    CONSTRAINT "booking_type_dentists_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "booking_types_archived_at_name_idx" ON "booking_types"("archived_at", "name");

-- CreateIndex
CREATE INDEX "booking_type_dentists_booking_type_id_idx" ON "booking_type_dentists"("booking_type_id");

-- CreateIndex
CREATE INDEX "booking_type_dentists_dentist_id_idx" ON "booking_type_dentists"("dentist_id");

-- AddForeignKey
ALTER TABLE "booking_type_dentists" ADD CONSTRAINT "booking_type_dentists_booking_type_id_fkey" FOREIGN KEY ("booking_type_id") REFERENCES "booking_types"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "booking_type_dentists" ADD CONSTRAINT "booking_type_dentists_dentist_id_fkey" FOREIGN KEY ("dentist_id") REFERENCES "dentists"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ---- Rules the database enforces itself (written by hand) ----

-- Booking types: a real name, a sensible length (5 min to 8 h, in steps of
-- 5 min), a price in whole Kyat from 0 to 100,000,000, a colour like #2563eb.
ALTER TABLE "booking_types"
  ADD CONSTRAINT "booking_types_name_not_blank" CHECK (length(btrim("name")) BETWEEN 1 AND 100),
  ADD CONSTRAINT "booking_types_duration" CHECK ("duration_minutes" BETWEEN 5 AND 480 AND "duration_minutes" % 5 = 0),
  ADD CONSTRAINT "booking_types_price" CHECK ("price" BETWEEN 0 AND 100000000),
  ADD CONSTRAINT "booking_types_color_format" CHECK ("color" ~ '^#[0-9a-f]{6}$'),
  ADD CONSTRAINT "booking_types_archived_by_set" CHECK (("archived_at" IS NULL) = ("archived_by_id" IS NULL));

-- Two booking types (not deleted) can't have the same name, ignoring case and spaces.
CREATE UNIQUE INDEX "booking_types_name_unique" ON "booking_types" (lower(btrim("name"))) WHERE "archived_at" IS NULL;

-- The same dentist is listed at most once per booking type (not counting removed rows).
ALTER TABLE "booking_type_dentists"
  ADD CONSTRAINT "booking_type_dentists_archived_by_set" CHECK (("archived_at" IS NULL) = ("archived_by_id" IS NULL));
CREATE UNIQUE INDEX "booking_type_dentists_unique" ON "booking_type_dentists" ("booking_type_id", "dentist_id") WHERE "archived_at" IS NULL;

-- Records are hidden, never deleted (refuse_delete was created in the patients migration).
CREATE TRIGGER "booking_types_no_delete" BEFORE DELETE ON "booking_types"
  FOR EACH ROW EXECUTE FUNCTION "refuse_delete"();
CREATE TRIGGER "booking_type_dentists_no_delete" BEFORE DELETE ON "booking_type_dentists"
  FOR EACH ROW EXECUTE FUNCTION "refuse_delete"();
