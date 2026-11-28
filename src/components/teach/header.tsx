import "server-only";
import type { ReactNode } from "react";
import { apiGet } from "@/lib/api/server";
import { expectSession } from "@/lib/guard";
import type { Offering } from "@/lib/types-b3";
import { PageHeader } from "@/components/shell/page-header";
import { LoadFailed } from "@/components/staff/load-state";
import { Badge } from "@/components/ui/badge";
import { TabLinks } from "@/components/ui/nav-bits";
import { TextLink } from "@/components/ui/nav-bits";

export type CourseTab = "overview" | "content" | "students" | "announcements" | "settings";

/** Loads the course (offering) for a T-02 … T-08 page; null with the failure state when it cannot. */
export async function loadOffering(id: string): Promise<{ ok: true; o: Offering } | { ok: false; node: ReactNode }> {
  const r = await apiGet<Offering>(`/content/offerings/${id}`).then(expectSession);
  if (!r.ok) {
    if (r.status === 403)
      return {
        ok: false,
        node: <LoadFailed result={{ ok: false, status: 404, error: r.error }} what="this course" />,
      };
    return { ok: false, node: <LoadFailed result={r} what="this course" /> };
  }
  return { ok: true, o: r.data };
}

/** "CSC 201 · Content" with the course tabs (T-02 Overview, T-03 Content, T-07 Students, T-05 Announcements, T-08 Settings). */
export function CourseHeader({ o, tab, title, subtitle, actions }: { o: Offering; tab: CourseTab; title: string; subtitle?: ReactNode; actions?: ReactNode }) {
  const base = `/staff/teaching/${o.id}`;
  return (
    <>
      <TextLink href="/staff/teaching" className="-mb-3 w-fit text-body-sm">
        ← My courses
      </TextLink>
      <PageHeader
        title={`${o.course.code} · ${title}`}
        subtitle={
          <span className="flex flex-wrap items-center gap-2">
            <span>{subtitle ?? `${o.course.title} · ${o.semester.label}${o.lecturer ? ` · ${o.lecturer.fullName}` : ""}`}</span>
            {!o.canEdit ? <Badge tone="neutral">View only</Badge> : null}
          </span>
        }
        actions={actions}
      />
      <TabLinks
        label="Course"
        active={tab}
        tabs={[
          { key: "overview", label: "Overview", href: base },
          { key: "content", label: "Content", href: `${base}/content` },
          { key: "students", label: "Students", href: `${base}/students` },
          { key: "announcements", label: "Announcements", href: `${base}/announcements` },
          ...(o.canEdit ? [{ key: "settings", label: "Settings", href: `${base}/settings` }] : []),
        ]}
      />
    </>
  );
}
