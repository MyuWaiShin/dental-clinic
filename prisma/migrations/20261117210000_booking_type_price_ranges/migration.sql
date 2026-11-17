-- Booking types can have a fixed price or a price range ("from X to Y", or
-- just "from X"). Written by hand so existing prices are kept: the old
-- "price" column is renamed, not dropped.

CREATE TYPE "PriceKind" AS ENUM ('FIXED', 'RANGE');

-- Existing prices become fixed prices.
ALTER TABLE "booking_types" RENAME COLUMN "price" TO "price_min";
ALTER TABLE "booking_types"
  ADD COLUMN "price_kind" "PriceKind" NOT NULL DEFAULT 'FIXED',
  ADD COLUMN "price_max" INTEGER;

-- Rules: amounts in whole Kyat from 0 to 100,000,000; the highest price must
-- be above the lowest; a fixed price has no highest price.
ALTER TABLE "booking_types" DROP CONSTRAINT "booking_types_price";
ALTER TABLE "booking_types"
  ADD CONSTRAINT "booking_types_price_min" CHECK ("price_min" BETWEEN 0 AND 100000000),
  ADD CONSTRAINT "booking_types_price_max" CHECK ("price_max" IS NULL OR ("price_max" > "price_min" AND "price_max" <= 100000000)),
  ADD CONSTRAINT "booking_types_fixed_has_no_max" CHECK ("price_kind" <> 'FIXED' OR "price_max" IS NULL);
