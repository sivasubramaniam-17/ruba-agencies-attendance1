import { type NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/authz";
import { buildDocumentData } from "@/lib/billing/build";

// Full document for view / edit / print.
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { ok } = await requireRole();
    if (!ok) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { id } = await params;
    const document = await prisma.billingDocument.findUnique({
      where: { id },
      include: { items: { orderBy: { serial: "asc" } } },
    });
    if (!document) return NextResponse.json({ error: "Not found" }, { status: 404 });
    return NextResponse.json({ document });
  } catch (error) {
    console.error("Error fetching document:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

// Edit. Issued GST invoices are locked (must be cancelled, not silently edited).
export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { ok, session } = await requireRole();
    if (!ok) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { id } = await params;
    const existing = await prisma.billingDocument.findUnique({ where: { id } });
    if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 });

    if (existing.status === "ISSUED" && existing.docType === "GST_INVOICE") {
      return NextResponse.json(
        { error: "Issued GST invoices cannot be edited. Cancel and create a new one instead." },
        { status: 409 }
      );
    }
    if (existing.status === "CANCELLED") {
      return NextResponse.json({ error: "Cancelled documents cannot be edited." }, { status: 409 });
    }

    const payload = await request.json();
    payload.docType = existing.docType; // docType is immutable
    if (!payload.customerName?.trim()) {
      return NextResponse.json({ error: "Customer name is required" }, { status: 400 });
    }
    if (!Array.isArray(payload.items) || payload.items.length === 0) {
      return NextResponse.json({ error: "At least one product line is required" }, { status: 400 });
    }

    const settings = await prisma.systemSettings.findFirst();
    const built = buildDocumentData(payload, settings ?? {});

    const updated = await prisma.$transaction(async (tx) => {
      await tx.billingDocumentItem.deleteMany({ where: { documentId: id } });
      return tx.billingDocument.update({
        where: { id },
        data: {
          ...built.scalars,
          updatedBy: session.user.id,
          items: { create: built.items },
        },
        include: { items: true },
      });
    });

    return NextResponse.json({ document: updated });
  } catch (error) {
    console.error("Error updating document:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

// Delete a draft, or cancel an issued document (issued invoices are never hard-deleted).
export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { ok } = await requireRole();
    if (!ok) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { id } = await params;
    const existing = await prisma.billingDocument.findUnique({ where: { id } });
    if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 });

    if (existing.status === "ISSUED") {
      const cancelled = await prisma.billingDocument.update({
        where: { id },
        data: { status: "CANCELLED" },
      });
      return NextResponse.json({ document: cancelled, cancelled: true });
    }

    await prisma.billingDocument.delete({ where: { id } });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Error deleting document:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
