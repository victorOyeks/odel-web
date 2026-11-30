"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api/client";
import { updatedLabel } from "@/lib/b7";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { InlineSelect } from "@/components/ui/fields";
import { Icon } from "@/components/ui/icon";

/** The centre switcher for a coordinator of several centres (and the ODeL office): changes `?centre=` on this page. */
export function CentreSwitcher({ centres, current, path }: { centres: { id: string; name: string }[]; current: string; path: string }) {
  const router = useRouter();
  if (centres.length < 2) return null;
  return (
    <span className="inline-flex items-center gap-2 rounded-md border border-line-strong bg-surface px-3 py-2 text-body">
      <Icon name="location_on" size={20} className="text-icon-2" />
      <span className="text-ink-2">Centre:</span>
      <InlineSelect label="Choose a centre" value={current} onChange={(v) => router.push(`${path}?centre=${encodeURIComponent(v)}`)} className="font-semibold text-ink">
        {centres.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </InlineSelect>
    </span>
  );
}

/** "Updated 6 min ago", kept current while the page is open. */
export function Updated({ computedAt, className }: { computedAt?: string; className?: string }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(t);
  }, []);
  return (
    <span className={className ?? "inline-flex items-center gap-1 text-body-sm text-ink-2"}>
      <Icon name="schedule" size={16} />
      <span suppressHydrationWarning>{updatedLabel(computedAt, now)}</span>
    </span>
  );
}

/** "Refresh now" for the ODeL director and admin; the API limits it (its message is shown as it is). */
export function RefreshNow() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "success" | "warning"; text: string } | null>(null);
  return (
    <span className="inline-flex flex-col items-start gap-2">
      <Button
        variant="secondary"
        size="sm"
        leadingIcon="refresh"
        loading={busy}
        onClick={async () => {
          setBusy(true);
          setMsg(null);
          const r = await api<{ status: string }>("POST", "/reporting/refresh");
          setBusy(false);
          if (r.ok) {
            setMsg({ tone: "success", text: "Refresh started. The numbers update in a minute." });
            window.setTimeout(() => router.refresh(), 2500);
          } else setMsg({ tone: "warning", text: r.error.message ?? "We could not refresh now. Try again in a few minutes." });
        }}
      >
        Refresh now
      </Button>
      {msg ? (
        <span role="status" className={msg.tone === "success" ? "text-body-sm text-success-ink" : "text-body-sm text-warning-ink"}>
          {msg.text}
        </span>
      ) : null}
    </span>
  );
}

/** A file from the API (Excel or PDF): fetched, saved by the browser, then "Export ready · akure-students.xlsx". */
export function DownloadButton({ path, label, icon = "download", variant = "secondary", size = "sm", onDone }: { path: string; label: string; icon?: "download" | "picture_as_pdf"; variant?: "secondary" | "ghost" | "primary"; size?: "sm" | "md"; onDone?: (msg: string) => void }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  return (
    <span className="inline-flex flex-col items-start gap-1">
      <Button
        variant={variant}
        size={size}
        leadingIcon={icon}
        loading={busy}
        onClick={async () => {
          setBusy(true);
          setMsg(null);
          try {
            const res = await fetch(`/api/v1${path}`, { credentials: "same-origin" });
            if (!res.ok) {
              const e = await res.json().catch(() => null);
              throw new Error(e?.message ?? "We could not make the file. Try again in a minute.");
            }
            const cd = res.headers.get("content-disposition") ?? "";
            const name = cd.match(/filename="?([^";]+)"?/)?.[1] ?? "download";
            const blob = await res.blob();
            const a = document.createElement("a");
            a.href = URL.createObjectURL(blob);
            a.download = name;
            document.body.appendChild(a);
            a.click();
            a.remove();
            window.setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
            const text = `Export ready · ${name}`;
            if (onDone) onDone(text);
            else setMsg({ ok: true, text });
          } catch (e) {
            setMsg({ ok: false, text: e instanceof Error && e.message !== "Failed to fetch" ? e.message : "Check your connection and try again." });
          } finally {
            setBusy(false);
          }
        }}
      >
        {label}
      </Button>
      {msg ? (
        <span role="status" className={msg.ok ? "text-body-sm text-success-ink" : "text-body-sm text-danger"}>
          {msg.text}
        </span>
      ) : null}
    </span>
  );
}

/** A short-lived success line at the top of a page (the design's toasts). */
export function Toast({ text, onClose }: { text: string | null; onClose: () => void }) {
  useEffect(() => {
    if (!text) return;
    const t = window.setTimeout(onClose, 8000);
    return () => window.clearTimeout(t);
  }, [text, onClose]);
  return text ? (
    <div role="status" aria-live="polite">
      <Banner tone="success" title={text} />
    </div>
  ) : null;
}
