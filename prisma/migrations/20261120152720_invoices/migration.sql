-- CreateTable
CREATE TABLE "invoices" (
    "id" UUID NOT NULL,
    "invoice_number" SERIAL NOT NULL,
    "patient_id" UUID NOT NULL,
    "appointment_id" UUID,
    "subtotal" INTEGER NOT NULL DEFAULT 0,
    "discount_percent" INTEGER,
    "discount_amount" INTEGER NOT NULL DEFAULT 0,
    "discount_reason" TEXT,
    "total" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by_id" TEXT NOT NULL,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "updated_by_id" TEXT NOT NULL,

    CONSTRAINT "invoices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "invoice_items" (
    "id" UUID NOT NULL,
    "invoice_id" UUID NOT NULL,
    "booking_type_id" UUID,
    "description" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "unit_price" INTEGER NOT NULL,
    "amount" INTEGER NOT NULL,
    "position" INTEGER NOT NULL,
    "archived_at" TIMESTAMPTZ(3),
    "archived_by_id" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by_id" TEXT NOT NULL,

    CONSTRAINT "invoice_items_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "invoices_invoice_number_key" ON "invoices"("invoice_number");

-- CreateIndex
CREATE UNIQUE INDEX "invoices_appointment_id_key" ON "invoices"("appointment_id");

-- CreateIndex
CREATE INDEX "invoices_patient_id_idx" ON "invoices"("patient_id");

-- CreateIndex
CREATE INDEX "invoice_items_invoice_id_idx" ON "invoice_items"("invoice_id");

-- AddForeignKey
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "patients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_appointment_id_fkey" FOREIGN KEY ("appointment_id") REFERENCES "appointments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoice_items" ADD CONSTRAINT "invoice_items_invoice_id_fkey" FOREIGN KEY ("invoice_id") REFERENCES "invoices"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoice_items" ADD CONSTRAINT "invoice_items_booking_type_id_fkey" FOREIGN KEY ("booking_type_id") REFERENCES "booking_types"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ---- Rules the database enforces itself (written by hand) ----

-- Invoices: amounts in whole Kyat; the discount is between 0 and the subtotal
-- (and has a reason); total = subtotal - discount.
ALTER TABLE "invoices"
  ADD CONSTRAINT "invoices_amounts" CHECK ("subtotal" BETWEEN 0 AND 1000000000 AND "discount_amount" >= 0 AND "discount_amount" <= "subtotal"),
  ADD CONSTRAINT "invoices_total" CHECK ("total" = "subtotal" - "discount_amount"),
  ADD CONSTRAINT "invoices_discount_percent" CHECK ("discount_percent" IS NULL OR "discount_percent" BETWEEN 1 AND 100),
  ADD CONSTRAINT "invoices_discount_reason" CHECK ("discount_amount" = 0 OR length(btrim(coalesce("discount_reason", ''))) > 0),
  ADD CONSTRAINT "invoices_discount_reason_length" CHECK ("discount_reason" IS NULL OR length("discount_reason") <= 200);

-- Items: a description, 1 to 99 of them, a price in whole Kyat, amount = quantity × price.
ALTER TABLE "invoice_items"
  ADD CONSTRAINT "invoice_items_description" CHECK (length(btrim("description")) BETWEEN 1 AND 200),
  ADD CONSTRAINT "invoice_items_quantity" CHECK ("quantity" BETWEEN 1 AND 99),
  ADD CONSTRAINT "invoice_items_unit_price" CHECK ("unit_price" BETWEEN 0 AND 100000000),
  ADD CONSTRAINT "invoice_items_amount" CHECK ("amount" = "quantity" * "unit_price"),
  ADD CONSTRAINT "invoice_items_archived_by_set" CHECK (("archived_at" IS NULL) = ("archived_by_id" IS NULL));

-- THE TOTALS ALWAYS ADD UP: at the end of every transaction that touches an
-- invoice or its items, the invoice's subtotal must equal the sum of its
-- items (not counting removed ones). Checked at the end ("deferred"), so the
-- items and the totals can be changed together in one transaction.
CREATE FUNCTION "invoice_subtotal_check"() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  inv uuid;
  stored integer;
  actual integer;
BEGIN
  -- Which invoice: the row itself, or the item's invoice. (Two separate
  -- statements: an invoices row has no "invoice_id" to read.)
  IF TG_TABLE_NAME = 'invoices' THEN
    inv := NEW."id";
  ELSE
    inv := NEW."invoice_id";
  END IF;
  SELECT "subtotal" INTO stored FROM "invoices" WHERE "id" = inv;
  SELECT coalesce(sum("amount"), 0) INTO actual FROM "invoice_items" WHERE "invoice_id" = inv AND "archived_at" IS NULL;
  IF stored IS DISTINCT FROM actual THEN
    RAISE EXCEPTION 'Invoice % subtotal % does not match its items (%)', inv, stored, actual
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NULL;
END;
$$;
CREATE CONSTRAINT TRIGGER "invoices_subtotal_matches" AFTER INSERT OR UPDATE ON "invoices"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION "invoice_subtotal_check"();
CREATE CONSTRAINT TRIGGER "invoice_items_subtotal_matches" AFTER INSERT OR UPDATE ON "invoice_items"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION "invoice_subtotal_check"();

-- Invoices and their items are never deleted (refuse_delete is from the patients migration).
CREATE TRIGGER "invoices_no_delete" BEFORE DELETE ON "invoices"
  FOR EACH ROW EXECUTE FUNCTION "refuse_delete"();
CREATE TRIGGER "invoice_items_no_delete" BEFORE DELETE ON "invoice_items"
  FOR EACH ROW EXECUTE FUNCTION "refuse_delete"();
