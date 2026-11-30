// B10 Full operations: the shapes of docs/api-b10-operations.md (null fields may be left out).

export interface CourseRef {
  id: string;
  code: string;
  title: string;
}

// ---------------------------------------------------------------- online proctored exams (exam-service)

export interface OnlineRules {
  examId: string;
  course: CourseRef;
  status: string;
  online: boolean;
  opensAt?: string | null;
  closesAt?: string | null;
  windowLabel?: string | null;
  durationMinutes: number;
  snapshotIntervalSeconds: number;
  snapshotGapMinutes: number;
  snapshotMaxKb: number;
  maxWarnings: number;
  allowedTabSwitches: number;
  keepSnapshotsDays: number;
  sittingsStarted: number;
  canEdit: boolean;
  message?: string | null;
}

export type SittingResult = "PENDING" | "CLEARED" | "REFERRED" | "PANEL_CLEARED" | "PANEL_MARK_ZERO" | "NONE";

export interface MySitting {
  id: string;
  status: "CHECKING" | "IN_PROGRESS" | "SUBMITTED";
  checked: boolean;
  consented: boolean;
  startedAt?: string | null;
  endsAt?: string | null;
  secondsLeft: number;
  warnings: number;
  warningsLeft: number;
  submittedAt?: string | null;
  receipt?: string | null;
  result?: SittingResult | null;
  resultLabel?: string | null;
  resultNote?: string | null;
}

export type OnlineStep = "CHECK" | "CONSENT" | "WAIT" | "START" | "CONTINUE" | "CLOSED" | "DONE";

export interface MyOnlineExam {
  examId: string;
  course: CourseRef;
  title?: string | null;
  opensAt: string;
  closesAt: string;
  windowLabel: string;
  durationMinutes: number;
  snapshotIntervalSeconds: number;
  maxWarnings: number;
  step: OnlineStep;
  stepLabel: string;
  sitting?: MySitting | null;
}

export interface PaperOption {
  id: string;
  label: string;
  text: string;
}
export interface PaperQuestion {
  questionId: string;
  number: number;
  section?: string | null;
  type: "SINGLE" | "MULTIPLE" | "TRUE_FALSE" | "THEORY";
  marks: number;
  text: string;
  options?: PaperOption[] | null;
  choose?: number | null;
}
export interface Answer {
  questionId: string;
  optionIds?: string[] | null;
  text?: string | null;
}

export interface Started {
  sitting: MySitting;
  paperId: string;
  durationMinutes: number;
  totalMarks: number;
  sections?: { key: string; title: string }[];
  questions: PaperQuestion[];
  answers: Answer[];
  snapshotIntervalSeconds: number;
  snapshotMaxKb: number;
  resumed: boolean;
}

export interface WarningReply {
  warnings: number;
  maxWarnings: number;
  warningsLeft: number;
  submitted: boolean;
  message: string;
}

export interface SnapshotLink {
  key: string;
  url: string;
  method: string;
  headers?: Record<string, string>;
  expiresAt: string;
  maxKb: number;
}

export interface ProctorExamRow {
  examId: string;
  course: CourseRef;
  title?: string | null;
  opensAt: string;
  windowLabel: string;
  sittings: number;
  submitted: number;
  toReview: number;
  cleared: number;
  referred: number;
  reviewedLabel: string;
}

export interface Flag {
  code: string;
  label: string;
}

export interface QueueRow {
  sittingId: string;
  student: { id: string; matricNumber: string; fullName: string; centre?: string | null };
  startedAt?: string | null;
  submittedAt?: string | null;
  submitReason?: "SUBMITTED" | "TIME_UP" | "WARNINGS" | null;
  warnings: number;
  tabSwitches: number;
  snapshots: number;
  flags: Flag[];
  review: "NONE" | "PENDING" | "CLEARED" | "REFERRED";
  reviewLabel: string;
}

export interface Queue {
  exam: ProctorExamRow;
  items: QueueRow[];
  page: number;
  size: number;
  total: number;
  showingLabel: string;
}

export interface Decision {
  status: string;
  label: string;
  note?: string | null;
  by?: string | null;
  at?: string | null;
}

export interface SittingDetail {
  id: string;
  examId: string;
  course: CourseRef;
  student: QueueRow["student"];
  status: string;
  check?: { cameraOk: boolean; browser?: string | null; browserOk: boolean; screenWidth?: number | null; screenHeight?: number | null; checkedAt?: string | null } | null;
  consentAt?: string | null;
  startedAt?: string | null;
  endsAt?: string | null;
  submittedAt?: string | null;
  submitReason?: string | null;
  warnings: number;
  tabSwitches: number;
  otherDevices: number;
  snapshotCount: number;
  flags: Flag[];
  review?: Decision | null;
  outcome?: Decision | null;
  timeline: { at: string; kind: string; label: string; detail?: string | null }[];
  photos: { id: string; takenAt: string; sizeBytes: number; url?: string | null }[];
  canDecide: boolean;
  canRecordOutcome: boolean;
}

// ---------------------------------------------------------------- transcripts (results-service)

export type TranscriptStatus = "TO_CHECK" | "ON_HOLD" | "SIGNED" | "REJECTED";

export interface TranscriptRequest {
  id: string;
  number: string;
  type: "OFFICIAL" | "STUDENT_COPY";
  typeLabel: string;
  delivery?: "EMAIL" | "COURIER" | "COLLECT" | null;
  deliveryLabel?: string | null;
  receiverName?: string | null;
  receiverEmail?: string | null;
  address?: string | null;
  purpose?: string | null;
  fee: number;
  feeLabel: string;
  status: TranscriptStatus;
  statusLabel: string;
  holdReason?: string | null;
  holdMessage?: string | null;
  rejectedReason?: string | null;
  code?: string | null;
  checkAt?: string | null;
  signedAt?: string | null;
  signedBy?: string | null;
  createdAt: string;
  steps: { key: string; label: string; done: boolean; at?: string | null }[];
  canDownload: boolean;
}

export interface TranscriptRow {
  id: string;
  number: string;
  student: { id: string; matricNumber: string; fullName: string; programme?: string | null };
  typeLabel: string;
  deliveryLabel?: string | null;
  sendTo: string;
  status: TranscriptStatus;
  statusLabel: string;
  createdAt: string;
}

export interface TranscriptList {
  items: TranscriptRow[];
  page: number;
  size: number;
  total: number;
  counts: Partial<Record<TranscriptStatus, number>>;
}

export interface TranscriptDetail {
  request: TranscriptRequest;
  student: { id: string; matricNumber: string; fullName: string; programme?: string | null; centre?: string | null; email?: string | null };
  semesters: { label: string; level?: number | null; courses: { code: string; title: string; units: number; total?: number | null; grade?: string | null; point?: number | null }[]; gpa?: number | null; cgpa?: number | null; source: "EARLIER" | "PLATFORM" }[];
  cgpa?: number | null;
  covers?: string | null;
  checks: { label: string; ok: boolean; note?: string | null }[];
  canSign: boolean;
  canHold: boolean;
  canRelease: boolean;
  canReject: boolean;
}

export interface DocumentCheck {
  valid: boolean;
  current: boolean;
  student?: { fullName: string; matricNumber: string };
  university?: string;
  semester?: string;
  gpa?: number | null;
  cgpa?: number | null;
  issuedAt?: string;
  message: string;
  document?: "TRANSCRIPT" | "STATEMENT";
}

// ---------------------------------------------------------------- NUC pack (reporting-service)

export interface NucPack {
  id: string;
  sessionLabel: string;
  semesterLabel?: string | null;
  files: number;
  sizeBytes: number;
  builtBy: string;
  builtAt: string;
  fileName: string;
}

// ---------------------------------------------------------------- centre tools (centre-service)

export interface TimetableEntry {
  id: string;
  kind: "SESSION" | "BOOKING";
  type: string;
  title: string;
  courseCode?: string | null;
  startsAt: string;
  endsAt: string;
  label: string;
  seriesId?: string | null;
}

export interface TimetableRoom {
  id: string;
  name: string;
  seats: number;
  outOfUse?: { reason: string; since: string; by?: string | null } | null;
  entries: TimetableEntry[];
}

export interface Timetable {
  centre: { id: string; name: string };
  weekStart: string;
  weekEnd: string;
  weekLabel: string;
  previousWeek: string;
  nextWeek: string;
  rooms: TimetableRoom[];
  canBook: boolean;
}

export interface Booking {
  id: string;
  room: { id: string; name: string };
  type: string;
  typeLabel: string;
  courseId?: string | null;
  courseCode?: string | null;
  title: string;
  startsAt: string;
  endsAt: string;
  label: string;
  seriesId?: string | null;
  status: "SCHEDULED" | "CANCELLED";
  cancelReason?: string | null;
}

export type IssueStatus = "OPEN" | "ASSIGNED" | "RESOLVED";

export interface IssueRow {
  id: string;
  centre: { id: string; name: string };
  type: string;
  typeLabel: string;
  title: string;
  room?: string | { id: string; name: string } | null;
  affectsExams: boolean;
  status: IssueStatus;
  statusLabel: string;
  assignedTo?: string | null;
  loggedBy?: string | null;
  createdAt: string;
  updatedAt?: string | null;
}

export interface IssueList {
  items: IssueRow[];
  page: number;
  size: number;
  total: number;
  counts: Partial<Record<IssueStatus, number>>;
}

export interface IssueDetail {
  issue: IssueRow;
  description?: string | null;
  history: { at: string; by: string; byRole?: string | null; statusFrom?: string | null; statusTo?: string | null; assignedTo?: string | null; note?: string | null }[];
  canUpdate: boolean;
}

// ---------------------------------------------------------------- provider console (tenant-service, identity-service)

export interface Feature {
  key: string;
  label: string;
  description?: string | null;
  available: boolean;
  enabled: boolean;
  availabilityLabel?: string | null;
  reason?: string | null;
  changedBy?: string | null;
  changedAt?: string | null;
}

export interface FeatureList {
  tenantId: string;
  university: string;
  items: Feature[];
}

export interface PlatformHealth {
  overall: "OK" | "DEGRADED" | "UNKNOWN";
  overallLabel: string;
  checkedAt?: string | null;
  services: { name: string; label: string; up: boolean; uptime24h?: number | null; uptime30d?: number | null; responseMs?: number | null; lastCheckedAt?: string | null }[];
  video: { mode: string; reachable: boolean; message?: string | null };
  payments: { mode: string; reachable: boolean; lastWebhookAt?: string | null; lastWebhookLabel?: string | null; message?: string | null };
  email: { mode: string; lastSentAt?: string | null; lastSentLabel?: string | null; sentLast24h: number; failedLast24h: number; message?: string | null };
}

export interface SupportAccount {
  id: string;
  fullName: string;
  email?: string | null;
  matricNumber?: string | null;
  kind: "STUDENT" | "STAFF";
  status: string;
  university: { id: string; name: string };
}

export interface SupportView {
  id: string;
  status: "ACTIVE" | "EXPIRED" | "ENDED";
  reason: string;
  ticket: string;
  startedBy: string;
  startedAt: string;
  expiresAt: string;
  endedAt?: string | null;
  banner?: { text: string; endsAt: string; endsAtLabel: string; minutesLeft: number } | null;
  account?: SupportAccount & {
    roles: { role: string; label: string; scope?: string | null }[];
    lastSignInAt?: string | null;
    twoStepSetUp?: boolean;
    lockedNow?: boolean;
    consentAt?: string | null;
    createdAt?: string | null;
  };
  activity?: { at: string; action: string; summary: string }[];
}

export interface SupportViewRow {
  id: string;
  userId: string;
  userName: string;
  university: { id: string; name: string };
  reason: string;
  ticket: string;
  startedBy: string;
  startedAt: string;
  expiresAt: string;
  endedAt?: string | null;
  status: "ACTIVE" | "EXPIRED" | "ENDED";
}
