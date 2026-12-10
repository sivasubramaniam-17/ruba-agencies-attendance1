-- Phase 3: manual monthly technician incentives + incentive snapshot on salary records.
-- Additive only (new table + new column with default). No data is dropped or modified.

-- CreateTable
CREATE TABLE "technician_incentives" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "month" INTEGER NOT NULL,
    "year" INTEGER NOT NULL,
    "amount" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "remarks" TEXT,
    "createdBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "technician_incentives_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "technician_incentives_month_year_idx" ON "technician_incentives"("month", "year");

-- CreateIndex
CREATE UNIQUE INDEX "technician_incentives_userId_month_year_key" ON "technician_incentives"("userId", "month", "year");

-- AddForeignKey
ALTER TABLE "technician_incentives" ADD CONSTRAINT "technician_incentives_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AlterTable: salary_records — snapshot of the incentive applied to the final payable
ALTER TABLE "salary_records" ADD COLUMN "incentiveAmount" DOUBLE PRECISION NOT NULL DEFAULT 0;
