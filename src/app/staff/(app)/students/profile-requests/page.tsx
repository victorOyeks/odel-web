import type { Metadata } from "next";
import { apiGet } from "@/lib/api/server";
import { expectSession } from "@/lib/guard";
import type { ProfileRequestList } from "@/lib/types-b3";
import { PageHeader } from "@/components/shell/page-header";
import { ProfileRequests } from "@/components/profile/review";
import { EmptyCard, LoadFailed } from "@/components/staff/load-state";
import { StatCard, StatGrid, qs } from "@/components/staff-b2/bits";
import { activeRole } from "@/components/staff-b2/reg-tabs";
import { ButtonLink } from "@/components/ui/button";
import { FilterSelect, SearchBox } from "@/components/ui/fields";
import { LiveSearchForm } from "@/components/ui/live-search";
import { ChipLinks, Pager } from "@/components/ui/nav-bits";

export const metadata: Metadata = { title: "Profile requests" };

const str = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");

/** The ODeL office's review of students' corrections (name, date of birth, gender) and photos (api-b3-profile §5). */
export default async function ProfileRequestsPage({ searchParams }: PageProps<"/staff/students/profile-requests">) {
  const sp = await searchParams;
  const role = await activeRole();
  const f = { status: str(sp.status) || "PENDING", kind: str(sp.kind), q: str(sp.q) };
  const page = Math.max(0, Number(str(sp.page)) || 0);
  // 25 a page; the counts and the search are over every request, not just this page.
  const r = await apiGet<ProfileRequestList>(`/students/profile-requests?${qs(f, { size: "25", page: String(page) })}`).then(expectSession);
  if (!r.ok) return <LoadFailed result={r} what="the profile requests" />;
  const d = r.data;
  const chip = (kind: string) => `/staff/students/profile-requests?${qs({ status: f.status === "PENDING" ? "" : f.status, q: f.q, kind })}`;
  return (
    <>
      <PageHeader title="Profile requests" subtitle="Students ask to correct their name, date of birth or gender, or to change their photo. Oldest first: reply within 2 working days." />
      <StatGrid>
        <StatCard icon="hourglass_top" label="Waiting" value={d.counts.pending} />
        <StatCard icon="badge" label="Corrections" value={d.counts.corrections} sub="waiting" />
        <StatCard icon="photo_camera" label="Photos" value={d.counts.photos} sub="waiting" />
      </StatGrid>
      <ChipLinks
        label="Kind of request"
        active={f.kind || "all"}
        chips={[
          { key: "all", label: "All", href: chip("") },
          { key: "CORRECTION", label: "Corrections", href: chip("CORRECTION") },
          { key: "PHOTO", label: "Photos", href: chip("PHOTO") },
        ]}
      />
      <LiveSearchForm action="/staff/students/profile-requests" label="Filter requests" className="flex flex-col gap-2 md:flex-row md:flex-wrap md:items-center">
        {f.kind ? <input type="hidden" name="kind" value={f.kind} /> : null}
        <SearchBox defaultValue={f.q} placeholder="Name or matric number" label="Search requests" />
        <FilterSelect label="Show" name="status" defaultValue={f.status}>
          <option value="PENDING">Waiting for a decision</option>
          <option value="APPROVED">Approved</option>
          <option value="DECLINED">Declined</option>
          <option value="WITHDRAWN">Withdrawn by the student</option>
          <option value="ALL">Everything</option>
        </FilterSelect>
      </LiveSearchForm>
      {d.total > d.size ? <Pager page={d.page} size={d.size} total={d.total} href={(p) => `/staff/students/profile-requests?${qs(f, p ? { page: String(p) } : {})}`} noun="requests" /> : null}
      <ProfileRequests
        items={d.items}
        selectedId={str(sp.id) || null}
        canDecide={role === "ODEL_ADMIN"}
        empty={
          <EmptyCard
            title={f.status === "PENDING" && !f.q ? "Nothing waiting" : "No requests match"}
            icon="badge"
            action={f.status !== "PENDING" || f.kind || f.q ? <ButtonLink href="/staff/students/profile-requests" variant="secondary">Show what is waiting</ButtonLink> : undefined}
          >
            {f.status === "PENDING" && !f.q ? "New requests appear here, and you get a bell notification for each." : "Try another filter or search."}
          </EmptyCard>
        }
      />
    </>
  );
}
