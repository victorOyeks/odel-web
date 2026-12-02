// B11 helpers shared by the staff and student screens.
import type { BadgeTone } from "@/components/ui/badge";
import type { Semester, SessionStatus } from "@/lib/types-b1";

/**
 * The checklist links and the copy review's editPath name a few web paths differently from the web's routes
 * (`/staff/academic/…`, `/staff/registration/approvals`, `/staff/live`). Map them to the pages that exist.
 */
export function webPath(link: string | null | undefined): string | null {
  if (!link) return null;
  return link
    .replace(/^\/staff\/academic\//, "/staff/academic-setup/")
    .replace(/^\/staff\/registration\/approvals/, "/staff/registration/requests")
    .replace(/^\/staff\/live(?=$|[?/])/, "/staff/live-classes");
}

/** A semester's chip on Sessions & semesters: Archived (its session is), Closed, Open, or Not started (a draft session, or a 2nd semester not opened yet). */
export function semesterChip(sessionStatus: SessionStatus, sem: Pick<Semester, "status" | "opened">): { label: string; tone: BadgeTone } {
  if (sessionStatus === "ARCHIVED") return { label: "Archived", tone: "info" };
  if (sem.status === "CLOSED") return { label: "Closed", tone: "neutral" };
  if (sessionStatus === "DRAFT" || sem.opened === false) return { label: "Not started", tone: "neutral" };
  return { label: "Open", tone: "success" };
}

export const ordinal = (n: number) => (n === 1 ? "1st" : "2nd");

/** "1 student" / "3 students" with thousands separators. */
export function count(n: number | null | undefined, one: string, many = `${one}s`) {
  const v = n ?? 0;
  return `${v.toLocaleString("en-NG")} ${v === 1 ? one : many}`;
}

/** "23 h 14 min" (or "14 min", "under a minute") until a time; null once it has passed. */
export function timeLeft(untilIso: string, now = Date.now()): string | null {
  const ms = new Date(untilIso).getTime() - now;
  if (!(ms > 0)) return null;
  const mins = Math.floor(ms / 60_000);
  if (mins < 1) return "under a minute";
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h ? `${h} h ${m} min` : `${m} min`;
}
