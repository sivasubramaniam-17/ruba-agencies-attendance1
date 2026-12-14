import { type NextRequest, NextResponse } from "next/server";
import { requireRole } from "@/lib/authz";
import { getDayLedger, todayStrIST } from "@/lib/accounts/balance";

// Full ledger for one accounting day: opening, rows with running balance, closing.
export async function GET(request: NextRequest) {
  try {
    const { ok } = await requireRole();
    if (!ok) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { searchParams } = new URL(request.url);
    const date = searchParams.get("date") || todayStrIST();

    const ledger = await getDayLedger(date);
    return NextResponse.json({ ledger });
  } catch (error) {
    console.error("Error building day ledger:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
