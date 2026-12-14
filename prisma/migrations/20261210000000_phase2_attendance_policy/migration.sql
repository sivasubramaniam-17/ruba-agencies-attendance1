-- Phase 2: attendance policy settings + reconciling salary breakdown.
-- Additive only (new columns with safe defaults). No data is dropped or modified.

-- AlterTable: system_settings — admin-configurable attendance policy
ALTER TABLE "system_settings"
  ADD COLUMN "reportingTime" TEXT NOT NULL DEFAULT '10:00',
  ADD COLUMN "graceMinutes" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "lateDeductionType" TEXT NOT NULL DEFAULT 'PROPORTIONAL',
  ADD COLUMN "lateFixedAmount" DOUBLE PRECISION NOT NULL DEFAULT 0,
  ADD COLUMN "halfDayThresholdMinutes" INTEGER NOT NULL DEFAULT 240,
  ADD COLUMN "halfDayDeductionFraction" DOUBLE PRECISION NOT NULL DEFAULT 0.5,
  ADD COLUMN "unpaidLeaveDeductsFullDay" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "approvedLateWaivesDeduction" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable: salary_records — explicit deduction breakdown so parts reconcile to totalSalary
ALTER TABLE "salary_records"
  ADD COLUMN "absentDeductions" DOUBLE PRECISION NOT NULL DEFAULT 0,
  ADD COLUMN "sandwichDeductions" DOUBLE PRECISION NOT NULL DEFAULT 0,
  ADD COLUMN "halfDayDeductions" DOUBLE PRECISION NOT NULL DEFAULT 0,
  ADD COLUMN "halfDays" INTEGER NOT NULL DEFAULT 0;
