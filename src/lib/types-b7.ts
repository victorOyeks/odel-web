// B7 Centres and dashboards: centre-service (docs/api-b7-centres.md) and reporting-service (docs/api-b7-reporting.md).
// Null fields are left out of responses, so most optional fields are `?`.

// ---------------------------------------------------------------- centre-service

export interface CentreRef {
  id: string;
  code?: string;
  name: string;
}

export interface MyCentre {
  id: string;
  code: string;
  name: string;
  coordinator?: { id: string; fullName: string } | null;
  students: number;
}

export type ListFilter = Partial<Record<"q" | "programmeId" | "level" | "registration" | "fee" | "activity", string | number | null>>;

export type Mark = "PRESENT" | "LATE" | "ABSENT" | null;
export type MarkSource = "TICK" | "QR" | "CODE" | "OFFLINE" | "CORRECTION";

export interface InPersonSession {
  id: string;
  kind: "TUTORIAL" | "PAPER_EXAM";
  course: { id: string; code: string; title: string };
  title: string;
  centre: CentreRef;
  room?: { id: string; name: string } | null;
  date: string;
  startTime: string;
  endTime: string;
  label: string;
  facilitator?: string | null;
  status: "SCHEDULED" | "CANCELLED";
  when: "UPCOMING" | "TODAY" | "PAST";
  cancelReason?: string | null;
  expected: number;
  marked: { present: number; late: number; absent: number; notMarked: number };
  saved: boolean;
  savedLabel?: string | null;
  lateAfterMinutes?: number;
  checkIn: { open: boolean; closesAt?: string | null; lateAfterMinutes: number; checkedIn: number };
}

export interface ChangeRequest {
  id: string;
  field: "OPENING_HOURS" | "PHONE" | "POWER_BACKUP";
  fieldLabel: string;
  current?: string | null;
  proposed: string;
  reason?: string | null;
  status: "PENDING" | "APPROVED" | "DECLINED" | "WITHDRAWN";
  requestedBy?: string;
  requestedAt?: string;
  requestedLabel?: string;
  decidedBy?: string | null;
  decidedAt?: string | null;
  declineReason?: string | null;
  banner?: string;
  centre?: CentreRef;
}

export interface CentreOverview {
  centre: CentreRef;
  semester?: { id: string; label: string } | null;
  state: "READY" | "NO_STUDENTS" | "NO_SESSION";
  cards: {
    students: { count: number; filter: ListFilter };
    feePaid: { count: number; filter: ListFilter };
    registered: { count: number; filter: ListFilter };
    active: { percent?: number | null; filter: ListFilter };
    inactive: { count: number; label: string; filter: ListFilter };
  };
  activity: { available: boolean; computedAt?: string };
  today: InPersonSession[];
  thisWeek: InPersonSession[];
  computers: { total: number; working: number; outOfService: { roomId: string; room: string; seat: string }[]; label?: string };
  changeRequest?: ChangeRequest | null;
  checklist?: { key: string; label: string; done: boolean }[];
}

export interface CentreActivity {
  lastActiveAt?: string | null;
  lastActiveLabel?: string;
  inactive?: boolean;
  daysInactive?: number;
  attendancePercent?: number | null;
}

export interface CentreStudentRow {
  studentId: string;
  fullName: string;
  matricNumber: string;
  programme: { id: string; code: string; name: string };
  level: number;
  levelLabel: string;
  status: string;
  registration: { registered: boolean; courses?: number; units?: number; label: string };
  fee: { status: string; label: string };
  activity: CentreActivity;
}

export interface CentreStudentList {
  items: CentreStudentRow[];
  page: number;
  size: number;
  total: number;
  showing?: string;
  counts: { all: number; inactive: number; notPaid: number; notRegistered: number };
  filters: { programmes: { id: string; code: string; name: string }[]; levels: number[] };
  activity: { available: boolean; computedAt?: string };
  empty?: string | null;
}

export interface CentreNote {
  id: string;
  body: string;
  by: string;
  at: string;
  atLabel: string;
}

export interface CentreStudentRecord {
  student: {
    id: string;
    fullName: string;
    matricNumber: string;
    email?: string | null;
    programme: { id: string; code: string; name: string };
    level: number;
    levelLabel: string;
    status: string;
    centre: CentreRef;
  };
  registration: { registered: boolean; semesterLabel?: string; courses: { id: string; code: string; title: string; units: number }[]; units?: number; slipNumber?: string | null };
  fee: { status: string; label: string; reference?: string | null; paidAt?: string | null };
  activity: CentreActivity;
  tutorials: { held: number; attended: number; items: { sessionId: string; label: string; startsAt?: string; mark?: Mark }[] };
  notes: CentreNote[];
}

export interface SessionList {
  items: InPersonSession[];
  page: number;
  size: number;
  total: number;
}

export interface AttendanceRow {
  studentId: string;
  fullName: string;
  matricNumber: string;
  mark?: Mark;
  source?: MarkSource | null;
  markedAt?: string | null;
  markedBy?: string | null;
  scriptCollected?: boolean;
}

export interface Attendance {
  session: InPersonSession;
  counts: { present: number; late: number; absent: number; notMarked: number; expected: number };
  items: AttendanceRow[];
  corrections: { studentId: string; fullName: string; from?: Mark; to?: Mark; reason: string; by: string; at: string; atLabel: string }[];
  refused: { name: string; matricNumber?: string; reason: string; at?: string }[];
}

export interface CheckInView {
  open: boolean;
  token?: string;
  code?: string;
  codeLabel?: string;
  url?: string;
  expiresAt?: string;
  refreshInSeconds?: number;
  rotateSeconds?: number;
  closesAt?: string;
  closedAt?: string;
  lateAfterMinutes?: number;
  lateFrom?: string;
  checkedIn: number;
  expected: number;
  label?: string;
  recent?: { fullName: string; matricNumber: string; mark: "PRESENT" | "LATE"; at: string; atLabel: string }[];
  refused?: { name: string; matricNumber?: string; reason: string; label: string }[];
}

export interface CentreProfile {
  centre: { id: string; code: string; name: string; phone?: string | null };
  coordinator?: { id: string; fullName: string } | null;
  rooms: { id: string; name: string; seats: number; computers: number; working: number }[];
  computers: { total: number; working: number };
  lastCheck?: { checkedOn: string; by: string; label: string } | null;
  openingHours?: string | null;
  powerBackup?: string | null;
  requests: ChangeRequest[];
}

export interface CentreMessage {
  id: string;
  centre?: CentreRef | null;
  subject: string;
  body: string;
  from: { name: string; role: string };
  audience: string;
  sentAt: string;
  count: number;
  delivery: { sent: number; queued: number; failed: number; notSent: number };
  message?: string;
  recipients?: {
    name: string;
    matricNumber?: string | null;
    role: string;
    copy: boolean;
    email?: string | null;
    status: "QUEUED" | "SENT" | "FAILED" | "SKIPPED" | "NO_EMAIL";
    error?: string | null;
    bell: boolean;
  }[];
}

export interface CentrePayments {
  semester?: { id: string; label: string } | null;
  counts: { paid: number; notPaid: number; confirming: number };
  items: { studentId: string; fullName: string; matricNumber: string; status: string; label: string; reference?: string | null; paidAt?: string | null; paidLabel?: string | null; amount?: number | null }[];
  page: number;
  size: number;
  total: number;
}

export interface MySessions {
  items: {
    id: string;
    label: string;
    course: { id: string; code: string; title: string } | string;
    room?: { id: string; name: string } | string | null;
    centre?: CentreRef | string | null;
    checkIn: { open: boolean };
    mark?: Mark;
    checkedInAt?: string | null;
    checkedInLabel?: string | null;
  }[];
}

export interface CheckInResult {
  result: "PRESENT" | "LATE" | "ALREADY";
  session: { id: string; label: string; room?: { name: string } | string | null; centre?: CentreRef | string | null };
  at: string;
  atLabel: string;
  message: string;
}

// cbt-service additions (CD-04)
export interface CbtRoom {
  id: string;
  name: string;
  letter: string;
  seats: number;
  computers: number;
  outOfOrder: string[];
  workingSeats: number;
  message?: string;
}
export interface CbtCentre {
  id: string;
  name: string;
  code: string;
  runsCbt?: boolean;
  rooms: CbtRoom[];
  workingSeats: number;
}
export interface SeatFault {
  seat: string;
  note?: string | null;
  /** Absent for a seat put out of service before B7 (no fault record). */
  reportedAt?: string;
  reportedBy?: string | null;
  backBy?: string | null;
  fixedOn?: string | null;
  fixedBy?: string | null;
  fixNote?: string | null;
}
export interface RoomCheck {
  id: string;
  checkedOn: string;
  allWorking: boolean;
  faultySeats: string[];
  note?: string | null;
  by: string;
  at: string;
}

// ---------------------------------------------------------------- reporting-service

export interface Open {
  list: "students" | "centres" | "courses" | "programmes";
  query?: Record<string, string>;
}

export interface Semester {
  id: string;
  label: string;
  week?: number;
  startsOn?: string;
  endsOn?: string;
}

export interface Freshness {
  computedAt?: string;
  computedAtLabel?: string;
}

export interface CoordinatorDashboard extends Freshness {
  centre: CentreRef;
  semester?: Semester;
  state: "READY" | "NO_DATA";
  cards?: {
    students?: { value: number; change?: number; changeLabel?: string; open?: Open };
    feePaid?: { value: number; percent?: number; other?: number; otherLabel?: string; open?: Open; openOther?: Open };
    registered?: { value: number; percent?: number; other?: number; otherLabel?: string; open?: Open; openOther?: Open };
    activeThisWeek?: { percent?: number; change?: number; changeLabel?: string; open?: Open; openOther?: Open };
  };
  inactive?: { value: number; days: number; label: string; hint?: string; open?: Open };
  liveClassesThisWeek?: { classId: string; courseId: string; courseCode: string; startsAt: string; label: string; students: number }[];
  newSession?: { imported: number; registrationOpensOn?: string; registrationClosesOn?: string; rooms: number; computers: number } | null;
}

export interface ReportStudentRow {
  studentId: string;
  matricNumber: string;
  fullName: string;
  programme: { id: string; code: string; name: string };
  level: number;
  centre: CentreRef;
  status: string;
  registered: boolean;
  courseCount?: number;
  units?: number;
  fee: "PAID" | "NOT_PAID";
  lastActiveAt?: string | null;
  lastActiveLabel?: string;
  inactive: boolean;
  daysInactive?: number;
  attendancePercent?: number | null;
}

export interface ReportStudentList extends Freshness {
  items: ReportStudentRow[];
  page: number;
  size: number;
  total: number;
  showing?: string;
  counts?: { all: number; inactive: number; notPaid: number; notRegistered: number };
  filters?: { programmes: { id: string; label: string }[]; levels: number[] };
  empty?: string;
}

export interface Trend {
  points: { week: number; percent: number }[];
  weeks?: number;
}

export interface DirectorDashboard extends Freshness {
  semester?: Semester;
  state: "READY" | "NO_DATA";
  centreCount: number;
  cards?: {
    students?: { value: number; change?: number; changeLabel?: string; open?: Open };
    feePaid?: { value: number; percent?: number; other?: number; otherLabel?: string; open?: Open };
    weeklyActive?: { percent?: number; change?: number; changeLabel?: string; open?: Open };
    resultsWaiting?: { value: number; unit?: string; label?: string; hint?: string; other?: number; otherLabel?: string; semesterLabel?: string };
  };
  activeByCentre?: { items: { centreId: string; name: string; percent: number }[]; label?: string; open?: Open };
  trend?: Trend;
  readiness?: { total: number; contentThisWeek: number; liveThisWeek: number; noContent2Weeks: number; open?: Open };
  resultsChain?: { semesterLabel?: string; steps: { kind: string; label: string; count: number; unit: string }[] };
  passRateLowest?: { items: { centreId: string; name: string; passRate: number }[]; open?: Open };
  newSession?: { items: { centreId: string; name: string; imported: number; paid: number; registered: number }[]; registrationOpensOn?: string; registrationClosesOn?: string } | null;
}

export interface CentreRow {
  id: string;
  code: string;
  name: string;
  coordinator?: { id: string; name: string } | null;
  coordinatorLabel: string;
  students: number;
  registered: number;
  feePaid: number;
  feePaidPercent?: number;
  weeklyActivePercent?: number;
  inactive: number;
  computers: number;
  rooms: number;
  passRate?: number | null;
  status: "HEALTHY" | "LOW_ACTIVITY" | "NEEDS_A_CALL" | "NO_DATA";
  statusLabel: string;
  needsAttention: boolean;
}

export interface CentreList extends Freshness {
  items: CentreRow[];
  counts: { all: number; needsAttention: number };
  page: number;
  size: number;
  total: number;
}

export interface CentreDetail extends Freshness {
  centre: CentreRow;
  cards: {
    students?: { value: number };
    feePaid?: { value: number; percent?: number };
    weeklyActive?: { percent?: number; programme?: number };
    inactive?: { value: number };
    passRate?: { value?: number | null; programme?: number | null; semesterLabel?: string };
  };
  trend?: { centre: { week: number; percent: number }[]; all: { week: number; percent: number }[] };
}

export interface CentreCourseList extends Freshness {
  items: { courseId: string; code: string; title: string; lecturer?: { id: string; name: string } | null; facilitators: { id: string; name: string }[]; studentsHere: number; weeklyActivePercent?: number; liveAttendancePercent?: number | null }[];
  page: number;
  size: number;
  total: number;
}

export interface CourseRow {
  courseId: string;
  code: string;
  title: string;
  lecturer?: { id: string; name: string } | null;
  hod?: { id: string; name: string } | null;
  lastContent?: { week: number; opensOn: string; label: string } | null;
  contentThisWeek: boolean;
  noContent2Weeks: boolean;
  liveHeld: number;
  liveWeeks: number;
  liveLabel: string;
  liveThisWeek: boolean;
  students: number;
  results?: { status: string; step?: string; label: string } | null;
  messageTo: "LECTURER" | "HOD";
}

export interface CourseList extends Freshness {
  items: CourseRow[];
  counts: { all: number; noContent: number; noLiveThisWeek: number; resultsPending: number; noLecturer: number; contentThisWeek: number; liveThisWeek: number };
  resultsSemesterLabel?: string;
  page: number;
  size: number;
  total: number;
}

export interface CourseDetail extends Freshness {
  course: CourseRow;
  weeks: { number: number; title?: string; opensOn?: string; opened: boolean; items: number }[];
  live: { held: number; scheduled: number; attendancePercent?: number | null };
  byCentre: { centreId: string; name: string; students: number; weeklyActivePercent?: number }[];
  passRate?: number | null;
}

export interface ProgrammeList extends Freshness {
  items: { id: string; code: string; name: string; faculty?: { id: string; name: string }; students: number; feePaidPercent?: number; weeklyActivePercent?: number; passRate?: number | null }[];
  page: number;
  size: number;
  total: number;
}

export interface ManagementOverview extends Freshness {
  semester?: Semester;
  sessionLabel?: string;
  cards: {
    students?: { value: number; change?: number; changeLabel?: string; open?: Open };
    centres?: { value: number; open?: Open };
    weeklyActive?: { percent?: number; target?: number; targetLabel?: string; open?: Open };
    passRate?: { value?: number | null; change?: number; semesterLabel?: string; open?: Open };
  };
  byFaculty: { facultyId: string; name: string; students: number }[];
  trend?: Trend;
  indicators: { key: string; label: string; thisSession: string; lastSession?: string | null; note?: string }[];
}

export interface ResultsOverview extends Freshness {
  semesterLabel?: string;
  passRate?: number | null;
  byFaculty: { id: string; name: string; passRate?: number | null }[];
  byProgramme: { id: string; name: string; passRate?: number | null }[];
  publication: { total: number; published: number; inChain: number; draft: number };
}

export interface ReportType {
  type: string;
  label: string;
  groupBy?: string[];
  filters?: string[];
}

export interface ReportPreview extends Freshness {
  type: string;
  title: string;
  columns: { key: string; label: string }[];
  rows: (string | number | null)[][];
  totals?: (string | number | null)[] | null;
  rowCount: number;
  truncated: boolean;
}

export interface ReportingStatus extends Freshness {
  running: boolean;
  lastRun?: { trigger: string; startedAt: string; finishedAt?: string; durationMs?: number; status: string; message?: string | null } | null;
  nextRunAt?: string;
  nightlyAt?: string;
  canRefresh: boolean;
  refreshAvailableAt?: string | null;
}
