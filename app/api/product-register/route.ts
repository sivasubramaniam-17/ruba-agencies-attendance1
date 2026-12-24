import { type NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/authz";
import type { Prisma } from "@prisma/client";

const empSelect = { select: { id: true, firstName: true, lastName: true, employeeId: true } };
const toDate = (s?: string) => (s ? new Date(`${s.slice(0, 10)}T00:00:00.000Z`) : null);

export async function GET(request: NextRequest) {
  try {
    const { ok } = await requireRole();
    if (!ok) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { searchParams } = new URL(request.url);
    const search = searchParams.get("search");
    const technicianId = searchParams.get("technicianId");
    const startDate = searchParams.get("startDate");
    const endDate = searchParams.get("endDate");
    const page = Math.max(1, Number(searchParams.get("page")) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(searchParams.get("pageSize")) || 25));

    const where: Prisma.ProductRegisterWhereInput = {};
    if (search)
      where.OR = [
        { customerDetails: { contains: search, mode: "insensitive" } },
        { product: { contains: search, mode: "insensitive" } },
        { modelNum: { contains: search, mode: "insensitive" } },
      ];
    if (technicianId) where.technicianId = technicianId;
    if (startDate && endDate) {
      where.date = {
        gte: new Date(`${startDate}T00:00:00.000Z`),
        lt: new Date(new Date(`${endDate}T00:00:00.000Z`).getTime() + 86400000),
      };
    }

    const [entries, total] = await Promise.all([
      prisma.productRegister.findMany({
        where,
        orderBy: [{ date: "desc" }, { createdAt: "desc" }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: { technician: empSelect },
      }),
      prisma.productRegister.count({ where }),
    ]);

    return NextResponse.json({ entries, total, page, pageSize });
  } catch (error) {
    console.error("Error listing product register:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const { ok, session } = await requireRole();
    if (!ok) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const b = await request.json();
    const entry = await prisma.productRegister.create({
      data: {
        date: toDate(b.date) ?? new Date(),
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
        createdBy: session.user.id,
      },
    });
    return NextResponse.json({ entry });
  } catch (error) {
    console.error("Error creating product register entry:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
