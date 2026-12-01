import type { BadgeTone } from "@/components/ui/badge";
import type { TicketRow } from "@/lib/types-b9";

export const LEVEL_LABEL: Record<string, string> = { COORDINATOR: "Centre", ODEL_OFFICE: "ODeL office", PROVIDER: "Platform team" };

export const STATUS_TONE: Record<string, BadgeTone> = { OPEN: "info", WAITING: "warning", RESOLVED: "success", CLOSED: "neutral" };

export const RATINGS = [
  { value: 1, label: "Very poor" },
  { value: 2, label: "Poor" },
  { value: 3, label: "OK" },
  { value: 4, label: "Good" },
  { value: 5, label: "Very good" },
];

export const AUDIENCE_LABEL: Record<string, string> = { STUDENTS: "Students", STAFF: "Staff", EVERYONE: "Everyone" };
export const ARTICLE_STATUS_TONE: Record<string, BadgeTone> = { DRAFT: "neutral", PUBLISHED: "success", UNPUBLISHED: "warning" };
export const ARTICLE_STATUS_LABEL: Record<string, string> = { DRAFT: "Draft", PUBLISHED: "Published", UNPUBLISHED: "Unpublished" };

export const CHANNEL_LABEL: Record<string, string> = { EMAIL: "Email", IN_APP: "Bell" };

/** The label of a ticket's status, as the API words it for this reader. */
export const statusText = (t: Pick<TicketRow, "status" | "statusLabel">) => t.statusLabel ?? t.status;

/** "Mon 15 Feb · 10:12 am" in Lagos time, for an instant the API sent without a label. */
export function lagos(iso: string | undefined): string {
  if (!iso) return "";
  return new Date(iso).toLocaleString("en-NG", { timeZone: "Africa/Lagos", weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
}

/** File size in KB or MB. */
export function fileSize(bytes: number): string {
  return bytes >= 1_000_000 ? `${(bytes / 1_000_000).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1000))} KB`;
}
