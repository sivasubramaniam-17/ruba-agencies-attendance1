import { type NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/authz";
import { buildDocumentData } from "@/lib/billing/build";
import { nextDocNumber } from "@/lib/billing/numbering";
import type { Prisma, BillingDocType } from "@prisma/client";

const DOC_TYPES = ["QUOTATION", "GST_INVOICE", "NON_GST_INVOICE"];

// List documents with filters + server-side pagination.
export async function GET(request: NextRequest) {
  try {
    const { ok } = await requireRole();
    if (!ok) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { searchParams } = new URL(request.url);
    const docType = searchParams.get("docType");
    const search = searchParams.get("search");
    const docNumber = searchParams.get("docNumber");
    const startDate = searchParams.get("startDate");
    const endDate = searchParams.get("endDate");
    const page = Math.max(1, Number(searchParams.get("page")) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(searchParams.get("pageSize")) || 20));

    const where: Prisma.BillingDocumentWhereInput = {};
    if (docType && DOC_TYPES.includes(docType)) where.docType = docType as BillingDocType;
    if (docNumber) where.docNumber = { contains: docNumber, mode: "insensitive" };
    if (search) where.customerName = { contains: search, mode: "insensitive" };
    if (startDate && endDate) {
      where.docDate = {
        gte: new Date(`${startDate}T00:00:00.000Z`),
        lt: new Date(new Date(`${endDate}T00:00:00.000Z`).getTime() + 86400000),
      };
    }

    const [documents, total] = await Promise.all([
      prisma.billingDocument.findMany({
        where,
        orderBy: [{ docDate: "desc" }, { createdAt: "desc" }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: {
          id: true, docType: true, docNumber: true, docDate: true, status: true,
          customerName: true, customerPhone: true, subTotal: true, taxTotal: true, grandTotal: true,
        },
      }),
      prisma.billingDocument.count({ where }),
    ]);

    return NextResponse.json({ documents, total, page, pageSize });
  } catch (error) {
    console.error("Error listing documents:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

// Create a document (DRAFT). Number assigned atomically.
export async function POST(request: NextRequest) {
  try {
    const { ok, session } = await requireRole();
    if (!ok) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const payload = await request.json();
    if (!payload?.docType || !DOC_TYPES.includes(payload.docType)) {
      return NextResponse.json({ error: "Valid docType is required" }, { status: 400 });
    }
    if (!payload.customerName?.trim()) {
      return NextResponse.json({ error: "Customer name is required" }, { status: 400 });
    }
    if (!Array.isArray(payload.items) || payload.items.length === 0) {
      return NextResponse.json({ error: "At least one product line is required" }, { status: 400 });
    }

    const settings = await prisma.systemSettings.findFirst();
    const built = buildDocumentData(payload, settings ?? {});

    const created = await prisma.$transaction(async (tx) => {
      const docNumber = await nextDocNumber(tx, payload.docType, settings ?? {}, built.scalars.docDate);
      return tx.billingDocument.create({
        data: {
          docType: payload.docType,
          docNumber,
          status: "DRAFT",
          ...built.scalars,
          createdBy: session.user.id,
          items: { create: built.items },
        },
        include: { items: true },
      });
    });

    return NextResponse.json({ document: created });
  } catch (error) {
    console.error("Error creating document:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
