import "server-only";
import { getSession } from "@/lib/api/server";
import type { RoleCode } from "@/lib/types";

/** The signed-in staff member's active role (undefined when signed out). */
export async function activeRole(): Promise<RoleCode | undefined> {
  const s = await getSession();
  return s?.roles.find((r) => r.id === s.activeRoleId)?.role;
}

/** B11: the ODeL director and admin close semesters and start sessions; management only reads. */
export const canRunSemesters = (role: RoleCode | undefined) => role === "ODEL_DIRECTOR" || role === "ODEL_ADMIN";
