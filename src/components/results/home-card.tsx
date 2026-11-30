import Link from "next/link";
import type { MyResults } from "@/lib/types-b6";
import { gp } from "@/lib/b6";
import { Icon } from "@/components/ui/icon";

/** Home: results are out (GPA, CGPA), held, corrected or on probation. Nothing while results are still being approved. */
export function ResultsHomeCard({ r }: { r: MyResults }) {
  const cur = r.current;
  if (!cur || cur.state === "NOT_YET") return null;
  const changed = r.notices.find((n) => n.kind === "CHANGED");
  const prob = r.notices.find((n) => n.kind === "PROBATION" || n.kind === "WITHDRAW");
  const held = cur.state === "HELD";
  return (
    <Link href="/results" className={`flex flex-col gap-3 rounded-lg border-2 bg-surface p-4 hover:brightness-[0.98] sm:flex-row sm:items-center sm:p-5 ${held || prob ? "border-warning" : "border-brand"}`}>
      <span className={`flex size-12 shrink-0 items-center justify-center rounded-full ${held || prob ? "bg-warning-subtle text-warning" : "bg-brand-subtle text-brand"}`}>
        <Icon name={held ? "lock" : "task_alt"} size={24} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="text-label-lg text-ink">{held ? "Your results are held" : changed ? changed.title : `Your ${cur.semester?.label ?? ""} results are out`}</span>
        <span className="text-body text-ink-2">
          {/* The GPA and CGPA are always today's: a correction notice keeps the figures of its own day, which a later publication changes. */}
          {held ? cur.held?.message ?? "Contact the ODeL office." : `GPA ${gp(r.latest?.gpa)} · CGPA ${gp(r.cgpa)}${prob ? ` · ${prob.title.toLowerCase()}` : ""}`}
        </span>
      </span>
      <span className="inline-flex items-center gap-1 text-label text-brand">
        See results <Icon name="chevron_right" size={20} />
      </span>
    </Link>
  );
}
