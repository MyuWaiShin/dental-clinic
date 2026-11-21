-- A discount no longer needs a reason (the user's choice). The reason, when
-- given, is still at most 200 characters (invoices_discount_reason_length).
ALTER TABLE "invoices" DROP CONSTRAINT "invoices_discount_reason";
