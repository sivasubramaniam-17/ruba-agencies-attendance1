import { type NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { calculateSalary } from "@/lib/salary-calculator";

// Returns everything needed to render a monthly attendance + salary statement:
// company header, employee details, a day-wise attendance table, and the summary.
export async function GET(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session || !["ADMIN", "HR"].includes(session.user.role)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const userId = searchParams.get("userId");
    const month = Number(searchParams.get("month"));
    const year = Number(searchParams.get("year"));

    if (!userId || !month || !year) {
      return NextResponse.json({ error: "userId, month and year are required" }, { status: 400 });
    }

    const [user, settings] = await Promise.all([
      prisma.user.findUnique({ where: { id: userId } }),
      prisma.systemSettings.findFirst(),
    ]);
    if (!user) {
      return NextResponse.json({ error: "Employee not found" }, { status: 404 });
    }
    if (!settings) {
      return NextResponse.json({ error: "System settings not found" }, { status: 404 });
    }

    const baseSalary = user.salary ?? 0;

    const startDate = new Date(year, month - 1, 1);
    const endDate = new Date(year, month, 0);

    const [attendanceRecords, approvedLeaves, rejectedLeaves, approvedLate, incentiveRow] =
      await Promise.all([
        prisma.attendanceRecord.findMany({
          where: { userId, date: { gte: startDate, lte: endDate } },
        }),
        prisma.leaveRequest.findMany({
          where: {
            userId,
            status: "APPROVED",
            OR: [{ startDate: { lte: endDate }, endDate: { gte: startDate } }],
          },
        }),
        prisma.leaveRequest.findMany({
          where: {
            userId,
            status: "REJECTED",
            OR: [{ startDate: { lte: endDate }, endDate: { gte: startDate } }],
          },
        }),
        prisma.lateApprovalRequest.findMany({
          where: { userId, status: "APPROVED", date: { gte: startDate, lte: endDate } },
        }),
        prisma.technicianIncentive.findUnique({
          where: { userId_month_year: { userId, month, year } },
        }),
      ]);

    // Authoritative summary comes from the shared calculator.
    const summary = await calculateSalary(userId, month, year, baseSalary);

    const dailyRate = summary.dailyRate;
    const minuteRate = summary.minuteRate;
    const halfDayFraction = settings.halfDayDeductionFraction ?? 0.5;
    const halfDayThreshold = settings.halfDayThresholdMinutes ?? 240;
    const [reportH, reportM] = (settings.reportingTime || "10:00").split(":").map(Number);
    const graceMinutes = settings.graceMinutes ?? 0;
    const lateDeductionType = settings.lateDeductionType || "PROPORTIONAL";
    const lateFixedAmount = settings.lateFixedAmount ?? 0;

    const approvedLateDates = new Set(
      approvedLate.map((r) => r.date.toISOString().split("T")[0])
    );
    const holidayKeys = new Set(
      settings.holidayDates.map((h) => `${h.getFullYear()}-${h.getMonth()}-${h.getDate()}`)
    );
    const dayNames = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
    const round2 = (n: number) => Math.round(n * 100) / 100;
    const fmtTime = (d: Date | null) =>
      d
        ? d.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: true })
        : "—";

    const now = new Date();
    const days: Array<Record<string, unknown>> = [];

    for (let day = 1; day <= endDate.getDate(); day++) {
      const currentDate = new Date(year, month - 1, day);
      const dow = currentDate.getDay();
      const dateStr = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
      const isHoliday = holidayKeys.has(
        `${currentDate.getFullYear()}-${currentDate.getMonth()}-${currentDate.getDate()}`
      );
      const future = new Date(year, month - 1, day, 23, 59, 59, 999) > now;

      const attendance = attendanceRecords.find(
        (r) => r.date.toISOString().split("T")[0] === dateStr
      );
      const within = (l: { startDate: Date; endDate: Date }) => {
        const s = l.startDate.toISOString().split("T")[0];
        const e = l.endDate.toISOString().split("T")[0];
        return dateStr >= s && dateStr <= e;
      };
      const approvedLeave = approvedLeaves.find(within);
      const rejectedLeave = rejectedLeaves.find(within);
      const lateWaived =
        (settings.approvedLateWaivesDeduction ?? true) && approvedLateDates.has(dateStr);

      let status = "—";
      let lateMinutes = 0;
      let deduction = 0;
      let remarks = "";

      if (dow === 0) {
        status = "Weekly Off";
        if (approvedLeave) remarks = "On leave";
      } else if (isHoliday) {
        status = "Holiday";
      } else if (future) {
        status = "—";
      } else if (attendance && attendance.status === "ABSENT") {
        status = "Absent";
        deduction = dailyRate;
      } else if (attendance && attendance.status === "HALF_DAY") {
        status = "Half Day";
        deduction = halfDayFraction * dailyRate;
      } else if (attendance) {
        if (attendance.checkInTime) {
          // Reporting time is IST wall-clock → build the expected instant in IST.
          const expectedMs = Date.UTC(year, month - 1, day, reportH, reportM, 0, 0) - 330 * 60 * 1000;
          lateMinutes = Math.max(
            0,
            Math.floor((attendance.checkInTime.getTime() - expectedMs) / 60000) - graceMinutes
          );
        }
        if (lateWaived) {
          status = lateMinutes > 0 ? "Late (Approved)" : "Present";
        } else if (lateMinutes >= halfDayThreshold) {
          status = "Half Day";
          deduction = halfDayFraction * dailyRate;
        } else {
          status = lateMinutes > 0 ? "Late" : "Present";
          if (lateMinutes > 0 && settings.autoDeductLateArrival) {
            deduction =
              lateDeductionType === "PROPORTIONAL"
                ? lateMinutes * minuteRate
                : lateDeductionType === "FIXED"
                  ? lateFixedAmount
                  : 0;
          }
        }
      } else if (approvedLeave) {
        status = "Leave";
        if (approvedLeave.leaveType === "UNPAID" && (settings.unpaidLeaveDeductsFullDay ?? true)) {
          status = "Unpaid Leave";
          deduction = dailyRate;
        }
      } else if (rejectedLeave) {
        status = "Absent";
        remarks = "Leave rejected";
        deduction = dailyRate;
      } else {
        status = "Absent";
        deduction = dailyRate;
      }

      days.push({
        date: dateStr,
        day: dayNames[dow],
        checkIn: fmtTime(attendance?.checkInTime ?? null),
        checkOut: fmtTime(attendance?.checkOutTime ?? null),
        workingHours: attendance?.totalHours != null ? round2(attendance.totalHours) : null,
        lateMinutes,
        status,
        deduction: round2(deduction),
        remarks: remarks || attendance?.notes || "",
      });
    }

    const incentiveAmount = incentiveRow?.amount ?? 0;
    const finalPayable = round2(summary.totalSalary + incentiveAmount);

    return NextResponse.json({
      company: {
        name: settings.companyName,
        address: settings.companyAddress,
        phone: settings.companyPhone,
        email: settings.companyEmail,
      },
      employee: {
        name: `${user.firstName} ${user.lastName}`,
        employeeId: user.employeeId,
        department: user.department,
        position: user.position,
        baseSalary,
      },
      period: {
        month,
        year,
        monthName: startDate.toLocaleString("en-IN", { month: "long" }),
      },
      generatedAt: new Date().toISOString(),
      days,
      summary: {
        ...summary,
        incentiveAmount,
        finalPayable,
        incentiveRemarks: incentiveRow?.remarks ?? null,
      },
    });
  } catch (error) {
    console.error("Error building salary statement:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Internal server error" },
      { status: 500 }
    );
  }
}
