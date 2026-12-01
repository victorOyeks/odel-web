import type { BadgeTone } from "@/components/ui/badge";

/** Review status of a proctored sitting → badge colour. */
export const REVIEW_TONE: Record<string, BadgeTone> = { NONE: "neutral", PENDING: "warning", CLEARED: "success", REFERRED: "danger" };

export const TRANSCRIPT_TONE: Record<string, BadgeTone> = { TO_CHECK: "info", ON_HOLD: "warning", SIGNED: "success", REJECTED: "danger" };

export const ISSUE_TONE: Record<string, BadgeTone> = { OPEN: "danger", ASSIGNED: "warning", RESOLVED: "success" };

export const ISSUE_TYPES: [string, string][] = [
  ["POWER", "Power"],
  ["INTERNET", "Internet"],
  ["EQUIPMENT", "Equipment"],
  ["SECURITY", "Security"],
  ["OTHER", "Other"],
];

export const BOOKING_TYPES: [string, string][] = [
  ["CLASS_VIEWING", "Class viewing"],
  ["MOCK_CBT", "Mock CBT"],
  ["MEETING", "Meeting"],
  ["REVISION", "Revision"],
  ["OTHER", "Other"],
];

/** "1:22 pm" in Lagos time. */
export function timeLabel(iso: string | null | undefined, seconds = false): string {
  if (!iso) return "–";
  const d = new Date(Date.parse(iso) + 3600_000);
  const h = d.getUTCHours();
  const mm = String(d.getUTCMinutes()).padStart(2, "0");
  const ss = seconds ? `:${String(d.getUTCSeconds()).padStart(2, "0")}` : "";
  return `${h % 12 || 12}:${mm}${ss} ${h < 12 ? "am" : "pm"}`;
}

/** "Tue 13 Apr, 1:22 pm" in Lagos time. */
export function dayTimeLabel(iso: string | null | undefined): string {
  if (!iso) return "–";
  const d = new Date(Date.parse(iso) + 3600_000);
  const day = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][d.getUTCDay()];
  const month = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][d.getUTCMonth()];
  return `${day} ${d.getUTCDate()} ${month}, ${timeLabel(iso)}`;
}

/** 45:38 (or 1:05:00) from seconds. */
export function clock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
}

/** "24 KB", "1.4 MB". */
export function sizeLabel(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
