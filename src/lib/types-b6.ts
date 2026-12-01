// B6 Results: shapes from docs/api-b6-results.md (results-service), checked against its DTOs. Null fields are left out of
// responses, so every nullable field is optional here.

export interface Ref {
  id: string;
  name: string;
}
export interface SemesterRef {
  id: string;
  label: string;
}
export interface ResultCourse {
  id: string;
  code: string;
  title: string;
  units: number;
  level: number;
}
export type SheetStatus = "DRAFT" | "SUBMITTED" | "RETURNED" | "APPROVED" | "PUBLISHED";
export type StepKind = "HOD" | "FACULTY_BOARD" | "DIRECTOR" | "SENATE";
export type CaSource = "TYPED" | "UPLOADED" | "COURSEWORK";

// ---------------------------------------------------------------- sheets (RS-01 … RS-06c)

export interface SheetItem {
  id: string;
  course: ResultCourse;
  lecturer?: { id: string; fullName: string };
  department?: Ref;
  status: SheetStatus;
  statusLabel: string;
  students: number;
  caIn: number;
  examIn: number;
  missing: number;
  submittedAt?: string;
  waitingSinceLabel?: string;
  canEdit: boolean;
}
export interface SheetList {
  semester?: SemesterRef;
  items: SheetItem[];
  empty?: string;
}
export interface SheetRow {
  studentId: string;
  matricNumber: string;
  fullName: string;
  centre?: string;
  programme?: string;
  ca?: number;
  caMax: number;
  exam?: number;
  examMax: number;
  examSource: "EXAM" | "TYPED" | "NONE";
  examStatus: "SCORED" | "ABSENT" | "INCOMPLETE" | "AWAITING_THEORY" | "MARKING" | "HELD" | "NONE";
  total?: number;
  grade?: string;
  point?: number;
  decision?: "ABSENT" | "INCOMPLETE";
  missing: ("CA" | "EXAM")[];
  flag?: string;
  /** Changed by a change request, or since the sheet was last returned (then `was` holds the values at the return). */
  changed: boolean;
  was?: { ca?: number; exam?: number; total?: number; grade?: string; decision?: "ABSENT" | "INCOMPLETE"; at: string };
}
export interface SheetStats {
  students: number;
  complete: number;
  missing: number;
  passRate?: number;
  passed: number;
  average?: number;
  grades: { grade: string; count: number }[];
  label: string;
}
export interface SheetEvent {
  action: string;
  step?: string;
  by: string;
  at: string;
  label: string;
  comment?: string;
  answer?: string;
}
export interface Sheet {
  id: string;
  course: ResultCourse;
  semester: SemesterRef;
  lecturer?: { id: string; fullName: string };
  department?: Ref;
  faculty?: Ref;
  status: SheetStatus;
  statusLabel: string;
  step?: { index: number; kind: StepKind; label: string };
  caSource: CaSource;
  /** "Typed" | "Uploaded" | "From assessments" (B8). */
  caSourceLabel?: string;
  weights: { ca: number; exam: number; label: string };
  rows: SheetRow[];
  stats: SheetStats;
  timeline: SheetEvent[];
  returned?: { by: string; stepLabel: string; comment: string; at: string };
  can: { edit: boolean; submit: boolean; approve: boolean; return: boolean; requestChange: boolean };
}
export interface CaCheck {
  id: string;
  rows: { row: number; matricNumber: string; fullName?: string; ca?: number; status: "READY" | "NEEDS_FIXING"; problem?: string }[];
  ready: number;
  needFixing: number;
  missingStudents: { studentId: string; matricNumber: string; fullName: string }[];
  message: string;
}

// ---------------------------------------------------------------- approvals (RS-08 … RS-13c, RS-17 …)

export interface InboxSheet {
  id: string;
  course: ResultCourse;
  lecturer?: string;
  students: number;
  passRate?: number;
  waitingSince?: string;
  waitingLabel?: string;
  flags: string[];
}
export interface InboxGroup {
  key: string;
  label: string;
  department?: Ref;
  faculty?: Ref;
  semesterId?: string;
  semesterLabel?: string;
  sheets: InboxSheet[];
  coursesIn: number;
  coursesTotal: number;
  students: number;
  summary: string;
}
export interface Inbox {
  semester?: SemesterRef;
  step?: StepKind;
  stepLabel?: string;
  groups: InboxGroup[];
  changes: Change[];
  counts: { sheets: number; changes: number };
}
export interface BulkApproved {
  approved: number;
  notYetHere: number;
  nextStep?: string;
  message: string;
}
export interface SenateDecision {
  id: string;
  decision: "APPROVED" | "NOT_APPROVED";
  minuteRef: string;
  meetingOn: string;
  comment?: string;
  recordedBy: string;
  at: string;
  sheets: number;
}
export interface SenateView {
  waiting: { sheets: number; students: number; faculties: { id: string; name: string; sheets: number }[] };
  decisions: SenateDecision[];
  changesToNote: Change[];
}
/** RS-17a: GET /results/senate/waiting, by faculty and department. */
export interface SenateWaiting {
  semester?: SemesterRef;
  sheets: number;
  students: number;
  summary: string;
  faculties: { id?: string; name: string; count: number; students: number; departments: { id?: string; name: string; count: number; students: number; sheets: InboxSheet[] }[] }[];
}
/** RS-15g: GET /results/holds/students, the student to hold. */
export interface StudentHit {
  id: string;
  matricNumber: string;
  fullName: string;
  centre?: string;
  programme?: string;
  level: number;
  held: boolean;
}
export interface BroadCell {
  courseId: string;
  code?: string;
  total?: number;
  grade?: string;
  missing: boolean;
}
export interface Graduation {
  status: "ELIGIBLE" | "NOT_ELIGIBLE" | "NOT_YET";
  degreeClass?: string;
  reasons: string[];
  message?: string;
}
export interface BroadStudent {
  studentId: string;
  matricNumber: string;
  fullName: string;
  centre?: string;
  programme?: string;
  cells: BroadCell[];
  units: number;
  gpa?: number;
  cgpa?: number;
  provisional: boolean;
  standing?: string;
  flags: string[];
  graduation?: Graduation;
}
export interface Broadsheet {
  department?: Ref;
  level?: number;
  semester?: SemesterRef;
  finalLevel: boolean;
  courses: { id: string; code: string; units: number; status: SheetStatus; statusLabel: string }[];
  students: BroadStudent[];
  cards: { students: number; coursesIn: number; coursesTotal: number; passRate?: number; probation: number; carryOvers: number; eligibleToGraduate?: { eligible: number; of: number } };
}
export interface SummaryRow {
  id: string;
  name: string;
  sheets: number;
  approvedHere: number;
  students: number;
  passRate?: number;
  probation: number;
  status: string;
  statusLabel: string;
}
export interface Summary {
  semester?: SemesterRef;
  groupBy: "FACULTY" | "DEPARTMENT";
  rows: SummaryRow[];
  totals?: SummaryRow;
}

// ---------------------------------------------------------------- changes (RS-07 … RS-11d)

export interface ScoreSet {
  score?: number;
  total?: number;
  grade?: string;
  point?: number;
}
export interface Change {
  id: string;
  sheetId: string;
  course: ResultCourse;
  student: { id: string; matricNumber: string; fullName: string };
  part: "CA" | "EXAM";
  old: ScoreSet;
  new: ScoreSet;
  reason: string;
  evidence: string;
  evidenceUrl?: string;
  status: "WAITING_HOD" | "WAITING_DIRECTOR" | "APPLIED" | "DECLINED";
  statusLabel: string;
  requestedBy: string;
  requestedAt: string;
  hod?: { by: string; at: string; label?: string };
  director?: { by: string; at: string; label?: string };
  declined?: { by: string; at: string; reason: string; step: "HOD" | "DIRECTOR" };
  effect?: { gpaBefore?: number; gpaAfter?: number; cgpaBefore?: number; cgpaAfter?: number };
  senateNoted?: { minuteRef: string; at: string };
}

// ---------------------------------------------------------------- publishing and holds (RS-15 …)

export interface PublishView {
  semester?: SemesterRef;
  sheets: { approved: number; total: number; waiting: { code: string; statusLabel: string }[] };
  students: { release: number; held: number; total: number };
  holds: { conduct: number; university: number };
  scheduled?: { id: string; at: string; label: string };
  published: { id: string; at: string; label: string; released: number; held: number; sheets: number; by?: string }[];
  note?: string;
  canPublish: boolean;
}
export interface Publication {
  id: string;
  status: string;
  scheduledFor?: string;
  scheduledLabel?: string;
  publishedAt?: string;
  released: number;
  held: number;
  sheets: number;
  message?: string;
}
export interface Hold {
  id: string;
  student: { id: string; matricNumber: string; fullName: string };
  centre?: string;
  semesterId?: string;
  reason: "CONDUCT" | "UNIVERSITY";
  reasonLabel: string;
  note?: string;
  since: string;
  by?: string;
  status: "ACTIVE" | "RELEASED";
  releasedAt?: string;
  releasedBy?: string;
}

// ---------------------------------------------------------------- portal sync (RS-16 …)

export interface SyncBatch {
  id: string;
  kind: "PUBLICATION" | "CHANGE" | "RELEASE";
  createdAt: string;
  label: string;
  records: number;
  accepted: number;
  rejected: number;
  pending: number;
  sentByFile?: number;
  mode: string;
}
export interface SyncList {
  items: SyncBatch[];
  withheld: number;
  note?: string;
}
export interface SyncRecord {
  id: string;
  student: { id: string; matricNumber: string; fullName: string };
  courseCode?: string;
  status: "PENDING" | "ACCEPTED" | "REJECTED" | "SENT_BY_FILE";
  reason?: string;
  fix?: string;
  attempts: number;
  lastAttemptAt?: string;
  acceptedAt?: string;
  log?: { at: string; status: string; reason?: string }[];
}
export interface SyncBatchView {
  batch: SyncBatch;
  records: SyncRecord[];
  message?: string;
}
export interface SyncRecordDetail {
  record: SyncRecord;
  payload?: unknown;
}

// ---------------------------------------------------------------- audit and settings (RS-14)

export interface ResultsAuditItem {
  at: string;
  label: string;
  action: string;
  actionLabel: string;
  actor?: { id?: string; name: string; role?: string };
  course?: string;
  summary: string;
  old?: unknown;
  new?: unknown;
}
export interface ResultsAudit {
  items: ResultsAuditItem[];
  page: number;
  size: number;
  total: number;
  filters: { courses: { id: string; label: string }[]; people: { id: string; label: string }[]; actions: { id: string; label: string }[] };
}
export interface ResultsSettings {
  steps: { kind: StepKind; label: string }[];
  available: StepKind[];
  senateRecorders: string[];
  publisher: string;
  portalMode: string;
}

// ---------------------------------------------------------------- student (G-01 … G-04b, E-32 … E-34b)

export interface MyResults {
  current?: {
    semester?: SemesterRef;
    state: "NOT_YET" | "PUBLISHED" | "HELD";
    stateLabel?: string;
    timeline: { label: string; done: boolean }[];
    held?: { reason: "CONDUCT" | "UNIVERSITY"; message: string };
  };
  latest?: { semesterId: string; label: string; gpa?: number; cgpa?: number };
  cgpa?: number;
  standing?: string;
  standingLabel?: string;
  notices: { kind: "PUBLISHED" | "PROBATION" | "CHANGED" | "HELD" | "WITHDRAW"; title: string; body: string; at?: string; link?: string }[];
}
export interface MyCourseLine {
  code: string;
  title: string;
  units: number;
  ca?: number;
  exam?: number;
  total?: number;
  grade?: string;
  point?: number;
  carryOver: boolean;
  status: "GRADED" | "INCOMPLETE";
  note?: string;
  amended?: { at: string; label: string };
}
export interface MySemester {
  semester: SemesterRef;
  courses: MyCourseLine[];
  units: number;
  points: number;
  gpa?: number;
  cgpa?: number;
  gpaNote?: string;
  standing?: string;
  standingLabel?: string;
  carryOvers: string[];
  statement?: { code: string; version: number; amended: boolean; url: string };
  changes: { courseCode: string; old: { grade?: string; total?: number }; new: { grade?: string; total?: number }; reason: string; steps: string[]; at: string }[];
}
export interface MyHistory {
  items: { semesterId?: string; label: string; level?: number; units: number; gpa?: number; cgpa?: number; standing?: string; source: "EARLIER" | "PLATFORM"; open: boolean }[];
  cgpa?: number;
  unitsCounted: number;
}
export interface MyProgress {
  programme?: { id: string; code: string; name: string };
  level: number;
  finalLevel: number;
  unitsPassed: number;
  unitsRequired?: number;
  percent?: number;
  carryOvers: { code: string; title?: string; units: number; from: string }[];
  graduation: Graduation;
}
export interface StatementCheck {
  valid: boolean;
  current: boolean;
  student?: { fullName: string; matricNumber: string };
  university?: string;
  semester?: string;
  gpa?: number;
  cgpa?: number;
  issuedAt?: string;
  message: string;
}
