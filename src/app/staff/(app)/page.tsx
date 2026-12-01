import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/api/server";
import { PageHeader } from "@/components/shell/page-header";
import { PageState } from "@/components/ui/page-state";
import Link from "next/link";
import { Icon } from "@/components/ui/icon";
import type { IconName } from "@/components/ui/icon-names";

export const metadata: Metadata = { title: "Home" };

/** Staff home. The ODeL admin starts on the setup checklist; other roles get a placeholder until their screens are built. */
export default async function StaffHome() {
  const session = await getSession();
  const active = session?.roles.find((r) => r.id === session.activeRoleId);
  if (active?.role === "ODEL_ADMIN") redirect("/staff/setup");
  // B7: the coordinator starts on her centre's dashboard (CD-01); the director and management on theirs (DR-01, MG-01).
  if (active?.role === "CENTRE_COORDINATOR") redirect("/staff/centre");
  if (active?.role === "ODEL_DIRECTOR" || active?.role === "MANAGEMENT") redirect("/staff/dashboard");
  const role = active?.role as string | undefined; // (the coordinator, director and management were sent to their dashboards above)
  const links: { href: string; label: string; body: string; icon: IconName }[] = [
    ...(role === "CENTRE_COORDINATOR"
      ? [
          { href: "/staff/registration/requests", label: "Approvals", body: "Late registrations and course changes from students at your centre.", icon: "fact_check" as const },
          { href: "/staff/registration", label: "Registrations", body: "Who at your centre has registered, and who has paid but not registered.", icon: "how_to_reg" as const },
        ]
      : []),
    ...(role === "ODEL_DIRECTOR" || role === "MANAGEMENT" ? [{ href: "/staff/payments", label: "Payments", body: "Platform fee payments this semester.", icon: "payments" as const }] : []),
    ...(role === "LECTURER" ? [{ href: "/staff/assessments", label: "Assessments", body: "Quizzes and assignments, marking, extensions and the gradebook that fills your score sheets' coursework.", icon: "quiz" as const }] : []),
    ...(role === "FACILITATOR" ? [{ href: "/staff/assessments/marking", label: "Coursework marking", body: "Assignments and short quiz answers from your centre's students to mark.", icon: "edit_note" as const }] : []),
    ...(role === "HOD" ? [{ href: "/staff/assessments", label: "Assessments", body: "Your department's quizzes, assignments, marking and gradebooks (read only).", icon: "quiz" as const }] : []),
    ...(role === "LECTURER" ? [{ href: "/staff/results", label: "Results", body: "Your score sheets: coursework, exam scores from the CBT, missing scores, submit and changes.", icon: "task_alt" as const }] : []),
    ...(role === "HOD" || role === "DEAN" || role === "ODEL_DIRECTOR"
      ? [{ href: "/staff/results", label: "Results approvals", body: "Course sheets waiting at your step: approve a course or a whole group, or return one with a comment.", icon: "task_alt" as const }]
      : []),
    ...(role === "REGISTRY" ? [{ href: "/staff/results/senate", label: "Senate approvals", body: "Record Senate's decision with the minute reference, and the changes Senate noted.", icon: "task_alt" as const }] : []),
    ...(role === "REGISTRY" ? [{ href: "/staff/transcripts", label: "Transcripts", body: "Check transcript requests against the record, then sign, hold or decline them.", icon: "description" as const }] : []),
    ...(role === "EXAM_OFFICER" || role === "LECTURER" ? [{ href: "/staff/proctoring", label: "Online exam review", body: "Flagged online sittings: photos, the timeline of events, clear or refer.", icon: "videocam" as const }] : []),
    ...(role === "ODEL_DIRECTOR" ? [{ href: "/staff/results/publish", label: "Publish results", body: "Publish now or at a set time, held results and the portal sync.", icon: "campaign" as const }] : []),
    ...(role === "MANAGEMENT" ? [{ href: "/staff/results/sheets", label: "Results", body: "Where every course sheet is, the summaries and the publication (read only).", icon: "task_alt" as const }] : []),
    ...(role === "ODEL_DIRECTOR" ? [{ href: "/staff/registration", label: "Registration", body: "Registrations, approvals and the rules.", icon: "how_to_reg" as const }] : []),
  ];
  const first = session?.user.fullName.split(" ").find((w) => !/^(Dr|Prof|Mr|Mrs|Ms)\.?$/.test(w)) ?? "";
  return (
    <>
      <PageHeader title={`Welcome, ${first}`} subtitle={active ? `You are working as ${active.roleLabel} · ${active.scopeLabel}.` : undefined} />
      {links.length ? (
        <ul className="grid gap-4 md:grid-cols-2">
          {links.map((l) => (
            <li key={l.href}>
              <Link href={l.href} className="flex h-full items-start gap-4 rounded-lg border border-line bg-surface p-5 hover:border-brand">
                <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-brand-subtle text-brand">
                  <Icon name={l.icon} size={24} />
                </span>
                <span className="flex flex-col gap-1">
                  <span className="text-label-lg text-ink">{l.label}</span>
                  <span className="text-body text-ink-2">{l.body}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
      <section className="rounded-lg border border-line bg-surface">
        <PageState kind="later" title={`Your ${active?.roleLabel.toLowerCase() ?? "staff"} dashboard is on its way`}>
          {links.length ? "More screens for this role arrive in later phases." : "The screens for this role arrive in a later phase."} You can switch role from the menu at any time.
        </PageState>
      </section>
    </>
  );
}
