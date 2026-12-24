import { type NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/authz";

const toDate = (s?: string) => (s ? new Date(`${s.slice(0, 10)}T00:00:00.000Z`) : null);

export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { ok } = await requireRole();
    if (!ok) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { id } = await params;
    const b = await request.json();
    const entry = await prisma.productRegister.update({
      where: { id },
      data: {
        date: b.date ? toDate(b.date)! : undefined,
        customerDetails: b.customerDetails || null,
        product: b.product || null,
        modelNum: b.modelNum || null,
        condition: b.condition || null,
        accessories: b.accessories || null,
        technicianId: b.technicianId || null,
        returnDate: toDate(b.returnDate),
        returnStatus: b.returnStatus || null,
        signature: b.signature || null,
        remark: b.remark || null,
      },
    });
    return NextResponse.json({ entry });
  } catch (error) {
    console.error("Error updating product register entry:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { ok } = await requireRole();
    if (!ok) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { id } = await params;
    await prisma.productRegister.delete({ where: { id } });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Error deleting product register entry:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
