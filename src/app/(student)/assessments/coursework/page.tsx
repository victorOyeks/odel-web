import type { Metadata } from "next";
import { apiGet } from "@/lib/api/server";
import { requireStudent } from "@/lib/student";
import { marks } from "@/lib/b8";
import type { Coursework } from "@/lib/types-b8";
import { StudentFrame } from "@/components/student/home";
import { RetryButton } from "@/components/states/retry-button";
import { Badge } from "@/components/ui/badge";
import { TextLink } from "@/components/ui/nav-bits";
import { PageState } from "@/components/ui/page-state";

export const metadata: Metadata = { title: "My coursework" };

/** AS-17 / AS-17b my coursework per course: each assessment, what it counts, the total out of the CA; "sent to your results". */
export default async function MyCoursework() {
  const s = await requireStudent();
  const r = await apiGet<Coursework>("/assessments/me/coursework");
  return (
    <StudentFrame tenant={s.tenant} profile={s.profile} idleSeconds={s.idleSeconds} active="assessments" title="Assessments">
      <TextLink href="/assessments" className="-mb-3 w-fit text-body-sm">
        ← Assessments
      </TextLink>
      <div className="flex flex-col gap-1">
        <h1 className="text-h2 text-ink">My coursework</h1>
        <p className="text-body text-ink-2">Each mark counts towards your coursework (CA) for the course. Your exam adds the rest.</p>
      </div>
      {!r.ok ? (
        <section className="rounded-lg border border-line bg-surface">
          <PageState kind="error" action={<RetryButton variant="secondary" />}>
            We could not load your coursework. Check your connection and try again.
          </PageState>
        </section>
      ) : r.data.items.length ? (
        <div className="grid gap-4 lg:grid-cols-2">
          {r.data.items.map((c) => (
            <section key={c.course.id} className="flex flex-col gap-3 rounded-lg border border-line bg-surface p-4 sm:p-5">
              <div className="flex items-baseline gap-2">
                <h2 className="flex-1 text-h4 text-ink">{`${c.course.code} · ${c.course.title}`}</h2>
                <span className="font-mono text-h4 text-ink tabular-nums">{`${marks(c.ca ?? 0)} of ${c.caTotal}`}</span>
              </div>
              <ul className="flex flex-col divide-y divide-line">
                {c.lines.map((l) => (
                  <li key={l.title} className="flex flex-wrap items-center gap-2 py-2 text-body">
                    <span className="flex-1 text-ink">{l.title}</span>
                    {l.tag ? <Badge tone={l.tag === "Not submitted" || l.tag === "Not attempted" ? "danger" : "neutral"}>{l.tag}</Badge> : null}
                    <span className="font-mono text-ink-2 tabular-nums">{l.mark != null ? `${marks(l.mark)}/${marks(l.totalMarks)} → ${marks(l.counts)} of ${marks(l.weight)}` : `– of ${marks(l.weight)}`}</span>
                  </li>
                ))}
              </ul>
              <p className="text-body-sm text-ink-2">{c.sentToResults ? "Sent to your results: this CA is on your score sheet." : c.complete ? "Complete. Your lecturer sends it to your results." : "Some work is not marked yet. Your total is out of the full CA when all are in."}</p>
            </section>
          ))}
        </div>
      ) : (
        <section className="rounded-lg border border-line bg-surface">
          <PageState kind="empty" title="No coursework yet">Marks appear here once your lecturers release them.</PageState>
        </section>
      )}
    </StudentFrame>
  );
}
