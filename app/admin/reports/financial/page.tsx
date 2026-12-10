"use client";

import { Suspense } from "react";
import { useSession } from "next-auth/react";
import { useRouter, useSearchParams } from "next/navigation";
import { DashboardLayout } from "@/components/layout/dashboard-layout";
import { FinancialReport } from "@/components/reports/financial-report";

function FinancialReportInner() {
  const sp = useSearchParams();
  const month = Number(sp.get("month")) || undefined;
  const year = Number(sp.get("year")) || undefined;
  return <FinancialReport initialMonth={month} initialYear={year} />;
}

export default function FinancialReportPage() {
  const { data: session, status } = useSession();
  const router = useRouter();

  if (status === "loading") {
    return (
      <DashboardLayout>
        <div className="flex items-center justify-center min-h-[400px] p-4">
          <div className="animate-pulse text-violet-600 text-lg">Loading report…</div>
        </div>
      </DashboardLayout>
    );
  }

  if (!session || (session.user.role !== "ADMIN" && session.user.role !== "HR")) {
    router.push("/dashboard");
    return null;
  }

  return (
    <DashboardLayout>
      <div className="p-3 sm:p-4 lg:p-6 max-w-7xl mx-auto">
        <Suspense fallback={<div className="p-8 text-gray-500">Loading…</div>}>
          <FinancialReportInner />
        </Suspense>
      </div>
    </DashboardLayout>
  );
}
