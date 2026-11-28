import type { Metadata } from "next";
import { apiGet } from "@/lib/api/server";
import { requireStudent } from "@/lib/student";
import type { FullProfile, ProfileRequest, Security } from "@/lib/types-b3";
import { StudentFrame } from "@/components/student/home";
import { ProfileView } from "@/components/profile/profile";
import { PageState } from "@/components/ui/page-state";
import { RetryButton } from "@/components/states/retry-button";

export const metadata: Metadata = { title: "My profile" };

/** L-14 My profile: study record, personal details, contact and security, and the student's requests to the ODeL office. */
export default async function ProfilePage() {
  const s = await requireStudent();
  const [p, sec, reqs] = await Promise.all([apiGet<FullProfile>("/student-profile"), apiGet<Security>("/me/security"), apiGet<{ items: ProfileRequest[] }>("/student-profile/requests")]);
  return (
    <StudentFrame tenant={s.tenant} profile={s.profile} idleSeconds={s.idleSeconds} active="profile" title="My profile">
      {p.ok ? (
        <ProfileView p={p.data} security={sec.ok ? sec.data : null} requests={reqs.ok ? reqs.data.items : []} />
      ) : (
        <section className="rounded-lg border border-line bg-surface">
          <PageState kind="error" headingLevel={1} action={<RetryButton variant="secondary" />}>
            We could not load your profile. Check your connection and try again.
          </PageState>
        </section>
      )}
    </StudentFrame>
  );
}
