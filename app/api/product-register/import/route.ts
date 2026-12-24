import { type NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/authz";

interface ImportRow {
  date?: string;
  customerDetails?: string;
  product?: string;
  modelNum?: string;
  condition?: string;
  accessories?: string;
  technicianName?: string;
  returnDate?: string;
  returnStatus?: string;
  signature?: string;
  remark?: string;
}

const toDate = (s?: string) =>
  s && /^\d{4}-\d{2}-\d{2}/.test(s) ? new Date(`${s.slice(0, 10)}T00:00:00.000Z`) : null;

// Bulk import rows from an Excel/CSV file. Technician names are matched to
// existing employees by name (case-insensitive).
export async function POST(request: NextRequest) {
  try {
    const { ok, session } = await requireRole();
    if (!ok) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { rows } = await request.json();
    if (!Array.isArray(rows) || rows.length === 0) {
      return NextResponse.json({ error: "No rows to import" }, { status: 400 });
    }

    const employees = await prisma.user.findMany({ select: { id: true, firstName: true, lastName: true } });
    const byName = new Map<string, string>();
    for (const e of employees) {
      byName.set(`${e.firstName} ${e.lastName}`.trim().toLowerCase(), e.id);
      byName.set(e.firstName.trim().toLowerCase(), e.id);
      if (e.lastName) byName.set(e.lastName.trim().toLowerCase(), e.id);
    }

    const data = (rows as ImportRow[])
      .filter((r) => (r.customerDetails || r.product || r.modelNum || "").toString().trim())
      .map((r) => ({
        date: toDate(r.date) ?? new Date(),
        customerDetails: r.customerDetails?.toString().trim() || null,
        product: r.product?.toString().trim() || null,
        modelNum: r.modelNum?.toString().trim() || null,
        condition: r.condition?.toString().trim() || null,
        accessories: r.accessories?.toString().trim() || null,
        technicianId: r.technicianName ? byName.get(r.technicianName.trim().toLowerCase()) ?? null : null,
        returnDate: toDate(r.returnDate),
        returnStatus: r.returnStatus?.toString().trim() || null,
        signature: r.signature?.toString().trim() || null,
        remark: r.remark?.toString().trim() || null,
        createdBy: session.user.id,
      }));

    if (data.length === 0) {
      return NextResponse.json({ error: "No valid rows found" }, { status: 400 });
    }

    const result = await prisma.productRegister.createMany({ data });
    return NextResponse.json({ imported: result.count, skipped: rows.length - data.length });
  } catch (error) {
    console.error("Error importing product register:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
