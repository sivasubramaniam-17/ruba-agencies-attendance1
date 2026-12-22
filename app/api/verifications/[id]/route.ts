import { type NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/authz";

export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { ok } = await requireRole();
    if (!ok) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { id } = await params;
    const b = await request.json();
    if (!b?.customerName?.trim()) {
      return NextResponse.json({ error: "Customer name is required" }, { status: 400 });
    }

    const entry = await prisma.serviceVerification.update({
      where: { id },
      data: {
        date: b.date ? new Date(`${b.date}T00:00:00.000Z`) : undefined,
        customerName: b.customerName.trim(),
        area: b.area || null,
        phoneNumber: b.phoneNumber || null,
        brand: b.brand || null,
        jobType: b.jobType || null,
        accessories: b.accessories || null,
        payment: b.payment || null,
        inOut: b.inOut || null,
        technicianId: b.technicianId || null,
        ccoId: b.ccoId || null,
        remark: b.remark || null,
      },
    });
    return NextResponse.json({ entry });
  } catch (error) {
    console.error("Error updating verification:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { ok } = await requireRole();
    if (!ok) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { id } = await params;
    await prisma.serviceVerification.delete({ where: { id } });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Error deleting verification:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
