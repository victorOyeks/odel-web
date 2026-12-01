import type { Metadata } from "next";
import { apiGet } from "@/lib/api/server";
import { expectSession } from "@/lib/guard";
import { fileSize, lagosLabel } from "@/lib/b8";
import type { Assessment, OriginalityReport, SubmissionDetail } from "@/lib/types-b8";
import { OriginalityCard, RubricMarking } from "@/components/assessments/marking";
import { PageHeader } from "@/components/shell/page-header";
import { Facts } from "@/components/b7/bits";
import { Card, LoadFailed } from "@/components/staff/load-state";
import { Badge } from "@/components/ui/badge";
import { Icon } from "@/components/ui/icon";
import { TextLink } from "@/components/ui/nav-bits";

export const metadata: Metadata = { title: "Mark a submission" };

/** MK-02 / MK-02b mark a submission: the file (10-minute link), receipt, rubric and feedback; MK-03 originality beside it. */
export default async function MarkSubmission({ params }: PageProps<"/staff/assessments/submissions/[submissionId]">) {
  const { submissionId } = await params;
  const r = await apiGet<SubmissionDetail>(`/assessments/submissions/${submissionId}`).then(expectSession);
  if (!r.ok) return <LoadFailed result={r} what="this submission" />;
  const s = r.data;
  const [assessment, report] = await Promise.all([apiGet<Assessment>(`/assessments/${s.assessment.id}`), apiGet<OriginalityReport>(`/assessments/submissions/${submissionId}/originality`)]);
  const can = assessment.ok ? assessment.data.can : null;
  const canMark = !!can?.mark;
  const lecturer = !!can?.release;
  const listHref = `/staff/assessments/${s.assessment.id}/submissions?filter=NOT_MARKED`;
  return (
    <>
      <TextLink href={`/staff/assessments/${s.assessment.id}/submissions`} className="-mb-3 w-fit text-body-sm">
        {`← ${s.assessment.title} submissions`}
      </TextLink>
      <PageHeader
        title={s.student.fullName}
        subtitle={
          <span className="flex flex-wrap items-center gap-2">
            <span>{`${s.student.matricNumber}${s.student.centreName ? ` · ${s.student.centreName}` : ""} · ${s.assessment.title}`}</span>
            {s.late ? <Badge tone="warning">Late</Badge> : null}
            {s.status === "RELEASED" ? <Badge tone="brand">Released</Badge> : s.mark != null ? <Badge tone="success">Marked</Badge> : <Badge tone="info">Not marked</Badge>}
          </span>
        }
      />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] xl:items-start">
        <div className="flex flex-col gap-6">
          <Card title="The work">
            {s.file ? (
              <a href={s.file.url} target="_blank" rel="noreferrer" className="flex items-center gap-3 rounded-md border border-line p-3 hover:border-brand">
                <Icon name={s.file.fileName.toLowerCase().endsWith(".pdf") ? "picture_as_pdf" : "description"} size={32} className="text-brand" />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-label-lg text-ink">{s.file.fileName}</span>
                  <span className="text-body-sm text-ink-2">{`${fileSize(s.file.sizeBytes)} · opens in a new tab (the link lasts 10 minutes; reload the page for a new one)`}</span>
                </span>
                <Icon name="open_in_new" className="text-icon-2" />
              </a>
            ) : (
              <p className="text-body text-ink-2">The file is not available.</p>
            )}
            <Facts
              items={[
                { label: "Submitted", value: s.submittedAtLabel ?? lagosLabel(s.submittedAt) },
                { label: "Version", value: String(s.version) },
                { label: "Receipt", value: <span className="font-mono">{s.receiptCode}</span> },
                ...(s.markedBy ? [{ label: "Marked by", value: s.markedBy }] : []),
              ]}
            />
          </Card>
          {report.ok ? <OriginalityCard submissionId={s.id} report={report.data} canDecide={lecturer} /> : null}
        </div>
        <RubricMarking key={`${s.id}-${s.finalMark ?? "x"}-${s.status}`} s={s} canMark={canMark} nextHref={listHref} />
      </div>
    </>
  );
}
