import { type NextRequest, NextResponse } from "next/server"
import { getServerSession } from "next-auth"
import { prisma } from "@/lib/prisma"
import { authOptions } from "@/lib/auth"

export async function POST(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions)
    if (!session?.user?.email || (session.user.role !== "ADMIN" && session.user.role !== "HR")) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const admin = await prisma.user.findUnique({
      where: { email: session.user.email },
    })

    if (!admin) {
      return NextResponse.json({ error: "Admin not found" }, { status: 404 })
    }

    const { employeeId, date, status, checkInTime, checkOutTime, notes } = await request.json()

    // Find the employee
    const employee = await prisma.user.findUnique({
      where: { employeeId },
    })

    if (!employee) {
      return NextResponse.json({ error: "Employee not found" }, { status: 404 })
    }

    const attendanceDate = new Date(date)
    attendanceDate.setHours(0, 0, 0, 0)

    // Typed times are IST wall-clock → parse them as IST so the stored instant is
    // correct regardless of server timezone (UTC on Vercel).
    const toIst = (t: string) => new Date(`${date}T${t.length === 5 ? `${t}:00` : t}+05:30`)

    // Calculate total hours if both check-in and check-out times are provided
    let totalHours = null
    if (checkInTime && checkOutTime) {
      totalHours = (toIst(checkOutTime).getTime() - toIst(checkInTime).getTime()) / (1000 * 60 * 60)
    }

    // Derive lateness from the actual check-in against the configured reporting
    // time + grace, so an admin-marked late always carries an accurate isLate flag.
    const settings = await prisma.systemSettings.findFirst()
    const [reportH, reportM] = (settings?.reportingTime || "10:00").split(":").map(Number)
    const graceMinutes = settings?.graceMinutes ?? 0
    let isLate = status === "LATE"
    if (checkInTime) {
      const checkInMin = Math.floor((toIst(checkInTime).getTime() + 330 * 60 * 1000) / 60000) % 1440
      isLate = checkInMin > reportH * 60 + reportM + graceMinutes
    }

    // Check if attendance record already exists
    const existingRecord = await prisma.attendanceRecord.findUnique({
      where: {
        userId_date: {
          userId: employee.id,
          date: attendanceDate,
        },
      },
    })

    let attendanceRecord
    if (existingRecord) {
      // Update existing record
      attendanceRecord = await prisma.attendanceRecord.update({
        where: { id: existingRecord.id },
        data: {
          status,
          checkInTime: checkInTime ? toIst(checkInTime) : null,
          checkOutTime: checkOutTime ? toIst(checkOutTime) : null,
          totalHours,
      
          notes,
          markedBy: admin.id,
          isManualEntry: true,
          checkInMethod: "ADMIN_MARKED",
          checkOutMethod: "ADMIN_MARKED",
          isLate,
          updatedAt: new Date(),
        },
      })
    } else {
      // Create new record
      attendanceRecord = await prisma.attendanceRecord.create({
        data: {
          userId: employee.id,
          date: attendanceDate,
          status,
          checkInTime: checkInTime ? toIst(checkInTime) : null,
          checkOutTime: checkOutTime ? toIst(checkOutTime) : null,
          totalHours,
      
          notes,
          markedBy: admin.id,
          isManualEntry: true,
          checkInMethod: "ADMIN_MARKED",
          checkOutMethod: "ADMIN_MARKED",
          isLate,
        },
      })
    }

    // Create notification for the employee
    await prisma.notification.create({
      data: {
        userId: employee.id,
        title: "Attendance Marked",
        message: `Your attendance for ${attendanceDate.toDateString()} has been marked as ${status} by admin.`,
        type: "INFO",
      },
    })

    return NextResponse.json({
      success: true,
      message: "Attendance marked successfully",
      record: attendanceRecord,
    })
  } catch (error) {
    console.error("Error marking attendance:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
