-- Manual weekly brand-wise install/repair tally. Additive only.

-- CreateTable
CREATE TABLE "weekly_brand_tally" (
    "id" TEXT NOT NULL,
    "month" INTEGER NOT NULL,
    "year" INTEGER NOT NULL,
    "brand" TEXT NOT NULL,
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

    CONSTRAINT "weekly_brand_tally_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "weekly_brand_tally_month_year_idx" ON "weekly_brand_tally"("month", "year");
CREATE UNIQUE INDEX "weekly_brand_tally_month_year_brand_key" ON "weekly_brand_tally"("month", "year", "brand");
