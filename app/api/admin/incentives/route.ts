import { type NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

// List monthly incentives (optionally for a single technician).
export async function GET(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session || !["ADMIN", "HR"].includes(session.user.role)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const month = searchParams.get("month");
    const year = searchParams.get("year");
    const userId = searchParams.get("userId");

    if (!month || !year) {
      return NextResponse.json({ error: "Month and year are required" }, { status: 400 });
    }

    const incentives = await prisma.technicianIncentive.findMany({
      where: {
        month: Number(month),
        year: Number(year),
        ...(userId ? { userId } : {}),
      },
      include: {
        user: { select: { firstName: true, lastName: true, employeeId: true } },
      },
    });

    return NextResponse.json({ incentives });
  } catch (error) {
    console.error("Error fetching incentives:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

// Create or update the incentive for a technician for a given month (one row/month).
export async function POST(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session || !["ADMIN", "HR"].includes(session.user.role)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const data = await request.json();
    const { userId, month, year, amount, remarks } = data;

    if (!userId || !month || !year) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }

    const amountNum = Number(amount);
    if (Number.isNaN(amountNum) || amountNum < 0) {
      return NextResponse.json({ error: "Incentive amount must be a non-negative number" }, { status: 400 });
    }

    const incentive = await prisma.technicianIncentive.upsert({
      where: {
        userId_month_year: { userId, month: Number(month), year: Number(year) },
      },
      create: {
        userId,
        month: Number(month),
        year: Number(year),
        amount: amountNum,
        remarks: remarks || null,
        createdBy: session.user.id,
      },
      update: {
        amount: amountNum,
        remarks: remarks || null,
      },
    });

    return NextResponse.json({ incentive });
  } catch (error) {
    console.error("Error saving incentive:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
