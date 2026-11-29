// B3 Teach and learn (odel-backend docs/api-b3-content.md) and My profile (docs/api-b3-profile.md).
// Optional fields are the ones the API leaves out when empty.

export type ItemKind = "VIDEO" | "AUDIO" | "PDF" | "SLIDES" | "NOTES" | "LINK" | "PAGE";
export type ItemStatus = "UPLOADING" | "PROCESSING" | "CONVERTING" | "READY" | "KEPT_ORIGINAL" | "FAILED";

export interface SemesterRef {
  id: string;
  sessionId?: string;
  sessionName?: string;
  number?: number;
  label: string;
}

export interface CourseRef {
  id?: string;
  code: string;
  title: string;
  units?: number;
  level?: number;
}

export interface PersonName {
  id?: string;
  fullName: string;
  initials?: string;
}

// ---------------------------------------------------------------- staff

export interface TeachCourse {
  offeringId: string;
  course: CourseRef;
  lecturer: PersonName | null;
  myRole: string | null;
  canEdit: boolean;
  students: number;
  weeks: number;
  weeksReady: number;
  readyLabel: string;
  empty: boolean;
}

export interface TeachCourses {
  semester: SemesterRef | null;
  semesters: SemesterRef[];
  items: TeachCourse[];
  subtitle: string;
}

export interface Offering {
  id: string;
  course: CourseRef;
  semester: SemesterRef;
  lecturer: PersonName | null;
  canEdit: boolean;
  myRole: string | null;
  outline: string | null;
  objectives: string[];
  assessment: string | null;
  weeks: number;
  weeksReady: number;
  items: number;
  students: number;
  empty: boolean;
  contentComplete: number;
  contentLabel: string;
  copiedFrom: { offeringId: string; label: string } | null;
  canCopy: boolean;
}

export interface WeekSummary {
  id: string;
  number: number;
  title: string;
  opensOn: string | null;
  open: boolean;
  hidden: boolean;
  itemCount: number;
  readyCount: number;
  statusLabel: string;
  note: string | null;
}

export interface StaffItem {
  id: string;
  weekId: string;
  position: number;
  kind: ItemKind;
  title: string;
  hidden: boolean;
  status: ItemStatus;
  statusLabel: string;
  meta: string;
  durationSeconds?: number | null;
  sizeBytes?: number | null;
  pages?: number | null;
  file?: { name: string; contentType: string; sizeBytes: number } | null;
  converted?: { fromBytes: number; toBytes: number; label: string } | null;
  url?: string | null;
  note?: string | null;
  warnData?: boolean;
  body?: string | null;
  readMinutes?: number | null;
  openedBy?: number;
  failure?: { code: string; message: string } | null;
  replacement?: { status: ItemStatus; statusLabel: string } | null;
  uploadedAt?: string | null;
  updatedAt?: string | null;
}

export interface WeekDetail {
  id: string;
  number: number;
  title: string;
  opensOn: string | null;
  open: boolean;
  hidden: boolean;
  note: string | null;
  releaseLabel: string | null;
  items: StaffItem[];
  message?: string;
}

export type UploadInfo =
  | { protocol: "PUT"; url: string; method?: "PUT"; headers?: Record<string, string>; expiresAt?: string }
  | { protocol: "TUS"; endpoint: string; expiresAt?: string; headers: Record<string, string>; metadata?: Record<string, string> };

export interface UploadStart {
  item: StaffItem;
  upload: UploadInfo;
}

export interface CopySource {
  offeringId: string;
  label: string;
  weeks: number;
  items: number;
  lecturer: string | null;
}

export interface CopyResult {
  weeks: number;
  items: number;
  skipped: { title: string; reason: string }[];
  message: string;
}

export type ProgressStatus = "ON_TRACK" | "BEHIND" | "INACTIVE" | "NOT_STARTED";

export interface ProgressRow {
  studentId: string;
  fullName: string;
  matricNumber: string;
  centre: { id?: string; code?: string; name: string } | null;
  percent: number;
  weeksDone: number;
  videosWatched: number;
  videosLabel: string;
  minutesWatched: number;
  lastActiveAt: string | null;
  lastActiveLabel: string | null;
  status: ProgressStatus;
  statusLabel: string;
}

export interface ProgressList {
  counts: { all: number; inactive: number; behind: number; notStarted: number };
  videos: number;
  openWeeks: number;
  items: ProgressRow[];
}

export interface ProgressDetail extends ProgressRow {
  weeks: { number: number; title: string; itemsDone: number; itemsTotal: number; done: boolean }[];
  videos: { itemId: string; title: string; minutesWatched: number; percentWatched: number; done: boolean; watchedLabel?: string }[];
}

export interface Announcement {
  id: string;
  title: string;
  body: string;
  author: PersonName;
  postedAt: string;
  postedLabel: string;
  edited: boolean;
  editedAt?: string | null;
  audience?: "ALL" | "INACTIVE" | "STUDENTS";
  audienceLabel?: string;
  recipients?: number;
  email?: boolean;
  message?: string;
}

// ---------------------------------------------------------------- student

export interface CourseProgress {
  percent: number;
  weeksDone: number;
  weeksTotal: number;
  itemsDone?: number;
  itemsTotal?: number;
  label: string;
}

export interface MyCourse {
  offeringId: string;
  course: CourseRef;
  lecturer: PersonName | null;
  progress: CourseProgress;
  currentWeek: { id: string; number: number; title: string } | null;
  empty: boolean;
}

export interface MyCourses {
  semester: SemesterRef | null;
  registered: boolean;
  items: MyCourse[];
  subtitle?: string;
  message?: string;
  registerPath?: string;
}

export interface MyWeek {
  id: string;
  number: number;
  title: string;
  open: boolean;
  opensOn: string | null;
  openLabel: string | null;
  itemsDone: number;
  itemsTotal: number;
  done: boolean;
  current: boolean;
}

export interface MyOffering {
  id: string;
  course: CourseRef;
  semester: SemesterRef;
  lecturer: PersonName | null;
  about: { outline: string | null; objectives: string[]; assessment: string | null };
  progress: CourseProgress;
  weeks: MyWeek[];
  announcements: Announcement[];
  continue: { itemId: string; title: string; kind: ItemKind; positionSeconds: number; weekNumber: number } | null;
  empty: boolean;
  emptyMessage: string | null;
}

export interface ItemProgress {
  done: boolean;
  positionSeconds?: number | null;
  percentWatched?: number | null;
  /** Seconds of the video covered: the same measure as percentWatched and Done (90 %). */
  watchedSeconds?: number | null;
  /** Her place was at the end: start again from 0:00. */
  finished?: boolean;
  openedAt?: string | null;
}

export interface StudentItem {
  id: string;
  kind: ItemKind;
  title: string;
  ready: boolean;
  statusLabel: string | null;
  meta: string;
  dataCost: string | null;
  durationSeconds?: number | null;
  sizeBytes?: number | null;
  sizeLabel?: string | null;
  pages?: number | null;
  readMinutes?: number | null;
  url?: string | null;
  note?: string | null;
  warnData?: boolean;
  linkHost?: string | null;
  progress: ItemProgress | null;
}

export interface MyWeekDetail {
  id: string;
  number: number;
  title: string;
  note: string | null;
  lecturer: PersonName | null;
  opensOn: string | null;
  itemsDone: number;
  itemsTotal: number;
  progressLabel: string;
  items: StudentItem[];
  empty: boolean;
  emptyMessage?: string | null;
  message?: string | null;
}

export interface Quality {
  quality: string;
  default?: boolean;
  sizeBytes?: number | null;
  sizeLabel: string;
  perMinuteLabel: string;
  hlsUrl?: string | null;
  mp4Url?: string | null;
}

export interface Playback {
  itemId: string;
  videoId: string;
  durationSeconds: number;
  defaultQuality: string;
  resumeAt: number | null;
  expiresAt: string;
  auto: { hlsUrl: string } | null;
  qualities: Quality[];
  audio: { kind: "AUDIO_FILE" | "VIDEO_LOW"; url: string; sizeBytes?: number | null; sizeLabel: string; perMinuteLabel: string; saving: string } | null;
  speeds: number[];
  embedUrl?: string | null;
  /** Watched to the end (done, or her place in the last 10 s): "Watch again" from 0:00, no resume banner. */
  finished?: boolean;
  done?: boolean;
  percentWatched?: number;
}

export interface MyItemDetail {
  item: StudentItem;
  week: { id: string; number: number; title: string };
  next: { id: string; title: string; kind: ItemKind } | null;
  playback?: Playback | null;
  notReady?: { code: string; message: string } | null;
  file?: { url: string; contentType: string; sizeBytes: number; sizeLabel: string; name: string; converted?: boolean } | null;
  body?: string | null;
  url?: string | null;
  note?: string | null;
  warning?: string | null;
}

export interface ContinueItem {
  itemId: string;
  offeringId: string;
  course: string;
  title: string;
  positionSeconds: number;
  durationSeconds: number;
  label: string;
}

// ---------------------------------------------------------------- profile (student)

export interface Address {
  line: string;
  town: string;
  state: string;
}

export interface NextOfKin {
  name: string;
  relationship: string;
  phone: string;
}

export type RequestStatus = "PENDING" | "APPROVED" | "DECLINED" | "WITHDRAWN";
export type CorrectionField = "SURNAME" | "FIRST_NAME" | "OTHER_NAMES" | "DATE_OF_BIRTH" | "GENDER";

export interface ProfileRequest {
  id: string;
  kind: "CORRECTION" | "PHOTO";
  field?: CorrectionField | null;
  fieldLabel?: string | null;
  currentValue?: string | null;
  requestedValue?: string | null;
  note?: string | null;
  proof?: { fileName: string; size: number; sizeLabel: string; contentType: string; type: string } | null;
  status: RequestStatus;
  statusLabel: string;
  submittedAt: string;
  decision?: { at: string; by: string; note?: string | null } | null;
}

export interface MyRequestList {
  items: ProfileRequest[];
  page: number;
  size: number;
  total: number;
  counts: { all: number; pending: number; done: number };
}

export interface FullProfile {
  id: string;
  matricNumber: string;
  fullName: string;
  firstName: string;
  initials: string;
  surname?: string;
  otherNames?: string | null;
  dateOfBirth?: string | null;
  gender?: string | null;
  programme: { code: string; name: string };
  level: number;
  levelLabel: string;
  centre: { code: string; name: string; shortName?: string };
  email?: string | null;
  maskedEmail?: string | null;
  phone?: string | null;
  maskedPhone?: string | null;
  address?: Address | null;
  nextOfKin?: NextOfKin | null;
  photo?: { url: string; updatedAt: string } | null;
  pendingPhoto?: { requestId: string; url: string; submittedAt: string } | null;
  openRequests?: ProfileRequest[];
  status: string;
  readOnly?: Record<string, string>;
}

export interface Security {
  passwordChangedAt?: string | null;
  recoveryCodes?: { total: number; left: number; createdAt: string } | null;
  sessions?: { count: number; summary: string } | null;
}

export interface SignedInDevice {
  id: string;
  device: string;
  ip?: string | null;
  signedInAt: string;
  current: boolean;
}

export interface CorrectionFieldOption {
  key: CorrectionField;
  label: string;
  current?: string | null;
}

export interface EmailChangeSent {
  changeId: string;
  maskedEmail: string;
  codeSent: boolean;
  expiresInSeconds: number;
  resendInSeconds: number;
  sendsLeftThisHour?: number;
}

export interface ProfileUploadTicket {
  key: string;
  uploadUrl: string;
  method?: string;
  headers?: Record<string, string>;
  expiresAt?: string;
}

// ---------------------------------------------------------------- profile (ODeL office)

export interface StaffProfileRequest extends ProfileRequest {
  student: { id: string; matricNumber: string; fullName: string; centre?: { code: string; name: string; shortName?: string } | null };
  hasProof?: boolean;
}

export interface ProfileRequestList {
  items: StaffProfileRequest[];
  page: number;
  size: number;
  total: number;
  counts: { pending: number; corrections: number; photos: number };
}

export interface ProfileRequestDetail {
  request: ProfileRequest;
  student: { id: string; matricNumber: string; fullName: string; centre?: { code: string; name: string; shortName?: string } | null };
  currentPhotoUrl?: string | null;
  newPhotoUrl?: string | null;
}

export interface ProfileChange {
  at: string;
  field: string;
  fieldLabel: string;
  oldValue?: string | null;
  newValue?: string | null;
  source: "STUDENT" | "REQUEST" | "OFFICE";
  sourceLabel: string;
  by?: { fullName: string } | null;
  requestId?: string | null;
}
