// Mock of B9 Support and community (docs/api-b9-support.md): help centre, tickets with levels and the 48-hour clock,
// course forums and moderation, facilitator groups, notification settings and message templates. In memory.
import type {
  Article,
  ConductRow,
  Forum,
  Group,
  GroupMember,
  Level,
  Post,
  Preference,
  ReportedPost,
  Template,
  TemplateChannel,
  Thread,
  Ticket,
  TicketCan,
  TicketEvent,
  TicketMessage,
  TicketRow,
  TicketStatus,
} from "@/lib/types-b9";
import { err, json, noContent } from "./b1-util";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const SLA = 48 * HOUR;
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const lg = (t: number) => new Date(t + HOUR);
function label(t: number) {
  const d = lg(t);
  const h = d.getUTCHours();
  const m = String(d.getUTCMinutes()).padStart(2, "0");
  return `${DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} · ${h % 12 || 12}:${m} ${h < 12 ? "am" : "pm"}`;
}
const dayLabel = (t: number) => `${DAYS[lg(t).getUTCDay()]} ${lg(t).getUTCDate()} ${MONTHS[lg(t).getUTCMonth()]}`;
const iso = (t: number) => new Date(t).toISOString();

export interface B9Who {
  /** STUDENT, a staff role, or SUPER_ADMIN / PLATFORM_SUPPORT on the console. */
  role: string;
  userId: string;
  name: string;
  /** The student's own details, for a student. */
  student?: { id: string; matricNumber: string; centreId: string; centreName: string };
}

export interface B9Ctx {
  req: Request;
  url: URL;
  path: string;
  method: string;
  who: B9Who | null;
}

// ---------------------------------------------------------------- state

const CATEGORIES = [
  { code: "ACCOUNT", label: "Signing in and my account" },
  { code: "PAYMENTS", label: "Fees and payments" },
  { code: "REGISTRATION", label: "Course registration" },
  { code: "CONTENT", label: "Videos and course materials" },
  { code: "LIVE_CLASSES", label: "Live classes" },
  { code: "EXAMS", label: "Exams and CBT" },
  { code: "RESULTS", label: "Results" },
  { code: "TECHNICAL", label: "The app is not working" },
  { code: "OTHER", label: "Something else" },
];
const catLabel = (c: string) => CATEGORIES.find((x) => x.code === c)?.label ?? c;
const LEVEL_LABEL: Record<Level, string> = { COORDINATOR: "Centre", ODEL_OFFICE: "ODeL office", PROVIDER: "Platform team" };
const NEXT: Record<Level, Level | null> = { COORDINATOR: "ODEL_OFFICE", ODEL_OFFICE: "PROVIDER", PROVIDER: null };

interface MArticle {
  id: string;
  title: string;
  body: string;
  category: string;
  audience: "STUDENTS" | "STAFF" | "EVERYONE";
  scope: "UNIVERSITY" | "PLATFORM";
  status: "DRAFT" | "PUBLISHED" | "UNPUBLISHED";
  searchWords: string;
  updatedAt: number;
  updatedBy: string;
  votes: Map<string, boolean>;
}

interface MTicket {
  id: string;
  number: string;
  subject: string;
  category: string;
  level: Level;
  status: TicketStatus;
  raiser: { userId: string; name: string; role: string; matricNumber?: string };
  centre: { id: string; name: string };
  course?: { id: string; code: string };
  assignedTo?: { id: string; name: string };
  levelSince: number;
  pausedAt?: number;
  closedAt?: number;
  resolvedBy?: Level;
  rating?: number;
  ratingComment?: string;
  sentBack?: boolean;
  createdAt: number;
  updatedAt: number;
  messages: (Omit<TicketMessage, "mine" | "at" | "atLabel"> & { at: number; byUserId: string })[];
  history: (Omit<TicketEvent, "at" | "atLabel"> & { at: number })[];
}

interface MThread {
  id: string;
  forumId: string;
  title: string;
  week?: number;
  pinned: boolean;
  locked: boolean;
  createdAt: number;
  followers: Set<string>;
  posts: MPost[];
}
interface MPost {
  id: string;
  body: string;
  author: { id: string; name: string; role: string };
  at: number;
  hidden?: string;
  reports: { by: string; reason: string; at: number }[];
  reportStatus?: "OPEN" | "HIDDEN" | "DISMISSED" | "WARNED";
}

interface MGroupMsg {
  id: string;
  courseCode: string;
  centreName: string;
  subject: string;
  body: string;
  audience: string;
  to: { name: string; matricNumber: string }[];
  sentBy: string;
  sentAt: number;
}

interface B9 {
  seq: number;
  noCoordinator: boolean;
  articles: MArticle[];
  noAnswer: Map<string, { searches: number; lastAt: number }>;
  tickets: MTicket[];
  uploads: Map<string, string>;
  forums: { id: string; course: { id: string; code: string; title: string } }[];
  threads: MThread[];
  conduct: (Omit<ConductRow, "at" | "atLabel"> & { at: number })[];
  groupMessages: MGroupMsg[];
  prefs: Map<string, Map<string, boolean>>;
  templates: Map<string, { subject?: string; body: string; at: number }>;
  inactiveUnknown: boolean;
}

const g = globalThis as unknown as { __odelB9?: B9 };
function st(): B9 {
  if (!g.__odelB9) g.__odelB9 = seed();
  return g.__odelB9;
}

const ADEOLA = { userId: "u-adeola", name: "Adeola Okafor", role: "Student", matricNumber: "WU/ODL/24/0153" };
const AKURE = { id: "ce-akr", name: "Akure Study Centre" };

function article(id: string, title: string, category: string, body: string, searchWords: string, audience: MArticle["audience"] = "EVERYONE", scope: MArticle["scope"] = "UNIVERSITY", status: MArticle["status"] = "PUBLISHED", daysAgo = 10): MArticle {
  return { id, title, body, category, audience, scope, status, searchWords, updatedAt: Date.now() - daysAgo * DAY, updatedBy: scope === "PLATFORM" ? "Ifeoma Daniel" : "Mrs Joy Ekpo", votes: new Map([["x1", true], ["x2", true], ["x3", false]]) };
}

function seed(): B9 {
  const now = Date.now();
  const t = (n: number, over: Partial<MTicket> & Pick<MTicket, "subject" | "category" | "raiser">): MTicket => ({
    id: `tk-${n}`,
    number: `TK-${n}`,
    level: "COORDINATOR",
    status: "OPEN",
    centre: AKURE,
    levelSince: now - 10 * HOUR,
    createdAt: now - 10 * HOUR,
    updatedAt: now - 10 * HOUR,
    messages: [],
    history: [],
    ...over,
  });
  const closedLong = t(1001, {
    subject: "Payment not showing",
    category: "PAYMENTS",
    raiser: ADEOLA,
    level: "ODEL_OFFICE",
    status: "CLOSED",
    createdAt: now - 12 * DAY,
    closedAt: now - 9 * DAY,
    updatedAt: now - 9 * DAY,
    resolvedBy: "ODEL_OFFICE",
    rating: 5,
    ratingComment: "Quick and clear",
    messages: [
      { id: "m1", kind: "MESSAGE", author: { name: "Adeola Okafor", role: "Student" }, body: "I paid the ₦15,000 platform fee this morning (reference WU-PF-88213) but the app still says Not paid.", at: now - 12 * DAY, byUserId: ADEOLA.userId },
      { id: "m2", kind: "MESSAGE", author: { name: "Mrs Joy Ekpo", role: "ODeL office" }, body: "The bank confirmed it overnight. Your payment now shows as Paid and registration is open.", at: now - 11 * DAY, byUserId: "p-ekpo" },
    ],
    history: [
      { action: "RAISED", label: "Raised · with the ODeL office", by: "Adeola Okafor", at: now - 12 * DAY },
      { action: "RESOLVED", label: "Marked fixed by the ODeL office", by: "Mrs Joy Ekpo", at: now - 11 * DAY },
      { action: "CLOSED", label: "Closed · rated Very good", by: "Adeola Okafor", at: now - 9 * DAY },
    ],
  });
  const funke = t(1002, {
    subject: "Cannot download week 4 notes",
    category: "CONTENT",
    raiser: { userId: "u-funke", name: "Funke Ade", role: "Student", matricNumber: "WU/ODL/24/0188" },
    levelSince: now - 18 * HOUR,
    createdAt: now - 18 * HOUR,
    messages: [{ id: "m3", kind: "MESSAGE", author: { name: "Funke Ade", role: "Student" }, body: "The PDF for week 4 of STA 201 stops at 40% every time.", at: now - 18 * HOUR, byUserId: "u-funke" }],
    history: [{ action: "RAISED", label: "Raised · with Mrs Bisi Ade at Akure Study Centre", by: "Funke Ade", at: now - 18 * HOUR }],
  });
  const dayo = t(1003, {
    subject: "Exam slip shows the wrong centre",
    category: "EXAMS",
    raiser: { userId: "u-dayo", name: "Dayo Ige", role: "Student", matricNumber: "WU/ODL/23/0412" },
    level: "ODEL_OFFICE",
    levelSince: now - 1 * HOUR,
    createdAt: now - 49 * HOUR,
    messages: [{ id: "m4", kind: "MESSAGE", author: { name: "Dayo Ige", role: "Student" }, body: "My slip says Ondo but I write at Akure.", at: now - 49 * HOUR, byUserId: "u-dayo" }],
    history: [
      { action: "RAISED", label: "Raised · with Mrs Bisi Ade at Akure Study Centre", by: "Dayo Ige", at: now - 49 * HOUR },
      { action: "ESCALATED_AUTOMATICALLY", label: "Moved up to the ODeL office after 48 hours", at: now - 1 * HOUR },
    ],
  });
  const kola = t(1004, {
    subject: "Live class link says I am not invited",
    category: "LIVE_CLASSES",
    raiser: { userId: "u-kola", name: "Kola Obi", role: "Student", matricNumber: "WU/ODL/24/0217" },
    levelSince: now - 44 * HOUR,
    createdAt: now - 44 * HOUR,
    messages: [{ id: "m5", kind: "MESSAGE", author: { name: "Kola Obi", role: "Student" }, body: "Google Meet says I need permission to join the GST 201 class.", at: now - 44 * HOUR, byUserId: "u-kola" }],
    history: [{ action: "RAISED", label: "Raised · with Mrs Bisi Ade at Akure Study Centre", by: "Kola Obi", at: now - 44 * HOUR }],
  });

  const forums = [
    { id: "fo-csc201", course: { id: "c-csc201", code: "CSC 201", title: "Data Structures and Algorithms" } },
    { id: "fo-csc203", course: { id: "c-csc203", code: "CSC 203", title: "Computer Architecture" } },
  ];
  const dele = { id: "p-dele", name: "Mr Dele Ojo", role: "Facilitator" };
  const bello = { id: "p-bello", name: "Dr Funmi Bello", role: "Lecturer" };
  const threads: MThread[] = [
    {
      id: "th-rules",
      forumId: "fo-csc201",
      title: "Read first: how to ask a good question",
      pinned: true,
      locked: true,
      createdAt: now - 30 * DAY,
      followers: new Set(),
      posts: [{ id: "po-rules", body: "1. Search the forum before you ask.\n2. Say which week and which item you are on.\n3. Never post assignment answers.\n4. Be kind. Facilitators answer within 2 working days.", author: dele, at: now - 30 * DAY, reports: [] }],
    },
    {
      id: "th-delete",
      forumId: "fo-csc201",
      title: "Why does my delete fail on the last node?",
      week: 5,
      pinned: false,
      locked: false,
      createdAt: now - 2 * DAY,
      followers: new Set(["u-chiamaka"]),
      posts: [
        { id: "po-d1", body: "My linked-list delete works for every node except the last one. It throws a null pointer.", author: { id: "u-chiamaka", name: "Chiamaka Eze", role: "Student" }, at: now - 2 * DAY, reports: [] },
        { id: "po-d2", body: "Check what happens to prev.next when current.next is null.", author: dele, at: now - 1 * DAY, reports: [] },
        { id: "po-d3", body: "Thanks, it was the tail pointer.", author: { id: "u-chiamaka", name: "Chiamaka Eze", role: "Student" }, at: now - 20 * HOUR, reports: [] },
      ],
    },
    {
      id: "th-a1",
      forumId: "fo-csc201",
      title: "Assignment 1 full answers",
      week: 4,
      pinned: false,
      locked: false,
      createdAt: now - 6 * HOUR,
      followers: new Set(),
      posts: [
        {
          id: "po-a1",
          body: "Here are all the answers for Assignment 1, copy them before Monday.",
          author: { id: "u-musa", name: "Musa Ali", role: "Student" },
          at: now - 6 * HOUR,
          reports: [
            { by: "u-x1", reason: "Shares assignment answers", at: now - 5 * HOUR },
            { by: "u-x2", reason: "Cheating", at: now - 4 * HOUR },
          ],
          reportStatus: "OPEN",
        },
      ],
    },
    {
      id: "th-bigo",
      forumId: "fo-csc201",
      title: "Is Big-O on the exam?",
      week: 3,
      pinned: false,
      locked: false,
      createdAt: now - 3 * DAY,
      followers: new Set(),
      posts: [
        { id: "po-b1", body: "Will we be asked to work out Big-O in the exam?", author: { id: "u-sola", name: "Sola Bakare", role: "Student" }, at: now - 3 * DAY, reports: [] },
        { id: "po-b2", body: "Yes. Week 3's examples are the level to expect.", author: bello, at: now - 2 * DAY, reports: [] },
      ],
    },
  ];

  return {
    seq: 1004,
    noCoordinator: false,
    inactiveUnknown: false,
    articles: [
      article("ar-video", "Videos will not play", "CONTENT", "1. Update the app or refresh the page.\n2. Switch to a lower video quality from the gear icon.\n3. Try Wi-Fi, or download the video on the centre Wi-Fi.\n4. Still stuck? Raise a ticket and say which video and which phone.", "video play buffering stuck"),
      article("ar-pay", "My payment is not showing", "PAYMENTS", "Bank transfers can take up to 24 hours to reach the portal. Keep your bank alert. If it has been longer, raise a ticket with the reference.", "payment paid fee not showing receipt"),
      article("ar-reg", "How to register your courses", "REGISTRATION", "Open Registration, tick your courses and submit before the window closes. Your slip shows the courses.", "register courses slip units", "STUDENTS"),
      article("ar-pass", "I forgot my password", "ACCOUNT", "On the sign-in page choose Forgot password and enter your matric number. We email you a code.", "password forgot reset sign in", "EVERYONE", "PLATFORM"),
      article("ar-staff", "Moving a ticket up to the ODeL office", "OTHER", "Open the ticket and choose Move up. Write what you have tried. The ODeL office gets a new 48 hours.", "ticket escalate move up", "STAFF"),
      article("ar-draft", "Scholarship forms", "PAYMENTS", "Draft: where to find the scholarship form.", "scholarship form", "STUDENTS", "UNIVERSITY", "DRAFT", 1),
    ],
    noAnswer: new Map([["scholarship form", { searches: 23, lastAt: now - 3 * HOUR }], ["transcript fee", { searches: 6, lastAt: now - 2 * DAY }]]),
    tickets: [closedLong, funke, dayo, kola],
    uploads: new Map(),
    forums,
    threads,
    conduct: [{ student: { id: "u-musa", name: "Musa Ali" }, courseCode: "CSC 201", postId: "po-old", excerpt: "Quiz 2 answers in the picture…", action: "HIDDEN", reason: "Shares quiz answers", by: "Mr Dele Ojo", at: now - 12 * DAY, timesThisMonth: 1 }],
    groupMessages: [],
    prefs: new Map(),
    templates: new Map(),
  };
}

// ---------------------------------------------------------------- shared helpers

const readOnly = () => err(403, "read_only", "You can view this but not change it.");
const READERS = ["ODEL_DIRECTOR", "MANAGEMENT"];
const PLATFORM = ["SUPER_ADMIN", "PLATFORM_SUPPORT"];
const isStaff = (w: B9Who) => w.role !== "STUDENT" && !PLATFORM.includes(w.role);

function page<T>(items: T[], url: URL, size = 20) {
  const p = Math.max(0, Number(url.searchParams.get("page")) || 0);
  const s = Math.min(100, Number(url.searchParams.get("size")) || size);
  return { items: items.slice(p * s, p * s + s), page: p, size: s, total: items.length };
}

async function body<T = Record<string, unknown>>(req: Request): Promise<T> {
  return (await req.json().catch(() => ({}))) as T;
}

function clockOf(t: MTicket, now = Date.now()) {
  if (t.status === "CLOSED" || t.status === "RESOLVED") return { overdue: false, paused: false, label: t.status === "CLOSED" ? "Closed" : "Fixed · waiting for the person" };
  if (t.pausedAt) return { dueAt: iso(t.levelSince + SLA), overdue: false, paused: true, label: "Paused · waiting for the student" };
  const left = t.levelSince + SLA - now;
  const hours = Math.round(left / HOUR);
  return left < 0 ? { dueAt: iso(t.levelSince + SLA), hoursLeft: hours, overdue: true, paused: false, label: `Overdue ${Math.max(1, -hours)} h` } : { dueAt: iso(t.levelSince + SLA), hoursLeft: hours, overdue: false, paused: false, label: `${hours} h left` };
}

function statusLabel(t: MTicket, forRaiser: boolean) {
  if (t.status === "WAITING") return forRaiser ? "Waiting for your answer" : "Waiting for the student";
  if (t.status === "RESOLVED") return forRaiser ? "Fixed · is it working now?" : "Fixed · waiting for the student";
  if (t.status === "CLOSED") return "Closed";
  if (t.sentBack) return "Sent back";
  if (t.history.some((h) => h.action === "REOPENED")) return "Reopened";
  return "Open";
}

function whoHas(t: MTicket) {
  if (t.status === "CLOSED") return `Closed · fixed by ${t.resolvedBy === "PROVIDER" ? "the platform team" : t.resolvedBy === "ODEL_OFFICE" ? "the ODeL office" : "your centre"}`;
  if (t.level === "COORDINATOR") return `With Mrs Bisi Ade at ${t.centre.name}`;
  if (t.level === "ODEL_OFFICE") return t.assignedTo ? `With ${t.assignedTo.name} at the ODeL office` : "With the ODeL office";
  return "With the platform team";
}

function row(t: MTicket, forRaiser: boolean): TicketRow {
  return {
    id: t.id,
    number: t.number,
    subject: t.subject,
    category: t.category,
    categoryLabel: catLabel(t.category),
    level: t.level,
    levelLabel: LEVEL_LABEL[t.level],
    status: t.status,
    statusLabel: statusLabel(t, forRaiser),
    raisedBy: { name: t.raiser.name, role: t.raiser.role, matricNumber: t.raiser.matricNumber },
    centre: t.centre,
    course: t.course,
    assignedTo: t.assignedTo,
    university: { id: "uni-wesley", name: "Wesley University" },
    clock: clockOf(t),
    createdAt: iso(t.createdAt),
    createdLabel: label(t.createdAt),
    updatedAt: iso(t.updatedAt),
    updatedLabel: label(t.updatedAt),
  };
}

/** The levels a staff member acts at. */
function actsAt(w: B9Who): Level[] {
  if (w.role === "CENTRE_COORDINATOR") return ["COORDINATOR"];
  if (w.role === "ODEL_ADMIN") return ["COORDINATOR", "ODEL_OFFICE"];
  if (PLATFORM.includes(w.role)) return ["PROVIDER"];
  return [];
}

function view(t: MTicket, w: B9Who, raiserView: boolean, message?: string): Ticket {
  const open = t.status !== "CLOSED";
  const mine = actsAt(w).includes(t.level) && open && !raiserView;
  const within = t.status === "RESOLVED" || (t.status === "CLOSED" && !!t.closedAt && Date.now() - t.closedAt <= 7 * DAY);
  const can: TicketCan = raiserView
    ? { reply: t.status === "OPEN" || t.status === "WAITING", note: false, ask: false, escalate: false, sendBack: false, resolve: false, assign: false, changeCategory: false, close: open, reopen: within }
    : {
        reply: mine,
        note: mine || (w.role === "CENTRE_COORDINATOR" && open),
        ask: mine && t.status === "OPEN",
        escalate: mine && NEXT[t.level] !== null && t.status !== "RESOLVED",
        sendBack: mine && (t.level === "ODEL_OFFICE" || t.level === "PROVIDER"),
        resolve: mine && t.status !== "RESOLVED",
        assign: mine && w.role !== "CENTRE_COORDINATOR",
        changeCategory: mine,
        close: false,
        reopen: false,
      };
  return {
    ...row(t, raiserView),
    messages: t.messages
      .filter((m) => !raiserView || m.kind === "MESSAGE")
      .map(({ byUserId, at, ...m }) => ({ ...m, mine: byUserId === w.userId, at: iso(at), atLabel: label(at) })),
    history: t.history
      .filter((h) => !raiserView || ["RAISED", "ESCALATED", "ESCALATED_AUTOMATICALLY", "SENT_BACK", "ASKED", "ANSWERED", "RESOLVED", "CLOSED", "CLOSED_AUTOMATICALLY", "REOPENED"].includes(h.action))
      .map(({ at, note, ...h }) => ({ ...h, ...(raiserView ? {} : { note }), at: iso(at), atLabel: label(at) })),
    who: whoHas(t),
    rating: t.rating,
    ratingLabel: t.rating ? ["", "Very poor", "Poor", "OK", "Good", "Very good"][t.rating] : undefined,
    ratingComment: t.ratingComment,
    reopenUntil: t.closedAt ? iso(t.closedAt + 7 * DAY) : undefined,
    can,
    message,
  };
}

function event(t: MTicket, action: string, lbl: string, by?: string, note?: string) {
  t.history.push({ action, label: lbl, by, note, at: Date.now() });
  t.updatedAt = Date.now();
}

function attachmentsOf(b: { attachments?: { key: string; fileName: string }[] }) {
  const list = b.attachments ?? [];
  if (list.length > 3) return { error: err(400, "invalid", "Attach at most 3 files.", { fields: { attachments: "Attach at most 3 files." } }) };
  const s = st();
  if (list.some((a) => !s.uploads.has(a.key))) return { error: err(400, "upload_missing", "A file did not finish uploading. Remove it and attach it again.") };
  return { list: list.map((a, i) => ({ id: `${a.key}-${i}`, fileName: a.fileName, size: 120_000 })) };
}

function textCheck(b: Record<string, unknown>, field: string, min: number, max: number, name: string) {
  const v = String(b[field] ?? "").trim();
  if (v.length < min || v.length > max) return `${name} needs ${min} to ${max.toLocaleString("en-NG")} characters.`;
  return null;
}

// ---------------------------------------------------------------- route

export async function b9Route(ctx: B9Ctx): Promise<Response | null> {
  const { path, method, req, who } = ctx;
  const isOurs = path.startsWith("/support/") || path === "/support" || path.startsWith("/notifications/preferences") || path.startsWith("/notifications/templates") || path.startsWith("/dev/support/");
  if (!isOurs) return null;
  if (!who) return err(401, "signed_out", "Your session ended. Sign in again.");
  const s = st();
  let m: RegExpMatchArray | null;

  // ---- dev helpers
  if (path === "/dev/support/mock/reset" && method === "POST") {
    g.__odelB9 = seed();
    return json(200, { reset: true });
  }
  if (path === "/dev/support/mock/no-coordinator" && method === "POST") {
    s.noCoordinator = !!(await body<{ on?: boolean }>(req)).on;
    return json(200, { noCoordinator: s.noCoordinator });
  }
  if (path === "/dev/support/mock/activity-unknown" && method === "POST") {
    s.inactiveUnknown = !!(await body<{ on?: boolean }>(req)).on;
    return json(200, { activityUnknown: s.inactiveUnknown });
  }
  if ((m = path.match(/^\/dev\/support\/tickets\/([^/]+)\/age$/)) && method === "POST") {
    const t = s.tickets.find((x) => x.id === m![1] || x.number === m![1]);
    if (!t) return err(404, "not_found", "No such ticket.");
    t.levelSince -= Number((await body<{ hours?: number }>(req)).hours ?? 47) * HOUR;
    return json(200, row(t, false));
  }
  if ((m = path.match(/^\/dev\/support\/tickets\/([^/]+)\/closed-days-ago$/)) && method === "POST") {
    const t = s.tickets.find((x) => x.id === m![1] || x.number === m![1]);
    if (!t || !t.closedAt) return err(409, "not_closed", "That ticket is not closed.");
    t.closedAt = Date.now() - Number((await body<{ days?: number }>(req)).days ?? 8) * DAY;
    return json(200, row(t, false));
  }
  if (path === "/dev/support/sla/run" && method === "POST") {
    let escalated = 0;
    for (const t of s.tickets) {
      const next = NEXT[t.level];
      if ((t.status === "OPEN") && !t.pausedAt && Date.now() > t.levelSince + SLA && next) {
        event(t, "ESCALATED_AUTOMATICALLY", `Moved up to ${next === "ODEL_OFFICE" ? "the ODeL office" : "the platform team"} after 48 hours`);
        t.level = next;
        t.levelSince = Date.now();
        t.sentBack = false;
        escalated++;
      }
    }
    return json(200, { escalated, warned: 0, closed: 0 });
  }

  // ---- notification settings
  if (path === "/notifications/preferences") return preferences(ctx, who, s);
  if (path.startsWith("/notifications/templates")) return templates(ctx, who, s);

  // ---- help centre
  if (path === "/support/categories" && method === "GET") return json(200, { items: CATEGORIES });
  if (path.startsWith("/support/help/")) return help(ctx, who, s);

  // ---- attachments
  if (path === "/support/attachments/upload-link" && method === "POST") {
    const b = await body<{ fileName?: string; size?: number }>(req);
    const name = String(b.fileName ?? "");
    if (!/\.(pdf|jpe?g|png)$/i.test(name)) return err(400, "invalid", "Attach a PDF, JPG or PNG.", { fields: { file: "Attach a PDF, JPG or PNG." } });
    if ((b.size ?? 0) > 5_000_000) return err(400, "invalid", "That file is over 5 MB. Attach a smaller one or a screenshot.", { fields: { file: "That file is over 5 MB. Attach a smaller one or a screenshot." } });
    const key = `support/${crypto.randomUUID()}/${name}`;
    s.uploads.set(key, name);
    return json(200, { key, uploadUrl: `/api/v1/dev/storage/${key}`, method: "PUT", headers: { "Content-Type": /\.pdf$/i.test(name) ? "application/pdf" : "image/png" }, expiresAt: iso(Date.now() + 15 * 60_000) });
  }
  if ((m = path.match(/^\/support\/(?:platform\/)?attachments\/([^/]+)$/)) && method === "GET") {
    return json(200, { url: `/api/v1/dev/storage/${m[1].replace(/-\d+$/, "")}`, fileName: "attachment" });
  }

  // ---- the person's own tickets
  if (path.startsWith("/support/my/tickets")) return myTickets(ctx, who, s);

  // ---- staff and platform queues
  if (path.startsWith("/support/platform/tickets")) {
    if (!PLATFORM.includes(who.role)) return err(403, "forbidden", "The platform queue is for the platform team.");
    return staffTickets(ctx, who, s, path.replace("/support/platform/tickets", ""), true);
  }
  if (path.startsWith("/support/tickets")) {
    if (!isStaff(who)) return err(403, "forbidden", "Tickets are answered by staff.");
    return staffTickets(ctx, who, s, path.replace("/support/tickets", ""), false);
  }

  // ---- forums, groups
  if (path.startsWith("/support/forums")) return forums(ctx, who, s);
  if (path.startsWith("/support/groups")) return groups(ctx, who, s);

  return err(404, "not_found", "Nothing here.");
}

// ---------------------------------------------------------------- help

async function help({ path, method, url, req }: B9Ctx, who: B9Who, s: B9): Promise<Response> {
  let m: RegExpMatchArray | null;
  const visible = (a: MArticle) => a.status === "PUBLISHED" && (a.audience === "EVERYONE" || (who.role === "STUDENT" ? a.audience === "STUDENTS" : a.audience === "STAFF"));
  const rowOf = (a: MArticle, manage = false) => ({
    id: a.id,
    title: a.title,
    summary: a.body.slice(0, 160),
    category: a.category,
    categoryLabel: catLabel(a.category),
    scope: a.scope,
    ...(manage ? { status: a.status, audience: a.audience, helpful: votes(a), updatedBy: a.updatedBy } : {}),
    updatedAt: iso(a.updatedAt),
    updatedLabel: dayLabel(a.updatedAt),
  });
  const full = (a: MArticle, message?: string): Article => ({ ...rowOf(a, true), body: a.body, searchWords: a.searchWords, helpful: votes(a), myVote: a.votes.get(who.userId) ?? null, message });
  const matches = (a: MArticle, q: string) => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    const hay = `${a.title} ${a.body} ${a.searchWords}`.toLowerCase();
    return words.every((w) => hay.includes(w.replace(/s$/, "")));
  };

  if (path === "/support/help/articles" && method === "GET") {
    const q = (url.searchParams.get("q") ?? "").trim();
    const cat = url.searchParams.get("category");
    const list = s.articles.filter(visible).filter((a) => (!q || matches(a, q)) && (!cat || a.category === cat)).sort((a, b) => b.updatedAt - a.updatedAt);
    const noAnswer = !!q && list.length === 0;
    if (noAnswer && url.searchParams.get("record") === "true") {
      const k = q.toLowerCase();
      const n = s.noAnswer.get(k) ?? { searches: 0, lastAt: 0 };
      s.noAnswer.set(k, { searches: n.searches + 1, lastAt: Date.now() });
    }
    return json(200, { ...page(list.map((a) => rowOf(a)), url), noAnswer });
  }
  if ((m = path.match(/^\/support\/help\/articles\/([^/]+)$/)) && method === "GET") {
    const editorOf = (x: MArticle) => (PLATFORM.includes(who.role) ? x.scope === "PLATFORM" : (who.role === "ODEL_ADMIN" || READERS.includes(who.role)) && x.scope === "UNIVERSITY");
    const a = s.articles.find((x) => x.id === m![1] && (visible(x) || editorOf(x)));
    return a ? json(200, full(a)) : err(404, "not_found", "That article is not available. Search the help centre again.");
  }
  if ((m = path.match(/^\/support\/help\/articles\/([^/]+)\/helpful$/)) && method === "POST") {
    const a = s.articles.find((x) => x.id === m![1] && visible(x));
    if (!a) return err(404, "not_found", "That article is not available.");
    a.votes.set(who.userId, !!(await body<{ helpful?: boolean }>(req)).helpful);
    return json(200, { helpful: votes(a), myVote: a.votes.get(who.userId), message: "Thanks for telling us." });
  }

  // editors
  const editor = who.role === "ODEL_ADMIN" || PLATFORM.includes(who.role);
  if (!editor && !READERS.includes(who.role)) return err(403, "forbidden", "Help articles are edited by the ODeL office.");
  const scope: MArticle["scope"] = PLATFORM.includes(who.role) ? "PLATFORM" : "UNIVERSITY";
  const mine = s.articles.filter((a) => a.scope === scope);
  if (path === "/support/help/manage/articles" && method === "GET") {
    const q = (url.searchParams.get("q") ?? "").trim();
    const status = url.searchParams.get("status");
    const list = mine.filter((a) => (!q || matches(a, q)) && (!status || a.status === status)).sort((a, b) => b.updatedAt - a.updatedAt);
    return json(200, page(list.map((a) => rowOf(a, true)), url));
  }
  if (path === "/support/help/manage/no-answer" && method === "GET") {
    const list = [...s.noAnswer.entries()].map(([query, v]) => ({ query, searches: v.searches, lastAt: iso(v.lastAt) })).sort((a, b) => b.searches - a.searches);
    return json(200, page(list, url));
  }
  if (!editor) return readOnly();
  const check = (b: Record<string, unknown>) => {
    const fields: Record<string, string> = {};
    const t = textCheck(b, "title", 3, 150, "The title");
    if (t) fields.title = t;
    const x = textCheck(b, "body", 10, 20_000, "The article");
    if (x) fields.body = x;
    if (!CATEGORIES.some((c) => c.code === b.category)) fields.category = "Choose a category.";
    return Object.keys(fields).length ? err(400, "invalid", "Check the highlighted fields.", { fields }) : null;
  };
  if (path === "/support/help/manage/articles" && method === "POST") {
    const b = await body(req);
    const bad = check(b);
    if (bad) return bad;
    const a: MArticle = { id: `ar-${crypto.randomUUID().slice(0, 8)}`, title: String(b.title).trim(), body: String(b.body).trim(), category: String(b.category), audience: (b.audience as MArticle["audience"]) ?? "EVERYONE", scope, status: b.publish ? "PUBLISHED" : "DRAFT", searchWords: String(b.searchWords ?? ""), updatedAt: Date.now(), updatedBy: who.name, votes: new Map() };
    s.articles.push(a);
    return json(201, full(a, a.status === "PUBLISHED" ? "Article published" : "Draft saved"));
  }
  if ((m = path.match(/^\/support\/help\/manage\/articles\/([^/]+)(?:\/(publish|unpublish))?$/))) {
    const a = mine.find((x) => x.id === m![1]);
    if (!a) return err(404, "not_found", "That article is not here any more.");
    if (method === "DELETE" && !m[2]) {
      s.articles = s.articles.filter((x) => x !== a);
      return noContent();
    }
    if (method === "PUT" && !m[2]) {
      const b = await body(req);
      const bad = check(b);
      if (bad) return bad;
      Object.assign(a, { title: String(b.title).trim(), body: String(b.body).trim(), category: b.category, audience: b.audience ?? a.audience, searchWords: String(b.searchWords ?? ""), updatedAt: Date.now(), updatedBy: who.name });
      return json(200, full(a, "Article saved"));
    }
    if (method === "POST" && m[2]) {
      a.status = m[2] === "publish" ? "PUBLISHED" : "UNPUBLISHED";
      a.updatedAt = Date.now();
      return json(200, full(a, m[2] === "publish" ? "Article published" : "Article unpublished"));
    }
  }
  return err(404, "not_found", "Nothing here.");
}

function votes(a: MArticle) {
  const v = [...a.votes.values()];
  return { yes: v.filter(Boolean).length, no: v.filter((x) => !x).length };
}

// ---------------------------------------------------------------- tickets: the person

async function myTickets({ path, method, url, req }: B9Ctx, who: B9Who, s: B9): Promise<Response> {
  const mine = s.tickets.filter((t) => t.raiser.userId === who.userId || (!!who.student && t.raiser.matricNumber === who.student.matricNumber));
  if (path === "/support/my/tickets" && method === "GET") {
    const status = url.searchParams.get("status");
    const list = mine.filter((t) => (status === "CLOSED" ? t.status === "CLOSED" : status === "OPEN" ? t.status !== "CLOSED" : true)).sort((a, b) => b.updatedAt - a.updatedAt);
    return json(200, { ...page(list.map((t) => row(t, true)), url), counts: { open: mine.filter((t) => t.status !== "CLOSED").length, closed: mine.filter((t) => t.status === "CLOSED").length } });
  }
  if (path === "/support/my/tickets" && method === "POST") {
    if (READERS.includes(who.role) && who.role === "MANAGEMENT") return readOnly();
    const b = await body<{ category?: string; subject?: string; body?: string; courseId?: string | null; attachments?: { key: string; fileName: string }[] }>(req);
    const fields: Record<string, string> = {};
    if (!CATEGORIES.some((c) => c.code === b.category)) fields.category = "Choose what it is about.";
    const sub = textCheck(b, "subject", 5, 150, "The subject");
    if (sub) fields.subject = sub;
    const bd = textCheck(b, "body", 10, 5000, "The details");
    if (bd) fields.body = "Tell us a little more: what you did and what you saw (10 characters at least).";
    if (Object.keys(fields).length) return err(400, "invalid", "Check the highlighted fields.", { fields });
    const att = attachmentsOf(b);
    if (att.error) return att.error;
    const student = who.role === "STUDENT";
    const centre = who.student ? { id: who.student.centreId, name: who.student.centreName } : AKURE;
    const level: Level = !student ? (who.role === "ODEL_ADMIN" ? "PROVIDER" : "ODEL_OFFICE") : s.noCoordinator ? "ODEL_OFFICE" : "COORDINATOR";
    s.seq += 1;
    const now = Date.now();
    const t: MTicket = {
      id: `tk-${s.seq}`,
      number: `TK-${s.seq}`,
      subject: String(b.subject).trim(),
      category: String(b.category),
      level,
      status: "OPEN",
      raiser: { userId: who.userId, name: who.name, role: student ? "Student" : "Staff", matricNumber: who.student?.matricNumber },
      centre,
      course: b.courseId ? { id: b.courseId, code: b.courseId.replace(/^c-([a-z]+)(\d+)$/, (_, a: string, n: string) => `${a.toUpperCase()} ${n}`) } : undefined,
      levelSince: now,
      createdAt: now,
      updatedAt: now,
      messages: [{ id: crypto.randomUUID(), kind: "MESSAGE", author: { name: who.name, role: student ? "Student" : "Staff" }, body: String(b.body).trim(), attachments: att.list, at: now, byUserId: who.userId }],
      history: [],
    };
    const firstLabel = level === "COORDINATOR" ? `Raised · with Mrs Bisi Ade at ${centre.name}` : level === "ODEL_OFFICE" ? "Raised · with the ODeL office" : "Raised · with the platform team";
    event(t, "RAISED", firstLabel, who.name, student && s.noCoordinator ? `${centre.name} has no coordinator yet.` : undefined);
    s.tickets.push(t);
    const msg = level === "COORDINATOR" ? `Ticket ${t.number} sent to Mrs Bisi Ade at ${centre.name}` : student ? `Ticket ${t.number} sent to the ODeL office. ${centre.name} has no coordinator yet.` : `Ticket ${t.number} sent to ${level === "PROVIDER" ? "the platform team" : "the ODeL office"}`;
    return json(201, view(t, who, true, msg));
  }
  const id = path.match(/^\/support\/my\/tickets\/([^/]+)/)?.[1];
  const t = mine.find((x) => x.id === id);
  if (!t) return err(404, "not_found", "We could not find that ticket. Go back to My tickets.");
  if (/^\/support\/my\/tickets\/[^/]+$/.test(path) && method === "GET") return json(200, view(t, who, true));
  if (path.endsWith("/messages") && method === "POST") {
    if (t.status === "CLOSED") return err(409, "ticket_closed", "This ticket is closed. Reopen it, or raise a new ticket.");
    if (t.status === "RESOLVED") return err(409, "use_reopen", "This ticket is marked fixed. Use “Still not working” to reopen it.");
    const b = await body<{ body?: string; attachments?: { key: string; fileName: string }[] }>(req);
    if (!String(b.body ?? "").trim()) return err(400, "invalid", "Write your message.", { fields: { body: "Write your message." } });
    const att = attachmentsOf(b);
    if (att.error) return att.error;
    t.messages.push({ id: crypto.randomUUID(), kind: "MESSAGE", author: { name: who.name, role: t.raiser.role }, body: String(b.body).trim(), attachments: att.list, at: Date.now(), byUserId: who.userId });
    if (t.status === "WAITING" && t.pausedAt) {
      t.levelSince += Date.now() - t.pausedAt;
      t.pausedAt = undefined;
      t.status = "OPEN";
      event(t, "ANSWERED", "Answered · the clock runs again", who.name);
    }
    t.updatedAt = Date.now();
    return json(200, view(t, who, true, "Reply sent"));
  }
  if (path.endsWith("/close") && method === "POST") {
    if (t.status === "CLOSED") return err(409, "ticket_closed", "This ticket is already closed.");
    const b = await body<{ rating?: number; comment?: string }>(req);
    t.status = "CLOSED";
    t.closedAt = Date.now();
    t.resolvedBy ??= t.level;
    t.rating = b.rating || undefined;
    t.ratingComment = b.comment || undefined;
    event(t, "CLOSED", t.rating ? `Closed · rated ${["", "Very poor", "Poor", "OK", "Good", "Very good"][t.rating]}` : "Closed", who.name);
    return json(200, view(t, who, true, "Ticket closed · thank you"));
  }
  if (path.endsWith("/reopen") && method === "POST") {
    const late = t.status === "CLOSED" && (!t.closedAt || Date.now() - t.closedAt > 7 * DAY);
    if (late) return err(409, "reopen_too_late", `This ticket closed more than 7 days ago. Raise a new ticket and mention ${t.number}.`);
    if (t.status !== "RESOLVED" && t.status !== "CLOSED") return err(409, "not_fixed", "This ticket is still open. Reply to it instead.");
    const b = await body<{ body?: string }>(req);
    if (!String(b.body ?? "").trim()) return err(400, "invalid", "Tell us what is still not working.", { fields: { body: "Tell us what is still not working." } });
    t.level = t.resolvedBy ?? t.level;
    t.status = "OPEN";
    t.closedAt = undefined;
    t.levelSince = Date.now();
    t.messages.push({ id: crypto.randomUUID(), kind: "MESSAGE", author: { name: who.name, role: t.raiser.role }, body: String(b.body).trim(), at: Date.now(), byUserId: who.userId });
    event(t, "REOPENED", `Reopened · back with ${LEVEL_LABEL[t.level] === "Centre" ? "your centre" : `the ${LEVEL_LABEL[t.level]}`}`, who.name);
    return json(200, view(t, who, true, `Reopened · ${t.number} is back with ${t.level === "PROVIDER" ? "the platform team" : t.level === "ODEL_OFFICE" ? "the ODeL office" : "your centre"}`));
  }
  return err(404, "not_found", "Nothing here.");
}

// ---------------------------------------------------------------- tickets: staff and the platform team

async function staffTickets({ method, url, req }: B9Ctx, who: B9Who, s: B9, rest: string, platform: boolean): Promise<Response> {
  const coordinator = who.role === "CENTRE_COORDINATOR";
  const scoped = s.tickets.filter((t) => (platform ? t.level === "PROVIDER" : coordinator ? t.centre.id === AKURE.id : true));
  if (rest === "" && method === "GET") {
    const level = platform ? "PROVIDER" : url.searchParams.get("level") || (coordinator ? "COORDINATOR" : "ODEL_OFFICE");
    const centreId = url.searchParams.get("centreId");
    if (coordinator && centreId && centreId !== AKURE.id) return err(403, "not_your_centre", "That is not one of your centres. Choose Akure Study Centre.");
    const atLevel = scoped.filter((t) => (level === "ALL" || t.level === level) && (!centreId || t.centre.id === centreId) && (!url.searchParams.get("category") || t.category === url.searchParams.get("category")));
    const status = url.searchParams.get("status") || "ACTIVE";
    const q = (url.searchParams.get("q") ?? "").toLowerCase();
    let list = atLevel.filter((t) => (status === "ALL" ? true : status === "ACTIVE" ? t.status !== "CLOSED" : t.status === status));
    if (q) list = list.filter((t) => `${t.number} ${t.subject} ${t.raiser.name}`.toLowerCase().includes(q));
    if (url.searchParams.get("mine") === "true") list = list.filter((t) => t.assignedTo?.id === who.userId);
    if (url.searchParams.get("overdue") === "true") list = list.filter((t) => clockOf(t).overdue);
    list.sort((a, b) => a.levelSince - b.levelSince);
    const count = (f: (t: MTicket) => boolean) => atLevel.filter(f).length;
    return json(200, {
      ...page(list.map((t) => row(t, false)), url, 25),
      counts: { open: count((t) => t.status === "OPEN"), waiting: count((t) => t.status === "WAITING"), resolved: count((t) => t.status === "RESOLVED"), closed: count((t) => t.status === "CLOSED"), overdue: count((t) => clockOf(t).overdue), mine: count((t) => t.assignedTo?.id === who.userId) },
    });
  }
  const mm = rest.match(/^\/([^/]+)(?:\/([a-z-]+))?$/);
  const t = mm ? s.tickets.find((x) => x.id === mm[1]) : undefined;
  if (!t || (platform && t.level !== "PROVIDER" && method === "GET")) return err(404, "not_found", "We could not find that ticket. Go back to the queue.");
  if (coordinator && t.centre.id !== AKURE.id) return err(404, "not_found", "We could not find that ticket.");
  const action = mm![2];
  if (!action && method === "GET") return json(200, view(t, who, false));
  if (READERS.includes(who.role)) return readOnly();
  if (t.status === "CLOSED") return err(409, "ticket_closed", "This ticket is closed. Nothing more can be done on it.");
  const atMyLevel = actsAt(who).includes(t.level);
  const b = await body<{ body?: string; internal?: boolean; askRaiser?: boolean; note?: string; tellRaiser?: boolean; userId?: string | null; category?: string; attachments?: { key: string; fileName: string }[] }>(req);
  const wrongLevel = () => err(409, "not_your_level", `This ticket is with ${t.level === "PROVIDER" ? "the platform team" : t.level === "ODEL_OFFICE" ? "the ODeL office" : "the centre"} now. You can still add a note.`);
  const by = { name: who.name, role: platform ? "Platform team" : coordinator ? `Centre coordinator · ${t.centre.name}` : "ODeL office" };

  if (action === "messages" && method === "POST") {
    const internal = !!b.internal;
    if (!(atMyLevel || (internal && coordinator))) return wrongLevel();
    if (!String(b.body ?? "").trim()) return err(400, "invalid", "Write your message.", { fields: { body: "Write your message." } });
    const att = attachmentsOf(b);
    if (att.error) return att.error;
    t.messages.push({ id: crypto.randomUUID(), kind: internal ? "NOTE" : "MESSAGE", author: by, body: String(b.body).trim(), attachments: att.list, at: Date.now(), byUserId: who.userId });
    if (b.askRaiser && !internal) {
      t.status = "WAITING";
      t.pausedAt = Date.now();
      event(t, "ASKED", `Asked ${t.raiser.name.split(" ")[0]} a question · the clock is paused`, who.name);
      return json(200, view(t, who, false, `Question sent · the clock is paused until ${t.raiser.name.split(" ")[0]} answers`));
    }
    t.updatedAt = Date.now();
    return json(200, view(t, who, false, internal ? "Note added · only staff see it" : "Reply sent"));
  }
  if (!atMyLevel) return wrongLevel();
  if (action === "escalate" && method === "POST" && !platform) {
    const next = NEXT[t.level];
    if (!next) return err(409, "top_level", "This ticket is with the platform team, the last level.");
    if (b.note) t.messages.push({ id: crypto.randomUUID(), kind: "NOTE", author: by, body: b.note, at: Date.now(), byUserId: who.userId });
    event(t, "ESCALATED", `Moved up to ${next === "ODEL_OFFICE" ? "the ODeL office" : "the platform team"}`, who.name, b.note);
    t.level = next;
    t.levelSince = Date.now();
    t.status = "OPEN";
    t.pausedAt = undefined;
    t.sentBack = false;
    t.assignedTo = undefined;
    return json(200, view(t, who, false, `${t.number} moved up to ${next === "ODEL_OFFICE" ? "the ODeL office" : "the platform team"}`));
  }
  if (action === "send-back" && method === "POST") {
    const below: Level | null = t.level === "PROVIDER" ? "ODEL_OFFICE" : t.level === "ODEL_OFFICE" ? "COORDINATOR" : null;
    if (!below) return err(409, "not_your_level", "There is no level below the centre.");
    if (below === "COORDINATOR" && s.noCoordinator) return err(409, "no_coordinator", `${t.centre.name} has no coordinator, so the ticket stays with the ODeL office.`);
    if (!String(b.note ?? "").trim()) return err(400, "invalid", "Say what the level below should do.", { fields: { note: "Say what the level below should do." } });
    t.messages.push({ id: crypto.randomUUID(), kind: "NOTE", author: by, body: String(b.note), at: Date.now(), byUserId: who.userId });
    event(t, "SENT_BACK", `Sent back to ${below === "COORDINATOR" ? t.centre.name : "the ODeL office"}`, who.name, b.note);
    t.level = below;
    t.levelSince = Date.now();
    t.sentBack = true;
    t.assignedTo = undefined;
    return json(200, view(t, who, false, `Sent back to ${below === "COORDINATOR" ? t.centre.name.replace(" Study Centre", "") : "the ODeL office"} with a note`));
  }
  if (action === "resolve" && method === "POST") {
    if (!String(b.body ?? "").trim()) return err(400, "invalid", "Write the answer the person will read.", { fields: { body: "Write the answer the person will read." } });
    t.messages.push({ id: crypto.randomUUID(), kind: "MESSAGE", author: by, body: String(b.body).trim(), at: Date.now(), byUserId: who.userId });
    t.status = "RESOLVED";
    t.resolvedBy = t.level;
    t.pausedAt = undefined;
    event(t, "RESOLVED", `Marked fixed by ${t.level === "PROVIDER" ? "the platform team" : t.level === "ODEL_OFFICE" ? "the ODeL office" : "the centre"}`, who.name);
    return json(200, view(t, who, false, `${t.number} marked fixed · ${t.raiser.name.split(" ")[0]} is asked to confirm`));
  }
  if (action === "assignee" && method === "PUT") {
    const people: Record<string, string> = { "p-ekpo": "Mrs Joy Ekpo", "p-admin": "Ngozi Adebayo", [who.userId]: who.name };
    t.assignedTo = b.userId ? { id: b.userId, name: people[b.userId] ?? "A colleague" } : undefined;
    event(t, "ASSIGNED", t.assignedTo ? `Assigned to ${t.assignedTo.name}` : "No longer assigned", who.name);
    return json(200, view(t, who, false, t.assignedTo ? `Assigned to ${t.assignedTo.name}` : "Assignment cleared"));
  }
  if (action === "category" && method === "PUT") {
    if (!CATEGORIES.some((c) => c.code === b.category)) return err(400, "invalid", "Choose a category.", { fields: { category: "Choose a category." } });
    t.category = String(b.category);
    event(t, "CATEGORY_CHANGED", `Category changed to ${catLabel(t.category)}`, who.name);
    return json(200, view(t, who, false, `Category changed to ${catLabel(t.category)}`));
  }
  return err(404, "not_found", "Nothing here.");
}

// ---------------------------------------------------------------- forums

const MEMBER_COURSES = ["c-csc201", "c-csc203", "c-csc205", "c-gst201"];

function forumRole(who: B9Who): Forum["myRole"] | null {
  if (who.role === "STUDENT") return "MEMBER";
  if (["LECTURER", "FACILITATOR", "ODEL_ADMIN"].includes(who.role)) return "MODERATOR";
  if (READERS.includes(who.role)) return "READER";
  return null;
}

function forumView(f: B9["forums"][number], who: B9Who, s: B9): Forum {
  const role = forumRole(who)!;
  const threads = s.threads.filter((t) => t.forumId === f.id);
  return {
    id: f.id,
    course: f.course,
    semester: { id: "sem-2627-1", label: "2026/2027 · 1st semester" },
    myRole: role,
    counts: {
      threads: threads.filter((t) => role === "MODERATOR" || !t.posts[0].hidden).length,
      unanswered: threads.filter((t) => t.posts.length === 1 && !t.locked).length,
      ...(role === "MODERATOR" ? { reported: threads.flatMap((t) => t.posts).filter((p) => p.reportStatus === "OPEN").length } : {}),
      pinned: threads.filter((t) => t.pinned).length,
    },
  };
}

function threadView(t: MThread, who: B9Who): Thread {
  const mod = forumRole(who) === "MODERATOR";
  const visible = t.posts.filter((p) => mod || !p.hidden);
  const last = visible[visible.length - 1];
  return {
    id: t.id,
    forumId: t.forumId,
    title: t.title,
    author: t.posts[0].author,
    week: t.week,
    replies: visible.length - 1,
    pinned: t.pinned,
    locked: t.locked,
    ...(mod ? { hidden: !!t.posts[0].hidden } : {}),
    following: t.followers.has(who.userId),
    lastReplyAt: iso(last.at),
    lastReplyLabel: label(last.at),
    createdAt: iso(t.createdAt),
  };
}

function postView(p: MPost, i: number, who: B9Who): Post {
  const mod = forumRole(who) === "MODERATOR";
  return { id: p.id, body: p.body, author: p.author, mine: p.author.id === who.userId, opening: i === 0, ...(mod ? { hidden: !!p.hidden, hiddenReason: p.hidden } : {}), reportedByMe: p.reports.some((r) => r.by === who.userId), at: iso(p.at), atLabel: label(p.at) };
}

async function forums({ path, method, url, req }: B9Ctx, who: B9Who, s: B9): Promise<Response> {
  let m: RegExpMatchArray | null;
  const role = forumRole(who);
  if (!role) return err(403, "not_in_course", "Forums are for the course's students, lecturer and facilitators.");
  const allowed = (courseId: string) => who.role !== "STUDENT" || MEMBER_COURSES.includes(courseId);
  const forumOf = (id: string) => s.forums.find((f) => f.id === id);
  const notIn = () => err(403, "not_in_course", "This forum is for students registered for the course. Register for it to join in.");
  const isMod = role === "MODERATOR";

  if (path === "/support/forums" && method === "GET") {
    const q = (url.searchParams.get("q") ?? "").toLowerCase();
    const list = s.forums.filter((f) => allowed(f.course.id) && (!q || `${f.course.code} ${f.course.title}`.toLowerCase().includes(q)));
    return json(200, { ...page(list.map((f) => forumView(f, who, s)), url), total: list.length });
  }
  if (path === "/support/forums/conduct" && method === "GET") {
    if (who.role === "STUDENT") return err(403, "forbidden", "This list is for the ODeL office.");
    if (!["ODEL_ADMIN", ...READERS].includes(who.role)) return err(403, "forbidden", "Forum conduct reports are for the ODeL office.");
    const list = [...s.conduct].sort((a, b) => b.at - a.at).map(({ at, ...c }) => ({ ...c, at: iso(at), atLabel: label(at) }));
    return json(200, page(list, url));
  }
  if ((m = path.match(/^\/support\/forums\/courses\/([^/]+)$/)) && method === "GET") {
    if (!allowed(m[1])) return notIn();
    let f = s.forums.find((x) => x.course.id === m![1]);
    if (!f) {
      const code = m[1].replace(/^c-([a-z]+)(\d+)$/, (_, a: string, n: string) => `${a.toUpperCase()} ${n}`);
      f = { id: `fo-${m[1]}`, course: { id: m[1], code, title: code } };
      s.forums.push(f);
    }
    return json(200, forumView(f, who, s));
  }
  if ((m = path.match(/^\/support\/forums\/([^/]+)$/)) && method === "GET" && !path.includes("/threads/")) {
    const f = forumOf(m[1]);
    if (!f) return err(404, "not_found", "We could not find that forum.");
    if (!allowed(f.course.id)) return notIn();
    return json(200, forumView(f, who, s));
  }
  if ((m = path.match(/^\/support\/forums\/([^/]+)\/threads$/))) {
    const f = forumOf(m[1]);
    if (!f) return err(404, "not_found", "We could not find that forum.");
    if (!allowed(f.course.id)) return notIn();
    if (method === "GET") {
      const filter = url.searchParams.get("filter") ?? "ALL";
      const q = (url.searchParams.get("q") ?? "").toLowerCase();
      if (filter === "REPORTED" && !isMod) return err(403, "not_moderator", "Only moderators see reported posts.");
      let list = s.threads.filter((t) => t.forumId === f.id && (isMod || !t.posts[0].hidden));
      if (filter === "UNANSWERED") list = list.filter((t) => t.posts.length === 1 && !t.locked);
      if (filter === "PINNED") list = list.filter((t) => t.pinned);
      if (filter === "MINE") list = list.filter((t) => t.posts.some((p) => p.author.id === who.userId) || t.followers.has(who.userId));
      if (filter === "REPORTED") list = list.filter((t) => t.posts.some((p) => p.reportStatus === "OPEN"));
      if (q) list = list.filter((t) => `${t.title} ${t.posts.map((p) => p.body).join(" ")}`.toLowerCase().includes(q));
      list.sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.posts[b.posts.length - 1].at - a.posts[a.posts.length - 1].at);
      return json(200, page(list.map((t) => threadView(t, who)), url));
    }
    if (method === "POST") {
      if (role === "READER") return readOnly();
      const b = await body<{ title?: string; body?: string; week?: number | null; pinned?: boolean; locked?: boolean }>(req);
      const fields: Record<string, string> = {};
      const tt = textCheck(b, "title", 5, 200, "The question");
      if (tt) fields.title = tt;
      const bb = textCheck(b, "body", 1, 10_000, "The details");
      if (bb) fields.body = "Add the details of your question.";
      if (Object.keys(fields).length) return err(400, "invalid", "Check the highlighted fields.", { fields });
      const t: MThread = { id: `th-${crypto.randomUUID().slice(0, 8)}`, forumId: f.id, title: String(b.title).trim(), week: b.week ?? undefined, pinned: isMod && !!b.pinned, locked: isMod && !!b.locked, createdAt: Date.now(), followers: new Set([who.userId]), posts: [{ id: `po-${crypto.randomUUID().slice(0, 8)}`, body: String(b.body).trim(), author: { id: who.userId, name: who.name, role: role === "MEMBER" ? "Student" : who.role === "LECTURER" ? "Lecturer" : who.role === "FACILITATOR" ? "Facilitator" : "ODeL office" }, at: Date.now(), reports: [] }] };
      s.threads.push(t);
      return json(201, threadView(t, who));
    }
  }
  if ((m = path.match(/^\/support\/forums\/([^/]+)\/reports$/)) && method === "GET") {
    const f = forumOf(m[1]);
    if (!f) return err(404, "not_found", "We could not find that forum.");
    if (who.role === "STUDENT") return err(403, "forbidden", "Reports are for moderators.");
    if (!isMod && !READERS.includes(who.role)) return err(403, "not_moderator", "You do not moderate this forum.");
    const done = url.searchParams.get("status") === "DONE";
    const list: ReportedPost[] = s.threads
      .filter((t) => t.forumId === f.id)
      .flatMap((t) => t.posts.map((p, i) => ({ t, p, i })))
      .filter(({ p }) => p.reports.length && (done ? p.reportStatus !== "OPEN" : p.reportStatus === "OPEN"))
      .map(({ t, p, i }) => ({ post: postView(p, i, who), thread: { id: t.id, title: t.title }, reports: p.reports.length, reasons: [...new Set(p.reports.map((r) => r.reason))], firstReportedAt: iso(p.reports[0].at), status: p.reportStatus ?? "OPEN" }));
    return json(200, page(list, url));
  }
  if ((m = path.match(/^\/support\/forums\/threads\/([^/]+)(?:\/(posts|follow))?$/))) {
    const t = s.threads.find((x) => x.id === m![1]);
    const f = t && forumOf(t.forumId);
    if (!t || !f || (!isMod && t.posts[0].hidden)) return err(404, "not_found", "This thread is not available. It may have been removed.");
    if (!allowed(f.course.id)) return notIn();
    if (!m[2] && method === "GET") {
      const posts = t.posts.map((p, i) => ({ p, i })).filter(({ p }) => isMod || !p.hidden);
      return json(200, { thread: threadView(t, who), posts: posts.map(({ p, i }) => postView(p, i, who)), page: 0, size: 50, total: posts.length });
    }
    if (!m[2] && method === "PUT") {
      if (!isMod) return role === "READER" ? readOnly() : err(403, "not_moderator", "Only moderators can pin or lock a thread.");
      const b = await body<{ pinned?: boolean; locked?: boolean }>(req);
      if (b.pinned !== undefined) t.pinned = b.pinned;
      if (b.locked !== undefined) t.locked = b.locked;
      return json(200, threadView(t, who));
    }
    if (m[2] === "posts" && method === "POST") {
      if (role === "READER") return readOnly();
      if (t.locked && !isMod) return err(409, "thread_locked", "This thread is locked. Start a new thread to ask something else.");
      const b = await body<{ body?: string }>(req);
      if (!String(b.body ?? "").trim()) return err(400, "invalid", "Write your reply.", { fields: { body: "Write your reply." } });
      const p: MPost = { id: `po-${crypto.randomUUID().slice(0, 8)}`, body: String(b.body).trim(), author: { id: who.userId, name: who.name, role: role === "MEMBER" ? "Student" : who.role === "LECTURER" ? "Lecturer" : who.role === "FACILITATOR" ? "Facilitator" : "ODeL office" }, at: Date.now(), reports: [] };
      t.posts.push(p);
      return json(201, postView(p, t.posts.length - 1, who));
    }
    if (m[2] === "follow") {
      if (method === "POST") {
        t.followers.add(who.userId);
        return json(200, { following: true, message: "Following · we will tell you about new replies" });
      }
      if (method === "DELETE") {
        t.followers.delete(who.userId);
        return json(200, { following: false, message: "You will not be told about new replies" });
      }
    }
  }
  if ((m = path.match(/^\/support\/forums\/posts\/([^/]+)\/(report|hide|restore|dismiss|warn)$/)) && method === "POST") {
    const t = s.threads.find((x) => x.posts.some((p) => p.id === m![1]));
    const p = t?.posts.find((x) => x.id === m![1]);
    if (!t || !p) return err(404, "not_found", "That post is not there any more.");
    const b = await body<{ reason?: string; message?: string }>(req);
    if (m[2] === "report") {
      if (p.author.id === who.userId) return err(409, "own_post", "This is your own post. Edit or ask a moderator instead.");
      if (!p.reports.some((r) => r.by === who.userId)) p.reports.push({ by: who.userId, reason: String(b.reason || "Not given"), at: Date.now() });
      p.reportStatus = p.reportStatus && p.reportStatus !== "OPEN" && p.reportStatus !== "DISMISSED" ? p.reportStatus : "OPEN";
      return json(200, { message: "Thanks. A moderator will look at it." });
    }
    if (who.role === "STUDENT") return err(403, "forbidden", "Only moderators can do this.");
    if (role === "READER") return readOnly();
    if (m[2] === "hide") {
      if (!String(b.reason ?? "").trim()) return err(400, "invalid", "Say why the post is hidden. The author is told.", { fields: { reason: "Say why the post is hidden. The author is told." } });
      p.hidden = String(b.reason);
      p.reportStatus = "HIDDEN";
      s.conduct.push({ student: p.author, courseCode: forumOf(t.forumId)?.course.code, postId: p.id, excerpt: p.body.slice(0, 60), action: "HIDDEN", reason: p.hidden, by: who.name, at: Date.now(), timesThisMonth: s.conduct.filter((c) => c.student.id === p.author.id).length + 1 });
      return json(200, postView(p, t.posts.indexOf(p), who));
    }
    if (m[2] === "restore") {
      p.hidden = undefined;
      return json(200, postView(p, t.posts.indexOf(p), who));
    }
    if (m[2] === "dismiss") {
      p.reportStatus = "DISMISSED";
      return noContent();
    }
    if (m[2] === "warn") {
      if (!String(b.message ?? "").trim()) return err(400, "invalid", "Write the warning the author will read.", { fields: { message: "Write the warning the author will read." } });
      if (p.reportStatus === "OPEN") p.reportStatus = "WARNED";
      s.conduct.push({ student: p.author, courseCode: forumOf(t.forumId)?.course.code, postId: p.id, excerpt: p.body.slice(0, 60), action: "WARNED", reason: String(b.message), by: who.name, at: Date.now(), timesThisMonth: s.conduct.filter((c) => c.student.id === p.author.id).length + 1 });
      return noContent();
    }
  }
  return err(404, "not_found", "Nothing here.");
}

// ---------------------------------------------------------------- facilitator groups

const GROUPS: Group[] = [
  { course: { id: "c-csc201", code: "CSC 201", title: "Data Structures and Algorithms" }, centre: { id: "ce-akr", name: "Akure Study Centre" }, students: 38, inactive: 5, activityAvailable: true },
  { course: { id: "c-csc201", code: "CSC 201", title: "Data Structures and Algorithms" }, centre: { id: "ce-ond", name: "Ondo (main campus)" }, students: 24, inactive: 0, activityAvailable: true },
];
const FIRST = ["Bola", "Chidi", "Amaka", "Tunde", "Ngozi", "Ifeoma", "Segun", "Hauwa", "Emeka", "Yemi", "Kemi", "Uche", "Zainab", "Femi", "Halima", "Obinna", "Ronke", "Dapo", "Aisha"];
const LAST = ["Ojo", "Okeke", "Bello", "Adeyemi", "Nwosu", "Lawal", "Okafor", "Danjuma", "Eze", "Akande", "Musa", "Uzor", "Bakare"];

function membersOf(g: Group): GroupMember[] {
  return Array.from({ length: g.students }, (_, i) => {
    const inactive = i < (g.inactive ?? 0);
    const days = inactive ? 14 + ((i * 3) % 9) : i % 4;
    return {
      studentId: `${g.centre.id}-s${i}`,
      matricNumber: `WU/ODL/24/${String(300 + i + (g.centre.id === "ce-ond" ? 100 : 0)).padStart(4, "0")}`,
      fullName: `${FIRST[(i + (g.centre.id === "ce-ond" ? 7 : 0)) % FIRST.length]} ${LAST[(i * 5) % LAST.length]}`,
      lastActiveAt: iso(Date.now() - days * DAY),
      lastActiveLabel: days === 0 ? "Today" : days === 1 ? "Yesterday" : `${days} days ago`,
      inactive,
      daysInactive: days,
    };
  });
}

async function groups({ path, method, url, req }: B9Ctx, who: B9Who, s: B9): Promise<Response> {
  let m: RegExpMatchArray | null;
  if (!["FACILITATOR", "ODEL_ADMIN", ...READERS].includes(who.role)) return err(403, "forbidden", "Groups are for facilitators and the ODeL office.");
  const known = !s.inactiveUnknown;
  const shown = (g: Group): Group => (known ? g : { ...g, inactive: undefined, activityAvailable: false });
  if (path === "/support/groups" && method === "GET") return json(200, { items: GROUPS.map(shown), computedAt: iso(Date.now() - 6 * 60_000) });
  if (path === "/support/groups/messages" && method === "GET") {
    const list = [...s.groupMessages].sort((a, b) => b.sentAt - a.sentAt).map((x) => ({ id: x.id, course: { code: x.courseCode }, centre: { name: x.centreName }, subject: x.subject, audience: x.audience, count: x.to.length, sentBy: x.sentBy, sentAt: iso(x.sentAt), sentLabel: label(x.sentAt) }));
    return json(200, page(list, url));
  }
  if ((m = path.match(/^\/support\/groups\/messages\/([^/]+)$/)) && method === "GET") {
    const x = s.groupMessages.find((y) => y.id === m![1]);
    if (!x) return err(404, "not_found", "We could not find that message.");
    return json(200, centreMessage(x));
  }
  if ((m = path.match(/^\/support\/groups\/([^/]+)\/centres\/([^/]+)\/(students|messages)$/))) {
    const g = GROUPS.find((y) => y.course.id === m![1] && y.centre.id === m![2]);
    if (!g) return err(403, "not_your_group", "This group is not yours. Open one of your groups.");
    const all = membersOf(g);
    if (m[3] === "students" && method === "GET") {
      const activity = url.searchParams.get("activity");
      const q = (url.searchParams.get("q") ?? "").toLowerCase();
      let list = all.filter((x) => (activity === "INACTIVE" ? x.inactive : activity === "ACTIVE" ? !x.inactive : true));
      if (q) list = list.filter((x) => `${x.fullName} ${x.matricNumber}`.toLowerCase().includes(q));
      const inactive = all.filter((x) => x.inactive).length;
      return json(200, {
        ...page(known ? list : list.map((x) => ({ ...x, inactive: undefined, daysInactive: undefined, lastActiveLabel: undefined, lastActiveAt: undefined })), url, 25),
        counts: { all: all.length, ...(known ? { inactive } : {}) },
        activityAvailable: known,
        computedAt: iso(Date.now() - 6 * 60_000),
        ...(!known ? { emptyMessage: "Activity is being worked out. Try again soon." } : activity === "INACTIVE" && inactive === 0 ? { emptyMessage: `Nobody in ${g.course.code} · ${g.centre.name.split(" ")[0]} has been inactive for 14 days.` } : {}),
      });
    }
    if (m[3] === "messages" && method === "POST") {
      if (READERS.includes(who.role)) return readOnly();
      const b = await body<{ to?: string; studentIds?: string[]; subject?: string; body?: string }>(req);
      const fields: Record<string, string> = {};
      if (!String(b.subject ?? "").trim()) fields.subject = "Add a subject.";
      if (!String(b.body ?? "").trim()) fields.body = "Write your message.";
      if (Object.keys(fields).length) return err(400, "invalid", "Check the highlighted fields.", { fields });
      let to: GroupMember[];
      if (b.to === "INACTIVE") {
        if (!known) return err(409, "activity_unavailable", "We do not know who is inactive yet. Try again soon, or message the whole group.");
        to = all.filter((x) => x.inactive);
      } else if (b.to === "SELECTED") {
        const ids = b.studentIds ?? [];
        if (ids.some((id) => !all.some((x) => x.studentId === id))) return err(403, "not_your_group", "One of the ticked students is not in this group.");
        to = all.filter((x) => ids.includes(x.studentId));
      } else to = all;
      if (!to.length) return err(409, "no_recipient", "Nobody to message. Nobody in this group is inactive.");
      const x: MGroupMsg = { id: `gm-${crypto.randomUUID().slice(0, 8)}`, courseCode: g.course.code, centreName: g.centre.name, subject: String(b.subject).trim(), body: String(b.body).trim(), audience: b.to === "INACTIVE" ? `${to.length} inactive students in ${g.course.code} · ${g.centre.name}` : b.to === "SELECTED" ? `${to.length} selected students` : `Everyone in ${g.course.code} · ${g.centre.name} (${to.length})`, to: to.map((y) => ({ name: y.fullName, matricNumber: y.matricNumber ?? "" })), sentBy: who.name, sentAt: Date.now() };
      s.groupMessages.push(x);
      return json(201, { ...centreMessage(x), groupMessageId: x.id, message: `Message sent to ${to.length} student${to.length === 1 ? "" : "s"}` });
    }
  }
  return err(404, "not_found", "Nothing here.");
}

function centreMessage(x: MGroupMsg) {
  return {
    id: x.id,
    subject: x.subject,
    body: x.body,
    from: { name: x.sentBy, role: "Facilitator" },
    audience: x.audience,
    sentAt: iso(x.sentAt),
    count: x.to.length,
    delivery: { sent: x.to.length, queued: 0, failed: 0, notSent: 0 },
    recipients: x.to.map((r) => ({ name: r.name, matricNumber: r.matricNumber, role: "Student", copy: false, email: `${r.name.toLowerCase().replace(/\s+/g, ".")}@gmail.com`, status: "SENT", bell: true })),
  };
}

// ---------------------------------------------------------------- notification settings

const PREFS: Omit<Preference, "inApp" | "email">[] = [
  { category: "LIVE_CLASSES", label: "Live classes", description: "Reminders before your live classes", canTurnOffEmail: true },
  { category: "DEADLINES", label: "Deadlines and assessments", description: "Quizzes and assignments due soon", canTurnOffEmail: true },
  { category: "ANNOUNCEMENTS", label: "Announcements and centre sessions", description: "From your lecturers and your centre", canTurnOffEmail: true },
  { category: "FORUM", label: "Forum replies", description: "Replies in threads you follow", canTurnOffEmail: true },
  { category: "SUPPORT", label: "Support tickets", description: "Answers and changes on your tickets", canTurnOffEmail: true },
  { category: "RESULTS", label: "Results, registration and exams", description: "Results published, slips, exam changes", canTurnOffEmail: true },
  { category: "MESSAGES", label: "Messages from your centre and facilitator", description: "Messages written to you", canTurnOffEmail: true },
  { category: "PAYMENTS", label: "Payments", description: "Receipts and payment changes", canTurnOffEmail: false },
  { category: "ACCOUNT", label: "Sign-in and security", description: "Codes, new sign-ins, password changes", canTurnOffEmail: false },
];

async function preferences({ method, req }: B9Ctx, who: B9Who, s: B9): Promise<Response> {
  const mine = s.prefs.get(who.userId) ?? new Map<string, boolean>();
  s.prefs.set(who.userId, mine);
  const list = (message?: string) => ({ items: PREFS.map((p) => ({ ...p, inApp: true, email: mine.get(p.category) ?? true })), note: "The bell always shows every message. Sign-in, security and payment emails always come.", message });
  if (method === "GET") return json(200, list());
  if (method === "PUT") {
    const b = await body<{ category?: string; email?: boolean }>(req);
    const p = PREFS.find((x) => x.category === b.category);
    if (!p) return err(400, "invalid", "Choose one of the rows.");
    if (!p.canTurnOffEmail && b.email === false) return err(409, "cannot_turn_off", p.category === "PAYMENTS" ? "Payment emails always come: they are your receipts." : "Sign-in and security emails always come, so you know if someone else tries to use your account.");
    mine.set(p.category, !!b.email);
    return json(200, list(`${p.label.split(" ")[0] === "Forum" ? "Forum reply" : p.label} emails are ${b.email ? "on" : "off"}`));
  }
  return err(405, "method", "Not allowed.");
}

// ---------------------------------------------------------------- templates

const TEMPLATES: { key: string; name: string; category: string; categoryLabel: string; placeholders: string[]; email: { subject: string; body: string }; bell: string }[] = [
  { key: "centre.message", name: "Message from your centre or facilitator", category: "MESSAGES", categoryLabel: "Messages from your centre and facilitator", placeholders: ["name", "subject", "body", "sender", "universityName"], email: { subject: "{{subject}}", body: "Hi {{name}},\n\n{{body}}\n\n{{sender}}" }, bell: "{{sender}}: {{subject}}" },
  { key: "forum.reply", name: "Forum reply", category: "FORUM", categoryLabel: "Forum replies", placeholders: ["name", "course", "thread", "author", "url", "universityName"], email: { subject: "New reply in {{course}}: {{thread}}", body: "Hi {{name}},\n\n{{author}} replied in “{{thread}}”.\n\nRead it: {{url}}" }, bell: "{{author}} replied in {{thread}}" },
  { key: "live.reminder", name: "Live class reminder", category: "LIVE_CLASSES", categoryLabel: "Live classes", placeholders: ["name", "course", "title", "time", "url", "universityName"], email: { subject: "{{course}} live class at {{time}}", body: "Hi {{name}},\n\n{{title}} starts at {{time}}. Join from the portal: {{url}}" }, bell: "{{course}} live class at {{time}}" },
  { key: "support.ticket_received", name: "Ticket received", category: "SUPPORT", categoryLabel: "Support tickets", placeholders: ["name", "ticket", "subject", "who", "url", "universityName"], email: { subject: "We got your ticket {{ticket}}", body: "Hi {{name}},\n\nWe got your ticket {{ticket}} “{{subject}}”. {{who}} answers first, within 48 hours.\n\nFollow it here: {{url}}" }, bell: "Ticket {{ticket}} received" },
  { key: "support.ticket_reply", name: "New reply on your ticket", category: "SUPPORT", categoryLabel: "Support tickets", placeholders: ["name", "ticket", "subject", "url", "universityName"], email: { subject: "New reply on {{ticket}}", body: "Hi {{name}},\n\nThere is a new reply on {{ticket}} “{{subject}}”.\n\nRead it: {{url}}" }, bell: "New reply on {{ticket}}" },
  { key: "support.ticket_resolved", name: "Is it working now?", category: "SUPPORT", categoryLabel: "Support tickets", placeholders: ["name", "ticket", "subject", "url", "universityName"], email: { subject: "Is it working now? ({{ticket}})", body: "Hi {{name}},\n\nWe marked {{ticket}} as fixed. Tell us if it works: {{url}}" }, bell: "{{ticket}} is marked fixed. Is it working now?" },
];
const SAMPLE: Record<string, string> = { name: "Adeola", ticket: "TK-2047", subject: "Videos will not play since the update", who: "Mrs Bisi Ade", url: "https://wesley.odel.ng/help/tickets/…", universityName: "Wesley University", course: "CSC 201", thread: "Why does my delete fail on the last node?", author: "Mr Dele Ojo", title: "Week 5 revision", time: "Thu 4:00 pm", body: "We have not seen you in CSC 201 for two weeks. Week 5 is open.", sender: "Mr Dele Ojo · Facilitator" };

async function templates({ path, method, url, req }: B9Ctx, who: B9Who, s: B9): Promise<Response> {
  let m: RegExpMatchArray | null;
  if (who.role === "STUDENT" || !["ODEL_ADMIN", ...READERS].includes(who.role)) return err(403, "forbidden", "Message templates are for the ODeL admin.");
  const channel = (tp: (typeof TEMPLATES)[number], ch: "EMAIL" | "IN_APP"): TemplateChannel => {
    const own = s.templates.get(`${tp.key}/${ch}`);
    const def = ch === "EMAIL" ? tp.email : { subject: undefined, body: tp.bell };
    return { channel: ch, subject: own ? own.subject : def.subject, body: own?.body ?? def.body, defaultSubject: def.subject, defaultBody: def.body, customised: !!own, updatedAt: own ? iso(own.at) : undefined };
  };
  const full = (tp: (typeof TEMPLATES)[number]): Template => ({ key: tp.key, name: tp.name, category: tp.category, categoryLabel: tp.categoryLabel, channels: [channel(tp, "EMAIL"), channel(tp, "IN_APP")], placeholders: tp.placeholders });
  if (path === "/notifications/templates" && method === "GET") {
    const q = (url.searchParams.get("q") ?? "").toLowerCase();
    const cat = url.searchParams.get("category");
    const list = TEMPLATES.filter((tp) => (!q || `${tp.key} ${tp.name}`.toLowerCase().includes(q)) && (!cat || tp.category === cat)).map((tp) => ({ key: tp.key, name: tp.name, category: tp.category, categoryLabel: tp.categoryLabel, channels: ["EMAIL", "IN_APP"], customised: s.templates.has(`${tp.key}/EMAIL`) || s.templates.has(`${tp.key}/IN_APP`) }));
    return json(200, page(list, url, 50));
  }
  if ((m = path.match(/^\/notifications\/templates\/([^/]+)(?:\/(EMAIL|IN_APP)(?:\/(preview))?)?$/))) {
    const tp = TEMPLATES.find((x) => x.key === m![1]);
    if (!tp) return err(404, "not_found", "No such message.");
    if (!m[2] && method === "GET") return json(200, full(tp));
    const ch = m[2] as "EMAIL" | "IN_APP";
    if (READERS.includes(who.role) && !m[3]) return readOnly();
    if (method === "DELETE" && !m[3]) {
      s.templates.delete(`${tp.key}/${ch}`);
      return json(200, full(tp));
    }
    const b = await body<{ subject?: string; body?: string }>(req);
    const used = [...`${b.subject ?? ""} ${b.body ?? ""}`.matchAll(/\{\{\s*([a-zA-Z_]+)\s*\}\}/g)].map((x) => x[1]);
    const unknown = used.find((u) => !tp.placeholders.includes(u));
    if (unknown) {
      const msg = `{{${unknown}}} is not available in this message. Use one of: ${tp.placeholders.map((p) => `{{${p}}}`).join(", ")}.`;
      return err(400, "unknown_placeholder", msg, { fields: { body: msg } });
    }
    if (!String(b.body ?? "").trim()) return err(400, "invalid", "The message needs some text.", { fields: { body: "The message needs some text." } });
    if (ch === "EMAIL" && !String(b.subject ?? "").trim()) return err(400, "invalid", "An email needs a subject.", { fields: { subject: "An email needs a subject." } });
    const fill = (x?: string) => (x == null ? undefined : x.replace(/\{\{\s*([a-zA-Z_]+)\s*\}\}/g, (_, k: string) => SAMPLE[k] ?? k));
    if (m[3] === "preview" && method === "POST") return json(200, { subject: fill(b.subject), body: fill(b.body) });
    if (!m[3] && method === "PUT") {
      s.templates.set(`${tp.key}/${ch}`, { subject: ch === "EMAIL" ? b.subject : undefined, body: String(b.body), at: Date.now() });
      return json(200, full(tp));
    }
  }
  return err(404, "not_found", "Nothing here.");
}
