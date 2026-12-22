-- Service verification register. Additive only. No existing data touched.

-- CreateTable
CREATE TABLE "service_verifications" (
    "id" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "customerName" TEXT NOT NULL,
    "area" TEXT,
    "phoneNumber" TEXT,
    "brand" TEXT,
    "jobType" TEXT,
    "accessories" TEXT,
    "payment" TEXT,
    "inOut" TEXT,
    "technicianId" TEXT,
    "ccoId" TEXT,
    "remark" TEXT,
    "createdBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "service_verifications_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "service_verifications_date_idx" ON "service_verifications"("date");
CREATE INDEX "service_verifications_technicianId_idx" ON "service_verifications"("technicianId");
CREATE INDEX "service_verifications_ccoId_idx" ON "service_verifications"("ccoId");

-- AddForeignKey
ALTER TABLE "service_verifications" ADD CONSTRAINT "service_verifications_technicianId_fkey" FOREIGN KEY ("technicianId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "service_verifications" ADD CONSTRAINT "service_verifications_ccoId_fkey" FOREIGN KEY ("ccoId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
