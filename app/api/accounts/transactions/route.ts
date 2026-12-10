import { type NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/authz";
import { toDayUTC } from "@/lib/accounts/balance";
import type { Prisma } from "@prisma/client";

// List transactions with filters + pagination.
export async function GET(request: NextRequest) {
  try {
    const { ok } = await requireRole();
    if (!ok) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { searchParams } = new URL(request.url);
    const startDate = searchParams.get("startDate");
    const endDate = searchParams.get("endDate");
    const type = searchParams.get("type");
    const categoryId = searchParams.get("categoryId");
    const userId = searchParams.get("userId");
    const search = searchParams.get("search");
    const page = Math.max(1, Number(searchParams.get("page")) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(searchParams.get("pageSize")) || 25));

    const where: Prisma.AccountTransactionWhereInput = {};
    if (startDate && endDate) {
      const lt = new Date(toDayUTC(endDate).getTime() + 24 * 60 * 60 * 1000);
      where.date = { gte: toDayUTC(startDate), lt };
    } else if (startDate) {
      where.date = toDayUTC(startDate);
    }
    if (type === "INCOME" || type === "EXPENSE") where.type = type;
    if (categoryId) where.categoryId = categoryId;
    if (userId) where.userId = userId;
    if (search) where.description = { contains: search, mode: "insensitive" };

    const [transactions, total] = await Promise.all([
      prisma.accountTransaction.findMany({
        where,
        orderBy: [{ date: "desc" }, { createdAt: "desc" }, { id: "desc" }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: {
          category: { select: { id: true, name: true, type: true } },
          user: { select: { id: true, firstName: true, lastName: true, employeeId: true } },
        },
      }),
      prisma.accountTransaction.count({ where }),
    ]);

    return NextResponse.json({ transactions, total, page, pageSize });
  } catch (error) {
    console.error("Error fetching transactions:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

// Create a transaction.
export async function POST(request: NextRequest) {
  try {
    const { ok, session } = await requireRole();
    if (!ok) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const body = await request.json();
    const { date, type, categoryId, description, amount, userId, paymentMethod, referenceNo, remarks } =
      body;

    if (!date || (type !== "INCOME" && type !== "EXPENSE") || !description) {
      return NextResponse.json(
        { error: "date, a valid type, and description are required" },
        { status: 400 }
      );
    }
    const amountNum = Number(amount);
    if (Number.isNaN(amountNum) || amountNum <= 0) {
      return NextResponse.json({ error: "amount must be a positive number" }, { status: 400 });
    }

    const transaction = await prisma.accountTransaction.create({
      data: {
        date: toDayUTC(date),
        type,
        categoryId: categoryId || null,
        description: description.trim(),
        amount: Math.round(amountNum * 100) / 100,
        userId: userId || null,
        paymentMethod: paymentMethod || null,
        referenceNo: referenceNo || null,
        remarks: remarks || null,
        createdBy: session.user.id,
      },
    });

    return NextResponse.json({ transaction });
  } catch (error) {
    console.error("Error creating transaction:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
