// B11 Close the semester, start the next (docs/api-b11-semester-close.md in odel-backend).

import type { AcademicSession } from "@/lib/types-b1";

export type SemesterStatus = "OPEN" | "CLOSED";

export interface CloseSemesterRef {
  id: string;
  sessionId: string;
  sessionName: string;
  number: 1 | 2;
  label: string;
  status: SemesterStatus;
  startsOn: string | null;
  endsOn: string | null;
  closedAt: string | null;
  closedByName: string | null;
}

export type CheckState = "DONE" | "WARNING" | "BLOCKING";

export interface CheckItem {
  key: "order" | "results" | "exams" | "approvals" | "incomplete" | "unpaid" | "upcoming" | string;
  state: CheckState;
  count: number;
  title: string;
  message: string;
  link: string | null;
  list: { id: string | null; label: string; detail: string | null }[];
}

export interface CloseCheck {
  semester: CloseSemesterRef;
  canClose: boolean;
  blocking: number;
  warnings: number;
  items: CheckItem[];
}

export interface CloseEffects {
  registrationsFrozen: number;
  coursesArchived: number;
  liveClassesCancelled: number;
  tutorialsCancelled: number;
  carryOverStudents: number;
  carryOverCourses: number;
  probation: number;
  advisedToWithdraw: number;
  eligibleToGraduate: number;
  studentsTold: number;
  staffTold: number;
}

/** POST …/close (preview, closed, already_closed). */
export interface CloseResult {
  result: "preview" | "closed" | "already_closed";
  semester: CloseSemesterRef;
  canClose: boolean;
  blocking: CheckItem[];
  effects: CloseEffects | null;
  message: string;
}

export interface CloseNotice {
  semester: CloseSemesterRef | null;
  message: string | null;
}

export interface Fee {
  amount: number;
  amountLabel: string;
}

export interface Window {
  opensOn: string;
  closesOn: string;
  lateClosesOn: string | null;
}

/** GET / POST /academic/semesters/{id}/open. */
export interface OpenForm {
  semester: CloseSemesterRef;
  previous: CloseSemesterRef | null;
  registration: Window | null;
  fee: Fee | null;
  previousFee?: Fee | null;
  canOpen: boolean;
  reason: string | null;
  openedAt: string | null;
  openedByName: string | null;
}

export interface SemesterIn {
  number: 1 | 2;
  startsOn: string | null;
  endsOn: string | null;
  registration?: Window | null;
}

/** GET / POST /academic/sessions/next. */
export interface NextForm {
  from: AcademicSession;
  draft: AcademicSession | null;
  canStart: boolean;
  reason: string | null;
  suggestedName: string;
  suggestedSemesters: SemesterIn[];
  fee: Fee | null;
}

export interface CopyReview {
  session: { id: string; name: string };
  from: { id: string; name: string };
  courses: number;
  coursesByLevel: { level: number; semester: number; courses: number }[];
  staffing: { copied: number; lecturers: number; facilitators: number; examOfficers: number; coordinators: number; skipped: { what: string; reason: string }[] };
  needsAttentionCount: number;
  needsAttention: { kind: "COURSE" | "CENTRE"; id: string; label: string; issue: string }[];
  grading: string;
  roles: string;
  editPath: string;
}

export interface PromotionCounts {
  students: number;
  promoted: number;
  stayed: number;
  graduating: number;
}

export interface AppliedPromotion {
  id: string;
  status: "APPLIED" | "UNDONE";
  appliedAt: string;
  appliedByName: string;
  undoUntil: string;
  canUndo: boolean;
  undoneAt: string | null;
  undoneByName: string | null;
  counts: PromotionCounts;
}

export interface PromotionException {
  studentId: string;
  matricNumber: string;
  fullName: string;
  programme: string;
  level: number;
  outcome: "STAY" | "GRADUATE";
  reason: string;
}

export interface PromotionPreview {
  session: { id: string; name: string };
  from: { id: string; name: string };
  counts: PromotionCounts;
  byProgramme: { programmeId: string; programme: string; level: number; students: number; promoted: number; stayed: number; graduating: number; toLevel: number }[];
  exceptions: PromotionException[];
  page: number;
  size: number;
  exceptionsTotal: number;
  applied: AppliedPromotion | null;
  canStart: boolean;
  reason: string | null;
}

export interface StartResult {
  result: "started" | "already_started";
  session: AcademicSession;
  promotion: AppliedPromotion;
  message: string;
}

/** GET /academic/me/semester-summary (student). */
export interface SemesterSummary {
  state: "NONE" | "CLOSED" | "GRADUATED";
  status: string;
  semester: CloseSemesterRef | null;
  results: { semesterId: string; gpa: number | null; cgpa: number | null; standing: string; standingLabel: string } | null;
  carryOvers: string[];
  next: { semester: CloseSemesterRef; opensOn: string | null; closesOn: string | null; fee: number | null; feeLabel: string | null } | null;
  graduated: { programme: string; message: string; statementPath: string; progressPath: string } | null;
  message: string | null;
}
