import type { Metadata } from "next";
import { apiGet } from "@/lib/api/server";
import { expectSession } from "@/lib/guard";
import type { Broadsheet, Inbox, ResultsSettings, SheetList } from "@/lib/types-b6";
import type { Structure } from "@/lib/types-b1";
import { DownloadButton } from "@/components/b7/client-bits";
import { gp, GRADE_TONE, SHEET_TONE } from "@/lib/b6";
import { activeRole } from "@/components/staff-b2/reg-tabs";
import { PageHeader } from "@/components/shell/page-header";
import { EmptyCard, LoadFailed } from "@/components/staff/load-state";
import { Badge } from "@/components/ui/badge";
import { FilterSelect, SearchBox } from "@/components/ui/fields";
import { Icon } from "@/components/ui/icon";
import { LiveSearchForm } from "@/components/ui/live-search";
import { Pager, TextLink } from "@/components/ui/nav-bits";
import { BulkApprove, ReturnSheets } from "@/components/results/approvals";
import { nextAfter } from "@/components/results/inbox";
import { ResultsTabs } from "@/components/results/tabs";
import { Flash } from "@/components/results/flash";

export const metadata: Metadata = { title: "Broadsheet" };
const SIZE = 25;

/** RS-09 department broadsheet (HOD: approve or return the department) · RS-09c final level with graduation · RS-09d read-only · B10: one programme, as Excel and PDF. */
export default async function BroadsheetPage({ searchParams }: PageProps<"/staff/results/broadsheet">) {
  const sp = await searchParams;
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  const role = await activeRole();
  const [sheets, structure] = await Promise.all([apiGet<SheetList>("/results/sheets").then(expectSession), apiGet<Structure>("/academic/structure")]);
  const depts = sheets.ok ? [...new Map(sheets.data.items.filter((s) => s.department).map((s) => [s.department!.id, s.department!])).values()] : [];
  const departmentId = one("departmentId") || depts[0]?.id || "";
  const level = one("level") || "200";
  const deptProgrammes = structure.ok ? structure.data.faculties.flatMap((f) => f.departments.filter((dp) => dp.id === departmentId).flatMap((dp) => dp.programmes)) : [];
  const programmeId = deptProgrammes.some((p) => p.id === one("programmeId")) ? one("programmeId") : "";
  const programme = deptProgrammes.find((p) => p.id === programmeId);
  const which = programmeId ? `programmeId=${programmeId}&level=${level}` : `departmentId=${departmentId}&level=${level}`;
  const q = one("q").trim().toLowerCase();
  const page = Number(one("page")) || 0;
  if (!departmentId) return <EmptyCard title="No departments with results yet" icon="article">Broadsheets appear when result sheets exist this semester.</EmptyCard>;
  const [r, inbox, settings] = await Promise.all([
    apiGet<Broadsheet>(`/results/broadsheet?${which}`).then(expectSession),
    role === "HOD" || role === "DEAN" ? apiGet<Inbox>("/results/approvals") : null,
    apiGet<ResultsSettings>("/results/settings"),
  ]);
  if (!r.ok) return <LoadFailed result={r} what="the broadsheet" />;
  const d = r.data;
  const group = inbox?.ok ? inbox.data.groups.find((g) => g.department?.id === departmentId) : undefined;
  const rows = d.students.filter((s) => !q || `${s.fullName} ${s.matricNumber} ${s.centre ?? ""} ${s.flags.join(" ")}`.toLowerCase().includes(q));
  const shown = rows.slice(page * SIZE, page * SIZE + SIZE);
  const qs = (p: number) => `/staff/results/broadsheet?${new URLSearchParams({ departmentId, level, ...(programmeId ? { programmeId } : {}), ...(one("q") ? { q: one("q") } : {}), ...(p ? { page: String(p) } : {}) })}`;
  const c = d.cards;
  const cards: [string, string, string][] = [
    ["Students", c.students.toLocaleString("en-NG"), `${d.level ?? level}L`],
    ["Courses in", `${c.coursesIn} of ${c.coursesTotal}`, c.coursesIn < c.coursesTotal ? `${c.coursesTotal - c.coursesIn} still with lecturers` : "every sheet submitted"],
    ["Pass rate", c.passRate != null ? `${c.passRate}%` : "—", `${c.carryOvers} carry-over grade${c.carryOvers === 1 ? "" : "s"}`],
    ["On probation", String(c.probation), "CGPA below 1.00"],
    ...(c.eligibleToGraduate ? ([["Eligible to graduate", `${c.eligibleToGraduate.eligible} of ${c.eligibleToGraduate.of}`, "the Registry confirms"]] as [string, string, string][]) : []),
  ];
  return (
    <>
      <PageHeader
        title={`Broadsheet · ${programme?.name ?? d.department?.name ?? ""} ${d.level ?? level}L`}
        subtitle={`${d.semester?.label ?? ""}${d.students.some((s) => s.provisional) ? " · GPA and CGPA are provisional until results are published" : ""}`}
        actions={
          <div className="flex flex-wrap items-start gap-2">
            <DownloadButton path={`/results/broadsheet.xlsx?${which}`} label="Excel" />
            <DownloadButton path={`/results/broadsheet.pdf?${which}`} label="PDF" icon="picture_as_pdf" />
            <a href={`/api/v1/results/broadsheet.csv?departmentId=${departmentId}&level=${level}`} className="inline-flex min-h-12 items-center gap-1 px-2 text-label text-brand hover:underline md:min-h-10">
              <Icon name="download" size={20} /> Export (CSV)
            </a>
            {d.finalLevel ? (
              <a href={`/api/v1/results/graduation.csv?departmentId=${departmentId}&level=${level}`} className="inline-flex min-h-12 items-center gap-1 px-2 text-label text-brand hover:underline md:min-h-10">
                <Icon name="school" size={20} /> Export graduation list
              </a>
            ) : null}
          </div>
        }
      />
      <ResultsTabs active="broadsheet" />
      <Flash sp={sp} />
      {role === "DEAN" ? <TextLink href="/staff/results/summary">← Back to the faculty summary</TextLink> : null}
      <LiveSearchForm action="/staff/results/broadsheet" label="Choose a broadsheet" className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
        <FilterSelect label="Department" name="departmentId" defaultValue={departmentId}>
          {depts.map((x) => (
            <option key={x.id} value={x.id}>
              {x.name}
            </option>
          ))}
        </FilterSelect>
        {deptProgrammes.length ? (
          <FilterSelect label="Programme" name="programmeId" defaultValue={programmeId}>
            <option value="">Whole department</option>
            {deptProgrammes.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </FilterSelect>
        ) : null}
        <FilterSelect label="Level" name="level" defaultValue={level}>
          {["100", "200", "300", "400"].map((l) => (
            <option key={l} value={l}>{`${l}L`}</option>
          ))}
        </FilterSelect>
        <SearchBox placeholder="Name, matric number or flag" label="Search students" defaultValue={one("q")} />
      </LiveSearchForm>
      <div className={`grid grid-cols-2 gap-3 ${cards.length === 5 ? "lg:grid-cols-5" : "lg:grid-cols-4"}`}>
        {cards.map(([k, v, sub]) => (
          <div key={k} className="flex flex-col gap-1 rounded-lg border border-line bg-surface p-4">
            <span className="text-body-sm text-ink-2">{k}</span>
            <span className="text-h2 text-ink">{v}</span>
            <span className="text-body-sm text-ink-2">{sub}</span>
          </div>
        ))}
      </div>
      {group ? (
        <section className="flex flex-col gap-3 rounded-lg border-2 border-brand bg-surface p-4 sm:flex-row sm:items-center">
          <p className="flex-1 text-body text-ink">{`${group.sheets.length} course sheet${group.sheets.length === 1 ? " is" : "s are"} waiting for you here · ${group.summary}`}</p>
          <ReturnSheets sheets={group.sheets.map((s) => ({ id: s.id, code: s.course.code, lecturer: s.lecturer }))} buttonLabel="Return…" />
          <BulkApprove semesterId={d.semester?.id ?? (inbox?.ok ? inbox.data.semester?.id : undefined) ?? ""} departmentId={departmentId} label={d.department?.name ?? "the department"} count={group.sheets.length} students={group.students} next={nextAfter(settings.ok ? settings.data : null, inbox?.ok ? inbox.data.step : undefined)} />
        </section>
      ) : null}
      <div className="flex flex-wrap gap-2">
        {d.courses.map((x) => (
          <Badge key={x.id} tone={SHEET_TONE[x.status]}>{`${x.code} · ${x.statusLabel}`}</Badge>
        ))}
      </div>
      {d.students.length ? (
        <>
          <div className="overflow-x-auto rounded-lg border border-line bg-surface">
            <table className="w-full border-collapse text-left">
              <caption className="sr-only">{`Broadsheet ${d.department?.name ?? ""} ${d.level}L`}</caption>
              <thead className="bg-subtle text-label-sm text-ink-2">
                <tr>
                  <th scope="col" className="sticky left-0 h-10 bg-subtle px-3 font-semibold">Student</th>
                  {d.courses.map((x) => (
                    <th key={x.id} scope="col" className="h-10 px-3 text-right font-mono font-semibold whitespace-nowrap">{`${x.code} (${x.units})`}</th>
                  ))}
                  <th scope="col" className="h-10 px-3 text-right font-semibold">Units</th>
                  <th scope="col" className="h-10 px-3 text-right font-semibold">GPA</th>
                  <th scope="col" className="h-10 px-3 text-right font-semibold">CGPA</th>
                  <th scope="col" className="h-10 min-w-[200px] px-3 font-semibold">Flags</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((s) => (
                  <tr key={s.studentId} className="border-t border-line">
                    <th scope="row" className="sticky left-0 bg-surface px-3 py-2 text-left font-normal">
                      <span className="block text-body whitespace-nowrap text-ink">{s.fullName}</span>
                      <span className="block font-mono text-body-sm whitespace-nowrap text-ink-2">{s.matricNumber}</span>
                    </th>
                    {d.courses.map((x) => {
                      const cell = s.cells.find((y) => y.courseId === x.id);
                      return (
                        <td key={x.id} className="px-3 py-2 text-right whitespace-nowrap">
                          {cell?.grade ? (
                            <span className="inline-flex items-center gap-1">
                              <span className="font-mono text-body text-ink">{cell.total ?? ""}</span>
                              <Badge tone={GRADE_TONE(cell.grade)}>{cell.grade}</Badge>
                            </span>
                          ) : cell?.missing ? (
                            <Badge tone="warning">Pending</Badge>
                          ) : (
                            <span className="text-ink-3">—</span>
                          )}
                        </td>
                      );
                    })}
                    <td className="px-3 py-2 text-right font-mono text-body">{s.units}</td>
                    <td className="px-3 py-2 text-right font-mono text-body">{gp(s.gpa)}</td>
                    <td className="px-3 py-2 text-right font-mono text-body">{gp(s.cgpa)}</td>
                    <td className="px-3 py-2">
                      <span className="flex flex-wrap gap-1">
                        {s.flags.length ? s.flags.map((f) => <Badge key={f} tone={f.startsWith("Eligible") ? "success" : f.startsWith("Probation") || f.startsWith("Not eligible") ? "danger" : "warning"}>{f}</Badge>) : <span className="text-ink-3">—</span>}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pager page={page} size={SIZE} total={rows.length} href={qs} noun="students" />
        </>
      ) : (
        <EmptyCard title={`No ${level}L students in this department`} icon="article">
          Choose another level or department. Students appear once their course sheets exist.
        </EmptyCard>
      )}
    </>
  );
}
