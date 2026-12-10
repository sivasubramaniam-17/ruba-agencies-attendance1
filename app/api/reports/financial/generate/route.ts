import { type NextRequest, NextResponse } from "next/server";
import { requireRole } from "@/lib/authz";
import { generateMonthlyReport } from "@/lib/reports/generate";

// Manually (re)generate a month's snapshot. ADMIN only; always forces a refresh
// and bumps the revision so management can re-run after late edits.
export async function POST(request: NextRequest) {
  try {
    const { ok, session } = await requireRole(["ADMIN"]);
    if (!ok) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { month, year } = await request.json();
    if (!month || !year) {
      return NextResponse.json({ error: "month and year are required" }, { status: 400 });
    }

    const result = await generateMonthlyReport(Number(month), Number(year), {
      by: session.user.id,
      force: true,
    });

    if ("failed" in result) {
      return NextResponse.json({ error: result.report.error || "Generation failed" }, { status: 500 });
    }
    return NextResponse.json({ report: result.report });
  } catch (error) {
    console.error("Error generating report:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
