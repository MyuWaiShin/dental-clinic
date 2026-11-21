-- CreateEnum
CREATE TYPE "PaymentMethod" AS ENUM ('CASH', 'KBZPAY', 'WAVEPAY', 'AYAPAY', 'CBPAY', 'CARD', 'BANK_TRANSFER', 'OTHER');

-- CreateEnum
CREATE TYPE "PaymentKind" AS ENUM ('PAYMENT', 'REVERSAL');

-- CreateTable
CREATE TABLE "payments" (
    "id" UUID NOT NULL,
    "receipt_number" SERIAL NOT NULL,
    "invoice_id" UUID NOT NULL,
    "patient_id" UUID NOT NULL,
    "kind" "PaymentKind" NOT NULL,
    "method" "PaymentMethod" NOT NULL,
    "amount" INTEGER NOT NULL,
    "reverses_id" UUID,
    "reason" TEXT,
    "note" TEXT,
    "received_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by_id" TEXT NOT NULL,
    "created_by_name" TEXT NOT NULL,

    CONSTRAINT "payments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "payments_receipt_number_key" ON "payments"("receipt_number");

-- CreateIndex
CREATE UNIQUE INDEX "payments_reverses_id_key" ON "payments"("reverses_id");

-- CreateIndex
CREATE INDEX "payments_invoice_id_idx" ON "payments"("invoice_id");

-- CreateIndex
CREATE INDEX "payments_patient_id_idx" ON "payments"("patient_id");

-- CreateIndex
CREATE INDEX "payments_received_at_idx" ON "payments"("received_at");

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_invoice_id_fkey" FOREIGN KEY ("invoice_id") REFERENCES "invoices"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "patients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_reverses_id_fkey" FOREIGN KEY ("reverses_id") REFERENCES "payments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ---- Rules the database enforces itself (written by hand) ----

-- A payment is money in (amount > 0); a reversal cancels one payment
-- (amount < 0) and always says why.
ALTER TABLE "payments"
  ADD CONSTRAINT "payments_kind_amount" CHECK (
    ("kind" = 'PAYMENT' AND "amount" > 0 AND "reverses_id" IS NULL AND "reason" IS NULL) OR
    ("kind" = 'REVERSAL' AND "amount" < 0 AND "reverses_id" IS NOT NULL AND length(btrim(coalesce("reason", ''))) > 0)
  ),
  ADD CONSTRAINT "payments_amount_size" CHECK (abs("amount") <= 1000000000),
  ADD CONSTRAINT "payments_reason_length" CHECK ("reason" IS NULL OR length("reason") <= 300),
  ADD CONSTRAINT "payments_note_length" CHECK ("note" IS NULL OR length("note") <= 200),
  ADD CONSTRAINT "payments_created_by_name" CHECK (length(btrim("created_by_name")) > 0);

-- Before a payment row is saved: it belongs to the invoice's patient, and a
-- reversal cancels exactly one real payment on the same invoice (same
-- amount, the other way, same method).
CREATE FUNCTION "payment_insert_check"() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  inv_patient uuid;
  orig record;
BEGIN
  SELECT "patient_id" INTO inv_patient FROM "invoices" WHERE "id" = NEW."invoice_id";
  IF inv_patient IS DISTINCT FROM NEW."patient_id" THEN
    RAISE EXCEPTION 'Payment patient does not match the invoice' USING ERRCODE = 'check_violation';
  END IF;
  IF NEW."kind" = 'REVERSAL' THEN
    SELECT * INTO orig FROM "payments" WHERE "id" = NEW."reverses_id";
    IF NOT FOUND OR orig."kind" <> 'PAYMENT' OR orig."invoice_id" <> NEW."invoice_id"
       OR NEW."amount" <> -orig."amount" OR NEW."method" <> orig."method" THEN
      RAISE EXCEPTION 'A reversal must exactly cancel one payment on the same invoice' USING ERRCODE = 'check_violation';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER "payments_insert_check" BEFORE INSERT ON "payments"
  FOR EACH ROW EXECUTE FUNCTION "payment_insert_check"();

-- PAYMENTS ARE NEVER CHANGED OR DELETED: mistakes are fixed with a reversal.
CREATE FUNCTION "refuse_update"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Rows in % cannot be changed. Add a reversal instead.', TG_TABLE_NAME
    USING ERRCODE = 'restrict_violation';
END;
$$;
CREATE TRIGGER "payments_no_update" BEFORE UPDATE ON "payments"
  FOR EACH ROW EXECUTE FUNCTION "refuse_update"();
CREATE TRIGGER "payments_no_delete" BEFORE DELETE ON "payments"
  FOR EACH ROW EXECUTE FUNCTION "refuse_delete"();

-- NEVER PAID MORE THAN THE TOTAL: at the end of every transaction that adds
-- a payment or changes an invoice, what's paid on the invoice (payments
-- minus reversals) is between 0 and its total. This also stops an invoice
-- being edited down below what's already been paid.
CREATE FUNCTION "invoice_paid_check"() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  inv uuid;
  inv_total integer;
  paid bigint;
BEGIN
  IF TG_TABLE_NAME = 'invoices' THEN
    inv := NEW."id";
  ELSE
    inv := NEW."invoice_id";
  END IF;
  SELECT "total" INTO inv_total FROM "invoices" WHERE "id" = inv;
  SELECT coalesce(sum("amount"), 0) INTO paid FROM "payments" WHERE "invoice_id" = inv;
  IF paid < 0 OR paid > inv_total THEN
    RAISE EXCEPTION 'Invoice % would be paid % of its total %', inv, paid, inv_total
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NULL;
END;
$$;
CREATE CONSTRAINT TRIGGER "payments_within_total" AFTER INSERT ON "payments"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION "invoice_paid_check"();
CREATE CONSTRAINT TRIGGER "invoices_total_covers_paid" AFTER UPDATE ON "invoices"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION "invoice_paid_check"();
