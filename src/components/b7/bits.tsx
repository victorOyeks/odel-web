import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Icon } from "@/components/ui/icon";
import type { IconName } from "@/components/ui/icon-names";

/** A summary number. With `href` the whole card opens its list (every summary number opens its list). */
export function StatCard({ label, value, sub, subHref, href, icon, tone = "neutral" }: { label: string; value: ReactNode; sub?: ReactNode; subHref?: string | null; href?: string | null; icon?: IconName; tone?: "neutral" | "warning" | "danger" | "success" }) {
  const box = cn(
    "flex h-full min-w-0 flex-col gap-1 rounded-lg border bg-surface p-4 sm:p-5",
    tone === "warning" ? "border-warning" : tone === "danger" ? "border-danger-line" : "border-line",
    href && "hover:border-brand",
  );
  const head = (
    <span className="flex items-center gap-2 text-label text-ink-2">
      {icon ? <Icon name={icon} size={20} className="text-icon-2" /> : null}
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {href ? <Icon name="chevron_right" size={20} className="text-icon-2" /> : null}
    </span>
  );
  const main = <span className="font-mono text-h2 text-ink tabular-nums">{value}</span>;
  return (
    <div className={box}>
      {href ? (
        <Link href={href} className="flex flex-col gap-1 outline-none after:absolute after:inset-0 focus-visible:underline" aria-label={`${label}: ${typeof value === "string" || typeof value === "number" ? value : ""}. Open the list`}>
          {head}
          {main}
        </Link>
      ) : (
        <>
          {head}
          {main}
        </>
      )}
      {sub ? (
        subHref ? (
          <Link href={subHref} className="relative z-10 text-body-sm text-brand hover:underline">
            {sub}
          </Link>
        ) : (
          <span className="text-body-sm text-ink-2">{sub}</span>
        )
      ) : null}
    </div>
  );
}

/** Summary cards that fill their row: 2 a row on phones, 4 on wide screens (or `cols`). */
export function StatGrid({ children, cols = 4 }: { children: ReactNode; cols?: 3 | 4 | 5 }) {
  return <div className={cn("grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 sm:gap-4 [&>*]:relative", cols === 3 ? "lg:grid-cols-3" : cols === 5 ? "lg:grid-cols-5" : "lg:grid-cols-4")}>{children}</div>;
}

/** A horizontal bar with its value, for "active by centre" and pass rates. Each row can open its own page. */
export function BarList({ items, max = 100, unit = "%", caption, empty = "Nothing to show yet." }: { items: { key: string; label: string; value: number; href?: string; tone?: "brand" | "warning" | "danger" }[]; max?: number; unit?: string; caption: string; empty?: string }) {
  if (!items.length) return <p className="text-body text-ink-2">{empty}</p>;
  return (
    <div>
      <ul className="flex flex-col gap-2" aria-label={caption}>
        {items.map((i) => {
          const inner = (
            <>
              <span className="w-40 shrink-0 truncate text-body text-ink sm:w-48">{i.label}</span>
              <span className="relative h-3 min-w-0 flex-1 overflow-hidden rounded-full bg-subtle" aria-hidden="true">
                <span className={cn("absolute inset-y-0 left-0 rounded-full", i.tone === "danger" ? "bg-danger" : i.tone === "warning" ? "bg-warning" : "bg-brand")} style={{ width: `${Math.max(2, Math.min(100, (i.value / max) * 100))}%` }} />
              </span>
              <span className="w-14 shrink-0 text-right font-mono text-body text-ink tabular-nums">
                {i.value.toLocaleString("en-NG")}
                {unit}
              </span>
            </>
          );
          return (
            <li key={i.key}>
              {i.href ? (
                <Link href={i.href} className="flex min-h-12 items-center gap-3 rounded-md px-1 hover:bg-subtle md:min-h-9">
                  {inner}
                </Link>
              ) : (
                <div className="flex min-h-9 items-center gap-3 px-1">{inner}</div>
              )}
            </li>
          );
        })}
      </ul>
      <details className="mt-2 text-body-sm text-ink-2">
        <summary className="cursor-pointer text-brand">View as table</summary>
        <table className="mt-2 w-full text-left">
          <caption className="sr-only">{caption}</caption>
          <tbody>
            {items.map((i) => (
              <tr key={i.key} className="border-t border-line">
                <th scope="row" className="py-1 font-normal">{i.label}</th>
                <td className="py-1 text-right font-mono">{i.value}{unit}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}

/** A weekly line chart (one or two lines), the weeks after "now" left empty. */
export function WeekLines({ lines, weeks = 12, caption }: { lines: { label: string; points: { week: number; percent: number }[]; dashed?: boolean }[]; weeks?: number; caption: string }) {
  const W = 600;
  const H = 180;
  const pad = { l: 36, r: 12, t: 12, b: 26 };
  const x = (w: number) => pad.l + ((w - 1) / Math.max(1, weeks - 1)) * (W - pad.l - pad.r);
  const y = (p: number) => pad.t + (1 - p / 100) * (H - pad.t - pad.b);
  return (
    <figure className="flex flex-col gap-2">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={caption}>
        {[0, 25, 50, 75, 100].map((p) => (
          <g key={p}>
            <line x1={pad.l} x2={W - pad.r} y1={y(p)} y2={y(p)} className="stroke-line" strokeWidth={1} />
            <text x={pad.l - 6} y={y(p) + 4} textAnchor="end" className="fill-ink-3 text-[11px]">
              {p}%
            </text>
          </g>
        ))}
        {Array.from({ length: weeks }, (_, i) => (weeks > 14 && i % 2 ? null : (
          <text key={i} x={x(i + 1)} y={H - 6} textAnchor="middle" className="fill-ink-3 text-[11px]">
            W{i + 1}
          </text>
        )))}
        {lines.map((l, li) => (
          <g key={l.label}>
            <polyline fill="none" strokeWidth={2.5} strokeDasharray={l.dashed ? "6 5" : undefined} className={li === 0 ? "stroke-brand" : "stroke-ink-3"} points={l.points.map((p) => `${x(p.week)},${y(p.percent)}`).join(" ")} />
            {l.points.slice(-1).map((p) => (
              <text key={p.week} x={x(p.week) + 6} y={y(p.percent) - 6} className={li === 0 ? "fill-brand text-[12px] font-semibold" : "fill-ink-2 text-[12px]"}>
                {p.percent}%
              </text>
            ))}
          </g>
        ))}
      </svg>
      {lines.length > 1 ? (
        <figcaption className="flex flex-wrap gap-4 text-body-sm text-ink-2">
          {lines.map((l, li) => (
            <span key={l.label} className="inline-flex items-center gap-2">
              <span className={cn("inline-block h-0.5 w-6", li === 0 ? "bg-brand" : "border-t-2 border-dashed border-ink-3")} aria-hidden="true" />
              {l.label}
            </span>
          ))}
        </figcaption>
      ) : null}
    </figure>
  );
}

/** A labelled row of facts (CD-03, CD-07). */
export function Facts({ items }: { items: { label: string; value: ReactNode }[] }) {
  return (
    <dl className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
      {items.map((i) => (
        <div key={i.label} className="flex min-w-0 flex-col gap-0.5">
          <dt className="text-label-sm text-ink-2">{i.label}</dt>
          <dd className="text-body-lg break-words text-ink">{i.value}</dd>
        </div>
      ))}
    </dl>
  );
}
