import { type NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/authz";

interface ImportRow {
  date?: string;
  customerName?: string;
  area?: string;
  phoneNumber?: string;
  brand?: string;
  jobType?: string;
  accessories?: string;
  payment?: string;
  inOut?: string;
  remark?: string;
  technicianName?: string;
}

// Bulk import rows parsed from an Excel/CSV file. Technician names are matched to
// existing employees by name (case-insensitive); unmatched names are kept in the
// remark so nothing is lost.
export async function POST(request: NextRequest) {
  try {
    const { ok, session } = await requireRole();
    if (!ok) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { rows } = await request.json();
    if (!Array.isArray(rows) || rows.length === 0) {
      return NextResponse.json({ error: "No rows to import" }, { status: 400 });
    }

    // Build a name -> employeeId lookup.
    const employees = await prisma.user.findMany({
      select: { id: true, firstName: true, lastName: true },
    });
    const byName = new Map<string, string>();
    for (const e of employees) {
      const full = `${e.firstName} ${e.lastName}`.trim().toLowerCase();
      byName.set(full, e.id);
      byName.set(e.firstName.trim().toLowerCase(), e.id);
      if (e.lastName) byName.set(e.lastName.trim().toLowerCase(), e.id);
    }
    const matchEmp = (raw?: string): { id: string | null; name: string } => {
      const name = (raw || "").trim();
      if (!name) return { id: null, name: "" };
      return { id: byName.get(name.toLowerCase()) ?? null, name };
    };

    const data = (rows as ImportRow[])
      .filter((r) => (r.customerName || "").trim())
      .map((r) => {
        const tech = matchEmp(r.technicianName);
        const d = r.date && /^\d{4}-\d{2}-\d{2}/.test(r.date) ? new Date(`${r.date.slice(0, 10)}T00:00:00.000Z`) : new Date();
        return {
          date: d,
          customerName: (r.customerName || "").trim(),
          area: r.area?.trim() || null,
          phoneNumber: r.phoneNumber?.toString().trim() || null,
          brand: r.brand?.trim() || null,
          jobType: r.jobType?.trim() || null,
          accessories: r.accessories?.trim() || null,
          payment: r.payment?.toString().trim() || null,
          inOut: r.inOut?.trim() || null,
          technicianId: tech.id,
          // Remark is the customer's remark only.
          remark: r.remark?.trim() || null,
          createdBy: session.user.id,
        };
      });

    if (data.length === 0) {
      return NextResponse.json({ error: "No valid rows (customer name required)" }, { status: 400 });
    }

    const result = await prisma.serviceVerification.createMany({ data });
    return NextResponse.json({ imported: result.count, skipped: rows.length - data.length });
  } catch (error) {
    console.error("Error importing verifications:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
