import type { BadgeTone } from "@/components/ui/badge";

export const SHEET_TONE: Record<string, BadgeTone> = { DRAFT: "neutral", SUBMITTED: "info", RETURNED: "danger", APPROVED: "success", PUBLISHED: "brand" };
export const CHANGE_TONE: Record<string, BadgeTone> = { WAITING_HOD: "warning", WAITING_DIRECTOR: "warning", APPLIED: "success", DECLINED: "danger" };
export const SYNC_TONE: Record<string, BadgeTone> = { PENDING: "neutral", ACCEPTED: "success", REJECTED: "danger", SENT_BY_FILE: "info" };
export const SYNC_LABEL: Record<string, string> = { PENDING: "Waiting", ACCEPTED: "Accepted", REJECTED: "Rejected", SENT_BY_FILE: "Sent by file" };
export const STEP_LABEL: Record<string, string> = { HOD: "Head of Department", FACULTY_BOARD: "Faculty board", DIRECTOR: "ODeL director", SENATE: "Senate" };
export const GRADE_TONE = (g: string | undefined): BadgeTone => (!g ? "warning" : g === "F" ? "danger" : g === "I" ? "neutral" : "success");

/** "3.28" (two decimals, as the statement prints it) or "—". */
export const gp = (v: number | null | undefined) => (v == null ? "—" : v.toFixed(2));
/** A score as typed: "24", "17.5"; "—" when missing. */
export const sc = (v: number | null | undefined) => (v == null ? "—" : String(v));
export const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString("en-NG")} ${n === 1 ? one : many}`;
/** The total and grade a row would get with these parts (the 5-point default bands): for the live preview while typing. */
export function preview(ca: number | null, exam: number | null): { total: number; grade: string } | null {
  if (ca == null || exam == null) return null;
  const total = Math.round(ca + exam);
  const grade = total >= 70 ? "A" : total >= 60 ? "B" : total >= 50 ? "C" : total >= 45 ? "D" : total >= 40 ? "E" : "F";
  return { total, grade };
}

/** "56 C", "I" (an Incomplete has no total) or "—": a change's before or after. */
export const totalGrade = (x: { total?: number | null; grade?: string | null } | null | undefined) => [x?.total, x?.grade].filter((v) => v != null && v !== "").join(" ") || "—";
