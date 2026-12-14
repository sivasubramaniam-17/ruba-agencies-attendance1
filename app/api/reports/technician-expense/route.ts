import { type NextRequest, NextResponse } from "next/server";
import { requireRole } from "@/lib/authz";
import { getTechnicianExpenseReport } from "@/lib/reports/technician-expense";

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

    const report = await getTechnicianExpenseReport(month, year);
    return NextResponse.json(report);
  } catch (error) {
    console.error("Error building technician expense report:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
