import type { BadgeTone } from "@/components/ui/badge";

export const BANK_TONE: Record<string, BadgeTone> = { NONE: "neutral", OPEN: "info", LOCKED: "success" };
export const Q_TONE: Record<string, BadgeTone> = { AWAITING_REVIEW: "warning", RETURNED: "danger", APPROVED: "success", RETIRED: "neutral" };
export const EXAM_TONE: Record<string, BadgeTone> = { DRAFT: "neutral", PUBLISHED: "info", MARKING: "warning", MARKED: "success" };
export const SLOT_TONE: Record<string, BadgeTone> = { DRAFT: "neutral", PUBLISHED: "success", CANCELLED: "danger" };
export const SEAT_TONE: Record<string, BadgeTone> = {
  NOT_ELIGIBLE: "danger",
  SEAT_TO_FOLLOW: "neutral",
  SEATED: "neutral",
  SIGNED_IN: "info",
  WRITING: "success",
  OFFLINE: "warning",
  PAUSED: "warning",
  SUBMITTED: "brand",
  AWAITING_SYNC: "warning",
  ABSENT: "danger",
  MOVED: "neutral",
};
export const SEAT_LABEL: Record<string, string> = {
  NOT_ELIGIBLE: "Not eligible",
  SEAT_TO_FOLLOW: "Seat to follow",
  SEATED: "Not started",
  SIGNED_IN: "Signed in",
  WRITING: "In progress",
  OFFLINE: "Offline",
  PAUSED: "Paused",
  SUBMITTED: "Submitted",
  AWAITING_SYNC: "Answers to come",
  ABSENT: "Absent",
  MOVED: "Moved",
};
export const TYPE_LABEL: Record<string, string> = { SINGLE: "Single answer", MULTIPLE: "Several answers", TRUE_FALSE: "True or false", THEORY: "Theory" };
export const DIFF_LABEL: Record<string, string> = { EASY: "Easy", MEDIUM: "Medium", HARD: "Hard" };
export const INCIDENT_KINDS: [string, string][] = [
  ["POWER_CUT", "Power cut"],
  ["COMPUTER_FAULT", "Computer fault"],
  ["LATE_ARRIVAL", "Late arrival"],
  ["MALPRACTICE", "Malpractice"],
  ["ILLNESS", "Illness"],
  ["OTHER", "Other"],
];
/** A centre or room the API sends as a name or as {id, name}. */
export const nameOf = (x: string | { name: string } | null | undefined) => (x == null ? "" : typeof x === "string" ? x : x.name);
export const mmss = (sec: number | null | undefined) => {
  if (sec == null) return "—";
  const s = Math.max(0, Math.round(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h ? `${h} h ${String(m).padStart(2, "0")} min` : `${m} min`;
};
/** Days ahead for the date picker (Lagos). */
export const plusDays = (n: number) => new Date(Date.now() + 3600_000 + n * 86400_000).toISOString().slice(0, 10);
