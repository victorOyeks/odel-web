import Link from "next/link";
import { Fragment, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { KIND_ICON, watchedLabel } from "@/lib/b3";
import type { ItemKind, StudentItem } from "@/lib/types-b3";
import { Badge } from "@/components/ui/badge";
import { Icon } from "@/components/ui/icon";

/** "My courses › CSC 201 › Week 5" (L-04 … L-09). The last crumb is the page itself. */
export function Crumbs({ items }: { items: { label: string; href?: string }[] }) {
  return (
    <nav aria-label="Breadcrumb">
      <ol className="flex flex-wrap items-center gap-1 text-body-sm text-ink-2">
        {items.map((c, i) => (
          <Fragment key={`${c.label}-${i}`}>
            {i > 0 ? (
              <li aria-hidden="true">
                <Icon name="chevron_right" size={16} className="text-icon-2" />
              </li>
            ) : null}
            <li>
              {c.href ? (
                <Link href={c.href} className="inline-flex min-h-10 items-center font-semibold text-brand hover:underline md:min-h-0">
                  {c.label}
                </Link>
              ) : (
                <span aria-current="page">{c.label}</span>
              )}
            </li>
          </Fragment>
        ))}
      </ol>
    </nav>
  );
}

export function KindIcon({ kind, ready = true, done = false, className }: { kind: ItemKind; ready?: boolean; done?: boolean; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn("flex size-11 shrink-0 items-center justify-center rounded-md", !ready ? "bg-subtle text-icon-2" : done ? "bg-success-subtle text-success" : "bg-brand-subtle text-brand", className)}
    >
      <Icon name={ready ? KIND_ICON[kind] : "hourglass_top"} size={24} />
    </span>
  );
}

/** One row of a week (L-05): icon, title, what it is, its data cost, and done / not ready. */
export function StudentItemRow({ item, href }: { item: StudentItem; href: string }) {
  const p = item.progress;
  const watched = item.kind === "VIDEO" && p?.percentWatched ? p.percentWatched : 0;
  const right: ReactNode = !item.ready ? (
    <Badge tone="neutral">Not ready</Badge>
  ) : p?.done ? (
    <Badge tone="success">Done</Badge>
  ) : item.dataCost ? (
    <span className="hidden text-right text-body-sm text-ink-2 sm:block">{item.kind === "VIDEO" ? `≈ ${item.dataCost.split(" · ")[0].replace(/^about /, "")}` : item.kind === "LINK" ? item.linkHost : item.dataCost}</span>
  ) : null;
  return (
    <li className="border-b border-line last:border-0">
      <Link href={href} className={cn("flex items-center gap-3 p-4 hover:bg-subtle", !item.ready && "text-ink-2")}>
        <KindIcon kind={item.kind} ready={item.ready} done={!!p?.done} />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className={cn("text-label-lg", item.ready ? "text-ink" : "text-ink-2")}>{item.title}</span>
          <span className="text-body-sm text-ink-2">
            {item.meta}
            {item.kind === "VIDEO" && watched > 0 && !p?.done ? ` · ${watchedLabel(p?.watchedSeconds ?? ((item.durationSeconds ?? 0) * watched) / 100, item.durationSeconds)}` : ""}
          </span>
          {item.dataCost ? <span className="text-body-sm text-ink-3 sm:hidden">Data: {item.dataCost}</span> : null}
          {watched > 0 && !p?.done ? (
            <span className="mt-1 h-1 w-40 max-w-full overflow-hidden rounded-full bg-muted" aria-hidden="true">
              <span className="block h-1 bg-brand" style={{ width: `${watched}%` }} />
            </span>
          ) : null}
        </span>
        {right}
        <Icon name="chevron_right" className="text-icon-2" />
      </Link>
    </li>
  );
}

/** A thin progress bar with its label above (course card, L-04 header, "This week"). */
export function MiniProgress({ label, percent, className }: { label: string; percent: number; className?: string }) {
  const pct = Math.max(0, Math.min(100, Math.round(percent)));
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <div className="flex justify-between gap-3 text-body-sm">
        <span className="text-ink-2">{label}</span>
        <span className="font-semibold text-ink">{pct}%</span>
      </div>
      <div role="progressbar" aria-label={label} aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} className="h-2 overflow-hidden rounded-full bg-muted">
        <div className={cn("h-2 rounded-full", pct === 100 ? "bg-success" : "bg-brand")} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

/** Errors from the content API for a student page, as a page state that says what to do next. */
export function learnErrorText(status: number, error: { error?: string; message?: string }) {
  if (status === 403 && error.error === "not_registered") return { title: "You are not registered for this course", body: error.message ?? "Register the course first, or ask your study centre." };
  if (status === 404) return { title: "We could not find that", body: "It may have been moved or removed by your lecturer. Go back to your courses and try again." };
  return { title: "Could not load this page", body: "Check your connection and try again." };
}
