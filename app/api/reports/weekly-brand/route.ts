import { type NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/authz";

// Manual weekly brand-wise Installation / Repair tally (entered by the admin).
export async function GET(request: NextRequest) {
  try {
    const { ok } = await requireRole();
    if (!ok) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { searchParams } = new URL(request.url);
    const month = Number(searchParams.get("month"));
    const year = Number(searchParams.get("year"));
    if (!month || !year) {
      return NextResponse.json({ error: "month and year are required" }, { status: 400 });
    }

    const rows = await prisma.weeklyBrandTally.findMany({
      where: { month, year },
      orderBy: [{ brand: "asc" }],
      include: { technician: { select: { id: true, firstName: true, lastName: true } } },
    });

    return NextResponse.json({ month, year, rows });
  } catch (error) {
    console.error("Error loading weekly brand tally:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

// Replace the whole month's tally with the submitted rows.
export async function POST(request: NextRequest) {
  try {
    const { ok, session } = await requireRole();
    if (!ok) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { month, year, rows } = await request.json();
    if (!month || !year || !Array.isArray(rows)) {
      return NextResponse.json({ error: "month, year and rows are required" }, { status: 400 });
    }

    const int = (v: unknown) => Math.max(0, Math.round(Number(v) || 0));
    const data = (rows as Record<string, unknown>[])
      .filter((r) => String(r.brand ?? "").trim())
      .map((r) => ({
        month: Number(month),
        year: Number(year),
        technicianId: r.technicianId ? String(r.technicianId) : null,
        brand: String(r.brand).trim(),
        w1Ins: int(r.w1Ins), w1Rep: int(r.w1Rep),
        w2Ins: int(r.w2Ins), w2Rep: int(r.w2Rep),
        w3Ins: int(r.w3Ins), w3Rep: int(r.w3Rep),
        w4Ins: int(r.w4Ins), w4Rep: int(r.w4Rep),
        createdBy: session.user.id,
      }));

    await prisma.$transaction([
      prisma.weeklyBrandTally.deleteMany({ where: { month: Number(month), year: Number(year) } }),
      ...(data.length ? [prisma.weeklyBrandTally.createMany({ data })] : []),
    ]);

    return NextResponse.json({ saved: data.length });
  } catch (error) {
    console.error("Error saving weekly brand tally:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
