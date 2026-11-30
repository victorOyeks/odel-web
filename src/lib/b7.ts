import type { BadgeTone } from "@/components/ui/badge";
import type { ListFilter, Open } from "@/lib/types-b7";

/** A query string from a record (empty values left out), with a leading "?" when there is anything. */
export function qs(params: Record<string, string | number | null | undefined>): string {
  const u = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== null && v !== undefined && v !== "") u.set(k, String(v));
  return u.size ? `?${u}` : "";
}

/** One value of a page's searchParams. */
export const one = (sp: Record<string, string | string[] | undefined>, k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");

/** CD-02 with a centre-service card's filter on. */
export const studentsHref = (centreId: string, f: ListFilter = {}) => `/staff/centre/students${qs({ centre: centreId, ...f })}`;

/**
 * Where a reporting number's `open` leads. A coordinator's student lists open her own CD-02 (centre-service keys); the
 * director's and management's open the read-only list on the dashboards.
 */
export function openHref(open: Open | undefined, coordinator = false): string | null {
  if (!open) return null;
  const q = open.query ?? {};
  if (open.list === "students") {
    if (coordinator && q.centreId) {
      const f: Record<string, string> = { centre: q.centreId };
      if (q.fee) f.fee = q.fee;
      if (q.registered) f.registration = q.registered === "true" ? "REGISTERED" : "NOT_REGISTERED";
      if (q.inactive === "true") f.activity = "INACTIVE";
      else if (q.active === "true") f.activity = "ACTIVE";
      else if (q.active === "false") f.sort = "lastActive";
      return `/staff/centre/students${qs(f)}`;
    }
    return `/staff/dashboard/students${qs(q)}`;
  }
  return `/staff/dashboard/${open.list}${qs(q)}`;
}

export const STATUS_TONE: Record<string, BadgeTone> = { HEALTHY: "success", LOW_ACTIVITY: "warning", NEEDS_A_CALL: "danger", NO_DATA: "neutral" };
export const FEE_TONE: Record<string, BadgeTone> = { PAID: "success", NOT_PAID: "danger", CONFIRMING: "warning" };
export const MARK_LABEL: Record<string, string> = { PRESENT: "Present", LATE: "Late", ABSENT: "Absent" };
export const MARK_TONE: Record<string, BadgeTone> = { PRESENT: "success", LATE: "warning", ABSENT: "danger" };
export const SOURCE_LABEL: Record<string, string> = { TICK: "Register", QR: "Scanned the QR", CODE: "Typed the code", OFFLINE: "Sent after being offline", CORRECTION: "Corrected" };
export const DELIVERY_LABEL: Record<string, string> = { QUEUED: "Sending", SENT: "Sent", FAILED: "Failed", SKIPPED: "Not sent (test address)", NO_EMAIL: "No email address" };
export const DELIVERY_TONE: Record<string, BadgeTone> = { QUEUED: "info", SENT: "success", FAILED: "danger", SKIPPED: "neutral", NO_EMAIL: "warning" };

/** "71%" or "–" when there is nothing to count. */
export const pc = (v: number | null | undefined) => (v == null ? "–" : `${v}%`);
export const num = (v: number | null | undefined) => (v == null ? "–" : v.toLocaleString("en-NG"));

/** "Updated 6 min ago" from computedAt. */
export function updatedLabel(computedAt: string | undefined, now = Date.now()): string {
  if (!computedAt) return "Not worked out yet";
  const mins = Math.max(0, Math.round((now - Date.parse(computedAt)) / 60_000));
  if (mins < 1) return "Updated just now";
  if (mins < 60) return `Updated ${mins} min ago`;
  const h = Math.round(mins / 60);
  return h < 24 ? `Updated ${h} hour${h === 1 ? "" : "s"} ago` : `Updated ${Math.round(h / 24)} days ago`;
}

/** Room / centre that may come as a string or an object. */
export const nameOf = (v: { name: string } | string | null | undefined) => (v == null ? null : typeof v === "string" ? v : v.name);
