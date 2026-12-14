-- Billing module: quotations & invoices. Additive only. No existing data touched.

-- CreateEnum
CREATE TYPE "BillingDocType" AS ENUM ('QUOTATION', 'GST_INVOICE', 'NON_GST_INVOICE');

-- CreateEnum
CREATE TYPE "BillingStatus" AS ENUM ('DRAFT', 'ISSUED', 'CANCELLED');

-- CreateTable
CREATE TABLE "billing_documents" (
    "id" TEXT NOT NULL,
    "docType" "BillingDocType" NOT NULL,
    "docNumber" TEXT NOT NULL,
    "docDate" TIMESTAMP(3) NOT NULL,
    "status" "BillingStatus" NOT NULL DEFAULT 'DRAFT',
    "customerName" TEXT NOT NULL,
    "customerCompany" TEXT,
    "customerPhone" TEXT,
    "customerEmail" TEXT,
    "billingAddress" TEXT,
    "customerState" TEXT,
    "customerStateCode" TEXT,
    "customerGstin" TEXT,
    "placeOfSupply" TEXT,
    "isInterState" BOOLEAN NOT NULL DEFAULT false,
    "companyName" TEXT,
    "companyAddress" TEXT,
    "companyPhone" TEXT,
    "companyEmail" TEXT,
    "companyGstin" TEXT,
    "companyState" TEXT,
    "companyStateCode" TEXT,
    "bankDetails" TEXT,
    "itemModel" TEXT,
    "itemSerial" TEXT,
    "itemProductType" TEXT,
    "subTotal" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "cgstTotal" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "sgstTotal" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "igstTotal" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "taxTotal" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "roundOff" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "grandTotal" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "amountInWords" TEXT,
    "balanceReceived" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "balanceDue" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "terms" TEXT,
    "authorisedSignatory" TEXT,
    "notes" TEXT,
    "createdBy" TEXT,
    "updatedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "billing_documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "billing_document_items" (
    "id" TEXT NOT NULL,
    "documentId" TEXT NOT NULL,
    "serial" INTEGER NOT NULL,
    "particulars" TEXT NOT NULL,
    "hsnCode" TEXT,
    "quantity" DOUBLE PRECISION NOT NULL DEFAULT 1,
    "unit" TEXT,
    "unitPrice" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "gstRate" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "lineAmount" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "lineCgst" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "lineSgst" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "lineIgst" DOUBLE PRECISION NOT NULL DEFAULT 0,

    CONSTRAINT "billing_document_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "document_sequences" (
    "id" TEXT NOT NULL,
    "docType" "BillingDocType" NOT NULL,
    "financialYear" TEXT NOT NULL,
    "prefix" TEXT NOT NULL,
    "lastNumber" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "document_sequences_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "billing_documents_docNumber_key" ON "billing_documents"("docNumber");
CREATE INDEX "billing_documents_docType_docDate_idx" ON "billing_documents"("docType", "docDate");
CREATE INDEX "billing_documents_customerName_idx" ON "billing_documents"("customerName");
CREATE INDEX "billing_document_items_documentId_idx" ON "billing_document_items"("documentId");
CREATE UNIQUE INDEX "document_sequences_docType_financialYear_key" ON "document_sequences"("docType", "financialYear");

-- AddForeignKey
ALTER TABLE "billing_document_items" ADD CONSTRAINT "billing_document_items_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "billing_documents"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AlterTable: system_settings — billing settings
ALTER TABLE "system_settings"
  ADD COLUMN "companyGstin" TEXT,
  ADD COLUMN "companyState" TEXT,
  ADD COLUMN "companyStateCode" TEXT,
  ADD COLUMN "bankName" TEXT,
  ADD COLUMN "bankAccountNo" TEXT,
  ADD COLUMN "bankIfsc" TEXT,
  ADD COLUMN "bankBranch" TEXT,
  ADD COLUMN "defaultGstRate" DOUBLE PRECISION NOT NULL DEFAULT 18,
  ADD COLUMN "defaultQuotationTerms" TEXT,
  ADD COLUMN "defaultInvoiceTerms" TEXT,
  ADD COLUMN "quotationPrefix" TEXT NOT NULL DEFAULT 'QUO',
  ADD COLUMN "invoicePrefix" TEXT NOT NULL DEFAULT 'INV',
  ADD COLUMN "nonGstPrefix" TEXT NOT NULL DEFAULT 'BOS';
