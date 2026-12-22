-- Incentive breakdown: store multiple incentive line items (description + amount).
-- Additive only. `amount` stays the total (sum of items).
ALTER TABLE "technician_incentives" ADD COLUMN "items" JSONB;
