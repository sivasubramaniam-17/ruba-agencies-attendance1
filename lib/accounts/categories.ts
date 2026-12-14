import { prisma } from "@/lib/prisma";

export const DEFAULT_INCOME_CATEGORIES = [
  "Customer Payments",
  "Service Income",
  "Product Sales",
  "Other Income",
];

export const DEFAULT_EXPENSE_CATEGORIES = [
  "Technician Salary",
  "Technician Petrol",
  "Technician Incentive",
  "Technician Advance",
  "Office Rent",
  "Electricity Bill",
  "Water Charges",
  "Maintenance",
  "Transportation",
  "Office Expenses",
  "Other Expenses",
];

// Seed the standard categories once. Safe to call repeatedly (skips duplicates).
export async function ensureDefaultCategories() {
  const count = await prisma.transactionCategory.count();
  if (count > 0) return;

  await prisma.transactionCategory.createMany({
    data: [
      ...DEFAULT_INCOME_CATEGORIES.map((name) => ({
        name,
        type: "INCOME" as const,
        isSystem: true,
      })),
      ...DEFAULT_EXPENSE_CATEGORIES.map((name) => ({
        name,
        type: "EXPENSE" as const,
        isSystem: true,
      })),
    ],
    skipDuplicates: true,
  });
}
