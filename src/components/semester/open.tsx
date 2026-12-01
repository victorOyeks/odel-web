"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { OpenForm } from "@/lib/types-b11";
import { formatDate, formatWhen } from "@/lib/format";
import { useAction } from "@/lib/use-action";
import { PageHeader } from "@/components/shell/page-header";
import { Card } from "@/components/staff/load-state";
import { Banner } from "@/components/ui/banner";
import { Button, ButtonLink } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";
import { PageState } from "@/components/ui/page-state";
import { TextField } from "@/components/ui/text-field";
import { BackToSessions } from "./close";
import { closeHref } from "./cycle";

/** The platform fee, read-only: it comes from the university's fee settings (the provider's), never typed here. */
export function FeeLine({ label, note }: { label: string | null | undefined; note?: string }) {
  return (
    <div className="flex items-start gap-3 rounded-md bg-subtle p-3 sm:p-4">
      <Icon name="payments" className="mt-0.5 text-brand" />
      <div className="flex min-w-0 flex-col gap-0.5">
        <p className="text-body-sm text-ink-2">Platform fee per student</p>
        <p className="text-label-lg text-ink">{label ?? "Set in the fee settings"}</p>
        <p className="text-body-sm text-ink-2">{note ?? "It comes from the university's fee settings. Ask the provider if it must change."}</p>
      </div>
    </div>
  );
}

/** B11 open the 2nd semester: dates, the registration window, the fee (read-only), then confirm. */
export function OpenSecondView({ form, canAct, justOpened }: { form: OpenForm; canAct: boolean; justOpened: boolean }) {
  const router = useRouter();
  const sem = form.semester;
  const [d, setD] = useState({
    startsOn: sem.startsOn ?? "",
    endsOn: sem.endsOn ?? "",
    opensOn: form.registration?.opensOn ?? "",
    closesOn: form.registration?.closesOn ?? "",
    lateClosesOn: form.registration?.lateClosesOn ?? "",
  });
  const [asking, setAsking] = useState(false);
  const act = useAction();
  const f = act.fields;
  const set = (k: keyof typeof d) => (e: React.ChangeEvent<HTMLInputElement>) => setD((x) => ({ ...x, [k]: e.target.value }));

  async function open() {
    const r = await act.run<OpenForm>("open", "POST", `/academic/semesters/${sem.id}/open`, {
      startsOn: d.startsOn || null,
      endsOn: d.endsOn || null,
      registration: { opensOn: d.opensOn || null, closesOn: d.closesOn || null, lateClosesOn: d.lateClosesOn || null },
      confirm: true,
    });
    setAsking(false);
    if (r.ok) {
      router.replace(`/staff/academic-setup/sessions/semesters/${sem.id}/open?done=1`);
      router.refresh();
    }
  }

  if (!form.canOpen) {
    return (
      <>
        <BackToSessions />
        <section className="rounded-lg border border-line bg-surface">
          <PageState kind="empty" icon="lock" headingLevel={1} title={`${sem.label} cannot be opened here`} action={form.previous && form.previous.status === "OPEN" ? <ButtonLink href={closeHref(form.previous.id)}>Close the {form.previous.number === 1 ? "1st" : "2nd"} semester first</ButtonLink> : <ButtonLink href="/staff/academic-setup/sessions" variant="secondary">Back to sessions</ButtonLink>}>
            {form.reason ?? "Go back to Sessions & semesters to see what to do next."}
          </PageState>
        </section>
      </>
    );
  }

  const opened = !!form.openedAt;
  const feeNote = form.previousFee && form.fee && form.previousFee.amount === form.fee.amount ? `Same as the 1st semester. It comes from the university's fee settings; ask the provider if it must change.` : undefined;

  if (!canAct) {
    return (
      <>
        <BackToSessions />
        <PageHeader title={sem.label} subtitle={opened ? `Opened ${formatWhen(form.openedAt!, true)}${form.openedByName ? ` by ${form.openedByName}` : ""}` : "Not opened yet"} />
        <Banner tone="info" title="You can view this page but not change it">The ODeL director opens the 2nd semester.</Banner>
        <Card title="Dates">
          <dl className="grid gap-3 sm:grid-cols-2">
            {[
              ["Starts", formatDate(sem.startsOn)],
              ["Ends", formatDate(sem.endsOn)],
              ["Registration opens", formatDate(form.registration?.opensOn)],
              ["Registration closes", formatDate(form.registration?.closesOn)],
            ].map(([k, v]) => (
              <div key={k} className="flex flex-col rounded-md bg-subtle p-3">
                <dt className="text-body-sm text-ink-2">{k}</dt>
                <dd className="text-label text-ink">{v}</dd>
              </div>
            ))}
          </dl>
          <FeeLine label={form.fee?.amountLabel} note={feeNote} />
        </Card>
      </>
    );
  }

  return (
    <>
      <BackToSessions />
      <PageHeader
        title={opened ? `${sem.label} dates` : `Open ${sem.label}`}
        subtitle={form.previous ? `${form.previous.label} ended ${formatDate(form.previous.endsOn)}. Set when the 2nd semester runs and when students register.` : undefined}
      />
      {justOpened ? (
        <Banner tone="success" title={`${sem.label} is open`}>
          Registration opens on {formatDate(form.registration?.opensOn)}. Students have been told by email and in the portal, with the dates and the fee. Carry-overs for courses that run this semester are on each student&apos;s list, ticked and locked.
        </Banner>
      ) : opened ? (
        <Banner tone="info" title={`Opened ${formatWhen(form.openedAt!, true)}${form.openedByName ? ` by ${form.openedByName}` : ""}`}>
          Saving again changes the dates. Students are told about the new dates.
        </Banner>
      ) : null}
      {act.error && !Object.keys(f).length ? <Banner tone="danger" title="Not saved">{act.error.message}</Banner> : null}
      {act.error && Object.keys(f).length ? <Banner tone="danger" title="Check the highlighted dates">{act.error.message}</Banner> : null}
      <form
        className="flex flex-col gap-6"
        onSubmit={(e) => {
          e.preventDefault();
          act.reset();
          setAsking(true);
        }}
      >
        <Card title="Semester dates">
          <div className="grid gap-3 sm:grid-cols-2">
            <TextField label="Starts" type="date" value={d.startsOn} onChange={set("startsOn")} error={f.startsOn} />
            <TextField label="Ends" type="date" value={d.endsOn} onChange={set("endsOn")} error={f.endsOn} />
          </div>
        </Card>
        <Card title="Registration window">
          <div className="grid gap-3 sm:grid-cols-2">
            <TextField label="Registration opens" type="date" value={d.opensOn} onChange={set("opensOn")} error={f["registration.opensOn"]} />
            <TextField label="Registration closes" type="date" value={d.closesOn} onChange={set("closesOn")} error={f["registration.closesOn"]} hint="Late registration needs coordinator approval after this date." />
            <TextField label="Late registration closes (optional)" type="date" value={d.lateClosesOn} onChange={set("lateClosesOn")} error={f["registration.lateClosesOn"]} />
          </div>
          <p className="text-body-sm text-ink-2">Registration opens on its own on the first day. Carry-overs for courses that run in the 2nd semester are on each student&apos;s list, ticked and locked; a 1st-semester course waits for the next 1st semester.</p>
        </Card>
        <Card title="Fee">
          <FeeLine label={form.fee?.amountLabel} note={feeNote} />
        </Card>
        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <ButtonLink href="/staff/academic-setup/sessions" variant="ghost">
            Cancel
          </ButtonLink>
          <Button type="submit" leadingIcon="lock_open" loading={act.busy === "open"}>
            {opened ? "Save the new dates" : `Open ${sem.label}`}
          </Button>
        </div>
      </form>
      <Dialog
        open={asking}
        onClose={() => setAsking(false)}
        icon="lock_open"
        iconClassName="text-brand"
        title={opened ? `Change the dates of ${sem.label}?` : `Open ${sem.label}?`}
        actions={
          <>
            <Button variant="ghost" onClick={() => setAsking(false)}>
              Cancel
            </Button>
            <Button onClick={open} loading={act.busy === "open"}>
              {opened ? "Save the new dates" : "Open the semester"}
            </Button>
          </>
        }
      >
        Registration opens on {formatDate(d.opensOn || null)} and closes on {formatDate(d.closesOn || null)}. Students are told by email and in the portal, with the dates and the {form.fee?.amountLabel ?? "platform"} fee.
      </Dialog>
    </>
  );
}
