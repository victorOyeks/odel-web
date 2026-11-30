// B5 Exams and CBT: shapes from docs/api-b5-exam.md (exam-service) and docs/api-b5-cbt.md (cbt-service).

export interface CourseRef {
  id: string;
  code: string;
  title: string;
}
export type Difficulty = "EASY" | "MEDIUM" | "HARD";
export type QType = "SINGLE" | "MULTIPLE" | "TRUE_FALSE" | "THEORY";
export type QStatus = "AWAITING_REVIEW" | "RETURNED" | "APPROVED" | "RETIRED";
export interface Triple {
  easy: number;
  medium: number;
  hard: number;
}

// ---------------------------------------------------------------- exam-service: banks and questions

export interface BankRow {
  course: CourseRef;
  bankId: string | null;
  status: "NONE" | "OPEN" | "LOCKED";
  questions: number;
  topics: number;
  approved: Triple;
  awaitingReview: number;
  returned: number;
  lastChange: { by: string; at: string; label: string } | null;
  lockedUntil: string | null;
  statusLabel: string;
  canManage: boolean;
  canAdd: boolean;
}
export interface BankList {
  items: BankRow[];
  empty: string | null;
}
export interface Topic {
  id: string;
  name: string;
  position: number;
  approved: Triple;
  total: number;
}
export interface Bank {
  id: string;
  course: CourseRef;
  status: "OPEN" | "LOCKED";
  version: number;
  reviewRequired: boolean;
  topics: Topic[];
  counts: { all: number; approved: number; awaitingReview: number; returned: number; retired: number; theory: number };
  lock: { lockedAt: string; lockedBy: string; until: string | null; label: string } | null;
  subtitle: string;
  can: { add: boolean; review: boolean; lock: boolean; settings: boolean };
  message?: string;
}
export interface QuestionRow {
  id: string;
  number: number;
  text: string;
  type: QType;
  typeLabel: string;
  topic: { id: string; name: string };
  difficulty: Difficulty;
  marks: number;
  status: QStatus;
  statusLabel: string;
  usedInExams: number;
  author: string;
  updatedAt: string;
}
export interface QuestionPage {
  items: QuestionRow[];
  page: number;
  size: number;
  total: number;
  counts: { all: number; awaitingReview: number; returned: number; approved: number; retired: number };
}
export interface GuidePoint {
  point: string;
  marks: number;
}
export interface Question {
  id: string;
  bankId: string;
  number: number;
  version: number;
  type: QType;
  text: string;
  options: { id: string; text: string; correct: boolean }[];
  topic: { id: string; name: string };
  difficulty: Difficulty;
  marks: number;
  markingGuide: GuidePoint[] | null;
  guideNote: string | null;
  status: QStatus;
  reviewComment: string | null;
  reviewedBy: string | null;
  reviewedAt: string | null;
  author: { id: string; fullName: string };
  createdAt: string;
  updatedAt: string;
  usedInExams: number;
  stats: { rightPercent?: number } | null;
  can: { edit: boolean; review: boolean; retire: boolean };
  message?: string;
}
export interface ImportRow {
  row: number;
  status: "READY" | "NEEDS_FIXING" | "SKIPPED" | "ADDED";
  type: string | null;
  topic: string | null;
  difficulty: string | null;
  marks: number | null;
  text: string | null;
  options: string[];
  answer: string | null;
  markingGuide: string | null;
  problems: string[];
}
export interface QImport {
  id: string;
  fileName: string;
  status: "CHECKED" | "ADDED";
  rowsInFile: number;
  ready: number;
  needFixing: number;
  skipped: number;
  added: number;
  rows: ImportRow[];
  checkedAt: string;
  checkedBy: string;
  message: string;
}
export interface UploadLink {
  key: string;
  url: string;
  method: string;
  headers: Record<string, string>;
  expiresAt: string;
}

// ---------------------------------------------------------------- exam-service: exams

export type ExamStatus = "DRAFT" | "PUBLISHED" | "MARKING" | "MARKED";
export interface ExamRow {
  id: string;
  course: CourseRef;
  mode: "CBT" | "PAPER";
  modeLabel: string;
  questionsLabel: string;
  durationMinutes: number;
  durationLabel: string;
  candidates: number;
  setBy: string | null;
  lecturer: string | null;
  status: ExamStatus;
  statusLabel: string;
  scoresDueOn: string | null;
  scoresDueLabel: string | null;
  marking: { label: string | null } | null;
  action: "SET_UP" | "MARK_THEORY" | "UPLOAD_SCORES" | "VIEW";
}
export interface ExamList {
  semester: { id: string; label: string } | null;
  items: ExamRow[];
  courses: { id: string; code: string; title: string; hasExam: boolean; hasBank: boolean }[];
}
export interface Rule {
  topicId: string;
  topic: string;
  type: QType | null;
  easy: number;
  medium: number;
  hard: number;
  inBank: Triple;
  short: Partial<Triple>;
  marks: number;
}
export interface Problem {
  code: string;
  topicId?: string;
  topic?: string;
  difficulty?: Difficulty;
  wanted?: number;
  available?: number;
  message: string;
}
export interface Exam {
  id: string;
  course: CourseRef;
  semester: { id: string; label: string };
  mode: "CBT" | "PAPER";
  status: ExamStatus;
  title: string;
  subtitle: string;
  candidates: number;
  durationMinutes: number;
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
  instructions: string | null;
  bank: { id: string; status: "OPEN" | "LOCKED"; version: number; label: string } | null;
  rules: Rule[];
  otherTopics: { topicId: string; topic: string; approved: number }[];
  theory: { questions: { id: string; number: number; text: string; topic: string; marks: number }[]; answerCount: number; label: string };
  totals: { objective: number; objectiveMarks: number; theoryShown: number; theoryAnswered: number; theoryMarks: number; totalMarks: number; label: string };
  check: { ok: boolean; problems: Problem[] };
  paper: { fileName: string; size: number; uploadedAt: string; uploadedBy: string; printAt: string | null; printLabel: string | null } | null;
  totalMarks: number;
  scoresDueOn: string | null;
  paperVersion: number;
  publishedAt: string | null;
  publishedBy: string | null;
  setBy: string | null;
  papersDrawn: number;
  submissions: number;
  can: { edit: boolean; publish: boolean; unpublish: boolean; mark: boolean; uploadScores: boolean };
  message?: string;
}
export interface PaperQuestion {
  questionId: string;
  number: number;
  section: string;
  type: QType;
  topic?: string;
  difficulty?: Difficulty;
  marks: number;
  text: string;
  options: { id: string; label: string; text: string; correct?: boolean; bankLabel?: string }[];
  markingGuide?: GuidePoint[] | null;
  choose?: number | null;
}
export interface PaperSection {
  key: string;
  title: string;
  answerAll?: boolean;
  answerCount?: number;
}
export interface Preview {
  examId: string;
  sample: number;
  of: number;
  studentLabel: string;
  version: number;
  checksum: string;
  durationMinutes: number;
  totalMarks: number;
  sections: PaperSection[];
  questions: PaperQuestion[];
}

// ---------------------------------------------------------------- exam-service: marking and scores

export interface MarkingOverview {
  semester: { id: string; label: string } | null;
  cards: { examsSat: number; examsScheduled: number; objectiveMarkedPercent: number; objectiveScripts: number; theoryMarkedPercent: number; theoryMarked: number; theoryTotal: number; paperIn: number; paperTotal: number; paperLecturersToUpload: number };
  items: { examId: string; course: CourseRef; mode: string; modeLabel: string; scripts: number; objectiveLabel: string | null; theoryLabel: string | null; theoryMarked: number; theoryTotal: number; paperLabel: string | null; status: string; statusLabel: string; lecturer: string | null; canRemind: boolean }[];
}
export interface ExamMarking {
  exam: Exam;
  scripts: number;
  registered: number;
  absent: number;
  objective: { status: string; average: number | null; max: number };
  theory: { marked: number; total: number; perScript: number; questions: { questionId: string; number: number; title: string; marks: number; answered: number; marked: number; average: number | null; label: string }[] };
  due: string | null;
  dueLabel: string | null;
  canComplete: boolean;
  namesShown: boolean;
}
export interface Script {
  submissionId: string;
  candidate: string;
  position: number;
  of: number;
  label: string;
  question: { id: string; number: number; text: string; marks: number; markingGuide: GuidePoint[] | null };
  answer: string;
  wordCount: number;
  mark: { marks: number; points: number[] | null; comment: string | null; markedBy: string; markedAt: string } | null;
}
export interface ScoreRow {
  row: number;
  matricNumber: string;
  fullName: string | null;
  centre: string | null;
  score: number | null;
  absent: boolean;
  status: "READY" | "NEEDS_FIXING" | "SKIPPED";
  problems: string[];
}
export interface MissingStudent {
  studentId: string;
  matricNumber: string;
  fullName: string;
  centre: string | null;
  decision: "ABSENT" | "INCOMPLETE" | "SCORE" | null;
  score: number | null;
  attendance: string | null;
}
export interface ScoreBatch {
  id: string;
  source: "FILE" | "TYPED";
  fileName: string | null;
  status: "CHECKED" | "CONFIRMED";
  maxScore: number;
  rowsInFile: number;
  ready: number;
  needFixing: number;
  skipped: number;
  missingCount: number;
  rows: ScoreRow[];
  missing: MissingStudent[];
  message: string;
}
export interface ResultRow {
  studentId: string;
  matricNumber: string;
  fullName: string;
  centre: string | null;
  status: "SCORED" | "ABSENT" | "INCOMPLETE" | "AWAITING_THEORY";
  objective: number | null;
  theory: number | null;
  score: number | null;
  maxScore: number;
  source: string;
  final: boolean;
}

// ---------------------------------------------------------------- cbt-service: centres and timetable

export interface CbtRoom {
  id: string;
  name: string;
  letter: string;
  seats: number;
  computers: number;
  outOfOrder: string[];
  workingSeats: number;
}
export interface CbtCentre {
  id: string;
  name: string;
  code: string;
  runsCbt: boolean;
  rooms: CbtRoom[];
  workingSeats: number;
  students: number;
}
export interface CbtExam {
  id: string;
  course: CourseRef;
  semesterId: string;
  mode: "CBT" | "PAPER";
  durationMinutes: number;
  title: string;
  status: string;
  slots: { id: string; label: string; kind: string; status: string }[];
  candidates: number;
}
export interface CentreRef {
  id: string;
  name: string;
  code?: string;
}
export interface Plan {
  exam: { id: string; course: CourseRef | string; mode: string; durationMinutes: number };
  startsAt: string;
  endsAt: string;
  label: string;
  candidates: number;
  eligible: number;
  notPaid: number;
  centres: {
    centre: CentreRef;
    candidates: number;
    workingSeats: number;
    shortBy: number;
    rooms: { id: string; name: string; workingSeats: number; busyWith: string | null }[];
    suggestion: { date: string; startTime: string; label: string; workingSeats: number } | null;
  }[];
  withoutCbtCentre: { centre: CentreRef; students: number; message: string }[];
  clashes: { student: { id: string; matricNumber: string; fullName: string }; centre: string | CentreRef; with: { slotId: string; course: string; label: string } }[];
  clashCount: number;
  problems: string[];
  ok: boolean;
}
export type SlotKind = "REGULAR" | "SPECIAL" | "MAKEUP";
export interface Slot {
  id: string;
  exam: { id: string; title: string; mode: string };
  course: CourseRef;
  semesterId: string;
  kind: SlotKind;
  parentSlotId: string | null;
  status: "DRAFT" | "PUBLISHED" | "CANCELLED";
  startsAt: string;
  endsAt: string;
  durationMinutes: number;
  date: string;
  startTime: string;
  label: string;
  lateUntilLabel: string | null;
  candidates: number;
  seated: number;
  notEligible: number;
  absent: number;
  submitted: number;
  centres?: { centre: CentreRef; candidates: number; seated: number; seatsConfirmed: boolean; sittings: { id: string; room: string; status: string }[] }[];
  publishedAt: string | null;
  publishedByName: string | null;
  clash: boolean;
  message?: string;
}
export type CandidateState = "NOT_ELIGIBLE" | "SEAT_TO_FOLLOW" | "SEATED" | "SIGNED_IN" | "WRITING" | "OFFLINE" | "PAUSED" | "SUBMITTED" | "AWAITING_SYNC" | "ABSENT" | "MOVED";
export interface Candidate {
  id: string;
  student: { id: string; matricNumber: string; fullName: string };
  centre: CentreRef;
  sittingId: string | null;
  room: string | null;
  seat: string | null;
  eligibility: "ELIGIBLE" | "NOT_PAID" | "NOT_REGISTERED";
  eligibilityLabel: string | null;
  state: CandidateState;
  slipIssued: boolean;
  extraMinutes: number;
  absenceReason: string | null;
  makeupSlotId: string | null;
}
export interface CentreSlotRow {
  slot: Slot;
  centre: CentreRef;
  candidates: number;
  seated: number;
  notEligible: number;
  state: "NEEDS_SEATS" | "SEATS_GIVEN" | "RUNNING" | "ENDED";
  label: string;
}
export interface SeatingView {
  slot: Slot;
  centre: CentreRef;
  candidates: number;
  eligible: number;
  notEligible: Candidate[];
  rooms: { room: { id: string; name: string; letter?: string; outOfOrder?: string[] }; sitting: { id: string } | null; workingSeats: number; seated: number; invigilators: { id: string; fullName: string }[] }[];
  unseated: Candidate[];
  seatsConfirmed: boolean;
  shortBy: number;
  message: string | null;
}
export interface SeatList {
  sitting: { id: string; room: string; status: string };
  items: { seat: string; candidate: Candidate | null; outOfOrder: boolean }[];
}

// ---------------------------------------------------------------- cbt-service: console

export interface Clock {
  status: "WAITING" | "RUNNING" | "PAUSED" | "ENDED";
  startedAt: string | null;
  endsAt: string | null;
  endsAtLabel: string | null;
  remainingSeconds: number | null;
  extraMinutes: number;
  pausedReason: string | null;
  warning: "FIVE_MINUTES" | null;
}
export interface Incident {
  id: string;
  kind: string;
  label: string;
  seat: string | null;
  candidate: string | null;
  note: string | null;
  at: string;
  atLabel: string;
  byName: string;
}
export interface ConsoleSeat {
  seat: string;
  candidateId: string | null;
  fullName: string | null;
  matricNumber: string | null;
  state: string;
  answered: number;
  questions: number;
  lastSeenLabel: string | null;
  remainingSeconds: number | null;
  extraMinutes: number;
  note: string | null;
}
export interface ConsoleView {
  id: string;
  slot: Slot;
  centre: CentreRef | string;
  room: string | { id: string; name: string };
  status: "SCHEDULED" | "RUNNING" | "PAUSED" | "ENDED";
  hallLink: string;
  /** The room's set-up hall computers (sign-in works only on them). */
  computers?: { count: number; label: string };
  invigilators: { id: string; fullName: string }[];
  clock: Clock;
  lateUntilLabel: string | null;
  tiles: { expected: number; signedIn: number; writing: number; offline: number; paused: number; submitted: number; absent: number; notStarted: number; awaitingSync: number };
  seats: ConsoleSeat[];
  freeSeats: string[];
  outOfOrder: string[];
  incidents: Incident[];
  canEdit: boolean;
  startWarning: string | null;
  message?: string;
}
export interface SessionReport {
  sitting: unknown;
  expected: number;
  sat: number;
  submitted: number;
  absent: { candidate: Candidate | { fullName: string; seat?: string }; reason: string | null }[];
  awaitingSync: { seat: string; fullName: string; lastSeenLabel: string }[];
  answersOnServer: number;
  incidents: Incident[];
  extraTime: unknown[];
  moves: unknown[];
  synced: boolean;
  message: string;
  /** Changes a removed computer sent after its removal (owner decision of 30 Nov 2026): kept when made before it, refused after. */
  removedComputers?: RemovedComputerCounts;
}
export interface RemovedComputerCounts {
  arrived: number;
  kept: number;
  laterAnswer: number;
  afterRemoval: number;
  otherRefused: number;
  message: string;
}
/** 401 computer_removed from a removed computer's sync: what became of the batch it sent (docs/api-b5-cbt.md §5). */
export interface RemovedSync {
  error: "computer_removed";
  message?: string;
  room?: { centre?: string; room?: string };
  removedAt?: string;
  removedLabel?: string;
  acked?: number[];
  rejected?: { seq: number; reason: string }[];
  kept?: number;
  afterRemoval?: number;
  submitted?: boolean;
}
export interface ConsoleSittingRow {
  id: string;
  slot: Slot;
  centre: CentreRef | string;
  room: string | { id: string; name: string };
  status: string;
  expected: number;
  signedIn: number;
}
export interface ExamDay {
  tiles: { centresRunning: string; writing: number; offline: number; incidents: number };
  items: { sittingId: string; centre: string | CentreRef; room: string | { name: string }; expected: number; signedIn: number; writing: number; offline: number; submitted: number; lastSyncLabel: string | null; incidents: number; status: string }[];
}
export interface Absentee {
  candidate: Candidate;
  slot: Slot;
  reason: string | null;
  makeup: Slot | null;
}

// ---------------------------------------------------------------- cbt-service: student

export interface MyTimetable {
  semester: { id: string; label: string } | null;
  eligible: boolean;
  notice: string | null;
  items: {
    slotId: string;
    candidateId: string;
    course: { code: string; title: string };
    mode: "CBT" | "PAPER";
    kind: SlotKind;
    date: string;
    label: string;
    centre: string | null;
    room: string | null;
    seat: string | null;
    seatLabel: string;
    state: string;
    receiptCode: string | null;
    submittedLabel: string | null;
    makeup: { label: string } | null;
    next: boolean;
  }[];
  slip: { available: boolean; reason: string | null };
}
export interface MySlip {
  student: { fullName: string; matricNumber: string } | string;
  semesterLabel: string;
  rows: { course: { code: string; title: string } | string; mode?: string; label: string; centre: string | null; room: string | null; seat: string | null; slipCode: string | null }[];
  notes: string[];
}

// ---------------------------------------------------------------- exam hall

/** A computer set up for an exam room (docs/api-b5-cbt.md §5 "Hall computers"). */
export interface HallComputer {
  id: string;
  label: string | null;
  enrolledAt: string;
  enrolledLabel: string;
  expiresAt: string;
  expiresLabel: string;
  expired: boolean;
  expiringSoon: boolean;
  lastSeenAt: string | null;
  lastSeenLabel: string;
}
export interface HallComputerList {
  room: { id: string; name: string };
  centre: string;
  count: number;
  label: string;
  items: (HallComputer & { candidate: { id: string; fullName: string; seat: string } | null })[];
  setupCodeMinutes: number;
  computerDays: number;
  canEdit: boolean;
  message?: string;
}
export interface SetupCode {
  code: string;
  display: string;
  expiresAt: string;
  expiresLabel: string;
  validMinutes: number;
  serverTime: string;
  room: string;
  hallLink: string;
  message: string;
}
export interface HallEnrolled {
  computerSecret: string;
  computer: HallComputer;
  centre: string | null;
  room: string | null;
  renewed: boolean;
  message: string;
}
export interface HallRoom {
  centre: string;
  room: string;
  serverTime: string;
  computer?: HallComputer;
  sitting: { id: string; course: string; label: string; status: string; startsAt: string; lateUntil: string | null } | null;
  next: unknown;
  message: string | null;
}
export interface HallSignIn {
  token: string;
  attemptId: string;
  candidate: { fullName: string; matricNumber: string; seat: string; photoUrl?: string | null };
  exam: { course: string; durationMinutes: number; label: string };
  receiptCode: string;
  resumed: boolean;
  pausedSecondsCredited: number;
  seatNote: string | null;
  clock: Clock;
  serverTime: string;
  /** The server's copy of her answers (§5 "Her answers come back at sign-in"): the highest stored seq, the unbroken run, the gaps, the next seq. */
  lastSeq?: number;
  ackedThrough?: number;
  nextSeq?: number;
  missing?: (string | number)[];
  /** Her latest stored answer per question, as the sync posted it (never a correct answer). */
  answers?: { questionId: string; answer: unknown; seq: number; answeredAt: string | null }[];
  /** The questions she flagged for review (answered or not), with the seq of the flag event; never an answer. */
  flagged?: { questionId: string; seq: number }[];
}
export interface HallPaper {
  attemptId: string;
  paperId: string;
  version: number;
  checksum: string;
  paper: { sections: PaperSection[]; questions: PaperQuestion[]; durationMinutes?: number; totalMarks?: number };
  receiptCode: string;
  clock: Clock;
  serverTime: string;
}
export interface SyncResult {
  acked: number[];
  ackedThrough: number;
  /** Gaps as ranges "6-7" or "9" (the real service); plain numbers are accepted too. */
  missing: (string | number)[];
  rejected?: { seq: number; reason: string }[];
  serverTime: string;
  clock: Clock;
  state: string;
  submitted: boolean;
  receiptCode: string;
  message: string | null;
}
export interface HallReceipt {
  receiptCode: string;
  submittedAt: string | null;
  submittedLabel: string | null;
  answered: number;
  questions: number;
  emailed: boolean;
  syncedLate: boolean;
}
