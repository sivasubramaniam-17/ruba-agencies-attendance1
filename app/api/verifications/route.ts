import { type NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/authz";
import type { Prisma } from "@prisma/client";

const empSelect = { select: { id: true, firstName: true, lastName: true, employeeId: true } };

// List verification entries with filters + server-side pagination.
export async function GET(request: NextRequest) {
  try {
    const { ok } = await requireRole();
    if (!ok) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { searchParams } = new URL(request.url);
    const search = searchParams.get("search");
    const technicianId = searchParams.get("technicianId");
    const ccoId = searchParams.get("ccoId");
    const jobType = searchParams.get("jobType");
    const inOut = searchParams.get("inOut");
    const startDate = searchParams.get("startDate");
    const endDate = searchParams.get("endDate");
    const page = Math.max(1, Number(searchParams.get("page")) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(searchParams.get("pageSize")) || 25));

    const where: Prisma.ServiceVerificationWhereInput = {};
    if (search)
      where.OR = [
        { customerName: { contains: search, mode: "insensitive" } },
        { area: { contains: search, mode: "insensitive" } },
        { phoneNumber: { contains: search, mode: "insensitive" } },
      ];
    if (technicianId) where.technicianId = technicianId;
    if (ccoId) where.ccoId = ccoId;
    if (jobType) where.jobType = jobType;
    if (inOut) where.inOut = inOut;
    if (startDate && endDate) {
      where.date = {
        gte: new Date(`${startDate}T00:00:00.000Z`),
        lt: new Date(new Date(`${endDate}T00:00:00.000Z`).getTime() + 86400000),
      };
    }

    const [entries, total] = await Promise.all([
      prisma.serviceVerification.findMany({
        where,
        orderBy: [{ date: "desc" }, { createdAt: "desc" }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: { technician: empSelect, cco: empSelect },
      }),
      prisma.serviceVerification.count({ where }),
    ]);

    return NextResponse.json({ entries, total, page, pageSize });
  } catch (error) {
    console.error("Error listing verifications:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

// Create an entry.
export async function POST(request: NextRequest) {
  try {
    const { ok, session } = await requireRole();
    if (!ok) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const b = await request.json();
    if (!b?.customerName?.trim()) {
      return NextResponse.json({ error: "Customer name is required" }, { status: 400 });
    }

    const entry = await prisma.serviceVerification.create({
      data: {
        date: b.date ? new Date(`${b.date}T00:00:00.000Z`) : new Date(),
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
        createdBy: session.user.id,
      },
    });
    return NextResponse.json({ entry });
  } catch (error) {
    console.error("Error creating verification:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
