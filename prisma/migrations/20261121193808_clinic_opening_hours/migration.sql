-- AlterTable
ALTER TABLE "clinic_settings" ADD COLUMN     "opening_hours" TEXT;

-- Opening times are optional, up to 200 characters (written by hand).
ALTER TABLE "clinic_settings"
  ADD CONSTRAINT "clinic_settings_opening_hours" CHECK ("opening_hours" IS NULL OR length("opening_hours") <= 200);
