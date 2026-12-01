import type { Metadata } from "next";
import Link from "next/link";
import { apiGet } from "@/lib/api/server";
import { expectSession } from "@/lib/guard";
import type { Group } from "@/lib/types-b9";
import { Updated } from "@/components/b7/client-bits";
import { PageHeader } from "@/components/shell/page-header";
import { EmptyCard, LoadFailed } from "@/components/staff/load-state";
import { ButtonLink } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";

export const metadata: Metadata = { title: "My groups" };

/** FG-01 a facilitator's groups (a course at a centre) with their inactive students; every group for the ODeL office. */
export default async function Groups() {
  const res = await apiGet<{ items: Group[]; computedAt?: string }>("/support/groups").then(expectSession);
  return (
    <>
      <PageHeader title="My groups" subtitle="Your students by course and centre. Inactive means no activity in 14 days." actions={<ButtonLink href="/staff/groups/messages" variant="secondary" leadingIcon="mail">Sent messages</ButtonLink>} />
      {!res.ok ? (
        <LoadFailed result={res} what="your groups" />
      ) : res.data.items.length ? (
        <>
          <Updated computedAt={res.data.computedAt} />
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {res.data.items.map((g) => {
              const href = `/staff/groups/${g.course.id}/${g.centre.id}`;
              return (
                <li key={`${g.course.id}-${g.centre.id}`} className="flex flex-col gap-3 rounded-lg border border-line bg-surface p-4">
                  <Link href={href} className="flex flex-col gap-1 hover:underline">
                    <span className="text-label-lg text-ink">
                      {g.course.code} · {g.centre.name}
                    </span>
                    <span className="text-body-sm text-ink-2">{g.course.title}</span>
                  </Link>
                  <div className="flex flex-wrap gap-4">
                    <Link href={href} className="flex flex-col hover:underline">
                      <span className="font-mono text-h3 text-ink">{g.students}</span>
                      <span className="text-body-sm text-ink-2">students</span>
                    </Link>
                    {g.activityAvailable ? (
                      <Link href={`${href}?activity=INACTIVE`} className="flex flex-col hover:underline">
                        <span className={g.inactive ? "font-mono text-h3 text-danger" : "font-mono text-h3 text-ink"}>{g.inactive ?? 0}</span>
                        <span className="text-body-sm text-ink-2">inactive 14+ days</span>
                      </Link>
                    ) : (
                      <span className="flex items-center gap-1 text-body-sm text-ink-2">
                        <Icon name="hourglass_top" size={16} /> Activity is being worked out
                      </span>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      ) : (
        <EmptyCard title="No groups this session" icon="groups">
          Groups appear when the ODeL office names you as a course&apos;s facilitator at a centre in Staffing.
        </EmptyCard>
      )}
    </>
  );
}
