import type { BadgeTone } from "@/components/ui/badge";
import type { MyStatus, QuestionType, State } from "@/lib/types-b8";

export const STATE_TONE: Record<State, BadgeTone> = { DRAFT: "neutral", SCHEDULED: "info", OPEN: "success", CLOSED: "neutral" };
export const STATE_LABEL: Record<State, string> = { DRAFT: "Draft", SCHEDULED: "Scheduled", OPEN: "Open", CLOSED: "Closed" };

export const TYPE_LABEL: Record<QuestionType, string> = {
  MCQ: "Multiple choice",
  TRUE_FALSE: "True or false",
  FILL_IN: "Fill in the blank",
  SHORT_ANSWER: "Short answer",
};

export const MY_STATUS_TONE: Record<MyStatus, BadgeTone> = {
  NOT_STARTED: "info",
  IN_PROGRESS: "warning",
  SUBMITTED: "success",
  LATE: "warning",
  MARKED: "success",
  CLOSED_MISSED: "danger",
};

export const SUBMISSION_TONE: Record<string, BadgeTone> = { NOT_SUBMITTED: "neutral", SUBMITTED: "info", MARKED: "success", RELEASED: "brand" };

/** Marks as people write them: 7, 7.5, 24.25. */
export function marks(v: number | null | undefined): string {
  if (v == null) return "–";
  return String(Math.round(v * 100) / 100);
}

/** "2.4 MB" or "640 KB". */
export function fileSize(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

/** An instant as a Lagos datetime-local value ("2026-03-01T09:00"). Lagos is UTC+1 all year. */
export function toLocalInput(iso: string | null | undefined): string {
  if (!iso) return "";
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return "";
  return new Date(t + 3_600_000).toISOString().slice(0, 16);
}

/** A datetime-local value typed in Lagos time as an instant; empty stays empty. */
export function fromLocalInput(value: string): string | undefined {
  if (!value) return undefined;
  const t = Date.parse(`${value}:00+01:00`);
  return Number.isNaN(t) ? undefined : new Date(t).toISOString();
}

/** "Mon 1 Mar, 9:00 am" in Lagos time, for times the API sends without a label. */
export function lagosLabel(iso: string | null | undefined): string {
  if (!iso) return "–";
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return "–";
  return new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Lagos", weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true }).format(new Date(t));
}

/** "12:05" or "1:02:05" for the quiz timer. */
export function clock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${String(m).padStart(2, "0")}:${sec}`;
}

/** A stored answer (the option number for multiple choice, "true" / "false", else the text) as the player shows it. Not for the result's rightAnswer, which the API already sends in words. */
export function answerText(type: QuestionType, answer: string | null | undefined, options?: string[]): string {
  if (answer == null || answer === "") return "No answer";
  if (type === "MCQ") return options?.[Number(answer)] ?? answer;
  if (type === "TRUE_FALSE") return answer === "true" ? "True" : "False";
  return answer;
}

/** Can the signed-in role change things? Every write is the lecturer's; facilitators mark. */
export const isLecturer = (role: string | undefined) => role === "LECTURER";
