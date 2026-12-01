import type { Metadata } from "next";
import { apiGet } from "@/lib/api/server";
import { activeRole, canRunSemesters } from "@/lib/active-role";
import { expectSession } from "@/lib/guard";
import type { CopyReview, NextForm, PromotionException, PromotionPreview } from "@/lib/types-b11";
import { LoadFailed } from "@/components/staff/load-state";
import { BackToSessions } from "@/components/semester/close";
import { closeHref } from "@/components/semester/cycle";
import { ConfirmStep, CopyStep, DatesStep, DoneStep, PromotionStep, WizardHead, type Step } from "@/components/semester/next";
import { ButtonLink } from "@/components/ui/button";
import { PageState } from "@/components/ui/page-state";

export const metadata: Metadata = { title: "Start the next session" };

const SIZE = 25;
const str = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");

/**
 * B11 next-session wizard: 1 dates (the fee read-only) → 2 copy review → 3 promotion preview → 4 confirm, then the result with
 * the undo. One API call per step. `?step=` picks the step, `?sessionId=` is the draft session once step 1 has saved it.
 */
export default async function NextSessionPage({ searchParams }: PageProps<"/staff/academic-setup/sessions/next">) {
  const sp = await searchParams;
  const role = await activeRole();
  const canAct = canRunSemesters(role);
  const want = str(sp.step);
  const step: Step | "done" = want === "copy" || want === "promotion" || want === "confirm" || want === "done" ? want : "dates";
  const sessionId = str(sp.sessionId);

  // ---- 1 Dates (and the first visit: is the session ready to move on?)
  if (step === "dates" || !sessionId) {
    const form = await apiGet<NextForm>("/academic/sessions/next").then(expectSession);
    if (!form.ok) return <LoadFailed result={form} what="the next session" />;
    const f = form.data;
    if (!f.canStart && !f.draft) {
      const second = f.from?.semesters.find((x) => x.number === 2);
      return (
        <>
          <BackToSessions />
          <section className="rounded-lg border border-line bg-surface">
            <PageState kind="empty" icon="lock" headingLevel={1} title="The next session cannot start yet" action={second && second.status !== "CLOSED" ? <ButtonLink href={closeHref(second.id)}>Go to the 2nd semester&apos;s close</ButtonLink> : <ButtonLink href="/staff/academic-setup/sessions" variant="secondary">Back to sessions</ButtonLink>}>
              {f.reason ?? "Close the active session's 2nd semester first."}
            </PageState>
          </section>
        </>
      );
    }
    const name = f.draft?.name ?? f.suggestedName;
    return (
      <>
        <WizardHead step="dates" sessionId={f.draft?.id ?? null} title={`Start ${name}`} subtitle={`After ${f.from.name}. Set the dates first; nothing changes for students until you confirm at the end.`} />
        <DatesStep form={f} canAct={canAct} />
      </>
    );
  }

  // ---- after the start (or on a step once the promotion is applied): the result with the undo
  const promo = await apiGet<PromotionPreview>(`/academic/sessions/${sessionId}/promotion?page=0&size=${step === "promotion" ? SIZE : 1}`).then(expectSession);
  if (!promo.ok) return <LoadFailed result={promo} what="the promotion" />;
  const p = promo.data;
  if (step === "done" || p.applied?.status === "APPLIED") {
    if (!p.applied) {
      return (
        <>
          <BackToSessions />
          <section className="rounded-lg border border-line bg-surface">
            <PageState kind="empty" icon="hourglass_empty" headingLevel={1} title={`The promotion into ${p.session.name} is not applied`} action={<ButtonLink href={`/staff/academic-setup/sessions/next?step=promotion&sessionId=${sessionId}`}>Preview the promotion</ButtonLink>}>
              Either {p.session.name} has not started yet or its promotion was undone. Check the preview and confirm to apply it.
            </PageState>
          </section>
        </>
      );
    }
    return <DoneStep key={`${p.applied.id}-${p.applied.status}`} sessionId={sessionId} sessionName={p.session.name} fromName={p.from.name} promotion={p.applied} canAct={canAct} />;
  }

  const head = (s: Step, subtitle: string) => <WizardHead step={s} sessionId={sessionId} title={`Start ${p.session.name}`} subtitle={subtitle} />;

  // ---- 2 Copy review
  if (step === "copy") {
    const review = await apiGet<CopyReview>(`/academic/sessions/${sessionId}/copy-review`).then(expectSession);
    if (!review.ok) return <LoadFailed result={review} what="the copy review" />;
    return (
      <>
        {head("copy", `What ${p.session.name} has from ${p.from.name}. Fix anything that needs attention on Staffing; nothing here stops the start.`)}
        <CopyStep review={review.data} />
      </>
    );
  }

  // ---- 3 Promotion preview: the API pages the exceptions; a search reads them all and pages the matches here
  if (step === "promotion") {
    const q = str(sp.q).trim();
    const page = Math.max(0, Number(str(sp.page)) || 0);
    let shown: PromotionPreview = p;
    if (q) {
      const all: PromotionException[] = [];
      for (let i = 0; i * 100 < p.exceptionsTotal; i++) {
        const r = await apiGet<PromotionPreview>(`/academic/sessions/${sessionId}/promotion?page=${i}&size=100`);
        if (!r.ok) return <LoadFailed result={r} what="the promotion" />;
        all.push(...r.data.exceptions);
      }
      const needle = q.toLowerCase();
      const hits = all.filter((x) => `${x.fullName} ${x.matricNumber} ${x.programme}`.toLowerCase().includes(needle));
      shown = { ...p, exceptions: hits.slice(page * SIZE, page * SIZE + SIZE), page, size: SIZE, exceptionsTotal: hits.length };
    } else if (page) {
      const r = await apiGet<PromotionPreview>(`/academic/sessions/${sessionId}/promotion?page=${page}&size=${SIZE}`);
      if (!r.ok) return <LoadFailed result={r} what="the promotion" />;
      shown = r.data;
    }
    return (
      <>
        {head("promotion", `Who moves up, stays or graduates when ${p.session.name} starts, from each student's latest published results in ${p.from.name}.`)}
        <PromotionStep p={shown} q={q} undone={sp.undone === "1"} />
      </>
    );
  }

  // ---- 4 Confirm
  const review = await apiGet<CopyReview>(`/academic/sessions/${sessionId}/copy-review`);
  return (
    <>
      {head("confirm", "Read what happens, tick the box and start.")}
      <ConfirmStep sessionId={sessionId} sessionName={p.session.name} fromName={p.from.name} counts={p.counts} attention={review.ok ? review.data.needsAttentionCount : 0} canAct={canAct} canStart={p.canStart} reason={p.reason} />
    </>
  );
}
