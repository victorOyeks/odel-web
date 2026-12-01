"use client";

import { useState } from "react";
import { api } from "@/lib/api/client";
import type { Preferences } from "@/lib/types-b9";
import { Toast } from "@/components/b7/client-bits";
import { Banner } from "@/components/ui/banner";
import { Icon } from "@/components/ui/icon";
import { cn } from "@/lib/cn";

/**
 * N-01 notification settings: one row per kind of message, the bell always on, email switchable except sign-in, security
 * and payment emails (shown locked with the reason). Each switch saves at once; the toast is the API's message.
 */
export function NotificationSettings({ initial }: { initial: Preferences }) {
  const [prefs, setPrefs] = useState(initial);
  const [toast, setToast] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  async function set(category: string, email: boolean) {
    setBusy(category);
    setError(null);
    const r = await api<Preferences>("PUT", "/notifications/preferences", { category, email });
    setBusy(null);
    if (r.ok) {
      setPrefs(r.data);
      setToast(r.data.message ?? "Saved");
    } else setError(r.error.message ?? "Your choice was not saved. Try again.");
  }

  return (
    <div className="flex flex-col gap-4">
      <Toast text={toast} onClose={() => setToast(null)} />
      {error ? <Banner tone="danger" title={error} /> : null}
      <p className="flex items-start gap-2 rounded-lg bg-info-subtle p-4 text-body text-ink">
        <Icon name="info" className="text-info" />
        {prefs.note ?? "The bell always shows every message. Sign-in, security and payment emails always come."}
      </p>
      <div className="overflow-hidden rounded-lg border border-line bg-surface">
        <div className="hidden grid-cols-[minmax(0,1fr)_120px_140px] gap-4 border-b border-line bg-subtle px-4 py-3 text-label text-ink-2 sm:grid">
          <span>Messages about</span>
          <span>In the bell</span>
          <span>By email</span>
        </div>
        <ul className="divide-y divide-line">
          {prefs.items.map((p) => (
            <li key={p.category} className="grid grid-cols-1 gap-2 px-4 py-4 sm:grid-cols-[minmax(0,1fr)_120px_140px] sm:items-center sm:gap-4">
              <span className="flex flex-col gap-0.5">
                <span className="text-label-lg text-ink">{p.label}</span>
                {p.description ? <span className="text-body-sm text-ink-2">{p.description}</span> : null}
              </span>
              <span className="flex items-center gap-2 text-body-sm text-ink-2">
                <Icon name="lock" size={16} />
                <span>
                  <span className="sm:hidden">Bell: </span>Always on
                </span>
              </span>
              {p.canTurnOffEmail ? (
                <span className="flex min-h-12 items-center gap-3 md:min-h-0">
                  <button
                    type="button"
                    role="switch"
                    aria-checked={p.email}
                    aria-label={`Email for ${p.label}`}
                    disabled={busy === p.category}
                    onClick={() => set(p.category, !p.email)}
                    className={cn("relative h-7 w-12 shrink-0 rounded-full transition-colors disabled:opacity-60", p.email ? "bg-brand" : "bg-line-strong")}
                  >
                    <span className={cn("absolute top-1 left-1 size-5 rounded-full bg-white transition-transform", p.email && "translate-x-5")} />
                  </button>
                  <span className="text-body text-ink">{p.email ? "On" : "Off"}</span>
                </span>
              ) : (
                <span className="flex items-center gap-2 text-body-sm text-ink-2" title={p.category === "PAYMENTS" ? "Payment emails always come: they are your receipts." : "Sign-in and security emails always come, so you know if someone else tries to use your account."}>
                  <Icon name="lock" size={16} />
                  <span>
                    <span className="sm:hidden">Email: </span>Always on · {p.category === "PAYMENTS" ? "your receipts" : "keeps your account safe"}
                  </span>
                </span>
              )}
            </li>
          ))}
        </ul>
      </div>
      <p className="text-body-sm text-ink-2">We send email and the bell only. There are no SMS or WhatsApp messages.</p>
    </div>
  );
}
