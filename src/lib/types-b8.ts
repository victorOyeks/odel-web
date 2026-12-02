// B8 Assessments (assessment-service, docs/api-b8-assessments.md). Null fields are left out of responses.

export type Kind = "QUIZ" | "ASSIGNMENT";
export type QuestionType = "MCQ" | "TRUE_FALSE" | "FILL_IN" | "SHORT_ANSWER";
export type State = "DRAFT" | "SCHEDULED" | "OPEN" | "CLOSED";
export type MyRole = "LECTURER" | "FACILITATOR" | "VIEWER";

export interface CourseRef {
  id: string;
  code: string;
  title: string;
}
export interface SemesterRef {
  id: string;
  label: string;
}
export interface StudentRef {
  id: string;
  matricNumber: string;
  fullName: string;
  centreName?: string;
}

// ---- 1. courses
export interface CourseItem extends CourseRef {
  myRole: MyRole;
  assessments: number;
  toMark: number;
  onHold: number;
}
export interface CourseList {
  semester?: SemesterRef;
  items: CourseItem[];
}
export interface AssessmentItem {
  id: string;
  kind: Kind;
  title: string;
  state: State;
  stateLabel: string;
  opensAt?: string;
  closesAt?: string;
  closesAtLabel?: string;
  weight?: number;
  totalMarks: number;
  progress?: string;
}
export interface CourseView {
  course: CourseRef;
  semester?: SemesterRef;
  myRole: MyRole;
  caTotal: number;
  weightsTotal: number;
  weightsOk: boolean;
  onHold: number;
  items: AssessmentItem[];
}

// ---- 2. bank
export interface Question {
  id: string;
  type: QuestionType;
  text: string;
  options?: string[];
  answer?: string;
  acceptedAnswers?: string[];
  modelAnswer?: string;
  marks: number;
  topic?: string;
  usedIn?: string[];
  position?: number;
}
export interface QuestionPage {
  items: Question[];
  page: number;
  size: number;
  total: number;
}
export interface QuestionIn {
  type: QuestionType;
  text: string;
  options?: string[];
  answer?: string;
  acceptedAnswers?: string[];
  modelAnswer?: string;
  marks?: number;
  topic?: string;
}

// ---- 3. assessment
export interface Level {
  id: string;
  label: string;
  marks: number;
}
export interface Criterion {
  id: string;
  title: string;
  maxMarks: number;
  levels: Level[];
}
export interface Group {
  centreId: string;
  centreName: string;
  facilitator?: { id: string; name: string };
  students: number;
}
export interface Assessment {
  id: string;
  kind: Kind;
  course: CourseRef;
  semester?: SemesterRef;
  title: string;
  instructions?: string;
  status: "DRAFT" | "PUBLISHED" | "CLOSED";
  state: State;
  stateLabel: string;
  opensAt?: string;
  opensAtLabel?: string;
  closesAt?: string;
  closesAtLabel?: string;
  weight?: number;
  totalMarks: number;
  quiz?: { timeLimitMinutes?: number; attemptLimit: number; showResults: "AFTER_SUBMIT" | "AFTER_CLOSE"; questions: Question[] };
  assignment?: {
    lateRule: "ACCEPT" | "CLOSED";
    latePenaltyPercent?: number;
    lateClosesAt?: string;
    maxFileMb: number;
    allowedTypes: string[];
    markingDueOn?: string;
    brief?: { fileName: string; url?: string };
    rubric: Criterion[];
    rubricTotal: number;
    groups: Group[];
    groupsWithoutFacilitator: string[];
  };
  can: { edit: boolean; publish: boolean; close: boolean; delete: boolean; mark: boolean; release: boolean };
}
export interface AssessmentIn {
  title: string;
  instructions?: string;
  opensAt?: string;
  closesAt?: string;
  timeLimitMinutes?: number | null;
  attemptLimit?: number;
  showResults?: string;
  lateRule?: string;
  latePenaltyPercent?: number;
  lateClosesAt?: string;
  maxFileMb?: number;
  allowedTypes?: string[];
  markingDueOn?: string;
  rubric?: { title: string; levels: { label: string; marks: number }[] }[];
}
export interface UploadLink {
  key: string;
  url: string;
  method: "PUT";
  headers?: Record<string, string>;
  expiresAt: string;
}

// ---- 4. quiz results and short answers
export interface AttemptRow {
  student: StudentRef;
  attemptsUsed: number;
  attemptLimit: number;
  bestScore?: number;
  status: string;
  statusLabel: string;
}
export interface AttemptPage {
  items: AttemptRow[];
  page: number;
  size: number;
  total: number;
  summary: { attempted: number; notAttempted: number; toMark: number };
}
export interface QuestionStat {
  position: number;
  questionId: string;
  text: string;
  type: QuestionType;
  percentRight?: number;
  mostChosenWrong?: string;
  answered: number;
}
export interface ShortAnswer {
  attemptId: string;
  questionId: string;
  position: number;
  question: string;
  modelAnswer?: string;
  marks: number;
  student: StudentRef;
  answer?: string;
  awarded?: number;
  feedback?: string;
}
export interface ShortAnswerPage {
  items: ShortAnswer[];
  page: number;
  size: number;
  total: number;
  marked: number;
  toMark: number;
}

// ---- 5. marking
export interface MarkingItem {
  assessmentId: string;
  title: string;
  courseCode: string;
  courseTitle: string;
  centreId: string;
  centreName: string;
  submitted: number;
  marked: number;
  toMark: number;
  onHold: number;
  late: number;
  markingDueOn?: string;
  status: "TO_MARK" | "DONE";
}
export interface GroupRow {
  centreId: string;
  centreName: string;
  facilitator?: string;
  students: number;
  submitted: number;
  marked: number;
  onHold: number;
  late: number;
  averageMark?: number;
  markingDueOn?: string;
  behind: boolean;
}
export type SubmissionStatus = "NOT_SUBMITTED" | "SUBMITTED" | "MARKED" | "RELEASED";
export interface SubmissionRow {
  id?: string;
  student: StudentRef;
  submittedAt?: string;
  submittedAtLabel?: string;
  late: boolean;
  extensionTo?: string;
  status: SubmissionStatus;
  statusLabel: string;
  mark?: number;
  finalMark?: number;
  similarityPercent?: number;
  flagged: boolean;
  onHold: boolean;
}
export interface SubmissionPage {
  items: SubmissionRow[];
  page: number;
  size: number;
  total: number;
  counts: { submitted: number; notMarked: number; marked: number; late: number; flagged: number; released: number; notSubmitted: number };
}
export interface Originality {
  status: "PENDING" | "DONE" | "NO_TEXT" | "FAILED";
  similarityPercent?: number;
  flagged: boolean;
  decision?: "CLEARED" | "HELD";
}
export interface SubmissionDetail {
  id: string;
  assessment: { id: string; title: string; totalMarks: number; latePenaltyPercent?: number };
  student: StudentRef;
  submittedAt?: string;
  submittedAtLabel?: string;
  late: boolean;
  version: number;
  receiptCode: string;
  file?: { fileName: string; sizeBytes: number; url?: string };
  status: SubmissionStatus;
  rubric: (Criterion & { chosenLevelId?: string; comment?: string })[];
  feedback?: string;
  mark?: number;
  penalty?: number;
  finalMark?: number;
  markedBy?: string;
  originality: Originality;
}
export interface ReleaseResult {
  willRelease?: number;
  onHold: number;
  notMarked?: number;
  released?: number;
}

// ---- 6. originality
export interface OriginalityReport {
  status: Originality["status"];
  similarityPercent?: number;
  flagged: boolean;
  checkedAt?: string;
  sources?: { label: string; percent: number; sessionName?: string }[];
  passages?: { text: string; source: string }[];
  decision?: "CLEARED" | "HELD";
  decisionNote?: string;
}
export interface OnHoldItem {
  submissionId: string;
  assessmentTitle: string;
  student: StudentRef;
  centreName?: string;
  similarityPercent?: number;
  topSource?: string;
  status: string;
}

// ---- 7. extensions
export interface Extension {
  id: string;
  student: StudentRef;
  reason?: string;
  askedFor?: string;
  askedAt?: string;
  status: "REQUESTED" | "APPROVED" | "DECLINED";
  newDueAt?: string;
  newDueAtLabel?: string;
  decidedBy?: string;
  note?: string;
}

// ---- 8. gradebook
export interface Gradebook {
  course: CourseRef;
  caTotal: number;
  weightsOk: boolean;
  columns: { assessmentId: string; title: string; weight?: number; totalMarks: number }[];
  items: {
    student: StudentRef;
    cells: { assessmentId: string; mark?: number; counts: number; tag?: string }[];
    ca: number;
    sentCa?: number;
    changedSinceSending: boolean;
  }[];
  page: number;
  size: number;
  total: number;
  sent?: { at: string; atLabel: string; count: number };
  changesSinceSending: number;
}

// ---- 9. student
export type MyStatus = "NOT_STARTED" | "IN_PROGRESS" | "SUBMITTED" | "LATE" | "MARKED" | "CLOSED_MISSED";
export interface MyItem {
  id: string;
  kind: Kind;
  course: CourseRef;
  title: string;
  state: State;
  closesAt?: string;
  closesAtLabel?: string;
  myStatus: MyStatus;
  myStatusLabel: string;
  score?: string;
}
export interface MyList {
  items: MyItem[];
  counts: { all: number; todo: number; done: number };
}
export interface MySubmission {
  id: string;
  fileName: string;
  sizeBytes: number;
  submittedAt: string;
  submittedAtLabel?: string;
  late: boolean;
  version: number;
  receiptCode: string;
  /** MARKED once the marks are released (an unreleased mark stays SUBMITTED for her). */
  status: "SUBMITTED" | "MARKED";
  mark?: number;
  penalty?: number;
  finalMark?: number;
  feedback?: string;
  criteria?: { title: string; maxMarks: number; level?: string; marks?: number; comment?: string }[];
}
export interface MyAssessment {
  id: string;
  kind: Kind;
  course: CourseRef;
  title: string;
  instructions?: string;
  state: State;
  opensAt?: string;
  closesAt?: string;
  closesAtLabel?: string;
  totalMarks: number;
  quiz?: {
    timeLimitMinutes?: number;
    attemptLimit: number;
    attemptsUsed: number;
    activeAttemptId?: string;
    canStart: boolean;
    cannotStartReason?: string;
    attempts: { id: string; number: number; score?: number; submittedAt?: string; toMark: number }[];
  };
  assignment?: {
    dueAt: string;
    dueAtLabel?: string;
    lateRule: "ACCEPT" | "CLOSED";
    latePenaltyPercent?: number;
    lateClosesAt?: string;
    maxFileMb: number;
    allowedTypes: string[];
    brief?: { fileName: string; url?: string };
    rubric: { title: string; maxMarks: number }[];
    submission?: MySubmission;
    extension?: { status: Extension["status"]; askedFor?: string; newDueAt?: string; newDueAtLabel?: string; note?: string };
    canSubmit: boolean;
    cannotSubmitReason?: string;
  };
}
export interface PlayerQuestion {
  id: string;
  position: number;
  type: QuestionType;
  text: string;
  options?: string[];
  marks: number;
}
export interface AttemptStarted {
  attemptId: string;
  number: number;
  token: string;
  endsAt?: string;
  secondsLeft: number;
  resumed?: boolean;
  questions: PlayerQuestion[];
  answers: Record<string, string>;
}
export interface AttemptResult {
  attemptId: string;
  number?: number;
  status: "IN_PROGRESS" | "SUBMITTED";
  autoSubmitted: boolean;
  secondsLeft?: number;
  score?: number;
  totalMarks: number;
  toMark: number;
  resultsShown: boolean;
  resultsFrom?: string;
  questions?: (PlayerQuestion & { yourAnswer?: string; right?: boolean; /** Already in words (the option's text, True / False, the first accepted answer), never an option number. */ rightAnswer?: string; awarded?: number; feedback?: string })[];
}
export interface Receipt {
  receiptCode: string;
  submittedAt: string;
  submittedAtLabel?: string;
  late: boolean;
  version: number;
  fileName: string;
  sizeBytes: number;
}
export interface Coursework {
  items: {
    course: CourseRef;
    caTotal: number;
    ca?: number;
    complete: boolean;
    lines: { title: string; weight?: number; mark?: number; totalMarks: number; counts?: number; tag?: string }[];
    sentToResults: boolean;
  }[];
}
