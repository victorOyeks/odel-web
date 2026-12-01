import type { Metadata } from "next";
import { apiGet } from "@/lib/api/server";
import { expectSession } from "@/lib/guard";
import { gp } from "@/lib/b6";
import { formatDate } from "@/lib/format";
import { dayTimeLabel, TRANSCRIPT_TONE } from "@/lib/b10";
import type { TranscriptDetail } from "@/lib/types-b10";
import { PageHeader } from "@/components/shell/page-header";
import { Card, LoadFailed } from "@/components/staff/load-state";
import { Facts } from "@/components/b7/bits";
import { RegistryActions } from "@/components/b10/transcripts";
import { Badge } from "@/components/ui/badge";
import { Banner } from "@/components/ui/banner";
import { Icon } from "@/components/ui/icon";
import { TextLink } from "@/components/ui/nav-bits";

export const metadata: Metadata = { title: "Transcript request" };

/** RX-02 check a request against the full record (earlier and platform semesters), RX-02b hold, RX-02d signed with its code. */
export default async function TranscriptCheck({ params }: PageProps<"/staff/transcripts/[id]">) {
  const { id } = await params;
  const r = await apiGet<TranscriptDetail>(`/results/transcripts/${encodeURIComponent(id)}`).then(expectSession);
  if (!r.ok) return <LoadFailed result={r} what="the transcript request" />;
  const d = r.data;
  const t = d.request;
  return (
    <>
      <div className="flex flex-col gap-1">
        <TextLink href="/staff/transcripts">← Transcripts</TextLink>
        <PageHeader title={`${t.number} · ${d.student.fullName}`} subtitle={`${d.student.matricNumber} · ${d.student.programme ?? ""} · ${d.covers ?? ""}`} actions={<Badge tone={TRANSCRIPT_TONE[t.status] ?? "neutral"}>{t.statusLabel}</Badge>} />
      </div>
      <RegistryActions d={d} />
      {t.status === "ON_HOLD" ? <Banner tone="warning" title={`On hold · ${t.holdReason ?? ""}`}>{t.holdMessage ?? "Release the hold when it is sorted, then sign."}</Banner> : null}
      {t.status === "REJECTED" ? <Banner tone="danger" title="Not issued">{t.rejectedReason}</Banner> : null}
      {t.status === "SIGNED" ? (
        <Banner
          tone="success"
          title={`Signed${t.signedBy ? ` for the Registrar by ${t.signedBy}` : ""}${t.signedAt ? ` · ${dayTimeLabel(t.signedAt)}` : ""}`}
          action={
            <a href={`/api/v1/results/transcripts/${t.id}/transcript.pdf`} className="inline-flex min-h-12 items-center gap-1 md:min-h-0">
              <Icon name="picture_as_pdf" size={20} /> Open the PDF
            </a>
          }
        >
          Verification code <span className="font-mono">{t.code}</span> · anyone can check it at /verify-results.
        </Banner>
      ) : (
        <p className="text-body-sm text-ink-2">The verification code is added when you sign.</p>
      )}
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_380px] xl:items-start">
        <div className="flex flex-col gap-4">
          {d.semesters.map((s) => (
            <Card key={s.label} title={`${s.label}${s.level ? ` · ${s.level} level` : ""}`} actions={<span className="text-body text-ink-2">{`GPA ${gp(s.gpa)} · CGPA ${gp(s.cgpa)}${s.source === "EARLIER" ? " · imported" : ""}`}</span>}>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left">
                  <caption className="sr-only">{s.label}</caption>
                  <thead className="bg-subtle text-label-sm text-ink-2">
                    <tr>
                      <th scope="col" className="h-9 px-3 font-semibold">Course</th>
                      <th scope="col" className="h-9 px-3 text-right font-semibold">Units</th>
                      <th scope="col" className="h-9 px-3 text-right font-semibold">Total</th>
                      <th scope="col" className="h-9 px-3 font-semibold">Grade</th>
                    </tr>
                  </thead>
                  <tbody>
                    {s.courses.map((c) => (
                      <tr key={c.code} className="border-t border-line">
                        <td className="px-3 py-2 text-body"><span className="font-mono">{c.code}</span> · {c.title}</td>
                        <td className="px-3 py-2 text-right font-mono text-body">{c.units}</td>
                        <td className="px-3 py-2 text-right font-mono text-body">{c.total ?? "–"}</td>
                        <td className="px-3 py-2 text-body">{c.grade ?? "–"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          ))}
          <p className="text-h4 text-ink">{`CGPA ${gp(d.cgpa)}`}</p>
        </div>
        <div className="flex flex-col gap-4">
          <Card title="Checks">
            <ul className="flex flex-col gap-2">
              {d.checks.map((c) => (
                <li key={c.label} className="flex items-start gap-2">
                  <Icon name={c.ok ? "check_circle" : "warning"} size={20} className={c.ok ? "text-success" : "text-warning"} />
                  <span className="flex flex-col">
                    <span className="text-body text-ink">{c.label}</span>
                    {c.note ? <span className="text-body-sm text-ink-2">{c.note}</span> : null}
                  </span>
                </li>
              ))}
            </ul>
          </Card>
          <Card title="The request">
            <Facts
              items={[
                { label: "Kind", value: t.typeLabel },
                { label: "Delivery", value: t.deliveryLabel ?? "Download (watermarked)" },
                ...(t.receiverName ? [{ label: "Receiver", value: t.receiverName }] : []),
                ...(t.receiverEmail ? [{ label: "Receiver's email", value: t.receiverEmail }] : []),
                ...(t.address ? [{ label: "Address", value: t.address }] : []),
                ...(t.purpose ? [{ label: "For", value: t.purpose }] : []),
                { label: "Fee", value: t.feeLabel },
                { label: "Asked", value: formatDate(t.createdAt.slice(0, 10)) },
              ]}
            />
          </Card>
        </div>
      </div>
    </>
  );
}
