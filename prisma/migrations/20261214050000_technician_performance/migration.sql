-- Manual technician performance tally. Additive only.

-- CreateTable
CREATE TABLE "technician_performance" (
    "id" TEXT NOT NULL,
    "month" INTEGER NOT NULL,
    "year" INTEGER NOT NULL,
    "technicianId" TEXT,
    "adjustableClamp" INTEGER NOT NULL DEFAULT 0,
    "stabilizer" INTEGER NOT NULL DEFAULT 0,
    "hdmiCable" INTEGER NOT NULL DEFAULT 0,
    "w1Ins" INTEGER NOT NULL DEFAULT 0,
    "w1Rep" INTEGER NOT NULL DEFAULT 0,
    "w2Ins" INTEGER NOT NULL DEFAULT 0,
    "w2Rep" INTEGER NOT NULL DEFAULT 0,
    "w3Ins" INTEGER NOT NULL DEFAULT 0,
    "w3Rep" INTEGER NOT NULL DEFAULT 0,
    "w4Ins" INTEGER NOT NULL DEFAULT 0,
    "w4Rep" INTEGER NOT NULL DEFAULT 0,
    "createdBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "technician_performance_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "technician_performance_month_year_idx" ON "technician_performance"("month", "year");
CREATE INDEX "technician_performance_technicianId_idx" ON "technician_performance"("technicianId");

-- AddForeignKey
ALTER TABLE "technician_performance" ADD CONSTRAINT "technician_performance_technicianId_fkey" FOREIGN KEY ("technicianId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
