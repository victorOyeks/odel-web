import type { Metadata } from "next";
import Link from "next/link";
import { apiGet } from "@/lib/api/server";
import { requireStudent } from "@/lib/student";
import type { MySlip, MyTimetable } from "@/lib/types-b5";
import type { MyOnlineExam } from "@/lib/types-b10";
import { OnlineExamCards } from "@/components/b10/online-exam";
import { StudentFrame } from "@/components/student/home";
import { Badge } from "@/components/ui/badge";
import { Banner } from "@/components/ui/banner";
import { ButtonLink } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { PageState } from "@/components/ui/page-state";
import { RetryButton } from "@/components/states/retry-button";

export const metadata: Metadata = { title: "Exams" };

const STATE: Record<string, [string, "success" | "info" | "warning" | "danger" | "neutral" | "brand"]> = {
  SEAT_TO_FOLLOW: ["Seat to follow", "neutral"],
  SEATED: ["Seat given", "success"],
  WRITING: ["Exam in progress", "info"],
  SAT: ["Sat", "neutral"],
  SUBMITTED: ["Submitted", "brand"],
  ABSENT: ["Missed", "danger"],
  NOT_ELIGIBLE: ["Not eligible", "danger"],
  MOVED: ["Moved", "info"],
  UPCOMING_MAKEUP: ["Make-up booked", "info"],
};

/** X-01 my exam timetable, X-03 the exam slip (PDF), E-22 not eligible. */
export default async function StudentExams() {
  const s = await requireStudent();
  const [r, slip, online] = await Promise.all([apiGet<MyTimetable>("/cbt/me/timetable"), apiGet<MySlip>("/cbt/me/slip"), apiGet<{ items: MyOnlineExam[] }>("/exam/online/exams")]);
  const onlineItems = online.ok ? online.data.items : [];
  const frame = (c: React.ReactNode) => (
    <StudentFrame tenant={s.tenant} profile={s.profile} idleSeconds={s.idleSeconds} active="exams" title="Exams">
      <div className="flex flex-col gap-1">
        <h1 className="text-h2 text-ink">Exams</h1>
        <p className="text-body text-ink-2">{r.ok && r.data.semester ? `${r.data.semester.label} · times are Lagos time` : "Your exam timetable and slip"}</p>
      </div>
      {c}
    </StudentFrame>
  );
  if (!r.ok)
    return frame(
      <section className="rounded-lg border border-line bg-surface">
        <PageState kind="error" action={<RetryButton variant="secondary" />}>
          We could not load your exams. Check your connection and try again.
        </PageState>
      </section>,
    );
  const d = r.data;
  const next = d.items.find((i) => i.next);
  const codes = slip.ok ? new Map(slip.data.rows.map((x) => [typeof x.course === "string" ? x.course.split(" · ")[0] : x.course.code, x.slipCode])) : new Map<string, string | null>();
  return frame(
    <>
      {d.notice ? (
        <Banner tone="warning" title="You cannot sit exams yet" action={<Link href="/payments">Pay the fee</Link>}>
          {d.notice}
        </Banner>
      ) : null}
      <OnlineExamCards items={onlineItems} />
      {d.items.length ? (
        <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_340px] xl:items-start">
          <ul className="flex flex-col gap-3">
            {d.items.map((x) => {
              const [label, tone] = STATE[x.state] ?? [x.state, "neutral"];
              // while she is writing the code stays here too: after a power cut or a move she signs in again with it
                  const code = x.mode === "CBT" && (x.state === "SEATED" || x.state === "WRITING") ? codes.get(x.course.code) : null;
              return (
                <li key={`${x.slotId}-${x.candidateId}`} className={`flex flex-col gap-2 rounded-lg border bg-surface p-4 ${x.next ? "border-2 border-brand" : "border-line"}`}>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="flex-1 text-label-lg text-ink">
                      <span className="font-mono">{x.course.code}</span> · {x.course.title}
                    </span>
                    {x.next ? <Badge tone="brand">Next</Badge> : null}
                    <Badge tone={tone}>{label}</Badge>
                  </div>
                  <p className="flex items-center gap-2 text-body text-ink">
                    <Icon name="event" size={20} className="text-icon-2" /> {x.label}
                    {x.kind === "MAKEUP" ? " · make-up" : x.kind === "SPECIAL" ? " · special sitting" : ""}
                  </p>
                  <p className="flex items-center gap-2 text-body text-ink-2">
                    <Icon name={x.mode === "CBT" ? "computer" : "edit_note"} size={20} className="text-icon-2" />
                    {x.mode === "CBT" ? "Computer-based" : "Paper"} · {x.centre ?? "Centre to follow"}
                    {x.room ? ` · ${x.room}` : ""} · {x.seatLabel}
                  </p>
                  {code ? (
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-md bg-subtle px-3 py-2">
                      <Icon name="key" size={20} className="text-icon-2" />
                      <span className="text-body text-ink-2">Slip code</span>
                      <span className="font-mono text-h4 tracking-wider whitespace-nowrap text-ink">{code}</span>
                      <span className="basis-full text-body-sm text-ink-2">Sign in at your seat with your matric number and this code. Keep it private.</span>
                    </div>
                  ) : null}
                  {x.state === "SUBMITTED" ? <p className="text-body-sm text-ink-2">{`${x.submittedLabel ?? "Submitted"} · receipt ${x.receiptCode ?? ""}`}</p> : null}
                  {x.state === "ABSENT" ? <p className="text-body-sm text-danger">{x.makeup ? `You missed it · make-up ${x.makeup.label}` : "You missed this exam. The exams unit may book you into a make-up; we will email you."}</p> : null}
                  {x.state === "NOT_ELIGIBLE" ? <p className="text-body-sm text-danger">No seat until you are eligible: pay this semester&apos;s fee (or finish your registration). Your slip follows within a day.</p> : null}
                  {x.state === "SEAT_TO_FOLLOW" ? <p className="text-body-sm text-ink-2">Your centre gives seats a few days before the exam. We email you your seat and slip code.</p> : null}
                </li>
              );
            })}
          </ul>
          <aside className="flex flex-col gap-3 rounded-lg border border-line bg-surface p-4">
            <h2 className="text-h4 text-ink">Exam slip</h2>
            {d.slip.available ? (
              <>
                <p className="text-body text-ink-2">Every exam this semester with its centre, room, seat and slip code. Bring it with your ID card.</p>
                <a href="/api/v1/cbt/me/slip.pdf" className="inline-flex h-12 items-center justify-center gap-2 rounded-md bg-brand px-4 text-label text-white hover:brightness-110">
                  <Icon name="download" /> Download slip (PDF)
                </a>
              </>
            ) : (
              <p className="text-body text-ink-2">{d.slip.reason ?? "Your slip is not ready yet."}</p>
            )}
            {next ? (
              <div className="flex flex-col gap-1 rounded-md bg-subtle p-3 text-body text-ink">
                <span className="text-label text-ink">On the day</span>
                <span className="text-ink-2">{`Arrive 30 minutes early at ${next.centre ?? "your centre"}. Sign-in opens an hour before; it closes 30 minutes after the start.`}</span>
              </div>
            ) : null}
            <ul className="flex flex-col gap-1 text-body-sm text-ink-2">
              <li>If the internet drops during the exam, keep going: your answers are saved on the computer.</li>
              <li>Your receipt code shows when you submit, and we email it to you.</li>
            </ul>
          </aside>
        </div>
      ) : onlineItems.length ? null : (
        <section className="rounded-lg border border-line bg-surface">
          <PageState kind="empty" icon="assignment" title="No exams on your timetable yet" action={<ButtonLink href="/registration" variant="secondary">Check your registration</ButtonLink>}>
            When the exams unit publishes your courses&apos; exams, they show here and we email you. Your seat and slip code follow once your centre gives seats.
          </PageState>
        </section>
      )}
    </>,
  );
}
