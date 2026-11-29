// B4 Live classes (odel-backend docs/api-b4-live.md, live-service). Optional fields are the ones the API may leave null.

export type LiveMode = "GOOGLE_MEET" | "LINK";
export type LinkProvider = "GOOGLE_MEET" | "ZOOM" | "TEAMS" | "OTHER";
export type Scope = "THIS" | "THIS_AND_LATER";

export interface GoogleStatus {
  mode: "google" | "fake";
  status: "NOT_CONNECTED" | "CONNECTED" | "NEEDS_RECONNECT";
  email: string | null;
  connectedAt: string | null;
  message: string | null;
  defaultMode: LiveMode;
  staffSignIn: "GOOGLE" | "MICROSOFT" | "EMAIL_CODE" | string;
  canRecord: boolean;
  recordingNote: string | null;
}

export interface LiveSemester {
  id: string;
  label: string;
  startsOn: string;
  endsOn: string;
}

export interface LiveCourseOption {
  courseId: string;
  code: string;
  title: string;
  students: number;
  label: string;
  canSchedule: boolean;
  lecturer: { id: string; fullName: string } | null;
}

export interface LiveCourses {
  semester: LiveSemester | null;
  items: LiveCourseOption[];
}

export interface ScheduleBody {
  courseId: string;
  semesterId?: string | null;
  title: string;
  date: string;
  startTime: string;
  durationMinutes: number;
  repeatWeekly: boolean;
  until: string | null;
  note: string | null;
  mode: LiveMode;
  meetingUrl: string | null;
  notifyStudents: boolean;
  allowClash: boolean;
}

export interface Clash {
  date: string;
  label: string;
  with: string;
  kind: "OWN_CLASS" | "COURSE_CLASS" | "CALENDAR";
}

export interface Suggestion {
  startTime: string;
  label: string;
}

export interface SchedulePreview {
  dates: string[];
  count: number;
  untilLabel: string | null;
  buttonLabel: string | null;
  clashes: Clash[];
  suggestion: Suggestion | null;
  /** Field → message while the sheet is half filled (no dates, no clashes then). Not shown: only Schedule shows the errors. */
  problems?: Record<string, string>;
}

export type ClassState = "UPCOMING" | "STARTING_SOON" | "LIVE" | "ENDED" | "CANCELLED";
export type AttendanceStatus = "NONE" | "COLLECTING" | "READY" | "NOT_AVAILABLE";
export type RecordingStatus = "NONE" | "WAITING" | "COPYING" | "PREPARING" | "PUBLISHED" | "HIDDEN" | "NOT_FOUND" | "NOT_RECORDED" | "FAILED" | "MANUAL";

export interface Moved {
  from: string;
  fromLabel: string;
  at: string;
  message: string | null;
}

export interface CancelledInfo {
  at: string;
  by: string;
  message: string | null;
  told?: number | null;
}

export interface LiveClass {
  id: string;
  seriesId: string;
  number: number;
  ofCount: number;
  course: { id: string; code: string; title: string };
  title: string;
  note: string | null;
  date: string;
  startTime: string;
  endTime: string;
  startsAt: string;
  endsAt: string;
  durationMinutes: number;
  whenLabel: string;
  mode: LiveMode;
  modeLabel: string;
  linkProvider: LinkProvider | null;
  joinUrl: string | null;
  linkStatus: "READY" | "FAILED";
  linkError: string | null;
  /** What Google gave the Meet room: OPEN = anyone with the link joins; anything else (or null, older rooms) = the host lets guests in. */
  access?: "OPEN" | "TRUSTED" | "RESTRICTED" | "DEFAULT" | null;
  accessLabel?: string | null;
  status: "SCHEDULED" | "CANCELLED";
  state: ClassState;
  stateLabel: string;
  canStart: boolean;
  canEdit: boolean;
  students: number;
  told: { count: number; at: string | null; label: string } | null;
  reminders: { dayBefore: string; dayBeforeAt: string | null; dayBeforeNote?: string | null; soon: string; soonAt: string | null; soonNote?: string | null; label: string } | null;
  moved: Moved | null;
  cancelled: CancelledInfo | null;
  attendance: { status: AttendanceStatus; source: "MEET" | "CSV" | null; present: number; absent: number; namesToCheck: number; total: number; label: string } | null;
  recording: { status: RecordingStatus; statusLabel: string; itemId: string | null; offeringId: string | null; weekNumber: number | null; durationSeconds: number | null; sizeBytes: number | null; checksLeft: number | null; message: string | null } | null;
  message?: string | null;
}

export interface LiveClassList {
  items: LiveClass[];
  counts: { upcoming: number; past: number };
  subtitle: string;
}

export interface Scheduled {
  series: { id: string; mode: LiveMode; modeLabel: string; linkStatus: "READY" | "FAILED"; joinUrl: string | null; count: number; until: string | null };
  classes: LiveClass[];
  message: string;
}

export interface Changed {
  classes: LiveClass[];
  message: string;
}

export interface AttendanceCounts {
  all: number;
  present: number;
  absent: number;
  namesToCheck: number;
  late: number;
  changed: number;
}

export interface AttendanceRow {
  studentId: string;
  fullName: string;
  matricNumber: string;
  centre: string | null;
  joinedAt: string | null;
  leftAt: string | null;
  joinedLabel: string | null;
  leftLabel: string | null;
  minutes: number;
  status: "PRESENT" | "ABSENT";
  statusLabel: string;
  late: boolean;
  changed: { by: string; reason: string; at: string; fromStatus: string } | null;
}

export interface AttendanceList {
  status: AttendanceStatus;
  source: "MEET" | "CSV" | null;
  rule: string;
  counts: AttendanceCounts;
  items: AttendanceRow[];
}

export interface StudentPick {
  studentId: string;
  fullName: string;
  matricNumber: string;
}

export interface NameToCheck {
  id: string;
  name: string;
  minutes: number;
  joinedLabel: string | null;
  state: "UNMATCHED" | "MATCHED" | "DISMISSED";
  matchedTo?: StudentPick | null;
  suggestions: StudentPick[];
}

export interface CsvResult {
  format: "TEAMS" | "TEAMS_LOG" | "ZOOM" | "MEET" | "GENERIC";
  rows: number;
  participants: number;
  matched: number;
  namesToCheck: number;
  summary: AttendanceCounts;
  message: string;
}

export interface ByStudentRow {
  studentId: string;
  fullName: string;
  matricNumber: string;
  centre: string | null;
  attended: number;
  held: number;
  percent: number;
  label: string;
  flag: boolean;
}

export interface ByStudent {
  classesHeld: number;
  items: ByStudentRow[];
}

// ---------------------------------------------------------------- student

export type StudentClassState = "UPCOMING" | "JOIN_OPEN" | "LIVE" | "ENDED" | "CANCELLED";

export interface StudentClass {
  id: string;
  course: { id: string; code: string; title: string };
  title: string;
  note: string | null;
  lecturer: string | null;
  date: string;
  startTime: string;
  endTime: string;
  startsAt: string;
  endsAt: string;
  whenLabel: string;
  status: "SCHEDULED" | "CANCELLED";
  state: StudentClassState;
  modeLabel: string;
  joinOpensAt: string;
  joinOpen: boolean;
  joinLabel: string;
  joinAs: string | null;
  joinAdvice: string | null;
  moved: Moved | null;
  cancelled: CancelledInfo | null;
  attendance: { status: "PRESENT" | "ABSENT"; minutes: number; label: string } | null;
  recording: { status: "PUBLISHED" | "PREPARING" | "NOT_RECORDED" | "NOT_FOUND" | "WAITING" | string; itemId: string | null; offeringId: string | null; weekNumber: number | null; label: string } | null;
  reminders: string | null;
}

export interface StudentWeek {
  from: string;
  to: string;
  weekLabel: string;
  items: StudentClass[];
}

export interface JoinOut {
  url: string;
  joinAs: string | null;
  advice: string | null;
  fallback: string | null;
}

export interface RecordingRow {
  classId: string;
  course: { id: string; code: string; title: string };
  title: string;
  date: string;
  label: string;
  status: "PUBLISHED" | "PREPARING" | "NOT_RECORDED" | "NOT_FOUND" | string;
  itemId: string | null;
  offeringId: string | null;
  weekNumber: number | null;
  durationSeconds: number | null;
  sizeBytes: number | null;
  sizeLabel: string | null;
}

export interface LiveSummary {
  liveNow: StudentClass | null;
  next: StudentClass | null;
  missed: StudentClass | null;
}
