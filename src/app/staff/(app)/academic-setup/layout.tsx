import type { ReactNode } from "react";
import { activeRole } from "@/lib/active-role";
import { getPath } from "@/lib/request";
import { AcademicTabs } from "@/components/academic/tabs";
import { AdminOnly } from "@/components/staff/admin-only";

/**
 * Academic setup: Sessions · Structure · Staffing · Grading (W-11 … W-17e). B11: management may read Sessions & semesters
 * and its close, open and next-session pages (no buttons there); the other tabs stay the ODeL admin's and director's.
 */
export default async function AcademicSetupLayout({ children }: { children: ReactNode }) {
  const [role, path] = await Promise.all([activeRole(), getPath()]);
  if (role === "MANAGEMENT" && path.startsWith("/staff/academic-setup/sessions")) return <>{children}</>;
  return (
    <AdminOnly>
      <AcademicTabs />
      {children}
    </AdminOnly>
  );
}
