import { type NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/authz";

// Finalise a draft -> ISSUED (locks the document number).
export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { ok } = await requireRole();
    if (!ok) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { id } = await params;
    const existing = await prisma.billingDocument.findUnique({ where: { id } });
    if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 });
    if (existing.status !== "DRAFT") {
      return NextResponse.json({ error: "Only drafts can be issued" }, { status: 409 });
    }

    const document = await prisma.billingDocument.update({
      where: { id },
      data: { status: "ISSUED" },
    });
    return NextResponse.json({ document });
  } catch (error) {
    console.error("Error issuing document:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
