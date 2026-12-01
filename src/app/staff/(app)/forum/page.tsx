import type { Metadata } from "next";
import { getSession } from "@/lib/api/server";
import { ForumList } from "@/components/support/forum-pages";
import { ButtonLink } from "@/components/ui/button";

export const metadata: Metadata = { title: "Course forums" };

/** FM-00 "Switch course": the forums a lecturer or facilitator moderates; every forum for the ODeL office. */
export default async function StaffForums() {
  const session = await getSession();
  const role = session?.roles.find((r) => r.id === session.activeRoleId)?.role;
  return (
    <>
      <ForumList base="/staff/forum" staff />
      {role === "ODEL_ADMIN" || role === "ODEL_DIRECTOR" || role === "MANAGEMENT" ? (
        <div>
          <ButtonLink href="/staff/forum/conduct" variant="secondary" leadingIcon="flag">
            Forum conduct reports
          </ButtonLink>
        </div>
      ) : null}
    </>
  );
}
