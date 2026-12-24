-- Add technician to the weekly tally; allow multiple brand rows per technician
-- (the app replaces the whole month on save, so the brand uniqueness is dropped).

ALTER TABLE "weekly_brand_tally" ADD COLUMN "technicianId" TEXT;

CREATE INDEX "weekly_brand_tally_technicianId_idx" ON "weekly_brand_tally"("technicianId");

ALTER TABLE "weekly_brand_tally"
  ADD CONSTRAINT "weekly_brand_tally_technicianId_fkey"
  FOREIGN KEY ("technicianId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

DROP INDEX IF EXISTS "weekly_brand_tally_month_year_brand_key";
