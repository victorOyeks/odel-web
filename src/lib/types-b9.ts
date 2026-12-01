// B9 Support and community (docs/api-b9-support.md). Null fields are left out by the API, so most are optional.

export type Level = "COORDINATOR" | "ODEL_OFFICE" | "PROVIDER";
export type TicketStatus = "OPEN" | "WAITING" | "RESOLVED" | "CLOSED";

export interface Paged<T> {
  items: T[];
  page: number;
  size: number;
  total: number;
}

// ---- help centre

export interface ArticleRow {
  id: string;
  title: string;
  summary?: string;
  category: string;
  categoryLabel?: string;
  scope: "UNIVERSITY" | "PLATFORM";
  status?: "DRAFT" | "PUBLISHED" | "UNPUBLISHED";
  audience?: "STUDENTS" | "STAFF" | "EVERYONE";
  helpful?: { yes: number; no: number };
  updatedBy?: string;
  updatedAt?: string;
  updatedLabel?: string;
}

export interface ArticleSearch extends Paged<ArticleRow> {
  noAnswer: boolean;
}

export interface Article {
  id: string;
  title: string;
  body: string;
  category: string;
  categoryLabel?: string;
  audience?: "STUDENTS" | "STAFF" | "EVERYONE";
  scope: "UNIVERSITY" | "PLATFORM";
  status?: "DRAFT" | "PUBLISHED" | "UNPUBLISHED";
  searchWords?: string;
  updatedAt?: string;
  updatedLabel?: string;
  helpful?: { yes: number; no: number };
  myVote?: boolean | null;
  message?: string;
}

export interface NoAnswer {
  query: string;
  searches: number;
  lastAt?: string;
}

// ---- tickets

export interface Category {
  code: string;
  label: string;
}

export interface TicketClock {
  dueAt?: string;
  hoursLeft?: number;
  overdue: boolean;
  paused: boolean;
  label?: string;
}

export interface TicketRow {
  id: string;
  number: string;
  subject: string;
  category: string;
  categoryLabel?: string;
  level: Level;
  levelLabel?: string;
  status: TicketStatus;
  statusLabel?: string;
  raisedBy?: { name: string; role?: string; matricNumber?: string };
  centre?: { id: string; name: string };
  course?: { id: string; code: string };
  assignedTo?: { id: string; name: string };
  university?: { id: string; name: string };
  clock?: TicketClock;
  createdAt: string;
  createdLabel?: string;
  updatedAt?: string;
  updatedLabel?: string;
}

export interface TicketAttachment {
  id: string;
  fileName: string;
  size: number;
}

export interface TicketMessage {
  id: string;
  kind: "MESSAGE" | "NOTE";
  author?: { name: string; role?: string };
  mine: boolean;
  body: string;
  attachments?: TicketAttachment[];
  at: string;
  atLabel?: string;
}

export interface TicketEvent {
  action: string;
  label: string;
  by?: string;
  note?: string;
  at: string;
  atLabel?: string;
}

export interface TicketCan {
  reply: boolean;
  note: boolean;
  ask: boolean;
  escalate: boolean;
  sendBack: boolean;
  resolve: boolean;
  assign: boolean;
  changeCategory: boolean;
  close: boolean;
  reopen: boolean;
}

export interface Ticket extends TicketRow {
  messages: TicketMessage[];
  history: TicketEvent[];
  who?: string;
  rating?: number;
  ratingLabel?: string;
  ratingComment?: string;
  reopenUntil?: string;
  can: TicketCan;
  message?: string;
}

export interface MyTickets extends Paged<TicketRow> {
  counts?: { open: number; closed: number };
}

export interface Queue extends Paged<TicketRow> {
  counts?: { open?: number; waiting?: number; resolved?: number; closed?: number; overdue?: number; mine?: number };
}

export interface UploadLink {
  key: string;
  uploadUrl: string;
  method?: string;
  headers?: Record<string, string>;
  expiresAt?: string;
}

/** An attachment chosen in a form and already uploaded. */
export interface Attached {
  key: string;
  fileName: string;
}

// ---- forums

export interface Forum {
  id: string;
  course: { id: string; code: string; title: string };
  semester?: { id: string; label: string };
  myRole: "MEMBER" | "MODERATOR" | "READER";
  counts: { threads: number; unanswered: number; reported?: number; pinned: number };
}

export interface ForumAuthor {
  id?: string;
  name: string;
  role?: string;
}

export interface Thread {
  id: string;
  forumId?: string;
  title: string;
  author: ForumAuthor;
  week?: number;
  replies: number;
  pinned: boolean;
  locked: boolean;
  hidden?: boolean;
  following?: boolean;
  lastReplyAt?: string;
  lastReplyLabel?: string;
  createdAt: string;
}

export interface Post {
  id: string;
  body: string;
  author: ForumAuthor;
  mine: boolean;
  opening: boolean;
  hidden?: boolean;
  hiddenReason?: string;
  reportedByMe: boolean;
  at: string;
  atLabel?: string;
}

export interface ThreadPage {
  thread: Thread;
  posts: Post[];
  page: number;
  size: number;
  total: number;
}

export interface ReportedPost {
  post: Post;
  thread: { id: string; title: string };
  reports: number;
  reasons: string[];
  firstReportedAt?: string;
  status: "OPEN" | "HIDDEN" | "DISMISSED" | "WARNED";
}

export interface ConductRow {
  student: ForumAuthor;
  courseCode?: string;
  postId?: string;
  excerpt?: string;
  action: "HIDDEN" | "WARNED";
  reason?: string;
  by?: string;
  at: string;
  atLabel?: string;
  timesThisMonth: number;
}

// ---- facilitator groups

export interface Group {
  course: { id: string; code: string; title: string };
  centre: { id: string; name: string };
  students: number;
  inactive?: number;
  activityAvailable: boolean;
}

export interface GroupMember {
  studentId: string;
  matricNumber?: string;
  fullName: string;
  lastActiveAt?: string;
  lastActiveLabel?: string;
  inactive?: boolean;
  daysInactive?: number;
}

export interface GroupMembers extends Paged<GroupMember> {
  counts?: { all?: number; inactive?: number };
  activityAvailable: boolean;
  computedAt?: string;
  emptyMessage?: string;
}

export interface GroupSent {
  id: string;
  course?: { code: string };
  centre?: { name: string };
  subject: string;
  audience: string;
  count: number;
  sentBy?: string;
  sentAt: string;
  sentLabel?: string;
}

// ---- notification settings and templates

export interface Preference {
  category: string;
  label: string;
  description?: string;
  inApp: boolean;
  email: boolean;
  canTurnOffEmail: boolean;
}

export interface Preferences {
  items: Preference[];
  note?: string;
  message?: string;
}

export interface TemplateRow {
  key: string;
  name: string;
  category: string;
  categoryLabel?: string;
  channels: string[];
  customised: boolean;
  updatedAt?: string;
}

export interface TemplateChannel {
  channel: "EMAIL" | "IN_APP" | string;
  subject?: string;
  body: string;
  defaultSubject?: string;
  defaultBody: string;
  customised: boolean;
  updatedAt?: string;
}

export interface Template {
  key: string;
  name: string;
  category: string;
  categoryLabel?: string;
  channels: TemplateChannel[];
  placeholders: string[];
}
