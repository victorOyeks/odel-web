"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { xsrfNow } from "@/lib/api/client";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";

/** RP-04 build the NUC-ready pack: one zip of PDFs and Excel files for the session, downloaded at once and kept under Past packs. */
export function BuildNucPack() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  return (
    <div className="flex flex-col items-start gap-2">
      <Button
        leadingIcon="download"
        loading={busy}
        onClick={async () => {
          setBusy(true);
          setMsg(null);
          try {
            if (!xsrfNow()) await fetch("/api/v1/public/context", { credentials: "same-origin" });
            const res = await fetch("/api/v1/reporting/nuc-packs", { method: "POST", credentials: "same-origin", headers: { "x-xsrf-token": xsrfNow() ?? "" } });
            if (!res.ok) {
              const e = await res.json().catch(() => null);
              throw new Error(e?.message ?? "We could not build the pack. Try again in a minute.");
            }
            const name = res.headers.get("content-disposition")?.match(/filename="?([^";]+)"?/)?.[1] ?? "nuc-pack.zip";
            const a = document.createElement("a");
            a.href = URL.createObjectURL(await res.blob());
            a.download = name;
            document.body.appendChild(a);
            a.click();
            a.remove();
            window.setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
            setMsg({ ok: true, text: `Pack ready · ${name} · kept under Past packs` });
            router.refresh();
          } catch (e) {
            setMsg({ ok: false, text: e instanceof Error && e.message !== "Failed to fetch" ? e.message : "Check your connection and try again." });
          } finally {
            setBusy(false);
          }
        }}
      >
        Build and download the pack
      </Button>
      {msg ? <Banner tone={msg.ok ? "success" : "danger"} title={msg.text} /> : null}
    </div>
  );
}
