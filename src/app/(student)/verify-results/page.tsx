import type { Metadata } from "next";
import { apiGet, getContext } from "@/lib/api/server";
import { formatDate } from "@/lib/format";
import type { DocumentCheck } from "@/lib/types-b10";
import { gp } from "@/lib/b6";
import { Logo } from "@/components/ui/logo";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/text-field";

export const metadata: Metadata = { title: "Check a document" };

/** Public check (no sign-in, TR-04): the code printed on a statement of result (ODR-7K2M-X9QP) or a transcript (TRN-7K2M-X9QP). */
export default async function VerifyResultsPage({ searchParams }: PageProps<"/verify-results">) {
  const sp = await searchParams;
  const code = typeof sp.code === "string" ? sp.code.trim().toUpperCase() : "";
  const [ctx, res] = await Promise.all([getContext(), code ? apiGet<DocumentCheck>(`/public/results/verify/${encodeURIComponent(code)}`) : null]);
  if (!ctx.ok) return null;
  const t = ctx.data.tenant;
  const d = res?.ok ? res.data : null;
  return (
    <div className="flex min-h-dvh flex-1 flex-col">
      <header className="bg-brand px-4 py-4 text-white sm:px-8">
        <div className="mx-auto flex max-w-2xl items-center gap-3">
          <Logo name={t.name} logoUrl={t.logoUrl} inverse className="h-10 w-11" />
          <div className="flex flex-col">
            <p className="text-label">{t.name}</p>
            <p className="text-body-sm">Statement and transcript check</p>
          </div>
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 px-4 py-8 sm:px-8 sm:py-12">
        <div className="flex flex-col gap-2">
          <h1 className="text-h2 text-ink">Check a statement or transcript</h1>
          <p className="text-body-lg text-ink-2">Enter the verification code printed on the statement of result or the transcript. You see what the university holds, so you can compare it with the paper.</p>
        </div>
        <form method="get" action="/verify-results" className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <TextField label="Verification code" name="code" defaultValue={code} placeholder="e.g. TRN-7K2M-X9QP" autoComplete="off" autoCapitalize="characters" className="sm:max-w-xs" inputClassName="font-mono uppercase" />
          <Button type="submit" size="lg">
            Check the code
          </Button>
        </form>
        {res && !res.ok ? (
          <Banner tone="danger" title={res.status === 404 ? "No document with this code" : "We could not check the code"}>
            {res.status === 404 ? res.error.message ?? "We could not find a document with this code. Check the code on the document." : "Check your connection and try again in a minute."}
          </Banner>
        ) : null}
        {d ? (
          <section className="flex flex-col gap-4 rounded-lg border border-line bg-surface p-5">
            <p className="flex items-center gap-2">
              <span className="rounded-full bg-brand px-3 py-1 text-label-sm tracking-wider text-white">{d.document === "TRANSCRIPT" ? "TRANSCRIPT" : "STATEMENT OF RESULT"}</span>
            </p>
            <Banner tone={d.current ? "success" : "warning"} title={d.message}>
              {d.current ? "The details below match the university's records." : "Ask the student for the amended statement and check its new code."}
            </Banner>
            <dl className="grid gap-3 sm:grid-cols-2">
              {[
                ["Student", d.student?.fullName ?? "—"],
                ["Matric number", d.student?.matricNumber ?? "—"],
                ["University", d.university ?? t.name],
                [d.document === "TRANSCRIPT" ? "Document" : "Semester", d.semester ?? "—"],
                ...(d.document === "TRANSCRIPT" ? [] : [["GPA", gp(d.gpa)]]),
                ["CGPA", gp(d.cgpa)],
                ["Issued", d.issuedAt ? formatDate(d.issuedAt.slice(0, 10)) : "—"],
                ["Code", code],
              ].map(([k, v]) => (
                <div key={k} className="flex flex-col rounded-md bg-subtle p-3">
                  <dt className="text-body-sm text-ink-2">{k}</dt>
                  <dd className={`text-label-lg text-ink ${k === "Code" || k === "Matric number" ? "font-mono" : ""}`}>{v}</dd>
                </div>
              ))}
            </dl>
          </section>
        ) : null}
      </main>
    </div>
  );
}
