-- Half-day leave support. Additive only.
ALTER TABLE "leave_requests" ADD COLUMN "isHalfDay" BOOLEAN NOT NULL DEFAULT false;
