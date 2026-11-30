import type { Metadata } from "next";
import { apiGet } from "@/lib/api/server";
import { expectSession } from "@/lib/guard";
import { one, qs } from "@/lib/b7";
import type { CentreStudentList, ListFilter } from "@/lib/types-b7";
import { CentreHeader, CentreLoadFailed, CentreTabs, centreContext } from "@/components/centre/context";
import { StudentTable } from "@/components/centre/students";
import { Updated } from "@/components/b7/client-bits";
import { FilterSelect, SearchBox } from "@/components/ui/fields";
import { LiveSearchForm } from "@/components/ui/live-search";
import { ChipLinks } from "@/components/ui/nav-bits";

export const metadata: Metadata = { title: "Students at the centre" };

const FILTER_KEYS = ["q", "programmeId", "level", "registration", "fee", "activity"] as const;

/** CD-02 students (live search; programme, level, registration, fee and activity filters; attendance; 25 a page), CD-02c ticked, CD-02b export. */
export default async function CentreStudents({ searchParams }: PageProps<"/staff/centre/students">) {
  const sp = await searchParams;
  const cc = await centreContext(sp);
  if (!cc.ok) return cc.page;
  const c = cc.ctx;
  const filter: ListFilter = Object.fromEntries(FILTER_KEYS.map((k) => [k, one(sp, k) || null]).filter(([, v]) => v));
  const sort = one(sp, "sort");
  const page = Number(one(sp, "page")) || 0;
  const res = await apiGet<CentreStudentList>(`/centre/centres/${c.centre.id}/students${qs({ ...filter, sort, page, size: 25 })}`).then(expectSession);
  if (!res.ok) return <CentreLoadFailed result={res} what="the students at your centre" />;
  const d = res.data;
  const base = "/staff/centre/students";
  const chip = (key: string, label: string, f: Record<string, string>) => ({ key, label, href: `${base}${qs({ ...(c.q ? { centre: c.centre.id } : {}), ...f })}` });
  const activeChip = filter.activity === "INACTIVE" && Object.keys(filter).length === 1 ? "inactive" : filter.fee === "NOT_PAID" && Object.keys(filter).length === 1 ? "notPaid" : filter.registration === "NOT_REGISTERED" && Object.keys(filter).length === 1 ? "notReg" : Object.keys(filter).length === 0 ? "all" : "";
  const filterLabel =
    filter.activity === "INACTIVE" ? "Inactive 14+ days"
    : filter.activity === "ACTIVE" ? "Active this week"
    : filter.fee === "NOT_PAID" ? "Not paid"
    : filter.fee === "PAID" ? "Fee paid"
    : filter.registration === "NOT_REGISTERED" ? "Not registered"
    : filter.registration === "REGISTERED" ? "Registered"
    : Object.keys(filter).length ? "Filtered"
    : "All students";
  return (
    <>
      <CentreHeader c={c} path={base} title="Students" subtitle={<span className="flex flex-wrap items-center gap-x-3">{c.centre.name || "Your centre"} · {d.counts.all.toLocaleString("en-NG")} students <Updated computedAt={d.activity.computedAt} /></span>} />
      <CentreTabs c={c} active="students" />
      <ChipLinks
        label="Quick filters"
        active={activeChip}
        chips={[
          chip("all", `All ${d.counts.all.toLocaleString("en-NG")}`, {}),
          chip("inactive", `Inactive 14+ days ${d.counts.inactive}`, { activity: "INACTIVE" }),
          chip("notPaid", `Not paid ${d.counts.notPaid}`, { fee: "NOT_PAID" }),
          chip("notReg", `Not registered ${d.counts.notRegistered}`, { registration: "NOT_REGISTERED" }),
        ]}
      />
      <LiveSearchForm action={base} label="Find a student" className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
        {c.q ? <input type="hidden" name="centre" value={c.centre.id} /> : null}
        <SearchBox placeholder="Name or matric number" label="Search students" defaultValue={one(sp, "q")} />
        <FilterSelect label="Programme" name="programmeId" defaultValue={one(sp, "programmeId")}>
          <option value="">All</option>
          {d.filters.programmes.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </FilterSelect>
        <FilterSelect label="Level" name="level" defaultValue={one(sp, "level")}>
          <option value="">All</option>
          {d.filters.levels.map((l) => (
            <option key={l} value={String(l)}>
              {l} level
            </option>
          ))}
        </FilterSelect>
        <FilterSelect label="Registration" name="registration" defaultValue={one(sp, "registration")}>
          <option value="">All</option>
          <option value="REGISTERED">Registered</option>
          <option value="NOT_REGISTERED">Not registered</option>
        </FilterSelect>
        <FilterSelect label="Fee" name="fee" defaultValue={one(sp, "fee")}>
          <option value="">All</option>
          <option value="PAID">Paid</option>
          <option value="NOT_PAID">Not paid</option>
          <option value="CONFIRMING">Confirming</option>
        </FilterSelect>
        <FilterSelect label="Activity" name="activity" defaultValue={one(sp, "activity")}>
          <option value="">All</option>
          <option value="ACTIVE">Active this week</option>
          <option value="INACTIVE">Inactive 14+ days</option>
        </FilterSelect>
        <FilterSelect label="Sort" name="sort" defaultValue={sort}>
          <option value="">Name</option>
          <option value="matric">Matric number</option>
          <option value="lastActive">Least active first</option>
          <option value="attendance">Lowest attendance first</option>
        </FilterSelect>
      </LiveSearchForm>
      <StudentTable key={JSON.stringify(filter)} d={d} centreId={c.centre.id} centreQ={c.q} filter={filter} filterLabel={filterLabel} canWrite={c.canWrite} page={page} hrefBase={base} sort={sort} />
    </>
  );
}
