"use client";

import { useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Icon } from "@/components/ui/icon";
import type { ApiError } from "@/lib/types";
import type { Clash, Suggestion } from "@/lib/types-b4";
import { Button } from "@/components/ui/button";

/** A switch row (the design's toggles). */
export function Switch({ label, hint, checked, onChange, disabled }: { label: ReactNode; hint?: ReactNode; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <label className={cn("flex min-h-12 cursor-pointer items-center gap-3", disabled && "cursor-not-allowed opacity-60")}>
      <input type="checkbox" role="switch" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} className="peer sr-only" />
      <span aria-hidden="true" className="relative h-6 w-11 shrink-0 rounded-full bg-muted transition-colors peer-checked:bg-brand peer-focus-visible:outline-2 peer-focus-visible:outline-focus after:absolute after:top-0.5 after:left-0.5 after:size-5 after:rounded-full after:bg-white after:transition-transform peer-checked:after:translate-x-5" />
      <span className="flex flex-col">
        <span className="text-body-lg text-ink">{label}</span>
        {hint ? <span className="text-body-sm text-ink-2">{hint}</span> : null}
      </span>
    </label>
  );
}

/** Copy a value with a short "Copied" confirmation. */
export function CopyButton({ value, label = "Copy", className }: { value: string; label?: string; className?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
        } catch {
          const t = document.createElement("textarea");
          t.value = value;
          document.body.appendChild(t);
          t.select();
          document.execCommand("copy");
          t.remove();
        }
        setDone(true);
        window.setTimeout(() => setDone(false), 2000);
      }}
      className={cn("inline-flex min-h-12 shrink-0 items-center gap-1.5 rounded-md px-3 text-label text-brand hover:bg-brand-subtle md:min-h-9", className)}
    >
      <Icon name={done ? "check" : "content_copy"} size={16} />
      <span aria-live="polite">{done ? "Copied" : label}</span>
    </button>
  );
}

export type ClashError = ApiError & { clashes?: Clash[]; suggestion?: Suggestion | null };

/** LC-02c / LC-04d: the dates that clash and the free time we suggest, with one click to use it. */
export function ClashBox({ clashes, suggestion, onUse, onAnyway, anywayLabel = "Schedule anyway", busy }: { clashes: Clash[]; suggestion: Suggestion | null | undefined; onUse?: (t: string) => void; onAnyway?: () => void; anywayLabel?: string; busy?: boolean }) {
  if (!clashes.length) return null;
  return (
    <div role="alert" className="flex flex-col gap-3 rounded-lg border border-warning bg-warning-subtle p-4">
      <p className="flex items-center gap-2 text-label-lg text-ink">
        <Icon name="warning" className="text-warning" />
        {clashes.length === 1 ? "This time clashes with another class" : `${clashes.length} dates clash with other classes`}
      </p>
      <ul className="flex flex-col gap-1 text-body text-ink">
        {clashes.slice(0, 6).map((c) => (
          <li key={`${c.date}-${c.with}`} className="flex flex-wrap gap-x-2">
            <span className="font-semibold">{c.label}</span>
            <span className="text-ink-2">
              {c.kind === "CALENDAR" ? "busy in your Google Calendar" : "clashes with"} {c.with}
            </span>
          </li>
        ))}
        {clashes.length > 6 ? <li className="text-ink-2">and {clashes.length - 6} more dates</li> : null}
      </ul>
      <div className="flex flex-wrap items-center gap-2">
        {suggestion && onUse ? (
          <Button type="button" size="sm" leadingIcon="schedule" onClick={() => onUse(suggestion.startTime)}>
            {`Use ${suggestion.label.replace(/ is free.*$/, "")}`}
          </Button>
        ) : null}
        {suggestion ? <span className="text-body-sm text-ink-2">{suggestion.label}</span> : <span className="text-body-sm text-ink-2">No free time found on every date. Pick another time.</span>}
        {onAnyway ? (
          <Button type="button" size="sm" variant="ghost" onClick={onAnyway} loading={busy}>
            {anywayLabel}
          </Button>
        ) : null}
      </div>
    </div>
  );
}

/** Radio cards (mode, scope). */
export function RadioCards<T extends string>({ legend, name, value, options, onChange }: { legend: string; name: string; value: T; options: { value: T; label: string; hint?: ReactNode; disabled?: boolean }[]; onChange: (v: T) => void }) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="pb-1 text-label text-ink">{legend}</legend>
      {options.map((o) => (
        <label
          key={o.value}
          className={cn(
            "flex min-h-12 cursor-pointer items-start gap-3 rounded-md border px-3 py-2.5",
            value === o.value ? "border-brand bg-brand-subtle" : "border-line-strong bg-surface",
            o.disabled && "cursor-not-allowed opacity-60",
          )}
        >
          <input type="radio" name={name} value={o.value} checked={value === o.value} disabled={o.disabled} onChange={() => onChange(o.value)} className="mt-0.5 size-5 shrink-0 accent-[var(--brand)]" />
          <span className="flex flex-col gap-0.5">
            <span className="text-body-lg text-ink">{o.label}</span>
            {o.hint ? <span className="text-body-sm text-ink-2">{o.hint}</span> : null}
          </span>
        </label>
      ))}
    </fieldset>
  );
}
