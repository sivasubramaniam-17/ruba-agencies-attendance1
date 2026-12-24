-- Product inward / return register. Additive only. No existing data touched.

-- CreateTable
CREATE TABLE "product_register" (
    "id" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "customerDetails" TEXT,
    "product" TEXT,
    "modelNum" TEXT,
    "condition" TEXT,
    "accessories" TEXT,
    "technicianId" TEXT,
    "returnDate" TIMESTAMP(3),
    "returnStatus" TEXT,
    "signature" TEXT,
    "remark" TEXT,
    "createdBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "product_register_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "product_register_date_idx" ON "product_register"("date");
CREATE INDEX "product_register_technicianId_idx" ON "product_register"("technicianId");

-- AddForeignKey
ALTER TABLE "product_register" ADD CONSTRAINT "product_register_technicianId_fkey" FOREIGN KEY ("technicianId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
