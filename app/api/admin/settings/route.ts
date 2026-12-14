import { type NextRequest, NextResponse } from "next/server"
import { getServerSession } from "next-auth/next"
import { authOptions } from "@/lib/auth"
import { prisma } from "@/lib/prisma"

export async function GET() {
  try {
    const session = await getServerSession(authOptions)

    if (!session || !["ADMIN", "HR"].includes(session.user.role)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    // Try to get existing settings
    let settings = await prisma.systemSettings.findFirst()

    // If no settings exist, create default settings
    if (!settings) {
      settings = await prisma.systemSettings.create({
        data: {
          workingHoursStart: "09:00",
          workingHoursEnd: "17:00",
          lateThreshold: 15,
          overtimeThreshold: 8.0,
          lateDeductionRate: 50.0,
          leaveDeductionRate: 100.0,
          autoDeductLateArrival: true,
          autoDeductLeave: true,
          weekendDays: ["SUNDAY"],
          companyName: "Ruba Agencies",
        },
      })
    }

    return NextResponse.json({ settings })
  } catch (error) {
    console.error("Error fetching settings:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}

export async function PUT(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions)

    if (!session || session.user.role !== "ADMIN") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const data = await request.json()
    console.log("Received settings data:", data)

    const {
      workingHoursStart,
      workingHoursEnd,
      lateThreshold,
      overtimeThreshold,
      autoDeductLateArrival,
      autoDeductLeave,
      reportingTime,
      graceMinutes,
      lateDeductionType,
      lateFixedAmount,
      halfDayThresholdMinutes,
      halfDayDeductionFraction,
      unpaidLeaveDeductsFullDay,
      approvedLateWaivesDeduction,
    } = data

    // Validate required fields
    if (!workingHoursStart || !workingHoursEnd) {
      return NextResponse.json({ error: "Working hours are required" }, { status: 400 })
    }

    // Normalise the attendance-policy fields (all optional; fall back to safe defaults).
    const policy = {
      reportingTime: (reportingTime || "10:00").toString(),
      graceMinutes: Math.max(0, Number.parseInt(graceMinutes?.toString() || "0") || 0),
      lateDeductionType: ["PROPORTIONAL", "FIXED", "NONE"].includes(lateDeductionType)
        ? lateDeductionType
        : "PROPORTIONAL",
      lateFixedAmount: Math.max(0, Number.parseFloat(lateFixedAmount?.toString() || "0") || 0),
      halfDayThresholdMinutes: Math.max(
        0,
        Number.parseInt(halfDayThresholdMinutes?.toString() || "240") || 240,
      ),
      halfDayDeductionFraction: Math.min(
        1,
        Math.max(0, Number.parseFloat(halfDayDeductionFraction?.toString() || "0.5") || 0.5),
      ),
      unpaidLeaveDeductsFullDay: unpaidLeaveDeductsFullDay === undefined
        ? true
        : Boolean(unpaidLeaveDeductsFullDay),
      approvedLateWaivesDeduction: approvedLateWaivesDeduction === undefined
        ? true
        : Boolean(approvedLateWaivesDeduction),
    }

    // Billing settings — only include keys actually present so an attendance-only
    // save never wipes billing fields (and vice versa). Prisma ignores undefined.
    const billing: Record<string, unknown> = {}
    const strKeys = [
      "companyName", "companyAddress", "companyPhone", "companyEmail",
      "companyGstin", "companyState", "companyStateCode",
      "bankName", "bankAccountNo", "bankIfsc", "bankBranch",
      "defaultQuotationTerms", "defaultInvoiceTerms",
      "quotationPrefix", "invoicePrefix", "nonGstPrefix",
    ]
    for (const k of strKeys) {
      if (data[k] !== undefined) billing[k] = data[k] === "" ? null : String(data[k])
    }
    if (data.defaultGstRate !== undefined) {
      billing.defaultGstRate = Number.parseFloat(data.defaultGstRate?.toString() || "18") || 18
    }

    // Check if settings exist
    const existingSettings = await prisma.systemSettings.findFirst()
    console.log("Existing settings:", existingSettings)

    let settings
    if (existingSettings) {
      // Update existing settings
      settings = await prisma.systemSettings.update({
        where: { id: existingSettings.id },
        data: {
          workingHoursStart: workingHoursStart.toString(),
          workingHoursEnd: workingHoursEnd.toString(),
          lateThreshold: Number.parseInt(lateThreshold?.toString() || "15"),
          overtimeThreshold: Number.parseFloat(overtimeThreshold?.toString() || "8.0"),
          autoDeductLateArrival: Boolean(autoDeductLateArrival),
          autoDeductLeave: Boolean(autoDeductLeave),
          ...policy,
          ...billing,
          updatedAt: new Date(),
        },
      })
    } else {
      // Create new settings
      settings = await prisma.systemSettings.create({
        data: {
          workingHoursStart: workingHoursStart.toString(),
          workingHoursEnd: workingHoursEnd.toString(),
          lateThreshold: Number.parseInt(lateThreshold?.toString() || "15"),
          overtimeThreshold: Number.parseFloat(overtimeThreshold?.toString() || "8.0"),
          autoDeductLateArrival: Boolean(autoDeductLateArrival),
          autoDeductLeave: Boolean(autoDeductLeave),
          ...policy,
          ...billing,
          weekendDays: ["SUNDAY"],
          companyName: "Ruba Agencies",
        },
      })
    }

    console.log("Updated settings:", settings)
    return NextResponse.json({ settings })
  } catch (error) {
    console.error("Error updating settings:", error)
    return NextResponse.json(
      {
        error: "Internal server error",
        details: error instanceof Error ? error.message : "Unknown error",
      },
      { status: 500 },
    )
  }
}
