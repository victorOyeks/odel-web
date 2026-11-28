"use client";

import { Icon } from "@/components/ui/icon";
import { GoogleMark, MicrosoftMark } from "@/components/auth/google-button";
import { cn } from "@/lib/cn";
import { STAFF_SIGN_IN_METHODS } from "@/lib/staff-sign-in";
import type { StaffSignIn } from "@/lib/types";

export function MethodMark({ method, size = 24 }: { method: StaffSignIn; size?: 20 | 24 }) {
  if (method === "GOOGLE") return <GoogleMark size={size} />;
  if (method === "MICROSOFT") return <MicrosoftMark size={size} />;
  return <Icon name="mail" size={size} className="shrink-0 text-brand" />;
}

/** The three staff sign-in methods as radio cards (wizard step 1 and the university page). */
export function StaffSignInChoice({
  value,
  onChange,
  name = "staffSignIn",
  legend = "Staff sign-in",
  hint,
  error,
  layout = "list",
}: {
  value: StaffSignIn;
  onChange: (m: StaffSignIn) => void;
  name?: string;
  legend?: string;
  hint?: string;
  error?: string;
  /** grid: three across on wide screens (the wizard); list: one under another. */
  layout?: "list" | "grid";
}) {
  return (
    <fieldset id={`f-${name}`} className="flex flex-col gap-2" aria-describedby={error ? `f-${name}-err` : undefined}>
      <legend className="mb-1 text-label text-ink">{legend}</legend>
      {hint ? <p className="-mt-1 mb-1 text-body-sm text-ink-2">{hint}</p> : null}
      <div className={cn("flex flex-col gap-2", layout === "grid" && "md:grid md:grid-cols-3 md:gap-3")}>
      {STAFF_SIGN_IN_METHODS.map((m) => {
        const on = value === m.key;
        return (
          <label
            key={m.key}
            className={cn(
              "flex cursor-pointer items-start gap-3 rounded-lg border bg-surface p-3.5",
              on ? "border-2 border-brand bg-brand-subtle p-[13px]" : "border-line hover:border-line-strong",
            )}
          >
            <input type="radio" name={name} value={m.key} checked={on} onChange={() => onChange(m.key)} className="mt-1 size-5 shrink-0 accent-[var(--brand)]" />
            <span className="mt-0.5">
              <MethodMark method={m.key} size={24} />
            </span>
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className="text-label-lg text-ink">{m.title}</span>
              <span className="text-body-sm text-ink-2">{m.body}</span>
            </span>
          </label>
        );
      })}
      </div>
      {error ? (
        <p id={`f-${name}-err`} role="alert" className="text-body-sm text-danger">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}
