// B10 mock (ODEL_MOCK_API=1): docs/api-b10-operations.md, in memory per university.
// The demo (Wesley): MTH 202 · Linear Algebra II is an online proctored exam open now (1 hour, 4 questions), with 14 sittings
// already in (9 flagged to review, 3 cleared, 2 referred to the misconduct panel); Mr Kayode Ojo (exam officer) decides.
// Adeola Okafor (WU/ODL/24/0153) sits it, asks for an official transcript for MTN Foundation Scholarships, and the Registry
// (Mr Gbenga Adewale) holds, releases and signs it. Akure Study Centre has a room timetable (CBT Room 1, Hall B) and a centre
// issues log. The provider console has feature switches, platform health and a support view.
import type { Uni } from "./b1-data";
import { pdf } from "./b2";
import { b5For } from "./b5";
import { b6For } from "./b6";
import { b7For } from "./b7";
import { body, err, forbidden, invalid, json, notFound, page, uid, type B1Ctx } from "./b1-util";

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

// ---------------------------------------------------------------- Lagos labels (UTC+1)
const lg = (t: number) => new Date(t + HOUR);
const iso = (t: number) => new Date(t).toISOString();
const ymd = (t: number) => lg(t).toISOString().slice(0, 10);
const time12 = (t: number) => {
  const d = lg(t);
  const h = d.getUTCHours();
  return `${h % 12 || 12}:${String(d.getUTCMinutes()).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;
};
const dayShort = (t: number) => `${DAYS[lg(t).getUTCDay()]} ${lg(t).getUTCDate()} ${MONTHS[lg(t).getUTCMonth()]}`;
const longDate = (t: number) => `${lg(t).getUTCDate()} ${MONTHS[lg(t).getUTCMonth()]} ${lg(t).getUTCFullYear()}`;
const at = (date: string, hm: string) => Date.parse(`${date}T${hm}:00+01:00`);
const span = (a: number, b: number) => `${dayShort(a)} · ${time12(a)} – ${time12(b)}`;

const xlsx = (name: string, rows: (string | number)[][]) =>
  new Response(rows.map((r) => r.join(",")).join("\n") + "\n", { status: 200, headers: { "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "content-disposition": `attachment; filename="${name}"` } });

const readOnly = () => err(403, "read_only", "You can view this but not change it.");
const featureOff = (label: string) => err(403, "feature_off", `${label} are switched off for your university. Ask the ODeL office if you need them.`);

// ---------------------------------------------------------------- feature switches (shared by the console and the universities)
interface Switch {
  enabled: boolean;
  reason: string | null;
  by: string | null;
  at: number | null;
}
const FEATURES: { key: string; label: string; description: string; available: boolean }[] = [
  { key: "PROCTORED_EXAMS", label: "Online proctored exams", description: "Exams sat from home with the camera on, and the review queue.", available: true },
  { key: "ASSESSMENTS", label: "Quizzes and assignments", description: "Coursework set and marked on the platform.", available: true },
  { key: "FORUMS", label: "Course forums", description: "Discussion under each course.", available: true },
  { key: "TRANSCRIPTS", label: "Transcripts", description: "Students ask for transcripts; the Registry checks and signs them.", available: true },
  { key: "OWN_CLASSROOM", label: "Own video classroom", description: "Live classes on the platform's own video service.", available: false },
];
const gf = globalThis as unknown as { __odelB10Features?: Map<string, Map<string, Switch>> };
function switches(tenantId: string): Map<string, Switch> {
  gf.__odelB10Features ??= new Map();
  let m = gf.__odelB10Features.get(tenantId);
  if (!m) {
    m = new Map(FEATURES.map((f) => [f.key, { enabled: f.available, reason: null, by: null, at: null }]));
    gf.__odelB10Features.set(tenantId, m);
  }
  return m;
}
const isOn = (tenantId: string, key: string) => switches(tenantId).get(key)?.enabled !== false;

// ---------------------------------------------------------------- university state
interface OExam {
  id: string;
  course: { id: string; code: string; title: string };
  online: boolean;
  status: string;
  opensAt: number;
  closesAt: number;
  duration: number;
  interval: number;
  gap: number;
  maxKb: number;
  maxWarnings: number;
  allowedTabs: number;
  keepDays: number;
}
interface Sitting {
  id: string;
  examId: string;
  sid: string;
  name: string;
  matric: string;
  centre: string;
  status: "CHECKING" | "IN_PROGRESS" | "SUBMITTED";
  check: { cameraOk: boolean; browser: string; browserOk: boolean; screenWidth: number | null; screenHeight: number | null; checkedAt: number } | null;
  consentAt: number | null;
  startedAt: number | null;
  endsAt: number | null;
  submittedAt: number | null;
  submitReason: "SUBMITTED" | "TIME_UP" | "WARNINGS" | null;
  warnings: number;
  tabSwitches: number;
  otherDevices: number;
  deviceId: string | null;
  photos: { id: string; key: string; takenAt: number; size: number }[];
  timeline: { at: number; kind: string; label: string; detail: string | null }[];
  answers: { questionId: string; optionIds?: string[] | null; text?: string | null }[];
  review: "NONE" | "PENDING" | "CLEARED" | "REFERRED";
  decision: { label: string; note: string; by: string; at: number } | null;
  outcome: { status: "CLEARED" | "MARK_ZERO"; note: string; by: string; at: number } | null;
  flags: { code: string; label: string }[];
  receipt: string | null;
}
interface Transcript {
  id: string;
  number: string;
  sid: string;
  name: string;
  matric: string;
  programme: string;
  type: "OFFICIAL" | "STUDENT_COPY";
  delivery: "EMAIL" | "COURIER" | "COLLECT" | null;
  receiverName: string | null;
  receiverEmail: string | null;
  address: string | null;
  purpose: string | null;
  status: "TO_CHECK" | "ON_HOLD" | "SIGNED" | "REJECTED";
  holdReason: string | null;
  holdMessage: string | null;
  holdAt: number | null;
  rejectedReason: string | null;
  code: string | null;
  signedAt: number | null;
  signedBy: string | null;
  checkedAt: number | null;
  createdAt: number;
}
interface Booking {
  id: string;
  centreId: string;
  roomId: string;
  type: string;
  courseId: string | null;
  courseCode: string | null;
  title: string;
  startsAt: number;
  endsAt: number;
  seriesId: string | null;
  status: "SCHEDULED" | "CANCELLED";
  cancelReason: string | null;
}
interface Issue {
  id: string;
  centreId: string;
  type: string;
  title: string;
  description: string;
  roomId: string | null;
  affectsExams: boolean;
  status: "OPEN" | "ASSIGNED" | "RESOLVED";
  assignedTo: string | null;
  loggedBy: string;
  createdAt: number;
  updatedAt: number;
  history: { at: number; by: string; byRole: string; statusFrom: string | null; statusTo: string | null; assignedTo: string | null; note: string | null }[];
}
interface Pack {
  id: string;
  files: number;
  sizeBytes: number;
  builtBy: string;
  builtAt: number;
  fileName: string;
}
interface B10 {
  exams: OExam[];
  sittings: Sitting[];
  transcripts: Transcript[];
  transcriptHold: boolean;
  bookings: Booking[];
  outOfUse: Map<string, { reason: string; since: number; by: string }>;
  issues: Issue[];
  packs: Pack[];
}

const QUESTIONS = [
  { questionId: "q-1", number: 1, section: "A", type: "SINGLE", marks: 1, text: "What is the determinant of the matrix [[2, 1], [4, 3]]?", options: [["o1", "A", "2"], ["o2", "B", "10"], ["o3", "C", "−2"], ["o4", "D", "5"]], right: "o1" },
  { questionId: "q-2", number: 2, section: "A", type: "SINGLE", marks: 1, text: "Which matrix has no inverse?", options: [["o5", "A", "[[1, 0], [0, 1]]"], ["o6", "B", "[[2, 4], [1, 2]]"], ["o7", "C", "[[3, 1], [1, 2]]"], ["o8", "D", "[[0, 1], [1, 0]]"]], right: "o6" },
  { questionId: "q-3", number: 3, section: "A", type: "SINGLE", marks: 1, text: "The rank of a 3 × 3 matrix whose rows are all equal and not zero is", options: [["o9", "A", "0"], ["o10", "B", "1"], ["o11", "C", "2"], ["o12", "D", "3"]], right: "o10" },
  { questionId: "q-4", number: 4, section: "A", type: "SINGLE", marks: 1, text: "If A is invertible, the system Ax = b has", options: [["o13", "A", "no solution"], ["o14", "B", "exactly one solution"], ["o15", "C", "infinitely many solutions"], ["o16", "D", "two solutions"]], right: "o14" },
] as const;

const NAMES = [
  ["Grace Eze", "WU/ODL/25/0107", "Akure Study Centre"],
  ["Kola Obi", "WU/ODL/25/0310", "Lagos (Ikeja) Study Centre"],
  ["Chiamaka Nwosu", "WU/ODL/24/0122", "Akure Study Centre"],
  ["Babatunde Lawal", "WU/ODL/24/0088", "Ondo (main campus)"],
  ["Hadiza Musa", "WU/ODL/24/0191", "Abuja Study Centre"],
  ["Ifeanyi Okonkwo", "WU/ODL/24/0204", "Lagos (Ikeja) Study Centre"],
  ["Yetunde Bakare", "WU/ODL/24/0067", "Akure Study Centre"],
  ["Emeka Udoh", "WU/ODL/24/0219", "Ibadan Study Centre"],
  ["Funke Adeyemi", "WU/ODL/24/0140", "Akure Study Centre"],
  ["Musa Ibrahim", "WU/ODL/24/0099", "Abuja Study Centre"],
  ["Sola Peters", "WU/ODL/24/0158", "Ondo (main campus)"],
  ["Ngozi Okoro", "WU/ODL/24/0175", "Lagos (Ikeja) Study Centre"],
  ["Tunde Ajayi", "WU/ODL/24/0166", "Akure Study Centre"],
  ["Zainab Yakubu", "WU/ODL/24/0181", "Abuja Study Centre"],
];

const g = globalThis as unknown as { __odelB10?: Map<Uni, B10> };

function seed(u: Uni, demo: boolean): B10 {
  const b: B10 = { exams: [], sittings: [], transcripts: [], transcriptHold: false, bookings: [], outOfUse: new Map(), issues: [], packs: [] };
  if (!demo) return b;
  const now = Date.now();
  const opens = now - 20 * MIN;
  b.exams.push({ id: "ex-mth202", course: { id: "c-mth202", code: "MTH 202", title: "Linear Algebra II" }, online: true, status: "PUBLISHED", opensAt: opens, closesAt: opens + 3 * HOUR, duration: 60, interval: 30, gap: 2, maxKb: 300, maxWarnings: 3, allowedTabs: 1, keepDays: 90 });
  // the sittings already in: 9 flagged to review, 3 cleared, 2 referred
  NAMES.forEach(([name, matric, centre], i) => {
    const start = opens + (2 + i) * MIN;
    const s: Sitting = {
      id: `sit-${i + 1}`, examId: "ex-mth202", sid: `ms-${i + 1}`, name, matric, centre, status: "SUBMITTED",
      check: { cameraOk: true, browser: i % 3 ? "Chrome 131" : "Edge 130", browserOk: true, screenWidth: 1366, screenHeight: 768, checkedAt: start - 3 * MIN },
      consentAt: start - 2 * MIN, startedAt: start, endsAt: start + HOUR, submittedAt: start + (i === 2 ? 33 : 50 + (i % 8)) * MIN, submitReason: i === 2 ? "WARNINGS" : i === 5 ? "TIME_UP" : "SUBMITTED",
      warnings: i === 2 ? 3 : i < 9 ? 2 : i % 2, tabSwitches: i === 2 ? 3 : i < 9 ? 2 : 0, otherDevices: i === 4 ? 1 : 0, deviceId: `dev-${i}`,
      photos: [], timeline: [], answers: [], review: i < 9 ? "PENDING" : i < 12 ? "CLEARED" : "REFERRED", decision: null, outcome: null, flags: [], receipt: `MTH-ONL-${String(100 + i).padStart(4, "0")}`,
    };
    const photoTimes = [6.5, 7, 19.5, 31, 31.5, 44].map((m) => start + m * MIN);
    s.photos = photoTimes.map((t, k) => ({ id: `ph-${i}-${k}`, key: "", takenAt: t, size: 18_000 + k * 1200 }));
    s.timeline = [
      { at: s.check!.checkedAt, kind: "CHECK", label: "Camera and browser checked", detail: `${s.check!.browser} · 1366 × 768` },
      { at: s.consentAt!, kind: "CONSENT", label: "Agreed to the exam rules", detail: null },
      { at: start, kind: "STARTED", label: "Started the exam", detail: null },
      ...(i < 9 || i === 2 ? [{ at: start + 6 * MIN, kind: "TAB_SWITCH", label: "Switched tab", detail: "Warning 1 of 3" }, { at: start + 31 * MIN, kind: "TAB_SWITCH", label: "Switched tab", detail: "Warning 2 of 3" }] : []),
      ...(i === 1 ? [{ at: start + 22 * MIN, kind: "NO_SNAPSHOT", label: "No photo for 6 minutes", detail: "1:22 pm – 1:28 pm" }] : []),
      ...(i === 4 ? [{ at: start + 12 * MIN, kind: "OTHER_DEVICE", label: "Tried to open the exam on another device", detail: "Refused" }] : []),
      { at: s.submittedAt!, kind: "SUBMITTED", label: i === 2 ? "Submitted for review after 3 warnings" : i === 5 ? "Time up: submitted with the saved answers" : "Submitted", detail: s.receipt },
    ];
    s.flags = [
      ...(s.tabSwitches > 1 ? [{ code: "TAB_SWITCHES", label: `Left the exam ${s.tabSwitches === 2 ? "twice" : `${s.tabSwitches} times`} (1 allowed)` }] : []),
      ...(i === 1 ? [{ code: "NO_SNAPSHOT", label: "No photo for 6 minutes (1:22 pm – 1:28 pm)" }] : []),
      ...(i === 4 ? [{ code: "OTHER_DEVICE", label: "Tried to open the exam on another device" }] : []),
      ...(i === 2 ? [{ code: "WARNINGS", label: "Submitted after 3 warnings" }] : []),
    ];
    if (s.review === "CLEARED") s.decision = { label: "Cleared", note: "Reviewed the photos: the student stayed at her desk.", by: "Kayode Ojo", at: now - 2 * HOUR };
    if (s.review === "REFERRED") s.decision = { label: "Referred to the exam misconduct panel", note: "A second person appears in six photos.", by: "Kayode Ojo", at: now - 2 * HOUR };
    if (s.review !== "PENDING" && !s.flags.length) s.flags = [{ code: "TAB_SWITCHES", label: "Left the exam twice (1 allowed)" }];
    b.sittings.push(s);
  });

  // transcripts: six to check, one on hold, signed ones, and Adeola's earlier student copy
  const t = (n: number, sid: string, name: string, matric: string, type: Transcript["type"], delivery: Transcript["delivery"], receiver: string | null, status: Transcript["status"], daysAgo: number, extra: Partial<Transcript> = {}): Transcript => ({
    id: `trn-${n}`, number: `TRN-${String(n).padStart(4, "0")}`, sid, name, matric, programme: "B.Sc. Computer Science", type, delivery, receiverName: receiver, receiverEmail: delivery === "EMAIL" ? "records@example.edu.ng" : null, address: delivery === "COURIER" ? "Postgraduate School, University of Ibadan, Ibadan" : null, purpose: type === "OFFICIAL" ? "Further studies" : null,
    status, holdReason: null, holdMessage: null, holdAt: null, rejectedReason: null, code: status === "SIGNED" ? `TRN-${(n * 7919).toString(36).toUpperCase().padStart(4, "K").slice(-4)}-X9QP` : null, signedAt: status === "SIGNED" ? now - (daysAgo - 2) * DAY : null, signedBy: status === "SIGNED" ? "Mr Gbenga Adewale" : null, checkedAt: null, createdAt: now - daysAgo * DAY, ...extra,
  });
  b.transcripts.push(t(287, "st-1", "Adeola Okafor", "WU/ODL/24/0153", "STUDENT_COPY", null, null, "SIGNED", 40));
  for (let n = 250; n < 286; n += 1) b.transcripts.push(t(n, `x-${n}`, NAMES[n % NAMES.length][0], NAMES[n % NAMES.length][1], n % 3 ? "OFFICIAL" : "STUDENT_COPY", n % 3 ? (n % 2 ? "EMAIL" : "COLLECT") : null, n % 3 ? (n % 2 ? "Federal Civil Service Commission" : null) : null, "SIGNED", 60 + (286 - n)));
  b.transcripts.push(t(309, "x-309", "Musa Ibrahim", "WU/ODL/24/0099", "STUDENT_COPY", null, null, "ON_HOLD", 4, { holdReason: "A score correction is waiting", holdMessage: "A score correction for CSC 205 is waiting for the Faculty board (Thu 8 Jul).", holdAt: now - 3 * DAY }));
  b.transcripts.push(t(310, "x-310", "Chiamaka Nwosu", "WU/ODL/24/0122", "OFFICIAL", "EMAIL", "Shell Nigeria Graduate Programme", "TO_CHECK", 3));
  b.transcripts.push(t(311, "x-311", "Babatunde Lawal", "WU/ODL/24/0088", "OFFICIAL", "COLLECT", null, "TO_CHECK", 3));
  b.transcripts.push(t(313, "x-313", "Halima Bello", "WU/ODL/24/0133", "OFFICIAL", "COURIER", "University of Ibadan Postgraduate School", "TO_CHECK", 2));
  b.transcripts.push(t(314, "x-314", "Yetunde Bakare", "WU/ODL/24/0067", "STUDENT_COPY", null, null, "TO_CHECK", 1));
  b.transcripts.push(t(315, "x-315", "Emeka Udoh", "WU/ODL/24/0219", "OFFICIAL", "EMAIL", "Lagos State Scholarship Board", "TO_CHECK", 1));

  // centre tools at Akure
  const sat = nextSaturday(now);
  b.bookings.push(
    { id: "bk-1", centreId: "ce-akr", roomId: "r-akr-cbt1", type: "MOCK_CBT", courseId: null, courseCode: null, title: "Mock CBT for 100 level", startsAt: at(sat, "09:00"), endsAt: at(sat, "11:00"), seriesId: null, status: "SCHEDULED", cancelReason: null },
    { id: "bk-2", centreId: "ce-akr", roomId: "r-akr-hallb", type: "CLASS_VIEWING", courseId: null, courseCode: "CSC 201", title: "CSC 201 class viewing", startsAt: at(addDays(sat, -2), "14:00"), endsAt: at(addDays(sat, -2), "16:00"), seriesId: null, status: "SCHEDULED", cancelReason: null },
  );
  const issue = (id: string, type: string, title: string, description: string, status: Issue["status"], hoursAgo: number, affectsExams: boolean, assignedTo: string | null, roomId: string | null, centreId = "ce-akr"): Issue => {
    const created = now - hoursAgo * HOUR;
    const hist: Issue["history"] = [{ at: created, by: centreId === "ce-akr" ? "Mrs Bisi Ade" : "Mr Femi Ola", byRole: "Centre coordinator", statusFrom: null, statusTo: "OPEN", assignedTo: null, note: description }];
    if (status !== "OPEN") hist.push({ at: created + 2 * HOUR, by: "Mrs Bisi Ade", byRole: "Centre coordinator", statusFrom: "OPEN", statusTo: "ASSIGNED", assignedTo, note: "Booked for tomorrow morning." });
    if (status === "RESOLVED") hist.push({ at: created + 20 * HOUR, by: "Mrs Bisi Ade", byRole: "Centre coordinator", statusFrom: "ASSIGNED", statusTo: "RESOLVED", assignedTo, note: "Fixed and tested." });
    return { id, centreId, type, title, description, roomId, affectsExams, status, assignedTo, loggedBy: hist[0].by, createdAt: created, updatedAt: hist[hist.length - 1].at, history: hist };
  };
  b.issues.push(
    issue("is-1", "POWER", "Generator down since morning", "The 20 kVA generator will not start. The lab has no power when PHCN goes off.", "OPEN", 5, true, null, "r-akr-cbt1"),
    issue("is-2", "INTERNET", "Internet very slow in Hall B", "Class viewing keeps buffering since Monday.", "ASSIGNED", 30, false, "MTN business support", "r-akr-hallb"),
    issue("is-3", "EQUIPMENT", "Projector bulb blown", "The Hall B projector shows nothing.", "RESOLVED", 200, false, "Mr Tunde (technician)", "r-akr-hallb"),
    issue("is-4", "SECURITY", "Gate lock broken", "The back gate does not lock.", "RESOLVED", 400, false, "Centre security", null),
    issue("is-5", "POWER", "Power cuts during evening classes", "Three cuts this week.", "OPEN", 12, false, null, null, "ce-ond"),
  );
  b.packs.push({ id: "pk-1", files: 23, sizeBytes: 1_842_311, builtBy: "Dr Ronke Afolabi", builtAt: now - 30 * DAY, fileName: "nuc-pack-2025-2026.zip" });
  void u;
  return b;
}

function nextSaturday(now: number) {
  const d = lg(now);
  const add = (6 - d.getUTCDay() + 7) % 7 || 7;
  return ymd(now + add * DAY);
}
const addDays = (date: string, n: number) => new Date(Date.parse(`${date}T12:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const mondayOf = (date: string) => {
  const d = new Date(`${date}T12:00:00Z`);
  return addDays(date, -((d.getUTCDay() + 6) % 7));
};

export function b10For(u: Uni, demo: boolean): B10 {
  g.__odelB10 ??= new Map();
  let b = g.__odelB10.get(u);
  if (!b) {
    b = seed(u, demo);
    g.__odelB10.set(u, b);
  }
  return b;
}

// ---------------------------------------------------------------- views
function rulesView(e: OExam, canEdit: boolean, started: number) {
  return {
    examId: e.id, course: e.course, status: e.status, online: e.online, opensAt: iso(e.opensAt), closesAt: iso(e.closesAt), windowLabel: span(e.opensAt, e.closesAt),
    durationMinutes: e.duration, snapshotIntervalSeconds: e.interval, snapshotGapMinutes: e.gap, snapshotMaxKb: e.maxKb, maxWarnings: e.maxWarnings,
    allowedTabSwitches: e.allowedTabs, keepSnapshotsDays: e.keepDays, sittingsStarted: started, canEdit, message: null,
  };
}

const RESULT_LABEL: Record<string, string> = {
  PENDING: "Being reviewed by the exam officer",
  CLEARED: "Reviewed · released for marking",
  REFERRED: "Referred to the exam misconduct panel",
  PANEL_CLEARED: "Panel cleared you · released for marking",
  PANEL_MARK_ZERO: "Panel decision: the exam is marked zero",
  NONE: "Submitted · no review needed",
};
function resultOf(s: Sitting) {
  if (s.status !== "SUBMITTED") return null;
  if (s.outcome) return s.outcome.status === "CLEARED" ? "PANEL_CLEARED" : "PANEL_MARK_ZERO";
  return s.review === "NONE" ? "NONE" : s.review;
}
function sittingView(s: Sitting, e: OExam) {
  const now = Date.now();
  const result = resultOf(s);
  return {
    id: s.id, status: s.status, checked: !!s.check?.cameraOk, consented: !!s.consentAt, startedAt: s.startedAt ? iso(s.startedAt) : null, endsAt: s.endsAt ? iso(s.endsAt) : null,
    secondsLeft: s.status === "IN_PROGRESS" && s.endsAt ? Math.max(0, Math.round((s.endsAt - now) / 1000)) : 0,
    warnings: s.warnings, warningsLeft: Math.max(0, e.maxWarnings - s.warnings), submittedAt: s.submittedAt ? iso(s.submittedAt) : null, receipt: s.receipt,
    result, resultLabel: result ? RESULT_LABEL[result] : null, resultNote: s.outcome?.note ?? (s.review === "CLEARED" || s.review === "REFERRED" ? s.decision?.note : null) ?? null,
  };
}
function myExam(e: OExam, s: Sitting | undefined) {
  const now = Date.now();
  const step = s?.status === "SUBMITTED" ? "DONE" : s?.status === "IN_PROGRESS" ? "CONTINUE" : now > e.closesAt ? "CLOSED" : !s?.check?.cameraOk ? "CHECK" : !s.consentAt ? "CONSENT" : now < e.opensAt ? "WAIT" : "START";
  const LABEL: Record<string, string> = { CHECK: "Check your camera and browser", CONSENT: "Read and agree to the exam rules", WAIT: `Opens ${dayShort(e.opensAt)} · ${time12(e.opensAt)}`, START: "Start the exam", CONTINUE: "Carry on with the exam", CLOSED: "The exam window has closed", DONE: "Submitted" };
  return {
    examId: e.id, course: e.course, title: `${e.course.code} · ${e.course.title} (online exam)`, opensAt: iso(e.opensAt), closesAt: iso(e.closesAt), windowLabel: span(e.opensAt, e.closesAt),
    durationMinutes: e.duration, snapshotIntervalSeconds: e.interval, maxWarnings: e.maxWarnings, step, stepLabel: LABEL[step], sitting: s ? sittingView(s, e) : null,
  };
}
function rowOf(b: B10, e: OExam) {
  const all = b.sittings.filter((s) => s.examId === e.id);
  const toReview = all.filter((s) => s.review === "PENDING").length;
  const reviewed = all.filter((s) => s.review === "CLEARED" || s.review === "REFERRED").length;
  return {
    examId: e.id, course: e.course, title: `${e.course.code} · ${e.course.title}`, opensAt: iso(e.opensAt), windowLabel: span(e.opensAt, e.closesAt),
    sittings: all.length, submitted: all.filter((s) => s.status === "SUBMITTED").length, toReview, cleared: all.filter((s) => s.review === "CLEARED").length, referred: all.filter((s) => s.review === "REFERRED").length,
    reviewedLabel: `${reviewed} sitting${reviewed === 1 ? "" : "s"} reviewed · ${toReview} to review`,
  };
}
const REVIEW_LABEL: Record<string, string> = { NONE: "Not flagged", PENDING: "To review", CLEARED: "Cleared", REFERRED: "Referred to the panel" };
function detailOf(s: Sitting, e: OExam, role: string | undefined) {
  const officer = role === "EXAM_OFFICER" || role === "ODEL_ADMIN";
  return {
    id: s.id, examId: e.id, course: e.course, student: { id: s.sid, matricNumber: s.matric, fullName: s.name, centre: s.centre }, status: s.status,
    check: s.check ? { ...s.check, checkedAt: iso(s.check.checkedAt) } : null, consentAt: s.consentAt ? iso(s.consentAt) : null, startedAt: s.startedAt ? iso(s.startedAt) : null,
    endsAt: s.endsAt ? iso(s.endsAt) : null, submittedAt: s.submittedAt ? iso(s.submittedAt) : null, submitReason: s.submitReason, warnings: s.warnings, tabSwitches: s.tabSwitches,
    otherDevices: s.otherDevices, snapshotCount: s.photos.length, flags: s.flags,
    review: { status: s.review, label: REVIEW_LABEL[s.review], note: s.decision?.note ?? null, by: s.decision?.by ?? null, at: s.decision ? iso(s.decision.at) : null },
    outcome: s.outcome ? { status: s.outcome.status, label: s.outcome.status === "CLEARED" ? "Panel cleared the student" : "Panel: mark the exam zero", note: s.outcome.note, by: s.outcome.by, at: iso(s.outcome.at) } : null,
    timeline: [...s.timeline].sort((a, z) => a.at - z.at).map((x) => ({ ...x, at: iso(x.at) })),
    photos: s.photos.map((p) => ({ id: p.id, takenAt: iso(p.takenAt), sizeBytes: p.size, url: p.key ? `/api/v1/dev/storage/${p.key}` : placeholderPhoto(p.id) })),
    canDecide: officer && s.review === "PENDING", canRecordOutcome: officer && s.review === "REFERRED" && !s.outcome,
  };
}
/** A small grey "camera photo" (SVG) for the demo sittings, which have no real photos. */
const placeholderPhoto = (id: string) => {
  const shade = 180 + (id.length * 7) % 40;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="240"><rect width="320" height="240" fill="rgb(${shade},${shade},${shade + 10})"/><circle cx="160" cy="105" r="42" fill="#8a8f99"/><rect x="90" y="155" width="140" height="85" rx="40" fill="#8a8f99"/></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
};

function flagsAtSubmit(s: Sitting, e: OExam) {
  const flags: Sitting["flags"] = [];
  if (s.tabSwitches > e.allowedTabs) flags.push({ code: "TAB_SWITCHES", label: `Left the exam ${s.tabSwitches === 2 ? "twice" : `${s.tabSwitches} times`} (${e.allowedTabs} allowed)` });
  if (s.otherDevices) flags.push({ code: "OTHER_DEVICE", label: "Tried to open the exam on another device" });
  if (s.submitReason === "WARNINGS") flags.push({ code: "WARNINGS", label: `Submitted after ${e.maxWarnings} warnings` });
  return flags;
}
function submit(s: Sitting, e: OExam, reason: Sitting["submitReason"]) {
  if (s.status === "SUBMITTED") return;
  s.status = "SUBMITTED";
  s.submittedAt = Date.now();
  s.submitReason = reason;
  s.receipt = `${e.course.code.split(" ")[0]}-ONL-${s.matric.slice(-4)}`;
  s.timeline.push({ at: s.submittedAt, kind: "SUBMITTED", label: reason === "WARNINGS" ? `Submitted for review after ${e.maxWarnings} warnings` : reason === "TIME_UP" ? "Time up: submitted with the saved answers" : "Submitted", detail: s.receipt });
  s.flags = flagsAtSubmit(s, e);
  s.review = s.flags.length ? "PENDING" : "NONE";
  for (const f of s.flags) s.timeline.push({ at: s.submittedAt, kind: "FLAGGED", label: `Flagged: ${f.label}`, detail: null });
}

// ---------------------------------------------------------------- transcripts
const TYPE_LABEL = { OFFICIAL: "Official transcript", STUDENT_COPY: "Student copy (not official)" };
const DELIVERY_LABEL = { EMAIL: "Email (sealed PDF)", COURIER: "Courier (printed and sealed)", COLLECT: "Collect at the Registry" };
function feeOf(t: Transcript) {
  return t.type === "STUDENT_COPY" ? 2000 : t.delivery === "COURIER" ? 8500 : 5000;
}
function statusLabel(t: Transcript) {
  if (t.status === "TO_CHECK") return "Being checked by the Registry";
  if (t.status === "ON_HOLD") return "On hold";
  if (t.status === "REJECTED") return "Not issued";
  if (t.type === "STUDENT_COPY") return "Ready to download";
  return t.delivery === "EMAIL" ? "Signed and sent" : t.delivery === "COURIER" ? "Signed · being dispatched" : "Signed · ready to collect";
}
function requestView(t: Transcript, host: string) {
  const fee = feeOf(t);
  const steps = [
    { key: "REQUESTED", label: "Requested", done: true, at: iso(t.createdAt) },
    ...(t.holdAt ? [{ key: "ON_HOLD", label: t.status === "ON_HOLD" ? "On hold" : "Hold released", done: true, at: iso(t.holdAt) }] : []),
    { key: "CHECKED", label: "Checked by the Registry", done: t.status === "SIGNED", at: t.signedAt ? iso(t.signedAt) : null },
    t.status === "REJECTED" ? { key: "REJECTED", label: "Not issued", done: true, at: null } : { key: "SIGNED", label: t.type === "STUDENT_COPY" ? "Ready to download" : "Signed and sent", done: t.status === "SIGNED", at: t.signedAt ? iso(t.signedAt) : null },
  ];
  return {
    id: t.id, number: t.number, type: t.type, typeLabel: TYPE_LABEL[t.type], delivery: t.delivery, deliveryLabel: t.delivery ? DELIVERY_LABEL[t.delivery] : null,
    receiverName: t.receiverName, receiverEmail: t.receiverEmail, address: t.address, purpose: t.purpose, fee, feeLabel: `₦${fee.toLocaleString("en-NG")}`,
    status: t.status, statusLabel: statusLabel(t), holdReason: t.holdReason, holdMessage: t.holdMessage, rejectedReason: t.rejectedReason, code: t.code,
    checkAt: t.code ? `http://${host}/verify-results` : null, signedAt: t.signedAt ? iso(t.signedAt) : null, signedBy: t.signedBy, createdAt: iso(t.createdAt), steps, canDownload: t.status === "SIGNED",
  };
}
function rowView(t: Transcript) {
  return {
    id: t.id, number: t.number, student: { id: t.sid, matricNumber: t.matric, fullName: t.name, programme: t.programme }, typeLabel: TYPE_LABEL[t.type],
    deliveryLabel: t.delivery ? DELIVERY_LABEL[t.delivery] : null, sendTo: t.type === "STUDENT_COPY" ? "The student (copy)" : t.delivery === "COLLECT" ? "Collect at the Registry" : t.receiverName ?? "–",
    status: t.status, statusLabel: statusLabel(t), createdAt: iso(t.createdAt),
  };
}
const SEMESTERS = [
  { label: "2025/2026 · 1st semester", level: 100, gpa: 3.78, cgpa: 3.78, source: "EARLIER", courses: [["GST 101", "Use of English", 2, 66, "B", 4], ["MTH 101", "Elementary Mathematics I", 3, 74, "A", 5], ["CSC 101", "Introduction to Computing", 3, 71, "A", 5]] },
  { label: "2025/2026 · 2nd semester", level: 100, gpa: 3.44, cgpa: 3.61, source: "EARLIER", courses: [["GST 102", "Communication in English", 2, 58, "C", 3], ["MTH 102", "Elementary Mathematics II", 3, 63, "B", 4], ["CSC 102", "Problem Solving", 3, 55, "C", 3]] },
  { label: "2026/2027 · 1st semester", level: 200, gpa: 3.44, cgpa: 3.56, source: "PLATFORM", courses: [["CSC 201", "Data Structures and Algorithms", 3, 68, "B", 4], ["CSC 203", "Computer Architecture", 3, 61, "B", 4], ["STA 201", "Statistics for Scientists", 3, 38, "F", 0]] },
] as const;
function detailView(t: Transcript, host: string, role: string | undefined) {
  const actor = role === "REGISTRY" || role === "ODEL_ADMIN";
  return {
    request: requestView(t, host),
    student: { id: t.sid, matricNumber: t.matric, fullName: t.name, programme: t.programme, centre: "Akure Study Centre", email: "adeola.okafor@gmail.com" },
    semesters: SEMESTERS.map((s) => ({ label: s.label, level: s.level, gpa: s.gpa, cgpa: s.cgpa, source: s.source, courses: s.courses.map(([code, title, units, total, grade, point]) => ({ code, title, units, total, grade, point })) })),
    cgpa: 3.56,
    covers: "covers 2025/2026 · 1st semester to 2026/2027 · 1st semester",
    checks: [
      { label: "Holds", ok: t.status !== "ON_HOLD", note: t.status === "ON_HOLD" ? t.holdReason : "None" },
      { label: "Every semester published", ok: true, note: "3 semesters, 2 imported from before the platform" },
      { label: "Fee", ok: true, note: `₦${feeOf(t).toLocaleString("en-NG")} paid` },
      ...(t.delivery === "EMAIL" ? [{ label: "Receiver's email", ok: true, note: t.receiverEmail }] : []),
    ],
    canSign: actor && t.status === "TO_CHECK", canHold: actor && t.status === "TO_CHECK", canRelease: actor && t.status === "ON_HOLD", canReject: actor && (t.status === "TO_CHECK" || t.status === "ON_HOLD"),
  };
}
function transcriptPdf(t: Transcript, watermark: boolean) {
  return pdf(`transcript-${t.number.toLowerCase()}.pdf`, [
    `${watermark ? "STUDENT COPY · NOT OFFICIAL · " : ""}Transcript of academic record`,
    `${t.name} · ${t.matric} · ${t.programme}`,
    ...SEMESTERS.map((s) => `${s.label}: GPA ${s.gpa.toFixed(2)} · CGPA ${s.cgpa.toFixed(2)}`),
    `CGPA 3.56 · ${t.number}`,
    t.code ? `Verification code ${t.code} · signed for the Registrar by ${t.signedBy}` : "Not signed",
  ]);
}

// ---------------------------------------------------------------- centre tools
const TYPE_TEXT: Record<string, string> = { TUTORIAL: "Tutorial", PAPER_EXAM: "Paper exam", CLASS_VIEWING: "Class viewing", MOCK_CBT: "Mock CBT", MEETING: "Meeting", REVISION: "Revision", OTHER: "Other" };
const ISSUE_TYPE: Record<string, string> = { POWER: "Power", INTERNET: "Internet", EQUIPMENT: "Equipment", SECURITY: "Security", OTHER: "Other" };
const ISSUE_STATUS: Record<string, string> = { OPEN: "Open", ASSIGNED: "Assigned", RESOLVED: "Resolved" };

interface Slot {
  id: string;
  kind: "SESSION" | "BOOKING";
  roomId: string;
  type: string;
  title: string;
  courseCode: string | null;
  startsAt: number;
  endsAt: number;
  seriesId: string | null;
}
function slotsOf(u: Uni, b: B10, demo: boolean, centreId: string): Slot[] {
  const b7 = b7For(u, demo);
  const sessions: Slot[] = b7.sessions
    .filter((s) => s.centreId === centreId && s.status === "SCHEDULED" && s.roomId)
    .map((s) => ({ id: s.id, kind: "SESSION", roomId: s.roomId!, type: s.kind, title: s.title, courseCode: b7.courses.find((c) => c.id === s.courseId)?.code ?? null, startsAt: s.startsAt, endsAt: s.endsAt, seriesId: null }));
  const bookings: Slot[] = b.bookings.filter((x) => x.centreId === centreId && x.status === "SCHEDULED").map((x) => ({ id: x.id, kind: "BOOKING", roomId: x.roomId, type: x.type, title: x.title, courseCode: x.courseCode, startsAt: x.startsAt, endsAt: x.endsAt, seriesId: x.seriesId }));
  return [...sessions, ...bookings];
}
function bookingView(u: Uni, x: Booking) {
  const room = u.rooms.find((r) => r.id === x.roomId);
  return { id: x.id, centre: { id: x.centreId, name: u.centres.find((c) => c.id === x.centreId)?.name ?? "" }, room: { id: x.roomId, name: room?.name ?? "" }, type: x.type, typeLabel: TYPE_TEXT[x.type] ?? x.type, courseId: x.courseId, courseCode: x.courseCode, title: x.title, startsAt: iso(x.startsAt), endsAt: iso(x.endsAt), label: span(x.startsAt, x.endsAt), seriesId: x.seriesId, status: x.status, cancelReason: x.cancelReason };
}
function issueRow(u: Uni, x: Issue) {
  const room = x.roomId ? u.rooms.find((r) => r.id === x.roomId) : null;
  return { id: x.id, centre: { id: x.centreId, name: u.centres.find((c) => c.id === x.centreId)?.name ?? "" }, type: x.type, typeLabel: ISSUE_TYPE[x.type] ?? x.type, title: x.title, room: room ? { id: room.id, name: room.name } : null, affectsExams: x.affectsExams, status: x.status, statusLabel: ISSUE_STATUS[x.status], assignedTo: x.assignedTo, loggedBy: x.loggedBy, createdAt: iso(x.createdAt), updatedAt: iso(x.updatedAt) };
}

// ---------------------------------------------------------------- the route (university host)
export async function b10Route(ctx: B1Ctx, opts: { demo: boolean; tenantId: string }): Promise<Response | null> {
  const { path, method, url, uni: u } = ctx;
  const sp = url.searchParams;
  const ours =
    path.startsWith("/exam/online/") || path.startsWith("/exam/proctoring/") || /^\/exam\/exams\/[^/]+\/online-rules$/.test(path) ||
    path.startsWith("/results/me/transcripts") || path.startsWith("/results/transcripts") || /^\/results\/broadsheet\.(xlsx|pdf)$/.test(path) || /^\/public\/results\/verify\/TRN-/i.test(path) ||
    path.startsWith("/reporting/nuc-packs") || path.startsWith("/reporting/reports/ASSESSMENT_COMPLETION") ||
    /^\/centre\/centres\/[^/]+\/(timetable|bookings|issues|rooms\/[^/]+\/(out-of-use|back-in-use))$/.test(path) || path.startsWith("/centre/bookings/") || path === "/centre/issues" || path.startsWith("/centre/issues/") ||
    path.startsWith("/dev/b10/");
  if (!ours) return null;
  const b = b10For(u, opts.demo);
  const role = ctx.staff?.role;
  const me = ctx.staff?.fullName ?? "";
  const host = new URL(ctx.tenant.portalUrl).host;
  let m: RegExpMatchArray | null;

  // ---- dev helpers for the mock specs
  if (path === "/dev/b10/reset" && method === "POST") {
    g.__odelB10?.delete(u);
    gf.__odelB10Features?.delete(opts.tenantId);
    return json(200, { reset: true });
  }
  if (path === "/dev/b10/transcript-hold" && method === "POST") {
    b.transcriptHold = !!(await body<{ on?: boolean }>(ctx.req)).on;
    return json(200, { on: b.transcriptHold });
  }
  if (path === "/dev/b10/held-exam" && method === "POST") {
    // a CSC 201 row whose online exam waits for a proctoring review (the score sheet shows it held)
    const sheet = b6For(u, opts.demo).sheets.find((s) => s.code === "CSC 201");
    const row = sheet?.rows.find((r) => r.sid === "rs-5");
    if (row) Object.assign(row, { exam: null, examSource: "EXAM", examStatus: "HELD" });
    return json(200, { held: !!row });
  }

  // ======== online exam rules (PR-03)
  if ((m = path.match(/^\/exam\/exams\/([^/]+)\/online-rules$/))) {
    if (!ctx.staff) return err(401, "signed_out", "You were signed out. Sign in again to continue.");
    let e = b.exams.find((x) => x.id === m![1]);
    if (!e) {
      const b5 = b5For(u, opts.demo);
      const ex = b5.exams.find((x) => x.id === m![1]);
      if (!ex) return notFound("that exam");
      const course = u.courses.find((c) => c.id === ex.courseId);
      e = { id: ex.id, course: { id: ex.courseId, code: course?.code ?? "", title: course?.title ?? "" }, online: false, status: ex.status, opensAt: Date.now() + 7 * DAY, closesAt: Date.now() + 7 * DAY + 3 * HOUR, duration: ex.durationMinutes ?? 60, interval: 30, gap: 2, maxKb: 300, maxWarnings: 3, allowedTabs: 1, keepDays: 90 };
      b.exams.push(e);
    }
    const started = b.sittings.filter((s) => s.examId === e!.id && s.startedAt).length;
    const officer = role === "EXAM_OFFICER" || role === "ODEL_ADMIN";
    if (method === "GET") return json(200, rulesView(e, officer && !started, started));
    if (method !== "PUT") return null;
    if (!officer) return readOnly();
    const x = await body<{ online?: boolean; opensAt?: string; closesAt?: string; snapshotIntervalSeconds?: number; snapshotGapMinutes?: number; snapshotMaxKb?: number; maxWarnings?: number; allowedTabSwitches?: number; keepSnapshotsDays?: number }>(ctx.req);
    if (x.online && !isOn(opts.tenantId, "PROCTORED_EXAMS")) return featureOff("Online proctored exams");
    if (started) return err(409, "in_use", "Students have started this exam online. Its rules cannot change now.");
    const opens = x.opensAt ? Date.parse(x.opensAt) : e.opensAt;
    const closes = x.closesAt ? Date.parse(x.closesAt) : e.closesAt;
    const f: Record<string, string> = {};
    const within = (k: string, v: number | undefined, lo: number, hi: number, msg: string) => {
      if (v != null && (!Number.isFinite(v) || v < lo || v > hi)) f[k] = msg;
    };
    if (x.online !== false) {
      if (!Number.isFinite(opens)) f.opensAt = "Choose when the window opens.";
      if (!Number.isFinite(closes)) f.closesAt = "Choose when the window closes.";
      else if (closes <= opens) f.closesAt = "The window must close after it opens.";
      else if (closes - opens < e.duration * MIN) f.closesAt = `The window is shorter than the exam (${e.duration === 60 ? "1 hour" : `${e.duration} minutes`}).`;
    }
    within("snapshotIntervalSeconds", x.snapshotIntervalSeconds, 10, 300, "A photo every 10 to 300 seconds.");
    within("snapshotGapMinutes", x.snapshotGapMinutes, 1, 30, "Between 1 and 30 minutes.");
    within("snapshotMaxKb", x.snapshotMaxKb, 50, 1000, "Between 50 and 1,000 KB.");
    within("maxWarnings", x.maxWarnings, 1, 10, "Between 1 and 10 warnings.");
    within("allowedTabSwitches", x.allowedTabSwitches, 0, 20, "Between 0 and 20.");
    within("keepSnapshotsDays", x.keepSnapshotsDays, 7, 365, "Between 7 and 365 days.");
    if (Object.keys(f).length) return invalid(f);
    Object.assign(e, {
      online: x.online ?? e.online, opensAt: opens, closesAt: closes, interval: x.snapshotIntervalSeconds ?? e.interval, gap: x.snapshotGapMinutes ?? e.gap, maxKb: x.snapshotMaxKb ?? e.maxKb,
      maxWarnings: x.maxWarnings ?? e.maxWarnings, allowedTabs: x.allowedTabSwitches ?? e.allowedTabs, keepDays: x.keepSnapshotsDays ?? e.keepDays,
    });
    return json(200, { ...rulesView(e, true, 0), message: "Online exam rules saved" });
  }

  // ======== the student's online exam (PX)
  if (path.startsWith("/exam/online/")) {
    if (!ctx.studentId) return ctx.staff ? forbidden() : err(401, "signed_out", "You were signed out. Sign in again to continue.");
    const sid = ctx.studentId;
    const stu = u.students.find((s) => s.id === sid);
    const mine = (e: OExam) => b.sittings.find((s) => s.examId === e.id && s.sid === sid);
    const online = b.exams.filter((e) => e.online && e.status === "PUBLISHED");
    if (path === "/exam/online/exams" && method === "GET") return json(200, { items: online.map((e) => myExam(e, mine(e))) });
    if ((m = path.match(/^\/exam\/online\/exams\/([^/]+)(\/(check|consent|start))?$/))) {
      const e = online.find((x) => x.id === m![1]);
      if (!e) return notFound("that exam");
      const action = m[3];
      if (!action && method === "GET") return json(200, myExam(e, mine(e)));
      if (method !== "POST") return null;
      if (!isOn(opts.tenantId, "PROCTORED_EXAMS")) return featureOff("Online proctored exams");
      let s = mine(e);
      const fresh = (): Sitting => ({
        id: `sit-${uid().slice(0, 8)}`, examId: e.id, sid, name: stu ? `${stu.firstName} ${stu.surname}` : "Adeola Okafor", matric: stu?.matricNumber ?? "WU/ODL/24/0153", centre: "Akure Study Centre",
        status: "CHECKING", check: null, consentAt: null, startedAt: null, endsAt: null, submittedAt: null, submitReason: null, warnings: 0, tabSwitches: 0, otherDevices: 0, deviceId: null,
        photos: [], timeline: [], answers: [], review: "NONE", decision: null, outcome: null, flags: [], receipt: null,
      });
      if (action === "check") {
        const x = await body<{ cameraAllowed?: boolean; browser?: string; browserSupported?: boolean; screenWidth?: number; screenHeight?: number }>(ctx.req);
        if (!s) b.sittings.push((s = fresh()));
        s.check = { cameraOk: !!x.cameraAllowed, browser: x.browser ?? "", browserOk: x.browserSupported !== false, screenWidth: x.screenWidth ?? null, screenHeight: x.screenHeight ?? null, checkedAt: Date.now() };
        s.timeline.push({ at: Date.now(), kind: "CHECK", label: x.cameraAllowed ? "Camera and browser checked" : "Camera blocked by the browser", detail: `${x.browser ?? ""} · ${x.screenWidth ?? "?"} × ${x.screenHeight ?? "?"}` });
        if (!x.cameraAllowed)
          return err(409, "camera_blocked", "This exam needs your camera, and your browser blocked it. Click the camera icon in the address bar, choose Allow, then check again. If you cannot use a camera, ask the ODeL office for a seat at your centre.");
        if (x.browserSupported === false) return err(409, "browser_not_supported", "Your browser is too old for this exam. Use the latest Chrome, Edge or Firefox, then check again.");
        return json(200, myExam(e, s));
      }
      if (action === "consent") {
        if (!s?.check?.cameraOk) return err(409, "check_first", "Check your camera and browser first.");
        const x = await body<{ agreed?: boolean }>(ctx.req);
        if (!x.agreed) return err(400, "consent_required", "You must agree to the rules to sit this exam online. If you do not agree, ask the ODeL office for a seat at your centre.");
        s.consentAt = Date.now();
        s.timeline.push({ at: s.consentAt, kind: "CONSENT", label: "Agreed to the exam rules", detail: null });
        return json(200, myExam(e, s));
      }
      // start
      const x = await body<{ deviceId?: string }>(ctx.req);
      if (!s?.check?.cameraOk) return err(409, "check_first", "Check your camera and browser first.");
      if (!s.consentAt) return err(409, "consent_required", "Read and agree to the exam rules first.");
      if (Date.now() < e.opensAt) return err(409, "not_open", `The ${e.course.code} exam opens ${dayShort(e.opensAt)} · ${time12(e.opensAt)}.`);
      if (s.status === "SUBMITTED") return err(409, "already_submitted", "You have already submitted this exam.");
      if (Date.now() > e.closesAt && s.status !== "IN_PROGRESS") return err(409, "closed", "The exam window has closed.");
      let resumed = false;
      if (s.status === "IN_PROGRESS") {
        if (s.deviceId && x.deviceId && s.deviceId !== x.deviceId) {
          s.otherDevices += 1;
          s.timeline.push({ at: Date.now(), kind: "OTHER_DEVICE", label: "Tried to open the exam on another device", detail: "Refused" });
          return err(409, "other_device", "This exam is already open on another device. Carry on there: you can sit it on one device only. This has been noted for the exam officer.");
        }
        resumed = true;
        s.timeline.push({ at: Date.now(), kind: "RESUMED", label: "Came back to the exam", detail: null });
      } else {
        s.status = "IN_PROGRESS";
        s.startedAt = Date.now();
        s.endsAt = Math.min(s.startedAt + e.duration * MIN, e.closesAt);
        s.deviceId = x.deviceId ?? null;
        s.timeline.push({ at: s.startedAt, kind: "STARTED", label: "Started the exam", detail: null });
      }
      return json(200, {
        sitting: sittingView(s, e), paperId: `paper-${s.id}`, durationMinutes: e.duration, totalMarks: QUESTIONS.length, sections: [{ key: "A", title: "Section A · objective" }],
        questions: QUESTIONS.map((q) => ({ questionId: q.questionId, number: q.number, section: q.section, type: q.type, marks: q.marks, text: q.text, options: q.options.map(([id, label, text]) => ({ id, label, text })), choose: 1 })),
        answers: s.answers, snapshotIntervalSeconds: e.interval, snapshotMaxKb: e.maxKb, resumed,
      });
    }
    if ((m = path.match(/^\/exam\/online\/sittings\/([^/]+)(\/.*)?$/))) {
      const s = b.sittings.find((x) => x.id === m![1] && x.sid === sid);
      if (!s) return notFound("that sitting");
      const e = b.exams.find((x) => x.id === s.examId)!;
      const sub = m[2] ?? "";
      if (s.status === "IN_PROGRESS" && s.endsAt && Date.now() > s.endsAt + 30_000) submit(s, e, "TIME_UP");
      if (!sub && method === "GET") return json(200, sittingView(s, e));
      if (method === "GET") return null;
      if (sub === "/answers" && method === "PUT") {
        if (s.status === "SUBMITTED") return s.submitReason === "TIME_UP" ? err(409, "time_up", "Time is up. Your exam was submitted with the answers you had saved.") : err(409, "already_submitted", "You have already submitted this exam.");
        const x = await body<{ answers?: Sitting["answers"] }>(ctx.req);
        s.answers = (x.answers ?? []).filter((a) => (a.optionIds?.length ?? 0) > 0 || (a.text ?? "").trim());
        return json(200, { answers: s.answers.length, savedAt: iso(Date.now()), secondsLeft: sittingView(s, e).secondsLeft });
      }
      if (sub === "/snapshots/upload-link" && method === "POST") {
        const x = await body<{ contentType?: string; size?: number }>(ctx.req);
        if ((x.size ?? 0) > e.maxKb * 1024) return err(400, "too_large", `A camera photo can be at most ${e.maxKb} KB. Reload the exam page: the photos it takes are smaller.`);
        const key = `snapshots/${s.id}/${uid()}.jpg`;
        return json(200, { key, url: `/api/v1/dev/storage/${key}?expires=${Date.now() + 600_000}&sig=mock`, method: "PUT", headers: { "Content-Type": x.contentType ?? "image/jpeg" }, expiresAt: iso(Date.now() + 600_000), maxKb: e.maxKb });
      }
      if (sub === "/snapshots" && method === "POST") {
        const x = await body<{ key?: string; takenAt?: string }>(ctx.req);
        const f = x.key ? ctx.uploads.get(x.key) : undefined;
        if (!x.key || !x.key.startsWith(`snapshots/${s.id}/`) || !f) return err(400, "upload_missing", "The photo did not reach us. The next one is taken in a moment.");
        if (f.body.byteLength > e.maxKb * 1024) {
          ctx.uploads.delete(x.key);
          return err(400, "too_large", `A camera photo can be at most ${e.maxKb} KB. Reload the exam page: the photos it takes are smaller.`);
        }
        if (!s.photos.some((p) => p.key === x.key)) s.photos.push({ id: uid(), key: x.key, takenAt: x.takenAt ? Date.parse(x.takenAt) : Date.now(), size: f.body.byteLength });
        return json(200, sittingView(s, e));
      }
      if (sub === "/events" && method === "POST") {
        const x = await body<{ type?: string }>(ctx.req);
        const type = x.type ?? "";
        const LABEL: Record<string, string> = { TAB_SWITCH: "Switched tab", BLUR: "Left the exam window", COPY: "Copied text", PASTE: "Pasted text", FULLSCREEN_EXIT: "Left full screen", OFFLINE: "Went offline", ONLINE: "Back online" };
        if (!LABEL[type]) return invalid({ type: "Unknown event." });
        const warn = ["TAB_SWITCH", "BLUR", "COPY", "PASTE"].includes(type) && s.status === "IN_PROGRESS";
        if (warn) {
          s.warnings += 1;
          if (type === "TAB_SWITCH" || type === "BLUR") s.tabSwitches += 1;
        }
        s.timeline.push({ at: Date.now(), kind: type, label: LABEL[type], detail: warn ? `Warning ${s.warnings} of ${e.maxWarnings}` : null });
        const done = warn && s.warnings >= e.maxWarnings;
        if (done) submit(s, e, "WARNINGS");
        return json(200, {
          warnings: s.warnings, maxWarnings: e.maxWarnings, warningsLeft: Math.max(0, e.maxWarnings - s.warnings), submitted: done,
          message: done ? `You left the exam page ${e.maxWarnings} times, so your exam was submitted for review. The exam officer will look at it and you will be told the outcome.` : warn ? `Warning ${s.warnings} of ${e.maxWarnings}: stay on the exam page. After ${e.maxWarnings} warnings your exam is submitted for review.` : "Noted.",
        });
      }
      if (sub === "/submit" && method === "POST") {
        const x = await body<{ answers?: Sitting["answers"] }>(ctx.req);
        if (s.status !== "SUBMITTED") {
          if (x.answers) s.answers = x.answers;
          submit(s, e, "SUBMITTED");
        }
        return json(200, sittingView(s, e));
      }
      return null;
    }
    return null;
  }

  // ======== review (PR-01, PR-02, PR-04)
  if (path.startsWith("/exam/proctoring/")) {
    if (!ctx.staff) return ctx.studentId ? forbidden() : err(401, "signed_out", "You were signed out. Sign in again to continue.");
    if (!["EXAM_OFFICER", "ODEL_ADMIN", "LECTURER", "ODEL_DIRECTOR", "MANAGEMENT"].includes(role ?? "")) return forbidden();
    if (!isOn(opts.tenantId, "PROCTORED_EXAMS")) return featureOff("Online proctored exams");
    const online = b.exams.filter((e) => e.online);
    if (path === "/exam/proctoring/exams" && method === "GET") return json(200, { semester: { id: "sem-2627-1", label: "2026/2027 · 1st semester" }, items: online.map((e) => rowOf(b, e)) });
    if ((m = path.match(/^\/exam\/proctoring\/exams\/([^/]+)\/sittings$/)) && method === "GET") {
      const e = online.find((x) => x.id === m![1]);
      if (!e) return notFound("that exam");
      const filter = sp.get("filter") ?? "TO_REVIEW";
      const q = (sp.get("q") ?? "").trim().toLowerCase();
      const all = b.sittings
        .filter((s) => s.examId === e.id && s.status === "SUBMITTED")
        .filter((s) => (filter === "TO_REVIEW" ? s.review === "PENDING" : filter === "FLAGGED" ? s.flags.length > 0 : filter === "REVIEWED" ? s.review === "CLEARED" || s.review === "REFERRED" : filter === "REFERRED" ? s.review === "REFERRED" : true))
        .filter((s) => !q || `${s.name} ${s.matric}`.toLowerCase().includes(q))
        .sort((a, z) => z.flags.length - a.flags.length || (z.submittedAt ?? 0) - (a.submittedAt ?? 0));
      const pg = page(all, url, 25);
      return json(200, {
        exam: rowOf(b, e),
        items: pg.items.map((s) => ({ sittingId: s.id, student: { id: s.sid, matricNumber: s.matric, fullName: s.name, centre: s.centre }, startedAt: s.startedAt ? iso(s.startedAt) : null, submittedAt: s.submittedAt ? iso(s.submittedAt) : null, submitReason: s.submitReason, warnings: s.warnings, tabSwitches: s.tabSwitches, snapshots: s.photos.length, flags: s.flags, review: s.review, reviewLabel: REVIEW_LABEL[s.review] })),
        page: pg.page, size: pg.size, total: pg.total, showingLabel: `Showing ${pg.items.length} of ${pg.total}`,
      });
    }
    if ((m = path.match(/^\/exam\/proctoring\/sittings\/([^/]+)(\/(decision|outcome))?$/))) {
      const s = b.sittings.find((x) => x.id === m![1]);
      if (!s) return notFound("that sitting");
      const e = b.exams.find((x) => x.id === s.examId)!;
      if (!m[2] && method === "GET") return json(200, detailOf(s, e, role));
      if (method !== "POST") return null;
      if (role === "LECTURER") return err(403, "not_exam_officer", `Only the exam officer of ${e.course.code} (or the ODeL admin) decides on a flagged sitting.`);
      if (role === "ODEL_DIRECTOR" || role === "MANAGEMENT") return readOnly();
      const x = await body<{ decision?: string; outcome?: string; note?: string }>(ctx.req);
      const note = (x.note ?? "").trim();
      if (note.length < 5) return invalid({ note: "Write what you saw (at least 5 characters)." });
      if (m[3] === "decision") {
        if (s.review !== "PENDING") return err(409, "already_decided", "This sitting has already been decided.");
        if (x.decision !== "CLEARED" && x.decision !== "REFERRED") return invalid({ decision: "Choose clear or refer." });
        s.review = x.decision;
        s.decision = { label: REVIEW_LABEL[x.decision], note, by: me, at: Date.now() };
        s.timeline.push({ at: Date.now(), kind: "REVIEWED", label: x.decision === "CLEARED" ? `Cleared by ${me}` : `Referred to the panel by ${me}`, detail: note });
        return json(200, detailOf(s, e, role));
      }
      if (s.review !== "REFERRED" || s.outcome) return err(409, "not_referred", "Only a referred sitting without an outcome takes the panel's outcome.");
      if (x.outcome !== "CLEARED" && x.outcome !== "MARK_ZERO") return invalid({ outcome: "Choose the panel's outcome." });
      s.outcome = { status: x.outcome, note, by: me, at: Date.now() };
      s.timeline.push({ at: Date.now(), kind: "OUTCOME", label: x.outcome === "CLEARED" ? "Panel cleared the student" : "Panel: mark the exam zero", detail: note });
      return json(200, detailOf(s, e, role));
    }
    return null;
  }

  // ======== public check of a transcript code
  if ((m = path.match(/^\/public\/results\/verify\/([^/]+)(\/transcript\.pdf)?$/i)) && method === "GET") {
    const code = decodeURIComponent(m[1]).trim().toUpperCase();
    const t = b.transcripts.find((x) => x.code === code && x.status === "SIGNED");
    if (!t) return err(404, "not_found", "We could not find a document with this code. Check the code on the document.");
    if (m[2]) return transcriptPdf(t, false);
    return json(200, {
      valid: true, current: true, student: { fullName: t.name, matricNumber: t.matric }, university: ctx.tenant.name, semester: `${TYPE_LABEL[t.type]} · covers 2025/2026 · 1st semester to 2026/2027 · 1st semester`,
      gpa: null, cgpa: 3.56, issuedAt: iso(t.signedAt!), message: `This ${t.type === "OFFICIAL" ? "official transcript" : "student copy"} is genuine. Signed for the Registrar by ${t.signedBy} on ${longDate(t.signedAt!)}.`, document: "TRANSCRIPT",
    });
  }

  // ======== the student's transcripts (TR)
  if (path.startsWith("/results/me/transcripts")) {
    if (!ctx.studentId) return ctx.staff ? forbidden() : err(401, "signed_out", "You were signed out. Sign in again to continue.");
    const sid = ctx.studentId;
    const stu = u.students.find((s) => s.id === sid);
    const mine = b.transcripts.filter((t) => t.sid === sid).sort((a, z) => z.createdAt - a.createdAt);
    if (path === "/results/me/transcripts" && method === "GET") return json(200, { items: mine.map((t) => requestView(t, host)) });
    if (path === "/results/me/transcripts" && method === "POST") {
      if (!isOn(opts.tenantId, "TRANSCRIPTS")) return featureOff("Transcripts");
      if (b.transcriptHold) return err(409, "on_hold", "Results are on hold (a conduct case), so a transcript cannot be issued yet. Contact the Registry.");
      const x = await body<{ type?: string; delivery?: string; receiverName?: string; receiverEmail?: string; address?: string; purpose?: string }>(ctx.req);
      const f: Record<string, string> = {};
      if (x.type !== "OFFICIAL" && x.type !== "STUDENT_COPY") f.type = "Choose the kind of transcript.";
      if (x.type === "OFFICIAL") {
        if (!["EMAIL", "COURIER", "COLLECT"].includes(x.delivery ?? "")) f.delivery = "Choose how it is delivered.";
        if ((x.delivery === "EMAIL" || x.delivery === "COURIER") && !(x.receiverName ?? "").trim()) f.receiverName = "Write who receives it.";
        if (x.delivery === "EMAIL" && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x.receiverEmail ?? "")) f.receiverEmail = "Write the receiver's email address, like records@university.edu.ng.";
        if (x.delivery === "COURIER" && !(x.address ?? "").trim()) f.address = "Write the full postal address.";
      }
      if (Object.keys(f).length) return invalid(f);
      const n = Math.max(...b.transcripts.map((t) => Number(t.number.slice(4)))) + 1;
      const official = x.type === "OFFICIAL";
      const t: Transcript = {
        id: `trn-${n}`, number: `TRN-${String(n).padStart(4, "0")}`, sid, name: stu ? `${stu.firstName} ${stu.surname}` : "Adeola Okafor", matric: stu?.matricNumber ?? "WU/ODL/24/0153", programme: "B.Sc. Computer Science",
        type: official ? "OFFICIAL" : "STUDENT_COPY", delivery: official ? (x.delivery as Transcript["delivery"]) : null, receiverName: official && x.delivery !== "COLLECT" ? x.receiverName!.trim() : null,
        receiverEmail: official && x.delivery === "EMAIL" ? x.receiverEmail!.trim() : null, address: official && x.delivery === "COURIER" ? x.address!.trim() : null, purpose: x.purpose?.trim() || null,
        status: "TO_CHECK", holdReason: null, holdMessage: null, holdAt: null, rejectedReason: null, code: null, signedAt: null, signedBy: null, checkedAt: null, createdAt: Date.now(),
      };
      b.transcripts.push(t);
      return json(201, requestView(t, host));
    }
    if ((m = path.match(/^\/results\/me\/transcripts\/([^/]+)(\/transcript\.pdf)?$/)) && method === "GET") {
      const t = mine.find((x) => x.id === m![1]);
      if (!t) return notFound("that request");
      if (!m[2]) return json(200, requestView(t, host));
      if (t.status !== "SIGNED") return err(409, "not_signed", "Your transcript is not signed yet. You can download it once the Registry signs it.");
      return transcriptPdf(t, true);
    }
    return null;
  }

  // ======== the Registry (RX)
  if (path.startsWith("/results/transcripts")) {
    if (!ctx.staff) return err(401, "signed_out", "You were signed out. Sign in again to continue.");
    if (!["REGISTRY", "ODEL_ADMIN", "ODEL_DIRECTOR", "MANAGEMENT"].includes(role ?? "")) return forbidden();
    if (!isOn(opts.tenantId, "TRANSCRIPTS")) return featureOff("Transcripts");
    if (path === "/results/transcripts" && method === "GET") {
      const status = sp.get("status") ?? "TO_CHECK";
      const q = (sp.get("q") ?? "").trim().toLowerCase();
      const all = b.transcripts
        .filter((t) => status === "ALL" || t.status === status)
        .filter((t) => !q || `${t.name} ${t.matric} ${t.number} ${t.receiverName ?? ""}`.toLowerCase().includes(q))
        .sort((a, z) => z.createdAt - a.createdAt);
      const pg = page(all, url, 25);
      const counts = { TO_CHECK: 0, ON_HOLD: 0, SIGNED: 0, REJECTED: 0 };
      b.transcripts.forEach((t) => (counts[t.status] += 1));
      return json(200, { ...pg, items: pg.items.map(rowView), counts });
    }
    if ((m = path.match(/^\/results\/transcripts\/([^/]+)(\/(hold|release|sign|reject|transcript\.pdf))?$/))) {
      const t = b.transcripts.find((x) => x.id === m![1]);
      if (!t) return notFound("that request");
      const action = m[3];
      if (!action && method === "GET") return json(200, detailView(t, host, role));
      if (action === "transcript.pdf" && method === "GET") return t.status === "SIGNED" ? transcriptPdf(t, t.type === "STUDENT_COPY") : err(409, "not_signed", "Sign the transcript first.");
      if (method !== "POST") return null;
      if (role === "ODEL_DIRECTOR" || role === "MANAGEMENT") return readOnly();
      const x = await body<{ reason?: string; message?: string }>(ctx.req);
      if (action === "hold") {
        if (t.status !== "TO_CHECK") return err(409, "already_decided", "This request is not waiting for a check.");
        if (!(x.reason ?? "").trim()) return invalid({ reason: "Write the reason for the hold." });
        Object.assign(t, { status: "ON_HOLD", holdReason: x.reason!.trim(), holdMessage: (x.message ?? "").trim() || null, holdAt: Date.now() });
      } else if (action === "release") {
        if (t.status !== "ON_HOLD") return err(409, "not_on_hold", "This request is not on hold.");
        t.status = "TO_CHECK";
      } else if (action === "reject") {
        if (t.status === "SIGNED" || t.status === "REJECTED") return err(409, "already_decided", "This request has already been decided.");
        if (!(x.reason ?? "").trim()) return invalid({ reason: "Write why it cannot be issued. The student sees this." });
        Object.assign(t, { status: "REJECTED", rejectedReason: x.reason!.trim() });
      } else {
        if (t.status === "ON_HOLD") return err(409, "on_hold", "Release the hold first, then sign.");
        if (t.status !== "TO_CHECK") return err(409, "already_decided", "This request has already been decided.");
        const A = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
        const part = () => Array.from({ length: 4 }, () => A[Math.floor(Math.random() * A.length)]).join("");
        Object.assign(t, { status: "SIGNED", code: `TRN-${part()}-${part()}`, signedAt: Date.now(), signedBy: me });
      }
      return json(200, detailView(t, host, role));
    }
    return null;
  }

  // ======== broadsheet files (RS-09d)
  if ((m = path.match(/^\/results\/broadsheet\.(xlsx|pdf)$/)) && method === "GET") {
    if (!ctx.staff) return err(401, "signed_out", "You were signed out. Sign in again to continue.");
    const prog = u.programmes.find((p) => p.id === sp.get("programmeId"));
    const level = sp.get("level") ?? "200";
    const name = `broadsheet-${(prog?.code ?? "department").toLowerCase()}-${level}.${m[1]}`;
    const title = `Broadsheet · ${prog?.name ?? "Department"} · ${level} level · 2026/2027 · 1st semester`;
    if (m[1] === "pdf") return pdf(name, [title, "Matric number | Name | Centre | Courses | Units | GPA | CGPA | Standing", "WU/ODL/24/0153 | Adeola Okafor | Akure | CSC 201 68 B ... | 18 | 3.28 | 3.50 | Good"]);
    return xlsx(name, [["Matric number", "Name", "Centre", "Programme", "CSC 201", "CSC 203", "Units", "GPA", "CGPA", "Standing"], ["WU/ODL/24/0153", "Adeola Okafor", "Akure", prog?.code ?? "", "68 B", "61 B", 18, 3.28, 3.5, "Good"]]);
  }

  // ======== reports: assessment completion and the NUC pack (RP)
  if (path.startsWith("/reporting/")) {
    if (!ctx.staff) return err(401, "signed_out", "You were signed out. Sign in again to continue.");
    if (role === "CENTRE_COORDINATOR") return err(403, "not_your_centre", "Reports across centres are for the ODeL office. Your centre's reports are under Centre reports.");
    if (!["ODEL_DIRECTOR", "ODEL_ADMIN", "MANAGEMENT"].includes(role ?? "")) return forbidden();
    if ((m = path.match(/^\/reporting\/reports\/ASSESSMENT_COMPLETION(\/download)?$/)) && method === "GET") {
      const by = sp.get("groupBy") ?? "CENTRE";
      const title = `Assessment completion by ${by.toLowerCase()} · 2026/2027 · 1st semester · waiting for quizzes and assignments`;
      const names = by === "PROGRAMME" ? u.programmes.map((p) => p.name) : by === "LEVEL" ? ["100 level", "200 level", "300 level", "400 level"] : u.centres.map((c) => c.name);
      const rows = names.map((n, i) => [n, 120 + i * 37, null, null, null]);
      if (m[1]) {
        const fmt = sp.get("format");
        const file = `assessment-completion-by-${by.toLowerCase()}.${fmt === "pdf" ? "pdf" : "xlsx"}`;
        return fmt === "pdf" ? pdf(file, [title, ...rows.map((r) => `${r[0]} | ${r[1]} | – | – | –`)]) : xlsx(file, [["Group", "Students", "With coursework set", "Completed %", "Not started"], ...rows.map((r) => r.map((v) => v ?? "–"))]);
      }
      return json(200, { type: "ASSESSMENT_COMPLETION", title, columns: [{ key: "group", label: by === "PROGRAMME" ? "Programme" : by === "LEVEL" ? "Level" : "Centre" }, { key: "students", label: "Students" }, { key: "set", label: "With coursework set" }, { key: "completed", label: "Completed %" }, { key: "notStarted", label: "Not started" }], rows, totals: null, rowCount: rows.length, truncated: false, computedAt: iso(Date.now() - 6 * MIN) });
    }
    if (path === "/reporting/nuc-packs" && method === "GET") {
      const all = [...b.packs].sort((a, z) => z.builtAt - a.builtAt);
      const pg = page(all, url, 10);
      return json(200, { ...pg, items: pg.items.map((p) => ({ id: p.id, sessionLabel: p.fileName.includes("2025-2026") ? "2025/2026" : "2026/2027", semesterLabel: p.fileName.includes("2025-2026") ? "2nd semester" : "1st semester", files: p.files, sizeBytes: p.sizeBytes, builtBy: p.builtBy, builtAt: iso(p.builtAt), fileName: p.fileName })) });
    }
    const zip = (p: Pack) => new Response(new Uint8Array([0x50, 0x4b, 0x05, 0x06, ...new Array(18).fill(0)]), { status: 200, headers: { "content-type": "application/zip", "content-disposition": `attachment; filename="${p.fileName}"` } });
    if (path === "/reporting/nuc-packs" && method === "POST") {
      const p: Pack = { id: uid(), files: 23, sizeBytes: 2_104_558, builtBy: me, builtAt: Date.now(), fileName: "nuc-pack-2026-2027.zip" };
      b.packs.push(p);
      return zip(p);
    }
    if ((m = path.match(/^\/reporting\/nuc-packs\/([^/]+)\/download$/)) && method === "GET") {
      const p = b.packs.find((x) => x.id === m![1]);
      return p ? zip(p) : notFound("that pack");
    }
    return null;
  }

  // ======== centre tools (CT)
  if (!ctx.staff) return err(401, "signed_out", "You were signed out. Sign in again to continue.");
  const mineCentres = role === "CENTRE_COORDINATOR" ? (me === "Mr Femi Ola" ? ["ce-ond", "ce-ibd"] : ["ce-akr"]) : "ALL";
  const canSee = (cid: string) => mineCentres === "ALL" || mineCentres.includes(cid);
  const notYours = (cid: string) => err(403, "not_your_centre", `This is ${u.centres.find((c) => c.id === cid)?.name ?? "another centre"}. You can only see the centres you coordinate.`);
  const writer = role === "CENTRE_COORDINATOR" || role === "ODEL_ADMIN";
  const roleLabel = role === "CENTRE_COORDINATOR" ? "Centre coordinator" : role === "EXAM_OFFICER" ? "Exam officer" : role === "ODEL_DIRECTOR" ? "ODeL director" : "ODeL office";
  if (!["CENTRE_COORDINATOR", "ODEL_ADMIN", "ODEL_DIRECTOR", "EXAM_OFFICER", "MANAGEMENT"].includes(role ?? "")) return forbidden();

  // timetable and bookings
  if ((m = path.match(/^\/centre\/centres\/([^/]+)\/timetable$/)) && method === "GET") {
    const cid = m[1];
    const centre = u.centres.find((c) => c.id === cid);
    if (!centre) return notFound("that centre");
    if (!canSee(cid)) return notYours(cid);
    const want = sp.get("weekOf");
    const start = mondayOf(want && /^\d{4}-\d{2}-\d{2}$/.test(want) ? want : ymd(Date.now()));
    const from = at(start, "00:00");
    const to = from + 7 * DAY;
    const slots = slotsOf(u, b, opts.demo, cid).filter((s) => s.startsAt >= from && s.startsAt < to);
    const lab = (d: string) => `${DAYS[new Date(`${d}T12:00:00Z`).getUTCDay()]} ${Number(d.slice(8))} ${MONTHS[Number(d.slice(5, 7)) - 1]}`;
    return json(200, {
      centre: { id: cid, name: centre.name }, weekStart: start, weekEnd: addDays(start, 6), weekLabel: `${lab(start)} – ${lab(addDays(start, 6))}`, previousWeek: addDays(start, -7), nextWeek: addDays(start, 7),
      rooms: u.rooms.filter((r) => r.centreId === cid).map((r) => {
        const o = b.outOfUse.get(r.id);
        return { id: r.id, name: r.name, seats: r.seats, outOfUse: o ? { reason: o.reason, since: iso(o.since), by: o.by } : null, entries: slots.filter((s) => s.roomId === r.id).sort((a, z) => a.startsAt - z.startsAt).map((s) => ({ id: s.id, kind: s.kind, type: s.type, title: s.title, courseCode: s.courseCode, startsAt: iso(s.startsAt), endsAt: iso(s.endsAt), label: span(s.startsAt, s.endsAt), seriesId: s.seriesId })) };
      }),
      canBook: writer && canSee(cid),
    });
  }
  const clashCheck = (cid: string, roomId: string, starts: number[], len: number, ignore: string[]) => {
    const room = u.rooms.find((r) => r.id === roomId)!;
    const o = b.outOfUse.get(roomId);
    if (o) return err(409, "room_out_of_use", `${room.name} is out of use (${o.reason}). Choose another room.`);
    const slots = slotsOf(u, b, opts.demo, cid).filter((s) => !ignore.includes(s.id));
    for (const s0 of starts) {
      const hit = slots.find((s) => s.roomId === roomId && s.startsAt < s0 + len && s0 < s.endsAt);
      if (hit) {
        const free = u.rooms.filter((r) => r.centreId === cid && r.id !== roomId && !b.outOfUse.has(r.id) && !slots.some((s) => s.roomId === r.id && s.startsAt < s0 + len && s0 < s.endsAt));
        const what = hit.courseCode && !hit.title.startsWith(hit.courseCode) ? `${hit.courseCode} ${hit.title.toLowerCase()}` : hit.title;
        return err(409, "room_busy", `${room.name} has ${what} at that time (${span(hit.startsAt, hit.endsAt)}). ${free.length ? `Free instead: ${free.map((r) => r.name).join(", ")}.` : "No other room is free then: choose another time."}`, { freeRooms: free.map((r) => ({ id: r.id, name: r.name })), clashStartsAt: iso(s0) });
      }
    }
    return null;
  };
  type BookIn = { roomId?: string; type?: string; courseId?: string | null; title?: string; date?: string; startTime?: string; endTime?: string; repeatWeeks?: number };
  const checkBooking = (x: BookIn, cid: string) => {
    const f: Record<string, string> = {};
    if (!x.roomId || !u.rooms.some((r) => r.id === x.roomId && r.centreId === cid)) f.roomId = "Choose a room at this centre.";
    if (!TYPE_TEXT[x.type ?? ""] || ["TUTORIAL", "PAPER_EXAM"].includes(x.type ?? "")) f.type = "Choose what the room is for.";
    if (!(x.title ?? "").trim()) f.title = "Write a short title, like Tutors' meeting.";
    if (!x.date || !/^\d{4}-\d{2}-\d{2}$/.test(x.date)) f.date = "Choose the date.";
    else if (x.date < ymd(Date.now())) f.date = "Choose today or a later date.";
    if (!x.startTime || !x.endTime) f.endTime = "Choose the start and end times.";
    else if (x.endTime <= x.startTime) f.endTime = "The end must be after the start.";
    if (x.repeatWeeks != null && (x.repeatWeeks < 1 || x.repeatWeeks > 12)) f.repeatWeeks = "Weekly for 1 to 12 weeks.";
    return f;
  };
  if ((m = path.match(/^\/centre\/centres\/([^/]+)\/bookings$/)) && method === "POST") {
    const cid = m[1];
    if (!canSee(cid)) return notYours(cid);
    if (!writer) return readOnly();
    const x = await body<BookIn>(ctx.req);
    const f = checkBooking(x, cid);
    if (Object.keys(f).length) return invalid(f);
    const weeks = x.repeatWeeks ?? 1;
    const s0 = at(x.date!, x.startTime!);
    const len = at(x.date!, x.endTime!) - s0;
    const starts = Array.from({ length: weeks }, (_, i) => s0 + i * 7 * DAY);
    const clash = clashCheck(cid, x.roomId!, starts, len, []);
    if (clash) return clash;
    const seriesId = weeks > 1 ? uid() : null;
    const course = x.courseId ? b7For(u, opts.demo).courses.find((c) => c.id === x.courseId) : null;
    const made = starts.map((s) => ({ id: uid(), centreId: cid, roomId: x.roomId!, type: x.type!, courseId: x.courseId ?? null, courseCode: course?.code ?? null, title: x.title!.trim(), startsAt: s, endsAt: s + len, seriesId, status: "SCHEDULED" as const, cancelReason: null }));
    b.bookings.push(...made);
    const room = u.rooms.find((r) => r.id === x.roomId)!;
    return json(201, { bookings: made.map((x2) => bookingView(u, x2)), message: weeks > 1 ? `${room.name} booked for ${weeks} weeks` : `${room.name} booked · ${span(made[0].startsAt, made[0].endsAt)}` });
  }
  if ((m = path.match(/^\/centre\/bookings\/([^/]+)(\/cancel)?$/))) {
    const x0 = b.bookings.find((x) => x.id === m![1]);
    if (!x0) return notFound("that booking");
    if (!canSee(x0.centreId)) return notYours(x0.centreId);
    if (!writer) return readOnly();
    if (m[2] && method === "POST") {
      const x = await body<{ reason?: string; series?: boolean }>(ctx.req);
      if (!(x.reason ?? "").trim()) return invalid({ reason: "Write why it is cancelled." });
      const which = x.series && x0.seriesId ? b.bookings.filter((y) => y.seriesId === x0.seriesId && y.startsAt >= x0.startsAt && y.status === "SCHEDULED") : [x0];
      which.forEach((y) => Object.assign(y, { status: "CANCELLED", cancelReason: x.reason!.trim() }));
      return json(200, { cancelled: which.length, message: which.length === 1 ? "Booking cancelled" : `${which.length} bookings cancelled` });
    }
    if (!m[2] && method === "PUT") {
      const x = await body<BookIn>(ctx.req);
      const f = checkBooking({ ...x, type: x.type ?? x0.type, title: x.title ?? x0.title }, x0.centreId);
      if (Object.keys(f).length) return invalid(f);
      const s0 = at(x.date!, x.startTime!);
      const len = at(x.date!, x.endTime!) - s0;
      const clash = clashCheck(x0.centreId, x.roomId!, [s0], len, [x0.id]);
      if (clash) return clash;
      Object.assign(x0, { roomId: x.roomId, startsAt: s0, endsAt: s0 + len, title: (x.title ?? x0.title).trim(), type: x.type ?? x0.type });
      return json(200, { ...bookingView(u, x0), message: `Moved to ${span(x0.startsAt, x0.endsAt)}` });
    }
    return null;
  }
  if ((m = path.match(/^\/centre\/centres\/([^/]+)\/rooms\/([^/]+)\/(out-of-use|back-in-use)$/)) && method === "POST") {
    const [, cid, roomId, what] = m;
    if (!canSee(cid)) return notYours(cid);
    if (!writer) return readOnly();
    const room = u.rooms.find((r) => r.id === roomId && r.centreId === cid);
    if (!room) return notFound("that room");
    if (what === "out-of-use") {
      const x = await body<{ reason?: string }>(ctx.req);
      if (!(x.reason ?? "").trim()) return invalid({ reason: "Write why the room cannot be used, like The roof is leaking." });
      b.outOfUse.set(roomId, { reason: x.reason!.trim(), since: Date.now(), by: me });
      return json(200, { room: { id: room.id, name: room.name }, outOfUse: { reason: x.reason!.trim(), since: iso(Date.now()), by: me }, message: `${room.name} is out of use · nothing new can be booked there` });
    }
    b.outOfUse.delete(roomId);
    return json(200, { room: { id: room.id, name: room.name }, outOfUse: null, message: `${room.name} is back in use` });
  }

  // issues
  if (((m = path.match(/^\/centre\/centres\/([^/]+)\/issues$/)) && method === "GET") || (path === "/centre/issues" && method === "GET")) {
    const cid = m?.[1] ?? sp.get("centreId") ?? "";
    if (cid && !canSee(cid)) return notYours(cid);
    const status = sp.get("status") ?? "ACTIVE";
    const q = (sp.get("q") ?? "").trim().toLowerCase();
    const scope = b.issues.filter((x) => (cid ? x.centreId === cid : canSee(x.centreId)));
    const all = scope
      .filter((x) => (status === "ACTIVE" ? x.status !== "RESOLVED" : status === "ALL" ? true : x.status === status))
      .filter((x) => sp.get("affectsExams") !== "true" || x.affectsExams)
      .filter((x) => !q || `${x.title} ${x.description} ${x.assignedTo ?? ""}`.toLowerCase().includes(q))
      .sort((a, z) => z.updatedAt - a.updatedAt);
    const pg = page(all, url, 25);
    const counts = { OPEN: 0, ASSIGNED: 0, RESOLVED: 0 };
    scope.forEach((x) => (counts[x.status] += 1));
    return json(200, { ...pg, items: pg.items.map((x) => issueRow(u, x)), counts });
  }
  if ((m = path.match(/^\/centre\/centres\/([^/]+)\/issues$/)) && method === "POST") {
    const cid = m[1];
    if (!canSee(cid)) return notYours(cid);
    if (!writer) return role === "MANAGEMENT" || role === "ODEL_DIRECTOR" ? readOnly() : forbidden();
    const x = await body<{ type?: string; title?: string; description?: string; roomId?: string | null; affectsExams?: boolean }>(ctx.req);
    const f: Record<string, string> = {};
    if (!ISSUE_TYPE[x.type ?? ""]) f.type = "Choose what kind of issue it is.";
    if (!(x.title ?? "").trim()) f.title = "Write a short title, like Generator down since morning.";
    if (Object.keys(f).length) return invalid(f);
    const now = Date.now();
    const issue: Issue = { id: uid(), centreId: cid, type: x.type!, title: x.title!.trim(), description: (x.description ?? "").trim(), roomId: x.roomId || null, affectsExams: !!x.affectsExams, status: "OPEN", assignedTo: null, loggedBy: me, createdAt: now, updatedAt: now, history: [{ at: now, by: me, byRole: roleLabel, statusFrom: null, statusTo: "OPEN", assignedTo: null, note: (x.description ?? "").trim() || null }] };
    b.issues.push(issue);
    return json(201, { issue: issueRow(u, issue), description: issue.description, history: issue.history.map((h) => ({ ...h, at: iso(h.at) })), canUpdate: true });
  }
  if ((m = path.match(/^\/centre\/issues\/([^/]+)(\/updates)?$/))) {
    const x0 = b.issues.find((x) => x.id === m![1]);
    if (!x0) return notFound("that issue");
    if (!canSee(x0.centreId)) return notYours(x0.centreId);
    const canUpdate = role !== "MANAGEMENT";
    const view = () => ({ issue: issueRow(u, x0), description: x0.description, history: x0.history.map((h) => ({ ...h, at: iso(h.at) })), canUpdate });
    if (!m[2] && method === "GET") return json(200, view());
    if (!(m[2] && method === "POST")) return null;
    if (!canUpdate) return readOnly();
    const x = await body<{ note?: string; status?: string; assignedTo?: string }>(ctx.req);
    const to = (x.status as Issue["status"] | undefined) ?? x0.status;
    if (!(x.note ?? "").trim() && to === x0.status) return invalid({ note: "Write what has changed." });
    if (to === "ASSIGNED" && !(x.assignedTo ?? x0.assignedTo ?? "").trim()) return invalid({ assignedTo: "Write who is fixing it, like Mr Tunde (electrician)." });
    if (x0.status === "RESOLVED" && to === "ASSIGNED") return err(409, "resolved", "This issue is resolved. Reopen it first, then assign it.");
    const from = x0.status;
    x0.status = to;
    if (to === "ASSIGNED") x0.assignedTo = (x.assignedTo ?? x0.assignedTo)!.trim();
    x0.updatedAt = Date.now();
    x0.history.push({ at: x0.updatedAt, by: me, byRole: roleLabel, statusFrom: from === to ? null : from, statusTo: from === to ? null : to, assignedTo: to === "ASSIGNED" ? x0.assignedTo : null, note: (x.note ?? "").trim() || null });
    return json(200, view());
  }
  return null;
}

// ---------------------------------------------------------------- provider console (/platform/**)
interface SView {
  id: string;
  account: (typeof ACCOUNTS)[number];
  reason: string;
  ticket: string;
  startedBy: string;
  startedAt: number;
  expiresAt: number;
  endedAt: number | null;
}
const ACCOUNTS = [
  { id: "acc-adeola", fullName: "Adeola Okafor", email: "adeola.okafor@gmail.com", matricNumber: "WU/ODL/24/0153", kind: "STUDENT", status: "ACTIVE", uni: "wesley", roles: [{ role: "STUDENT", label: "Student", scope: "B.Sc. Computer Science · 200 level" }] },
  { id: "acc-adeyemi", fullName: "Adeyemi Bankole", email: "adeyemi.bankole@yahoo.com", matricNumber: "WU/ODL/24/0071", kind: "STUDENT", status: "ACTIVE", uni: "wesley", roles: [{ role: "STUDENT", label: "Student", scope: "B.Sc. Accounting · 200 level" }] },
  { id: "acc-bisi", fullName: "Mrs Bisi Ade", email: "b.ade@wesleyuni.edu.ng", matricNumber: null, kind: "STAFF", status: "ACTIVE", uni: "wesley", roles: [{ role: "CENTRE_COORDINATOR", label: "Centre coordinator", scope: "Akure Study Centre" }] },
  { id: "acc-kayode", fullName: "Kayode Ojo", email: "k.ojo@wesleyuni.edu.ng", matricNumber: null, kind: "STAFF", status: "ACTIVE", uni: "wesley", roles: [{ role: "EXAM_OFFICER", label: "Exam officer", scope: "University" }] },
  { id: "acc-adebisi", fullName: "Adebisi Olatunji", email: "a.olatunji@ajayicrowther.edu.ng", matricNumber: "ACU/ODL/24/0012", kind: "STUDENT", status: "ACTIVE", uni: "ajayi", roles: [{ role: "STUDENT", label: "Student", scope: "B.Sc. Economics · 100 level" }] },
] as const;
const gs = globalThis as unknown as { __odelB10Views?: SView[] };

export async function b10PlatformRoute(req: Request, path: string, method: string, url: URL, tenants: { id: string; name: string; host: string | null }[], me: string, audit: (tenantId: string, action: string, summary: string) => void): Promise<Response | null> {
  const sp = url.searchParams;
  let m: RegExpMatchArray | null;
  const tenantOf = (host: string) => tenants.find((t) => t.host === host) ?? { id: "", name: "Wesley University", host };

  // feature switches (SA-07)
  if ((m = path.match(/^\/platform\/tenants\/([^/]+)\/features(\/([A-Z_]+))?$/))) {
    const t = tenants.find((x) => x.id === m![1]);
    if (!t) return err(404, "not_found", "We could not find that university.");
    const sw = switches(t.id);
    const view = (f: (typeof FEATURES)[number]) => {
      const s = sw.get(f.key)!;
      return { key: f.key, label: f.label, description: f.description, available: f.available, enabled: f.available && s.enabled, availabilityLabel: f.available ? null : "Not available yet", reason: s.reason, changedBy: s.by, changedAt: s.at ? iso(s.at) : null };
    };
    if (!m[2] && method === "GET") return json(200, { tenantId: t.id, university: t.name, items: FEATURES.map(view) });
    if (m[2] && method === "PUT") {
      const f = FEATURES.find((x) => x.key === m![3]);
      if (!f) return err(404, "not_found", "We could not find that feature.");
      if (!f.available) return err(409, "not_available", `${f.label} is not available yet.`);
      const x = (await req.json().catch(() => ({}))) as { enabled?: boolean; reason?: string };
      const reason = (x.reason ?? "").trim();
      if (reason.length < 5 || reason.length > 500) return invalid({ reason: "Write the reason (at least 5 characters). It goes on the university's audit trail." });
      const s = sw.get(f.key)!;
      const was = s.enabled;
      Object.assign(s, { enabled: !!x.enabled, reason, by: me, at: Date.now() });
      audit(t.id, "FEATURE_SWITCHED", `${f.label} switched ${x.enabled ? "on" : "off"} for ${t.name} (was ${was ? "on" : "off"}): ${reason}`);
      return json(200, view(f));
    }
    return null;
  }

  // platform health (SA-06)
  if (path === "/platform/health" || (path === "/platform/health/check" && method === "POST")) {
    if (method !== "GET" && path === "/platform/health") return null;
    const now = Date.now();
    const SERVICES = [["api-gateway", "Gateway"], ["identity-service", "Sign-in and accounts"], ["tenant-service", "Universities"], ["notification-service", "Email and the bell"], ["academic-service", "Academic setup"], ["student-service", "Students"], ["registration-service", "Registration"], ["payment-service", "Payments"], ["content-service", "Course content"], ["live-service", "Live classes"], ["exam-service", "Exams"], ["cbt-service", "CBT centres"], ["results-service", "Results"], ["centre-service", "Study centres"], ["reporting-service", "Reports"]];
    return json(200, {
      overall: "OK", overallLabel: "All systems working", checkedAt: iso(now - (path.endsWith("/check") ? 0 : 40_000)),
      services: SERVICES.map(([name, label], i) => ({ name, label, up: true, uptime24h: i === 7 ? 99.3 : 100, uptime30d: i === 7 ? 99.1 : 99.9 - (i % 3) / 10, responseMs: 8 + ((i * 7) % 30), lastCheckedAt: iso(now - 40_000) })),
      video: { mode: "bunny", reachable: true, message: "Bunny Stream answers." },
      payments: { mode: "paystack", reachable: true, lastWebhookAt: iso(now - 14 * MIN), lastWebhookLabel: "14 min ago", message: "Paystack answers; the last webhook came 14 min ago." },
      email: { mode: "smtp", lastSentAt: iso(now - 2 * MIN), lastSentLabel: "2 min ago", sentLast24h: 1204, failedLast24h: 3, message: "3 emails failed in the last 24 hours." },
    });
  }

  // support view (SA-08)
  if (path.startsWith("/platform/support-views")) {
    gs.__odelB10Views ??= [];
    const views = gs.__odelB10Views;
    const statusOf = (v: SView) => (v.endedAt ? "ENDED" : Date.now() >= v.expiresAt ? "EXPIRED" : "ACTIVE");
    const accountView = (a: (typeof ACCOUNTS)[number]) => {
      const t = tenantOf(a.uni);
      return { id: a.id, fullName: a.fullName, email: a.email, matricNumber: a.matricNumber, kind: a.kind, status: a.status, university: { id: t.id, name: t.name } };
    };
    const rowOfView = (v: SView) => ({ id: v.id, userId: v.account.id, userName: v.account.fullName, university: accountView(v.account).university, reason: v.reason, ticket: v.ticket, startedBy: v.startedBy, startedAt: iso(v.startedAt), expiresAt: iso(v.expiresAt), endedAt: v.endedAt ? iso(v.endedAt) : null, status: statusOf(v) });
    const full = (v: SView) => {
      const left = Math.max(0, Math.ceil((v.expiresAt - Date.now()) / MIN));
      return {
        ...rowOfView(v),
        banner: { text: `Support view of ${v.account.fullName} · read-only · ends ${time12(v.expiresAt)} · every view is logged`, endsAt: iso(v.expiresAt), endsAtLabel: time12(v.expiresAt), minutesLeft: left },
        account: { ...accountView(v.account), roles: v.account.roles, lastSignInAt: iso(Date.now() - 50 * MIN), twoStepSetUp: v.account.kind === "STAFF", lockedNow: false, consentAt: iso(Date.now() - 90 * DAY), createdAt: iso(Date.now() - 120 * DAY) },
        activity: [
          { at: iso(Date.now() - 50 * MIN), action: "STUDENT_SIGNED_IN", summary: "Signed in on Chrome (Android), app 1.4.2" },
          { at: iso(Date.now() - 48 * MIN), action: "RESULT_VIEWED", summary: "Opened MTH 202 exam review result" },
          { at: iso(Date.now() - 3 * HOUR), action: "PAYMENT_MADE", summary: "Paid the 2026/2027 platform fee (receipt WU-PF-2231)" },
          { at: iso(Date.now() - 26 * HOUR), action: "SUPPORT_TICKET", summary: "Asked the platform team why her MTH 202 result is not showing" },
        ],
      };
    };
    if (path === "/platform/support-views/accounts" && method === "GET") {
      const q = (sp.get("q") ?? "").trim().toLowerCase();
      if (q.length < 2) return invalid({ q: "Type at least 2 letters of a name, email or matric number." });
      return json(200, { items: ACCOUNTS.filter((a) => `${a.fullName} ${a.email} ${a.matricNumber ?? ""}`.toLowerCase().includes(q)).slice(0, 20).map(accountView) });
    }
    if (path === "/platform/support-views" && method === "GET") {
      const userId = sp.get("userId");
      const all = views.filter((v) => !userId || v.account.id === userId).sort((a, z) => z.startedAt - a.startedAt);
      const pg = page(all, url, 25);
      return json(200, { ...pg, items: pg.items.map(rowOfView) });
    }
    if (path === "/platform/support-views" && method === "POST") {
      const x = (await req.json().catch(() => ({}))) as { userId?: string; reason?: string; ticket?: string; minutes?: number };
      const a = ACCOUNTS.find((y) => y.id === x.userId);
      const f: Record<string, string> = {};
      if ((x.reason ?? "").trim().length < 10) f.reason = "Write why you need to look (at least 10 characters).";
      if (!(x.ticket ?? "").trim()) f.ticket = "Link the support ticket, like TK-2047.";
      if (Object.keys(f).length) return err(400, "reason_required", "A support view needs a reason and a ticket.", { fields: f });
      if (!a) return err(404, "not_found", "We could not find that account.");
      const minutes = Math.min(30, Math.max(5, x.minutes ?? 30));
      const v: SView = { id: uid(), account: a, reason: x.reason!.trim(), ticket: x.ticket!.trim(), startedBy: me, startedAt: Date.now(), expiresAt: Date.now() + minutes * MIN, endedAt: null };
      views.push(v);
      audit(tenantOf(a.uni).id, "SUPPORT_VIEW_STARTED", `${me} started a support view of ${a.fullName} (${v.ticket}): ${v.reason}`);
      return json(201, full(v));
    }
    if ((m = path.match(/^\/platform\/support-views\/([^/]+)(\/end)?$/))) {
      const v = views.find((y) => y.id === m![1]);
      if (!v) return err(404, "not_found", "We could not find that support view.");
      if (m[2] && method === "POST") {
        if (!v.endedAt) {
          v.endedAt = Math.min(Date.now(), v.expiresAt);
          audit(tenantOf(v.account.uni).id, "SUPPORT_VIEW_ENDED", `${me} ended the support view of ${v.account.fullName} (${v.ticket})`);
        }
        return json(200, rowOfView(v));
      }
      if (!m[2] && method === "GET") {
        if (statusOf(v) !== "ACTIVE") return err(410, "view_ended", `This support view ended at ${time12(v.endedAt ?? v.expiresAt)}. Start a new one with a reason if you still need to look.`);
        audit(tenantOf(v.account.uni).id, "SUPPORT_VIEW_READ", `${me} read ${v.account.fullName}'s account in a support view (${v.ticket})`);
        return json(200, full(v));
      }
    }
    return null;
  }
  if ((m = path.match(/^\/dev\/support-views\/([^/]+)\/expire$/)) && method === "POST") {
    const v = (gs.__odelB10Views ?? []).find((y) => y.id === m![1]);
    if (!v) return err(404, "not_found", "We could not find that support view.");
    v.expiresAt = Date.now() - 1000;
    return json(200, { expired: true });
  }
  return null;
}
