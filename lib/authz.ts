import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";

// Resolve the session and check the user's role against an allow-list.
// Accounts/financial data defaults to ADMIN + HR (sensitive data).
export async function requireRole(roles: string[] = ["ADMIN", "HR"]) {
  const session = await getServerSession(authOptions);
  const role = (session?.user as { role?: string } | undefined)?.role;
  if (!session || !role || !roles.includes(role)) {
    return { ok: false as const, session: null };
  }
  return { ok: true as const, session };
}
