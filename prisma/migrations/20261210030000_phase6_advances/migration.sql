-- Phase 6: technician advance register + adjustments.
-- Additive only. No existing data is dropped or modified.

-- CreateTable
CREATE TABLE "technician_advances" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "issueDate" TIMESTAMP(3) NOT NULL,
    "amount" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "remarks" TEXT,
    "status" TEXT NOT NULL DEFAULT 'OUTSTANDING',
    "createdBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "technician_advances_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "advance_adjustments" (
    "id" TEXT NOT NULL,
    "advanceId" TEXT NOT NULL,
    "amount" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "adjustedOn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "month" INTEGER NOT NULL,
    "year" INTEGER NOT NULL,
    "source" TEXT NOT NULL DEFAULT 'MANUAL',
    "remarks" TEXT,
    "createdBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "advance_adjustments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "technician_advances_userId_idx" ON "technician_advances"("userId");

-- CreateIndex
CREATE INDEX "technician_advances_issueDate_idx" ON "technician_advances"("issueDate");

-- CreateIndex
CREATE INDEX "advance_adjustments_advanceId_idx" ON "advance_adjustments"("advanceId");

-- CreateIndex
CREATE INDEX "advance_adjustments_month_year_idx" ON "advance_adjustments"("month", "year");

-- AddForeignKey
ALTER TABLE "technician_advances" ADD CONSTRAINT "technician_advances_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "advance_adjustments" ADD CONSTRAINT "advance_adjustments_advanceId_fkey" FOREIGN KEY ("advanceId") REFERENCES "technician_advances"("id") ON DELETE CASCADE ON UPDATE CASCADE;
