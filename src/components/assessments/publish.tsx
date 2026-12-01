"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { marks } from "@/lib/b8";
import { messageOf } from "@/lib/api/client";
import { useAction } from "@/lib/use-action";
import type { Assessment } from "@/lib/types-b8";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";

/** AB-04 / AB-05b publish with a confirm; AB-04b "Cannot publish yet" lists what to fix, each question linked to its edit. */
export function PublishButton({ a }: { a: Assessment }) {
  const router = useRouter();
  const act = useAction();
  const [open, setOpen] = useState(false);
  const [problems, setProblems] = useState<string[] | null>(null);
  const questions = a.quiz?.questions ?? [];
  const groups = a.assignment?.groups ?? [];
  const without = a.assignment?.groupsWithoutFacilitator ?? [];

  async function publish() {
    const r = await act.run<Assessment>("pub", "POST", `/assessments/${a.id}/publish`);
    setOpen(false);
    if (r.ok) {
      router.push(`/staff/assessments/${a.id}?published=1`);
      router.refresh();
      return;
    }
    const list = (r.error as { problems?: string[] }).problems;
    setProblems(list?.length ? list : [messageOf(r.error)]);
  }

  /** "Question 7 has no right answer marked" → a link that opens question 7's edit. */
  function problemLine(p: string) {
    const n = Number(p.match(/^Question (\d+)/)?.[1]);
    const q = n ? questions[n - 1] : undefined;
    return q ? (
      <>
        {p}.{" "}
        <Link href={`/staff/assessments/${a.id}?question=${q.id}`} className="font-semibold text-brand hover:underline">
          {`Open question ${n}`}
        </Link>
      </>
    ) : (
      `${p}.`
    );
  }

  return (
    <>
      <Button leadingIcon="send" onClick={() => setOpen(true)}>
        Publish
      </Button>
      {problems ? (
        <div className="basis-full">
          <Banner tone="danger" title="Cannot publish yet">
            <ul className="list-disc pl-5">
              {problems.map((p) => (
                <li key={p}>{problemLine(p)}</li>
              ))}
            </ul>
          </Banner>
        </div>
      ) : null}
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        icon="send"
        iconClassName="text-brand"
        title={`Publish ${a.title}?`}
        actions={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button loading={act.busy === "pub"} onClick={publish}>
              Publish
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-2 text-left">
          <p>{`Opens ${a.opensAtLabel ?? "–"} · ${a.kind === "QUIZ" ? "closes" : "due"} ${a.closesAtLabel ?? "–"}.`}</p>
          {a.kind === "QUIZ" ? (
            <p>{`${questions.length} question${questions.length === 1 ? "" : "s"} · ${marks(a.totalMarks)} marks${a.quiz?.timeLimitMinutes ? ` · ${a.quiz.timeLimitMinutes} minutes` : ""} · ${a.quiz?.attemptLimit ?? 1} attempt${a.quiz?.attemptLimit === 1 ? "" : "s"}.`}</p>
          ) : (
            <p>{`${groups.reduce((s, g) => s + g.students, 0)} students in ${groups.length} centre group${groups.length === 1 ? "" : "s"}; ${groups.length - without.length} facilitator${groups.length - without.length === 1 ? " is" : "s are"} told, marking due ${a.assignment?.markingDueOn ?? "7 days after the due date"}.`}</p>
          )}
          <p>Students registered for {a.course.code} are told by email and in the app when it opens.</p>
          {without.length ? <p className="font-semibold text-warning-ink">{`No facilitator for ${without.join(", ")}: you mark that group yourself, or ask the ODeL office to name one on Staffing.`}</p> : null}
          <p>Once students start, the questions, time limit and attempts are fixed.</p>
        </div>
      </Dialog>
    </>
  );
}
