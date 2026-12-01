// B6 mock (ODEL_MOCK_API=1): results-service (docs/api-b6-results.md), in memory per university.
// The demo (Wesley), 2026/2027 · 1st semester: Dr Funmi Bello's CSC 201 sheet is a draft (exam scores from the CBT, coursework
// typed; Kemi Adebayo has no coursework yet and Chidinma Okeke has no exam score). The other 200L sheets (CSC 203 Dr Musa Lawal,
// CSC 205, CSC 207, GST 201, STA 201, MTH 211) and three 400L sheets wait for Senate. Once everything is published Adeola Okafor
// (WU/ODL/24/0153) has GPA 3.28 / CGPA 3.50 with STA 201 carried over; Tunde Ajayi is on probation; Ifeoma Nnaji's matric number
// WU/ODL/24/021 is not in the portal's format, so her one record is rejected until it is corrected. A change to Adeola's CSC 203
// exam (34 → 42) takes her to GPA 3.44 / CGPA 3.56.
import type { Uni } from "./b1-data";
import { pdf } from "./b2";
import { body, csvResponse, err, forbidden, invalid, json, noContent, notFound, parseCsv, readUpload, signedOut, uid, uploadTicket, type B1Ctx } from "./b1-util";

const SEM = "sem-2627-1";
const SEM_LABEL = "2026/2027 · 1st semester";
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const CODE_CHARS = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
const CA_MAX = 30;
const EXAM_MAX = 70;
type Kind = "HOD" | "FACULTY_BOARD" | "DIRECTOR" | "SENATE";
const STEP_LABEL: Record<Kind, string> = { HOD: "Head of Department", FACULTY_BOARD: "Faculty board", DIRECTOR: "ODeL director", SENATE: "Senate" };
const WITH: Record<Kind, string> = { HOD: "With the HOD", FACULTY_BOARD: "With the faculty board", DIRECTOR: "With the ODeL director", SENATE: "Waiting for Senate" };
const WHO: Record<Kind, string> = { HOD: "the HOD", FACULTY_BOARD: "the faculty board", DIRECTOR: "the ODeL director", SENATE: "Senate" };

// ---------------------------------------------------------------- Lagos labels

const lg = (t: number) => new Date(t + HOUR);
const short = (t: number) => `${lg(t).getUTCDate()} ${MONTHS[lg(t).getUTCMonth()]}`;
const long = (t: number) => `${short(t)} ${lg(t).getUTCFullYear()}`;
const time = (t: number) => {
  const d = lg(t);
  const h = d.getUTCHours();
  return `${h % 12 || 12}:${String(d.getUTCMinutes()).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;
};
const at = (t: number) => `${DAYS[lg(t).getUTCDay()]} ${short(t)} · ${time(t)}`;
const iso = (t: number) => new Date(t).toISOString();
const waiting = (since: number) => {
  const h = Math.floor((Date.now() - since) / HOUR);
  if (h < 1) return "Just now";
  if (h < 24) return `${h} hour${h === 1 ? "" : "s"}`;
  const d = Math.floor(h / 24);
  return `${d} day${d === 1 ? "" : "s"}`;
};
const r2 = (v: number) => Math.round(v * 100 + 1e-9) / 100;

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}
const code8 = () => {
  let s = "ODR-";
  for (let i = 0; i < 8; i++) {
    if (i === 4) s += "-";
    s += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  }
  return s;
};

// ---------------------------------------------------------------- grading (the 5-point default)

const BANDS: [string, number, number][] = [
  ["A", 70, 5],
  ["B", 60, 4],
  ["C", 50, 3],
  ["D", 45, 2],
  ["E", 40, 1],
  ["F", 0, 0],
];
const gradeOf = (total: number) => BANDS.find(([, from]) => total >= from)!;
const CLASSES: [string, number][] = [
  ["First class", 4.5],
  ["Second class upper", 3.5],
  ["Second class lower", 2.4],
  ["Third class", 1.5],
  ["Pass", 1.0],
];

// ---------------------------------------------------------------- state

interface Stu {
  id: string;
  matric: string;
  name: string;
  centre: string;
  level: number;
  earlier: { label: string; level: number; units: number; points: number; passed: number }[];
  /** Dev scenario for G-04 / G-04b on the student's own screens. */
  scenario?: "ELIGIBLE" | "CARRY_OVER" | null;
}
interface Row {
  sid: string;
  ca: number | null;
  exam: number | null;
  examSource: "EXAM" | "TYPED" | "NONE";
  examStatus: "SCORED" | "ABSENT" | "INCOMPLETE" | "AWAITING_THEORY" | "MARKING" | "HELD" | "NONE";
  decision: "ABSENT" | "INCOMPLETE" | null;
  /** set by a change request */
  changed: boolean;
  /** the row as it was at the last return (the API's `was`) */
  was?: { ca: number | null; exam: number | null; decision: "ABSENT" | "INCOMPLETE" | null; total: number | null; grade: string | null; at: number } | null;
}
interface Ev {
  action: string;
  step: Kind | null;
  by: string;
  at: number;
  comment: string | null;
  answer: string | null;
}
interface MSheet {
  id: string;
  code: string;
  title: string;
  units: number;
  level: number;
  lecturer: string;
  dept: string;
  status: "DRAFT" | "SUBMITTED" | "RETURNED" | "APPROVED" | "PUBLISHED";
  step: number | null;
  caSource: "TYPED" | "UPLOADED" | "COURSEWORK";
  rows: Row[];
  timeline: Ev[];
  returned: { by: string; kind: Kind; comment: string; at: number } | null;
  submittedAt: number | null;
  updatedAt: number;
}
interface CourseLine {
  sheetId: string;
  code: string;
  title: string;
  units: number;
  ca: number | null;
  exam: number | null;
  total: number | null;
  grade: string | null;
  point: number | null;
  amendedAt: number | null;
}
interface Term {
  sid: string;
  courses: CourseLine[];
  publishedAt: number;
  statements: { code: string; issuedAt: number }[];
}
interface MChange {
  id: string;
  sheetId: string;
  sid: string;
  part: "CA" | "EXAM";
  oldScore: number | null;
  newScore: number;
  reason: string;
  evidence: string;
  evidenceKey: string | null;
  status: "WAITING_HOD" | "WAITING_DIRECTOR" | "APPLIED" | "DECLINED";
  requestedBy: string;
  requestedAt: number;
  hod: { by: string; at: number } | null;
  director: { by: string; at: number } | null;
  declined: { by: string; at: number; reason: string; step: "HOD" | "DIRECTOR" } | null;
  effect: { gpaBefore: number; gpaAfter: number; cgpaBefore: number; cgpaAfter: number } | null;
  senateNoted: { minuteRef: string; at: number } | null;
}
interface MHold {
  id: string;
  sid: string;
  reason: "CONDUCT" | "UNIVERSITY";
  note: string;
  since: number;
  by: string;
  status: "ACTIVE" | "RELEASED";
  releasedAt: number | null;
  releasedBy: string | null;
}
interface MRecord {
  id: string;
  sid: string;
  sheetId: string;
  courseCode: string;
  status: "PENDING" | "ACCEPTED" | "REJECTED" | "SENT_BY_FILE";
  reason: string | null;
  fix: string | null;
  attempts: number;
  lastAttemptAt: number;
  acceptedAt: number | null;
  log: { at: number; status: string; reason: string | null }[];
}
interface MBatch {
  id: string;
  kind: "PUBLICATION" | "CHANGE" | "RELEASE";
  createdAt: number;
  label: string;
  records: MRecord[];
}
interface MAudit {
  at: number;
  action: string;
  actor: { id: string; name: string; role: string };
  course: string | null;
  summary: string;
  old: unknown;
  new: unknown;
}
interface B6 {
  steps: Kind[];
  students: Stu[];
  sheets: MSheet[];
  depts: { id: string; name: string; facultyId: string }[];
  faculties: { id: string; name: string }[];
  uploads: Map<string, { sheetId: string; rows: { row: number; matric: string; name: string | null; ca: number | null; problem: string | null; sid: string | null }[]; confirmed: boolean }>;
  changes: MChange[];
  holds: MHold[];
  terms: Term[];
  published: { id: string; at: number; released: number; held: number; sheets: number; by: string }[];
  scheduled: { id: string; at: number; by: string } | null;
  senate: { id: string; decision: "APPROVED" | "NOT_APPROVED"; minuteRef: string; meetingOn: string; comment: string | null; recordedBy: string; at: number; sheets: number }[];
  batches: MBatch[];
  unknownCourses: string[];
  audit: MAudit[];
}

const g = globalThis as unknown as { __odelB6?: Map<Uni, B6> };

const NAMES_200: [string, string, string][] = [
  ["st-1", "Adeola Okafor", "WU/ODL/24/0153"],
  ["st-2", "Tunde Ajayi", "WU/ODL/24/0166"],
  ["st-3", "Chidinma Okeke", "WU/ODL/24/0201"],
  ["st-4", "Halima Bello", "WU/ODL/24/0215"],
  ["rs-5", "Grace Eze", "WU/ODL/24/0181"],
  ["rs-6", "Blessing Okoro", "WU/ODL/24/0158"],
  ["rs-7", "Kemi Adebayo", "WU/ODL/24/0160"],
  ["rs-8", "Ifeanyi Obi", "WU/ODL/24/0172"],
  ["rs-9", "Aisha Bello", "WU/ODL/24/0222"],
  ["rs-10", "Chidi Nwosu", "WU/ODL/24/0174"],
  ["rs-11", "Musa Ibrahim", "WU/ODL/24/0176"],
  ["rs-12", "Tolu Akinwale", "WU/ODL/24/0178"],
  ["rs-13", "Ngozi Umeh", "WU/ODL/24/0183"],
  ["rs-14", "Yusuf Garba", "WU/ODL/24/0185"],
  ["rs-15", "Funke Olatunji", "WU/ODL/24/0187"],
  ["rs-16", "Emeka Nnaji", "WU/ODL/24/0189"],
  ["rs-17", "Zainab Lawal", "WU/ODL/24/0191"],
  ["rs-18", "Amaka Obi", "WU/ODL/24/0193"],
  ["rs-19", "Bola Ogunleye", "WU/ODL/24/0195"],
  ["rs-20", "Hauwa Sani", "WU/ODL/24/0197"],
  ["rs-21", "Chinedu Eze", "WU/ODL/24/0199"],
  ["rs-22", "Ruth Bassey", "WU/ODL/24/0203"],
  ["rs-23", "Kunle Adeniyi", "WU/ODL/24/0205"],
  ["rs-24", "Hadiza Musa", "WU/ODL/24/0207"],
  ["rs-25", "Ibrahim Danladi", "WU/ODL/24/0209"],
  ["rs-26", "Femi Oladipo", "WU/ODL/24/0211"],
  ["rs-27", "Uche Okonkwo", "WU/ODL/24/0213"],
  ["rs-28", "Rukayat Bello", "WU/ODL/24/0217"],
  ["rs-29", "Gbenga Ojo", "WU/ODL/24/0219"],
  ["rs-30", "Ese Omoregie", "WU/ODL/24/0224"],
];
const CENTRES = ["Akure Study Centre", "Ondo (main campus)", "Lagos (Ikeja) Study Centre", "Ibadan Study Centre", "Abuja Study Centre"];
const NAMES_400: [string, string, string][] = [
  ["fy-1", "Olumide Bakare", "WU/ODL/21/0042"],
  ["fy-2", "Nneka Chukwu", "WU/ODL/21/0047"],
  ["fy-3", "Segun Alabi", "WU/ODL/21/0051"],
  ["fy-4", "Fatima Abubakar", "WU/ODL/21/0058"],
  ["fy-5", "Tobi Adewumi", "WU/ODL/21/0063"],
  ["fy-6", "Joy Ekpo", "WU/ODL/21/0069"],
];

/** Fixed rows for the journey's people: [ca, exam] per course. */
const FIXED: Record<string, Record<string, [number, number]>> = {
  "st-1": { "CSC 201": [24, 48], "CSC 203": [21, 34], "CSC 205": [18, 44], "CSC 207": [25, 50], "GST 201": [26, 48], "STA 201": [12, 20], "MTH 211": [14, 28] },
  "st-2": { "CSC 201": [12, 30], "CSC 203": [13, 29], "CSC 205": [15, 31], "CSC 207": [10, 20], "GST 201": [14, 28], "STA 201": [12, 30], "MTH 211": [9, 21] },
};

function seed(demo: boolean): B6 {
  const now = Date.now();
  const b: B6 = {
    steps: ["HOD", "FACULTY_BOARD", "DIRECTOR", "SENATE"],
    students: [],
    sheets: [],
    depts: [
      { id: "d-csc", name: "Computer Science", facultyId: "f-sci" },
      { id: "d-mth", name: "Mathematics", facultyId: "f-sci" },
    ],
    faculties: [{ id: "f-sci", name: "Faculty of Science" }],
    uploads: new Map(),
    changes: [],
    holds: [],
    terms: [],
    published: [],
    scheduled: null,
    senate: [],
    batches: [],
    unknownCourses: [],
    audit: [],
  };
  if (!demo) return b;
  NAMES_200.forEach(([id, name, matric], i) => {
    const h = hash(name);
    const e1 = id === "st-1" ? 68 : id === "st-2" ? 20 : 50 + (h % 22);
    const e2 = id === "st-1" ? 62 : id === "st-2" ? 17 : 48 + ((h >> 5) % 24);
    b.students.push({
      id,
      matric,
      name,
      centre: id === "st-3" ? CENTRES[1] : id === "st-4" ? CENTRES[2] : CENTRES[i % 5 === 1 ? 1 : i % 5],
      level: 200,
      earlier: [
        { label: "2025/2026 · 1st semester", level: 100, units: 18, points: e1, passed: id === "st-2" ? 12 : 18 },
        { label: "2025/2026 · 2nd semester", level: 100, units: 18, points: e2, passed: id === "st-2" ? 12 : 18 },
      ],
    });
  });
  b.students.push({ id: "rs-31", matric: "WU/ODL/24/021", name: "Ifeoma Nnaji", centre: CENTRES[0], level: 300, earlier: [{ label: "2025/2026 · 2nd semester", level: 200, units: 18, points: 54, passed: 15 }] });
  NAMES_400.forEach(([id, name, matric], i) => {
    const earlier = [];
    for (let k = 0; k < 6; k++) earlier.push({ label: `${2021 + Math.floor(k / 2)}/${2022 + Math.floor(k / 2)} · ${k % 2 ? "2nd" : "1st"} semester`, level: 100 + Math.floor(k / 2) * 100, units: 18, points: 52 + ((hash(name) >> k) % 30) + (i === 0 ? 10 : 0), passed: i === 3 && k === 5 ? 15 : 18 });
    b.students.push({ id, matric, name, centre: CENTRES[i % 5], level: 400, earlier });
  });

  const sheet = (code: string, title: string, units: number, level: number, lecturer: string, dept: string, who: string[]): MSheet => {
    const rows: Row[] = who.map((sid) => {
      const fx = FIXED[sid]?.[code];
      const h = hash(sid + code);
      const ca = fx ? fx[0] : level === 400 ? 18 + (h % 10) : 12 + (h % 15);
      const exam = fx ? fx[1] : level === 400 ? 40 + ((h >> 4) % 25) : 26 + ((h >> 4) % 36);
      return { sid, ca, exam, examSource: "EXAM", examStatus: "SCORED", decision: null, changed: false };
    });
    return { id: `sh-${code.replace(" ", "").toLowerCase()}`, code, title, units, level, lecturer, dept, status: "DRAFT", step: null, caSource: "TYPED", rows, timeline: [], returned: null, submittedAt: null, updatedAt: now };
  };
  const two = NAMES_200.map(([id]) => id);
  const csc201 = sheet("CSC 201", "Data Structures and Algorithms", 3, 200, "Dr Funmi Bello", "d-csc", [...two, "rs-31"]);
  // Kemi Adebayo: given more time for Assignment 2, no coursework yet; Chidinma Okeke missed the CBT (absent).
  csc201.rows.find((r) => r.sid === "rs-7")!.ca = null;
  Object.assign(csc201.rows.find((r) => r.sid === "st-3")!, { exam: null, examSource: "NONE", examStatus: "ABSENT" });
  b.sheets.push(csc201);
  const atSenate: MSheet[] = [
    sheet("CSC 203", "Computer Architecture", 3, 200, "Dr Musa Lawal", "d-csc", two),
    sheet("CSC 205", "Discrete Mathematics", 2, 200, "Dr Yemi Ogunleye", "d-csc", two),
    sheet("CSC 207", "Operating Systems I", 3, 200, "Prof. Kehinde Adeyemi", "d-csc", two),
    sheet("GST 201", "Entrepreneurship Studies", 2, 200, "Mrs Ronke Ojo", "d-csc", two),
    sheet("STA 201", "Statistics for Scientists", 3, 200, "Dr Ngozi Eze", "d-mth", two),
    sheet("MTH 211", "Linear Algebra I", 2, 200, "Dr Ibrahim Sule", "d-mth", two),
  ];
  const fy = NAMES_400.map(([id]) => id);
  atSenate.push(sheet("CSC 401", "Software Engineering", 4, 400, "Prof. Kehinde Adeyemi", "d-csc", fy), sheet("CSC 403", "Computer Networks", 4, 400, "Dr Musa Lawal", "d-csc", fy), sheet("CSC 499", "Project", 4, 400, "Dr Yemi Ogunleye", "d-csc", fy));
  // Joy Ekpo fails her project (a carry-over: not eligible to graduate).
  Object.assign(atSenate.find((s) => s.code === "CSC 499")!.rows.find((r) => r.sid === "fy-6")!, { ca: 10, exam: 22 });
  const sub = now - 40 * DAY;
  for (const s of atSenate) {
    s.status = "SUBMITTED";
    s.step = 3;
    s.submittedAt = sub;
    s.updatedAt = now - 9 * DAY;
    s.timeline = [
      { action: "SUBMITTED", step: null, by: s.lecturer, at: sub, comment: null, answer: null },
      { action: "APPROVED", step: "HOD", by: s.dept === "d-csc" ? "Prof. Kehinde Adeyemi" : "Dr Bola Akande", at: sub + 4 * DAY, comment: null, answer: null },
      { action: "APPROVED", step: "FACULTY_BOARD", by: "Prof. Aisha Lawal", at: sub + 10 * DAY, comment: null, answer: null },
      { action: "APPROVED", step: "DIRECTOR", by: "Dr Ronke Afolabi", at: sub + 31 * DAY, comment: null, answer: null },
    ];
  }
  b.sheets.push(...atSenate);
  // Two holds the ODeL office already placed: an exam conduct case and the university's request.
  b.holds.push(
    { id: uid(), sid: "rs-5", reason: "CONDUCT", note: "MTH 211 online exam · with the misconduct panel", since: now - 6 * DAY, by: "Dr Ronke Afolabi", status: "ACTIVE", releasedAt: null, releasedBy: null },
    { id: uid(), sid: "rs-14", reason: "UNIVERSITY", note: "On the Bursary's list of 2 Jul: school fees owed to the university", since: now - 3 * DAY, by: "Dr Ronke Afolabi", status: "ACTIVE", releasedAt: null, releasedBy: null },
  );
  b.audit.push({ at: sub, action: "RESULTS_SUBMITTED", actor: { id: "p-lawal", name: "Dr Musa Lawal", role: "LECTURER" }, course: "CSC 203", summary: "Dr Musa Lawal submitted CSC 203", old: null, new: { status: "SUBMITTED" } });
  b.audit.unshift({ at: sub + 31 * DAY, action: "RESULTS_APPROVED", actor: { id: "p-afolabi-r", name: "Dr Ronke Afolabi", role: "ODEL_DIRECTOR" }, course: "CSC 203", summary: "Dr Ronke Afolabi approved CSC 203 (ODeL director)", old: { step: "DIRECTOR" }, new: { step: "SENATE" } });
  return b;
}

export function b6For(u: Uni, demo: boolean): B6 {
  if (!g.__odelB6) g.__odelB6 = new Map();
  let b = g.__odelB6.get(u);
  if (!b) {
    b = seed(demo);
    g.__odelB6.set(u, b);
  }
  return b;
}

// ---------------------------------------------------------------- computation

const stu = (b: B6, sid: string) => b.students.find((s) => s.id === sid);

/** B8: typing or uploading coursework while it comes from Assessments. */
const caFromAssessments = (sh: MSheet) =>
  err(409, "ca_from_assessments", `Coursework on ${sh.code} comes from Assessments. To type or upload it here instead, change the coursework source to Typed first.`);

/** B8's hook (PUT /internal/results/ca): the gradebook's CA for each student, source COURSEWORK. */
export function applyCoursework(u: Uni, demo: boolean, courseCode: string, items: { studentId: string; score: number }[]): { ok: true; applied: number; skipped: number } | { ok: false } {
  const b = b6For(u, demo);
  const sh = b.sheets.find((s) => s.code === courseCode);
  if (!sh) return { ok: true, applied: 0, skipped: items.length };
  if (sh.status !== "DRAFT" && sh.status !== "RETURNED") return { ok: false };
  let applied = 0;
  for (const item of items) {
    const row = sh.rows.find((r) => r.sid === item.studentId);
    if (!row) continue;
    row.ca = item.score;
    if (row.ca != null && row.exam != null) row.decision = null;
    applied++;
  }
  sh.caSource = "COURSEWORK";
  sh.updatedAt = Date.now();
  return { ok: true, applied, skipped: items.length - applied };
}

/** The class list of a 200-level course (B8 uses the same students as the score sheets). */
export function classList(u: Uni, demo: boolean): { id: string; name: string; matric: string; centre: string }[] {
  return b6For(u, demo)
    .students.filter((s) => s.level === 200)
    .map((s) => ({ id: s.id, name: s.name, matric: s.matric, centre: s.centre }));
}
const deptOf = (b: B6, id: string) => b.depts.find((d) => d.id === id)!;
const facOf = (b: B6, id: string) => b.faculties.find((f) => f.id === deptOf(b, id).facultyId)!;

function computeRow(r: Row) {
  const missing: ("CA" | "EXAM")[] = [];
  if (r.ca == null) missing.push("CA");
  if (r.exam == null) missing.push("EXAM");
  let total: number | null = null;
  let grade: string | null = null;
  let point: number | null = null;
  if (!missing.length || r.decision === "ABSENT") {
    total = Math.round((r.ca ?? 0) + (r.exam ?? 0));
    const gr = gradeOf(total);
    grade = gr[0];
    point = gr[2];
  } else if (r.decision === "INCOMPLETE") grade = "I";
  const flag = !missing.length
    ? null
    : r.decision === "ABSENT"
      ? "Absent without a reason: 0 for the missing part"
      : r.decision === "INCOMPLETE"
        ? "Incomplete (I): not counted in GPA"
        : missing.includes("EXAM")
          ? r.examStatus === "ABSENT"
            ? "Absent from the exam"
            : r.examStatus === "HELD"
              ? "Exam held for a proctoring review"
              : "Exam score missing"
          : "No coursework";
  return { missing, total, grade, point, flag };
}

/** Changed since the last return: coursework, exam, decision, total or grade differ from the snapshot. */
function sinceReturn(r: Row) {
  const w = r.was;
  if (!w) return null;
  const c = computeRow(r);
  const same = w.ca === r.ca && w.exam === r.exam && w.decision === r.decision && w.total === (c.total ?? null) && w.grade === (c.grade ?? null);
  return same ? null : w;
}

function rowView(b: B6, r: Row) {
  const s = stu(b, r.sid)!;
  const c = computeRow(r);
  const w = sinceReturn(r);
  return {
    studentId: s.id,
    matricNumber: s.matric,
    fullName: s.name,
    centre: s.centre,
    programme: "BSC-CSC-ODL",
    ...(r.ca != null ? { ca: r.ca } : {}),
    caMax: CA_MAX,
    ...(r.exam != null ? { exam: r.exam } : {}),
    examMax: EXAM_MAX,
    examSource: r.examSource,
    examStatus: r.examStatus,
    ...(c.total != null ? { total: c.total } : {}),
    ...(c.grade ? { grade: c.grade } : {}),
    ...(c.point != null ? { point: c.point } : {}),
    ...(r.decision ? { decision: r.decision } : {}),
    missing: c.missing,
    ...(c.flag ? { flag: c.flag } : {}),
    changed: r.changed || !!w,
    ...(w ? { was: { ...(w.ca != null ? { ca: w.ca } : {}), ...(w.exam != null ? { exam: w.exam } : {}), ...(w.total != null ? { total: w.total } : {}), ...(w.grade ? { grade: w.grade } : {}), ...(w.decision ? { decision: w.decision } : {}), at: iso(w.at) } } : {}),
  };
}

function stats(rows: Row[]) {
  const cs = rows.map(computeRow);
  const counted = cs.filter((c) => c.point != null);
  const passed = counted.filter((c) => (c.point ?? 0) > 0).length;
  const passRate = counted.length ? Math.round((passed / counted.length) * 100) : null;
  const grades = ["A", "B", "C", "D", "E", "F", "I"].map((g) => ({ grade: g, count: cs.filter((c) => c.grade === g).length })).filter((x) => x.count || x.grade !== "I");
  const avg = counted.length ? Math.round((counted.reduce((a, c) => a + (c.total ?? 0), 0) / counted.length) * 10) / 10 : null;
  return {
    students: rows.length,
    complete: cs.filter((c) => c.grade).length,
    missing: cs.filter((c) => c.missing.length && !c.grade).length,
    ...(passRate != null ? { passRate } : {}),
    passed,
    ...(avg != null ? { average: avg } : {}),
    grades,
    label: counted.length ? `${passed} of ${counted.length} passed (${passRate}%)` : "No grades yet",
  };
}

function statusLabel(b: B6, s: MSheet) {
  if (s.status === "DRAFT") return "Draft";
  if (s.status === "SUBMITTED") return WITH[b.steps[s.step ?? 0]];
  if (s.status === "RETURNED") return `Returned by ${WHO[s.returned?.kind ?? "HOD"]}`;
  if (s.status === "APPROVED") return b.steps.includes("SENATE") ? "Approved by Senate · ready to publish" : "Approved · ready to publish";
  return "Published";
}

function evLabel(e: Ev) {
  const w = short(e.at);
  switch (e.action) {
    case "SUBMITTED":
      return `Submitted by ${e.by} · ${w}`;
    case "RESUBMITTED":
      return `Resubmitted by ${e.by} · ${w}`;
    case "RETURNED":
      return `Returned by ${e.by} (${STEP_LABEL[e.step ?? "HOD"]}) · ${w}`;
    case "APPROVED":
      return `Approved by ${e.by} (${STEP_LABEL[e.step ?? "HOD"]}) · ${w}`;
    case "SENATE_APPROVED":
      return `Senate approved (recorded by ${e.by}) · ${w}`;
    case "SENATE_NOT_APPROVED":
      return `Senate did not approve (recorded by ${e.by}) · ${w}`;
    case "PUBLISHED":
      return `Published by ${e.by} · ${w}`;
    default:
      return `Score changed by request · ${w}`;
  }
}

type Who = { name: string; role: string; id: string };
const who = (ctx: B1Ctx): Who => ({ name: ctx.staff?.fullName ?? "", role: ctx.staff?.role ?? "", id: ctx.staff?.id ?? "" });

function sees(b: B6, w: Who, s: MSheet) {
  if (["ODEL_DIRECTOR", "ODEL_ADMIN", "REGISTRY", "MANAGEMENT"].includes(w.role)) return true;
  if (w.role === "LECTURER") return s.lecturer === w.name;
  if (w.role === "HOD") return s.dept === "d-csc";
  if (w.role === "DEAN") return deptOf(b, s.dept).facultyId === "f-sci";
  return false;
}
const stepOf = (role: string): Kind | null => (role === "HOD" ? "HOD" : role === "DEAN" ? "FACULTY_BOARD" : role === "ODEL_DIRECTOR" ? "DIRECTOR" : role === "REGISTRY" || role === "ODEL_ADMIN" ? "SENATE" : null);
const atStep = (b: B6, s: MSheet) => (s.status === "SUBMITTED" && s.step != null ? b.steps[s.step] : null);

function sheetView(b: B6, w: Who, s: MSheet) {
  const d = deptOf(b, s.dept);
  const f = facOf(b, s.dept);
  const editable = (s.status === "DRAFT" || s.status === "RETURNED") && w.role === "LECTURER" && s.lecturer === w.name;
  const st = stats(s.rows);
  const kind = atStep(b, s);
  const mineStep = kind && stepOf(w.role) === kind && kind !== "SENATE";
  return {
    id: s.id,
    course: { id: `c-${s.code.replace(" ", "").toLowerCase()}`, code: s.code, title: s.title, units: s.units, level: s.level },
    semester: { id: SEM, label: SEM_LABEL },
    lecturer: { id: `p-${hash(s.lecturer)}`, fullName: s.lecturer },
    department: { id: d.id, name: d.name },
    faculty: { id: f.id, name: f.name },
    status: s.status,
    statusLabel: statusLabel(b, s),
    ...(s.status === "SUBMITTED" && s.step != null ? { step: { index: s.step, kind: b.steps[s.step], label: WITH[b.steps[s.step]] } } : {}),
    caSource: s.caSource,
    caSourceLabel: s.caSource === "COURSEWORK" ? "From assessments" : s.caSource === "UPLOADED" ? "Uploaded" : "Typed",
    weights: { ca: CA_MAX, exam: EXAM_MAX, label: `coursework out of ${CA_MAX} + exam out of ${EXAM_MAX}` },
    rows: s.rows.map((r) => rowView(b, r)).sort((x, y) => x.matricNumber.localeCompare(y.matricNumber)),
    stats: st,
    timeline: s.timeline.map((e) => ({ action: e.action, ...(e.step ? { step: e.step } : {}), by: e.by, at: iso(e.at), label: evLabel(e), ...(e.comment ? { comment: e.comment } : {}), ...(e.answer ? { answer: e.answer } : {}) })),
    ...(s.returned ? { returned: { by: s.returned.by, stepLabel: WHO[s.returned.kind], comment: s.returned.comment, at: iso(s.returned.at) } } : {}),
    can: {
      edit: editable,
      submit: editable && st.missing === 0,
      approve: !!mineStep,
      return: !!mineStep,
      requestChange: w.role === "LECTURER" && s.lecturer === w.name && ["SUBMITTED", "APPROVED", "PUBLISHED"].includes(s.status),
    },
  };
}

function sheetItem(b: B6, w: Who, s: MSheet) {
  const st = stats(s.rows);
  const d = deptOf(b, s.dept);
  return {
    id: s.id,
    course: { id: `c-${s.code.replace(" ", "").toLowerCase()}`, code: s.code, title: s.title, units: s.units, level: s.level },
    lecturer: { id: `p-${hash(s.lecturer)}`, fullName: s.lecturer },
    department: { id: d.id, name: d.name },
    status: s.status,
    statusLabel: statusLabel(b, s),
    students: s.rows.length,
    caIn: s.rows.filter((r) => r.ca != null).length,
    examIn: s.rows.filter((r) => r.exam != null).length,
    missing: st.missing,
    ...(s.submittedAt ? { submittedAt: iso(s.submittedAt) } : {}),
    ...(s.status === "SUBMITTED" ? { waitingSinceLabel: waiting(s.updatedAt) } : {}),
    canEdit: (s.status === "DRAFT" || s.status === "RETURNED") && w.role === "LECTURER" && s.lecturer === w.name,
  };
}

function audit(b: B6, w: Who, action: string, course: string | null, summary: string, old: unknown = null, next: unknown = null) {
  b.audit.unshift({ at: Date.now(), action, actor: { id: w.id, name: w.name, role: w.role }, course, summary, old, new: next });
}

/** GPA and CGPA for a student: published terms (released or not) plus the earlier semesters. */
function gpaOf(lines: { units: number; point: number | null }[]) {
  const counted = lines.filter((l) => l.point != null);
  const units = counted.reduce((a, l) => a + l.units, 0);
  const points = counted.reduce((a, l) => a + l.units * (l.point ?? 0), 0);
  return { units, points, gpa: units ? r2(points / units) : null };
}
function termOf(b: B6, sid: string) {
  return b.terms.find((t) => t.sid === sid) ?? null;
}
function cgpaOf(b: B6, sid: string) {
  const s = stu(b, sid)!;
  const t = termOf(b, sid);
  const e = s.earlier.reduce((a, x) => ({ u: a.u + x.units, p: a.p + x.points }), { u: 0, p: 0 });
  const g2 = t ? gpaOf(t.courses) : { units: 0, points: 0 };
  const u = e.u + g2.units;
  return u ? r2((e.p + g2.points) / u) : null;
}
function standingOf(b: B6, sid: string) {
  const c = cgpaOf(b, sid);
  if (c == null) return "GOOD";
  if (c >= 1) return "GOOD";
  const s = stu(b, sid)!;
  const prevProb = s.earlier.length && s.earlier.slice(-2).every((_, i, arr) => {
    const upto = s.earlier.slice(0, s.earlier.length - (arr.length - 1 - i));
    const u = upto.reduce((a, x) => a + x.units, 0);
    return u && upto.reduce((a, x) => a + x.points, 0) / u < 1;
  });
  return prevProb ? "WITHDRAW" : "PROBATION";
}
const STANDING_LABEL: Record<string, string> = { GOOD: "Good standing", PROBATION: "On probation", WITHDRAW: "Advised to withdraw" };
function carryOvers(b: B6, sid: string) {
  const t = termOf(b, sid);
  return t ? t.courses.filter((c) => c.point === 0) : [];
}
function graduation(b: B6, sid: string) {
  const s = stu(b, sid)!;
  if (s.scenario === "ELIGIBLE") return { status: "ELIGIBLE", degreeClass: "Second class upper", reasons: [] as string[] };
  if (s.scenario === "CARRY_OVER") return { status: "NOT_ELIGIBLE", reasons: ["1 carry-over still outstanding (STA 201)"] };
  if (s.level < 400) return null;
  const t = termOf(b, sid);
  const passed = s.earlier.reduce((a, x) => a + x.passed, 0) + (t ? t.courses.filter((c) => (c.point ?? 0) > 0).reduce((a, c) => a + c.units, 0) : 0);
  const reasons: string[] = [];
  const co = carryOvers(b, sid).map((c) => c.code);
  const earlierCo = s.earlier.some((x) => x.passed < x.units);
  if (co.length || earlierCo) reasons.push(`${co.length + (earlierCo ? 1 : 0)} carry-over${co.length + (earlierCo ? 1 : 0) === 1 ? "" : "s"}`);
  if (passed < 120) reasons.push(`${passed} of 120 units passed`);
  if (reasons.length) return { status: "NOT_ELIGIBLE", reasons };
  const c = cgpaOf(b, sid) ?? 0;
  return { status: "ELIGIBLE", degreeClass: CLASSES.find(([, from]) => c >= from)?.[0] ?? "Pass", reasons: [] as string[] };
}

function linesFor(b: B6, sid: string, sheets: MSheet[]): CourseLine[] {
  return sheets.flatMap((s) => {
    const r = s.rows.find((x) => x.sid === sid);
    if (!r) return [];
    const c = computeRow(r);
    return [{ sheetId: s.id, code: s.code, title: s.title, units: s.units, ca: r.ca, exam: r.exam, total: c.total, grade: c.grade, point: c.point, amendedAt: null }];
  });
}
const heldNow = (b: B6, sid: string) => b.holds.some((h) => h.sid === sid && h.status === "ACTIVE");

// ---------------------------------------------------------------- publishing and the portal

function portalCheck(b: B6, s: Stu, code: string): string | null {
  if (!/^[A-Z]{2}\/[A-Z]{3}\/\d{2}\/\d{4}$/.test(s.matric)) return `Matric number ${s.matric} is not on the university portal. Correct it in Students, then retry.`;
  if (b.unknownCourses.includes(code)) return `Course ${code} is not on the portal for 2026/2027. Ask the ICT unit to add it, then retry.`;
  return null;
}
function newBatch(b: B6, kind: MBatch["kind"], label: string, items: { sid: string; sheet: MSheet }[]) {
  const t = Date.now();
  const batch: MBatch = {
    id: uid(),
    kind,
    createdAt: t,
    label,
    records: items.map(({ sid, sheet }) => {
      const reason = portalCheck(b, stu(b, sid)!, sheet.code);
      return {
        id: uid(),
        sid,
        sheetId: sheet.id,
        courseCode: sheet.code,
        status: reason ? "REJECTED" : "ACCEPTED",
        reason,
        fix: reason ? (reason.startsWith("Matric") ? "Correct the matric number in Students, then retry." : `Ask the ICT unit to add ${sheet.code} to 2026/2027, then retry.`) : null,
        attempts: 1,
        lastAttemptAt: t,
        acceptedAt: reason ? null : t,
        log: [{ at: t, status: reason ? "REJECTED" : "ACCEPTED", reason }],
      };
    }),
  };
  b.batches.unshift(batch);
  return batch;
}

function publishNow(b: B6, by: string) {
  const ready = b.sheets.filter((s) => s.status === "APPROVED");
  if (!ready.length) return null;
  const t = Date.now();
  const sids = [...new Set(ready.flatMap((s) => s.rows.map((r) => r.sid)))];
  let held = 0;
  for (const sid of sids) {
    const lines = linesFor(b, sid, ready);
    const ex = termOf(b, sid);
    if (ex) ex.courses.push(...lines);
    else b.terms.push({ sid, courses: lines, publishedAt: t, statements: [{ code: code8(), issuedAt: t }] });
    if (heldNow(b, sid)) held++;
  }
  for (const s of ready) {
    s.status = "PUBLISHED";
    s.updatedAt = t;
    s.timeline.push({ action: "PUBLISHED", step: null, by, at: t, comment: null, answer: null });
  }
  const pub = { id: uid(), at: t, released: sids.length - held, held, sheets: ready.length, by };
  b.published.unshift(pub);
  b.scheduled = null;
  newBatch(
    b,
    "PUBLICATION",
    `${SEM_LABEL} · published ${short(t)}`,
    ready.flatMap((s) => s.rows.filter((r) => !heldNow(b, r.sid)).map((r) => ({ sid: r.sid, sheet: s }))),
  );
  return pub;
}

/** The scheduled-publishing job: the mock runs it on every call. */
function runJobs(b: B6, now = Date.now()) {
  if (b.scheduled && b.scheduled.at <= now) {
    const by = b.scheduled.by;
    const p = publishNow(b, by);
    if (p) b.audit.unshift({ at: now, action: "RESULTS_PUBLISHED", actor: { id: "", name: by, role: "ODEL_DIRECTOR" }, course: null, summary: `Scheduled publishing ran: ${p.released} released, ${p.held} held`, old: null, new: { released: p.released } });
    b.scheduled = null;
    return p ? 1 : 0;
  }
  return 0;
}

// ---------------------------------------------------------------- changes

function changeView(b: B6, c: MChange) {
  const s = b.sheets.find((x) => x.id === c.sheetId)!;
  const st = stu(b, c.sid)!;
  const r = s.rows.find((x) => x.sid === c.sid)!;
  const otherPart = c.part === "CA" ? r.exam : r.ca;
  const set = (score: number | null) => {
    const total = Math.round((score ?? 0) + (otherPart ?? 0));
    const gr = gradeOf(total);
    return { ...(score != null ? { score } : {}), total, grade: gr[0], point: gr[2] };
  };
  const label = { WAITING_HOD: "Waiting for the HOD", WAITING_DIRECTOR: "Waiting for the ODeL director", APPLIED: c.senateNoted ? "Applied · noted by Senate" : "Applied · waiting for Senate to note", DECLINED: `Declined by ${c.declined?.step === "DIRECTOR" ? "the ODeL director" : "the HOD"}` }[c.status];
  return {
    id: c.id,
    sheetId: c.sheetId,
    course: { id: `c-${s.code.replace(" ", "").toLowerCase()}`, code: s.code, title: s.title, units: s.units, level: s.level },
    student: { id: st.id, matricNumber: st.matric, fullName: st.name },
    part: c.part,
    old: set(c.oldScore),
    new: set(c.newScore),
    reason: c.reason,
    evidence: c.evidence,
    ...(c.evidenceKey ? { evidenceUrl: `/api/v1/dev/storage/${c.evidenceKey}?sig=mock` } : {}),
    status: c.status,
    statusLabel: label,
    requestedBy: c.requestedBy,
    requestedAt: iso(c.requestedAt),
    ...(c.hod ? { hod: { by: c.hod.by, at: iso(c.hod.at), label: `Approved by ${c.hod.by} · ${short(c.hod.at)}` } } : {}),
    ...(c.director ? { director: { by: c.director.by, at: iso(c.director.at), label: `Signed off by ${c.director.by} · ${short(c.director.at)}` } } : {}),
    ...(c.declined ? { declined: { by: c.declined.by, at: iso(c.declined.at), reason: c.declined.reason, step: c.declined.step } } : {}),
    ...(c.effect ? { effect: c.effect } : {}),
    ...(c.senateNoted ? { senateNoted: { minuteRef: c.senateNoted.minuteRef, at: iso(c.senateNoted.at) } } : {}),
  };
}

function applyChange(b: B6, c: MChange, by: string) {
  const s = b.sheets.find((x) => x.id === c.sheetId)!;
  const r = s.rows.find((x) => x.sid === c.sid)!;
  const t = termOf(b, c.sid);
  const before = { gpa: t ? gpaOf(t.courses).gpa ?? 0 : 0, cgpa: cgpaOf(b, c.sid) ?? 0 };
  if (c.part === "CA") r.ca = c.newScore;
  else {
    r.exam = c.newScore;
    if (r.examSource === "NONE") r.examSource = "TYPED";
  }
  r.changed = true;
  s.timeline.push({ action: "CHANGED", step: null, by, at: Date.now(), comment: null, answer: null });
  if (t) {
    const line = t.courses.find((l) => l.sheetId === s.id);
    if (line) {
      const cr = computeRow(r);
      Object.assign(line, { ca: r.ca, exam: r.exam, total: cr.total, grade: cr.grade, point: cr.point, amendedAt: Date.now() });
      t.statements.push({ code: code8(), issuedAt: Date.now() });
      newBatch(b, "CHANGE", `Change · ${s.code} · ${stu(b, c.sid)!.name}`, [{ sid: c.sid, sheet: s }]);
    }
  }
  const after = { gpa: t ? gpaOf(t.courses).gpa ?? 0 : 0, cgpa: cgpaOf(b, c.sid) ?? 0 };
  c.effect = { gpaBefore: before.gpa, gpaAfter: after.gpa, cgpaBefore: before.cgpa, cgpaAfter: after.cgpa };
}

// ---------------------------------------------------------------- student views

function myResults(b: B6, sid: string) {
  const t = termOf(b, sid);
  const held = heldNow(b, sid);
  const h = b.holds.find((x) => x.sid === sid && x.status === "ACTIVE");
  const mySheets = b.sheets.filter((s) => s.rows.some((r) => r.sid === sid));
  const marked = mySheets.length > 0 && mySheets.every((s) => s.status !== "DRAFT" && s.status !== "RETURNED");
  const approved = mySheets.length > 0 && mySheets.every((s) => s.status === "APPROVED" || s.status === "PUBLISHED");
  const state = t ? (held ? "HELD" : "PUBLISHED") : "NOT_YET";
  const cg = cgpaOf(b, sid);
  const standing = t && !held ? standingOf(b, sid) : "GOOD";
  const notices: { kind: string; title: string; body: string; at?: string; link?: string }[] = [];
  if (t && held) notices.push({ kind: "HELD", title: "Results held", body: `Your ${SEM_LABEL} results are held. Contact the ODeL office.`, at: iso(t.publishedAt), link: "/results" });
  if (t && !held) {
    const g2 = gpaOf(t.courses);
    notices.push({ kind: "PUBLISHED", title: "Results published", body: `Your ${SEM_LABEL} results are out: GPA ${g2.gpa?.toFixed(2)}, CGPA ${cg?.toFixed(2)}.`, at: iso(t.publishedAt), link: `/results/semesters/${SEM}` });
    if (standing !== "GOOD") notices.push({ kind: standing, title: standing === "WITHDRAW" ? "Advised to withdraw" : "Academic probation", body: `Your CGPA is ${cg?.toFixed(2)}. Talk to your study centre's counsellor about the next semester.`, at: iso(t.publishedAt), link: `/results/semesters/${SEM}` });
    for (const c of b.changes.filter((x) => x.sid === sid && x.status === "APPLIED")) {
      const v = changeView(b, c);
      notices.unshift({ kind: "CHANGED", title: "Result corrected", body: `${v.course.code} was corrected: ${v.old.grade} → ${v.new.grade}. Your GPA is now ${c.effect?.gpaAfter.toFixed(2)} and your CGPA ${c.effect?.cgpaAfter.toFixed(2)}.`, at: iso(c.director?.at ?? Date.now()), link: `/results/semesters/${SEM}` });
    }
  }
  const latest = t && !held ? { semesterId: SEM, label: SEM_LABEL, gpa: gpaOf(t.courses).gpa, cgpa: cg } : (() => {
    const s = stu(b, sid);
    const e = s?.earlier.at(-1);
    if (!s || !e) return null;
    const u = s.earlier.reduce((a, x) => a + x.units, 0);
    return { label: e.label, gpa: r2(e.points / e.units), cgpa: r2(s.earlier.reduce((a, x) => a + x.points, 0) / u) };
  })();
  return {
    current: {
      semester: { id: SEM, label: SEM_LABEL },
      state,
      stateLabel: state === "PUBLISHED" ? "Your results are out" : state === "HELD" ? "Your results are held" : "Your results are being approved. We will tell you by email, push and in the app when they are out.",
      timeline: [
        { label: "Lecturers submit scores", done: marked },
        { label: "Approvals: HOD, faculty board, ODeL director, Senate", done: approved },
        { label: "Published", done: state === "PUBLISHED" },
      ],
      ...(held && h
        ? {
            held: {
              reason: h.reason,
              message:
                h.reason === "CONDUCT"
                  ? "Your results are held while a conduct case is open. Contact the ODeL office. Your earlier results are under CGPA history."
                  : "Your results are held at the university's request. Contact the ODeL office. Your earlier results are under CGPA history.",
            },
          }
        : {}),
    },
    ...(latest ? { latest } : {}),
    ...(cg != null ? { cgpa: held ? latest?.cgpa : cg } : {}),
    standing,
    standingLabel: STANDING_LABEL[standing],
    notices,
  };
}

// ---------------------------------------------------------------- the router

export async function b6Route(ctx: B1Ctx, opts: { demo: boolean }): Promise<Response | null> {
  const { path, method, url, uni: u } = ctx;
  if (!path.startsWith("/results") && !path.startsWith("/public/results/") && !path.startsWith("/dev/results/") && !(method === "PUT" && path.startsWith("/academic/grading"))) return null;
  const b = b6For(u, opts.demo);
  runJobs(b);
  let m: RegExpMatchArray | null;

  // academic-service refuses new weights once scores exist (the mock asks results here)
  if (path.startsWith("/academic/grading")) {
    const x = await ctx.req.clone().json().catch(() => ({}) as Record<string, unknown>);
    const rules = (x as { rules?: Record<string, unknown> }).rules ?? (x as Record<string, unknown>);
    const ca = Number(rules.caWeight);
    const ex = Number(rules.examWeight);
    if (b.sheets.length && ((Number.isFinite(ca) && ca !== CA_MAX) || (Number.isFinite(ex) && ex !== EXAM_MAX)))
      return err(409, "scores_exist", `Scores are already entered for 2026/2027 under ${CA_MAX}% CA / ${EXAM_MAX}% exam. Change the weights from the next session (choose it as the effective session).`);
    return null;
  }

  // ---- public statement check
  if ((m = path.match(/^\/public\/results\/verify\/([^/]+)$/)) && method === "GET") {
    const want = decodeURIComponent(m[1]).trim().toUpperCase();
    for (const t of b.terms) {
      const i = t.statements.findIndex((s) => s.code === want);
      if (i < 0) continue;
      const s = stu(b, t.sid)!;
      const current = i === t.statements.length - 1;
      const g2 = gpaOf(t.courses);
      return json(200, {
        valid: true,
        current,
        student: { fullName: s.name, matricNumber: s.matric },
        university: ctx.tenant.name,
        semester: SEM_LABEL,
        ...(g2.gpa != null ? { gpa: g2.gpa } : {}),
        cgpa: cgpaOf(b, t.sid),
        issuedAt: iso(t.statements[i].issuedAt),
        message: current ? "This statement is genuine." : `This statement was replaced by an amended one on ${long(t.statements[i + 1].issuedAt)}.`,
        document: "STATEMENT",
      });
    }
    return err(404, "not_found", "We could not find a document with this code. Check the code on the document.");
  }

  // ---- dev
  if (path.startsWith("/dev/results/")) {
    if (path === "/dev/results/portal" && method === "PUT") {
      const x = await body<{ unknownCourses?: string[] }>(ctx.req);
      b.unknownCourses = x.unknownCourses ?? [];
      return json(200, { unknownCourses: b.unknownCourses });
    }
    if (path === "/dev/results/jobs/run" && method === "POST") {
      const x = await body<{ now?: string | null }>(ctx.req);
      const published = runJobs(b, x.now ? Date.parse(x.now) : Date.now());
      let retried = 0;
      for (const bt of b.batches)
        for (const r of bt.records)
          if (r.status === "REJECTED" && !portalCheck(b, stu(b, r.sid)!, r.courseCode)) {
            retried++;
            Object.assign(r, { status: "ACCEPTED", reason: null, fix: null, attempts: r.attempts + 1, lastAttemptAt: Date.now(), acceptedAt: Date.now() });
          }
      return json(200, { published, retried });
    }
    if (path === "/dev/results/mock/reset" && method === "POST") {
      g.__odelB6?.set(u, seed(opts.demo));
      return json(200, { ok: true });
    }
    if (path === "/dev/results/mock/fix-matric" && method === "POST") {
      const x = await body<{ from?: string; to?: string }>(ctx.req);
      const s = b.students.find((y) => y.matric === x.from);
      if (!s || !x.to) return notFound("that student");
      s.matric = x.to;
      return json(200, { matricNumber: s.matric });
    }
    if (path === "/dev/results/mock/progress" && method === "PUT") {
      const x = await body<{ matric?: string; scenario?: Stu["scenario"] }>(ctx.req);
      const s = b.students.find((y) => y.matric === x.matric);
      if (!s) return notFound("that student");
      s.scenario = x.scenario ?? null;
      return json(200, { scenario: s.scenario });
    }
    return notFound("that dev call");
  }

  // ---- student
  if (path.startsWith("/results/me")) {
    if (!ctx.studentId) return ctx.staff ? err(403, "forbidden", "Results here are for students. Staff use Results in the staff menu.") : signedOut();
    const sid = ctx.studentId;
    const s = stu(b, sid);
    if (path === "/results/me" && method === "GET") {
      if (!s) return json(200, { current: { semester: { id: SEM, label: SEM_LABEL }, state: "NOT_YET", stateLabel: "Your results are being approved. We will tell you by email, push and in the app when they are out.", timeline: [{ label: "Lecturers submit scores", done: false }, { label: "Approvals: HOD, faculty board, ODeL director, Senate", done: false }, { label: "Published", done: false }] }, standing: "GOOD", standingLabel: "Good standing", notices: [] });
      return json(200, myResults(b, sid));
    }
    if (path === "/results/me/history" && method === "GET") {
      if (!s) return json(200, { items: [], unitsCounted: 0 });
      const items: Record<string, unknown>[] = [];
      let u2 = 0;
      let p2 = 0;
      for (const e of s.earlier) {
        u2 += e.units;
        p2 += e.points;
        items.push({ label: e.label, level: e.level, units: e.units, gpa: r2(e.points / e.units), cgpa: r2(p2 / u2), standing: p2 / u2 < 1 ? "PROBATION" : "GOOD", source: "EARLIER", open: false });
      }
      const t = termOf(b, sid);
      if (t && !heldNow(b, sid)) {
        const g2 = gpaOf(t.courses);
        items.push({ semesterId: SEM, label: SEM_LABEL, level: s.level, units: g2.units, gpa: g2.gpa, cgpa: cgpaOf(b, sid), standing: standingOf(b, sid), source: "PLATFORM", open: true });
        u2 += g2.units;
      }
      return json(200, { items: items.reverse(), cgpa: (items[0]?.cgpa as number) ?? null, unitsCounted: u2 });
    }
    if (path === "/results/me/progress" && method === "GET") {
      if (!s) return json(200, { level: 200, finalLevel: 400, unitsPassed: 0, unitsRequired: 120, percent: 0, carryOvers: [], graduation: { status: "NOT_YET", reasons: [], message: "The Registry confirms graduation eligibility after your final-level results." } });
      const t = termOf(b, sid);
      const released = t && !heldNow(b, sid);
      const passed = s.earlier.reduce((a, x) => a + x.passed, 0) + (released ? t.courses.filter((c) => (c.point ?? 0) > 0).reduce((a, c) => a + c.units, 0) : 0);
      const gr = graduation(b, sid);
      const scen = s.scenario;
      const unitsPassed = scen === "ELIGIBLE" ? 120 : scen === "CARRY_OVER" ? 117 : passed;
      const cos = scen === "ELIGIBLE" ? [] : released ? carryOvers(b, sid).map((c) => ({ code: c.code, title: c.title, units: c.units, from: SEM_LABEL })) : [];
      return json(200, {
        programme: { id: "pg-csc", code: "BSC-CSC-ODL", name: "B.Sc. Computer Science" },
        level: scen ? 400 : s.level,
        finalLevel: 400,
        unitsPassed,
        unitsRequired: 120,
        percent: Math.min(100, Math.round((unitsPassed / 120) * 100)),
        carryOvers: cos,
        graduation: !gr
          ? { status: "NOT_YET", reasons: [], message: "The Registry confirms graduation eligibility after your final-level results." }
          : gr.status === "ELIGIBLE"
            ? { ...gr, message: `You have met the requirements. The Registry will confirm your graduation and class of degree (${gr.degreeClass}).` }
            : { ...gr, message: `Not yet: ${gr.reasons.join("; ")}.` },
      });
    }
    if ((m = path.match(/^\/results\/me\/semesters\/([^/]+)(\/statement\.pdf)?$/)) && method === "GET") {
      const t = s ? termOf(b, sid) : null;
      if (!t || m[1] !== SEM) return err(404, "not_published", "Results for this semester are not out yet.");
      if (heldNow(b, sid)) return err(403, "held", "Your results for this semester are held. Contact the ODeL office.");
      const g2 = gpaOf(t.courses);
      const cg = cgpaOf(b, sid);
      const st = t.statements.at(-1)!;
      const standing = standingOf(b, sid);
      if (m[2]) {
        const lines = [
          `${ctx.tenant.name} · Statement of result · ${SEM_LABEL}`,
          `${s!.name} · ${s!.matric} · B.Sc. Computer Science · ${s!.level}L`,
          ...t.courses.map((c) => `${c.code}  ${c.title}  ${c.units} units  CA ${c.ca ?? "-"}  Exam ${c.exam ?? "-"}  Total ${c.total ?? "-"}  ${c.grade ?? "-"}  ${c.point ?? "-"}`),
          `GPA ${g2.gpa?.toFixed(2)} · CGPA ${cg?.toFixed(2)} · ${STANDING_LABEL[standing]}`,
          ...(t.statements.length > 1 ? [`Amended ${long(st.issuedAt)}; replaces the statement of ${short(t.statements[t.statements.length - 2].issuedAt)}`] : []),
          `Verification code ${st.code} · check it at ${ctx.tenant.portalUrl}/verify-results`,
        ];
        return pdf(`statement-${SEM}.pdf`, lines);
      }
      const ch = b.changes.filter((c) => c.sid === sid && c.status === "APPLIED");
      return json(200, {
        semester: { id: SEM, label: SEM_LABEL },
        courses: t.courses.map((c) => ({
          code: c.code,
          title: c.title,
          units: c.units,
          ...(c.ca != null ? { ca: c.ca } : {}),
          ...(c.exam != null ? { exam: c.exam } : {}),
          ...(c.total != null ? { total: c.total } : {}),
          ...(c.grade ? { grade: c.grade } : {}),
          ...(c.point != null ? { point: c.point } : {}),
          carryOver: c.point === 0,
          status: c.grade === "I" ? "INCOMPLETE" : "GRADED",
          ...(c.grade === "I" ? { note: "Not counted in your GPA yet" } : {}),
          ...(c.amendedAt ? { amended: { at: iso(c.amendedAt), label: `Corrected ${short(c.amendedAt)}` } } : {}),
        })),
        units: g2.units,
        points: g2.points,
        ...(g2.gpa != null ? { gpa: g2.gpa } : {}),
        ...(cg != null ? { cgpa: cg } : {}),
        ...(t.courses.some((c) => c.grade === "I") ? { gpaNote: `${t.courses.filter((c) => c.grade === "I").length} course pending` } : {}),
        standing,
        standingLabel: STANDING_LABEL[standing],
        carryOvers: carryOvers(b, sid).map((c) => c.code),
        statement: { code: st.code, version: t.statements.length, amended: t.statements.length > 1, url: `/api/v1/results/me/semesters/${SEM}/statement.pdf` },
        changes: ch.map((c) => {
          const v = changeView(b, c);
          return {
            courseCode: v.course.code,
            old: { grade: v.old.grade, total: v.old.total },
            new: { grade: v.new.grade, total: v.new.total },
            reason: c.reason,
            steps: [`Lecturer · ${c.requestedBy} · asked ${short(c.requestedAt)}`, `HOD · ${c.hod?.by} · approved ${short(c.hod?.at ?? 0)}`, `ODeL director · ${c.director?.by} · signed off ${short(c.director?.at ?? 0)}`, `Your results updated · ${short(c.director?.at ?? 0)}`],
            at: iso(c.director?.at ?? Date.now()),
          };
        }),
      });
    }
    return notFound();
  }

  if (!ctx.staff) return signedOut();
  const w = who(ctx);
  const STAFF = ["LECTURER", "HOD", "DEAN", "ODEL_DIRECTOR", "ODEL_ADMIN", "REGISTRY", "MANAGEMENT"];
  if (!STAFF.includes(w.role)) return forbidden();
  const readOnly = () => err(403, "read_only", "You can view this but not change it.");
  if (method !== "GET" && w.role === "MANAGEMENT") return readOnly();
  const findSheet = (id: string) => b.sheets.find((s) => s.id === id) ?? null;
  const mustSee = (s: MSheet | null): Response | null => {
    if (!s) return notFound("that result sheet");
    if (sees(b, w, s)) return null;
    if (w.role === "LECTURER") return err(403, "not_your_course", `You do not lecture ${s.code} this session. Ask the ODeL office to name you on Staffing.`);
    if (w.role === "HOD") return err(403, "not_your_department", `${s.code} is not in your department.`);
    return err(403, "not_your_faculty", `${s.code} is not in your faculty.`);
  };
  const locked = (s: MSheet) => err(409, "sheet_locked", `${s.code} was submitted on ${short(s.submittedAt ?? Date.now())} and is locked. Ask for a score change (Request a change).`);

  // ---- sheets
  if (path === "/results/sheets" && method === "GET") {
    const status = url.searchParams.get("status");
    const items = b.sheets.filter((s) => sees(b, w, s) && (!status || s.status === status)).map((s) => sheetItem(b, w, s));
    return json(200, { semester: { id: SEM, label: SEM_LABEL }, items, ...(items.length ? {} : { empty: w.role === "LECTURER" ? "No courses yet. Ask the ODeL office to name you on Staffing." : "No result sheets yet for this semester." }) });
  }
  if ((m = path.match(/^\/results\/sheets\/([^/]+)(\/.*)?$/))) {
    const s = findSheet(m[1]);
    const denied = mustSee(s);
    if (denied) return denied;
    const sh = s!;
    const rest = m[2] ?? "";
    const isLecturer = w.role === "LECTURER" && sh.lecturer === w.name;
    const editable = sh.status === "DRAFT" || sh.status === "RETURNED";
    if (!rest && method === "GET") return json(200, sheetView(b, w, sh));
    if ((m = rest.match(/^\/rows\/([^/]+)$/)) && method === "PUT") {
      if (!isLecturer) return w.role === "LECTURER" ? err(403, "not_your_course", `You do not lecture ${sh.code} this session. Ask the ODeL office to name you on Staffing.`) : readOnly();
      if (!editable) return locked(sh);
      const r = sh.rows.find((x) => x.sid === m![1]);
      if (!r) return notFound("that student on this sheet");
      const x = await body<{ ca?: number | null; exam?: number | null; decision?: "ABSENT" | "INCOMPLETE" | null; note?: string | null }>(ctx.req);
      const fields: Record<string, string> = {};
      const half = (v: number) => Number.isFinite(v) && Math.round(v * 2) === v * 2;
      if ("ca" in x && x.ca != null && (!half(Number(x.ca)) || Number(x.ca) < 0 || Number(x.ca) > CA_MAX)) fields.ca = `Coursework is out of ${CA_MAX}: enter 0 to ${CA_MAX} (halves allowed).`;
      if ("exam" in x && x.exam != null && (!half(Number(x.exam)) || Number(x.exam) < 0 || Number(x.exam) > EXAM_MAX)) fields.exam = `Exam is out of ${EXAM_MAX}: enter 0 to ${EXAM_MAX} (halves allowed).`;
      if (Object.keys(fields).length) return invalid(fields);
      const name = stu(b, r.sid)!.name;
      if ("ca" in x && sh.caSource === "COURSEWORK") return caFromAssessments(sh);
      if ("exam" in x && r.examSource === "EXAM") return err(409, "exam_from_cbt", `${name.split(" ")[0]}'s exam score comes from the CBT marking (${r.exam}). Ask the exam officer to correct it there.`);
      if ("decision" in x && x.decision && r.ca != null && r.exam != null) return err(409, "nothing_missing", `${name} has both scores: there is nothing to decide.`);
      const before = { ca: r.ca, exam: r.exam, decision: r.decision };
      if ("ca" in x) r.ca = x.ca == null ? null : Number(x.ca);
      if ("exam" in x) {
        r.exam = x.exam == null ? null : Number(x.exam);
        r.examSource = r.exam == null ? "NONE" : "TYPED";
      }
      if ("decision" in x) r.decision = x.decision ?? null;
      if (r.ca != null && r.exam != null) r.decision = null;
      sh.updatedAt = Date.now();
      const action = "decision" in x ? "RESULTS_DECISION" : "exam" in x ? "RESULTS_EXAM_TYPED" : "RESULTS_CA_TYPED";
      audit(b, w, action, sh.code, `${w.name} ${"decision" in x ? `marked ${name} ${x.decision ? x.decision.toLowerCase() : "undecided"}` : `typed ${"exam" in x ? "the exam" : "coursework"} for ${name}`} on ${sh.code}`, { studentId: r.sid, matric: stu(b, r.sid)!.matric, ...before }, { ca: r.ca, exam: r.exam, decision: r.decision });
      return json(200, rowView(b, r));
    }
    if (rest === "/ca-source" && method === "PUT") {
      if (!isLecturer) return readOnly();
      if (!editable) return locked(sh);
      const x = await body<{ source?: MSheet["caSource"] }>(ctx.req);
      if (!x.source || !["TYPED", "UPLOADED", "COURSEWORK"].includes(x.source)) return invalid({ source: "Choose typed, uploaded or coursework." });
      sh.caSource = x.source;
      return json(200, sheetView(b, w, sh));
    }
    if (rest === "/ca/template.csv" && method === "GET") {
      return csvResponse(`${sh.code.replace(" ", "").toLowerCase()}-coursework.csv`, [["matric_number", "full_name", "ca"], ...sh.rows.map((r) => [stu(b, r.sid)!.matric, stu(b, r.sid)!.name, r.ca ?? ""])]);
    }
    if (rest === "/ca/upload-link" && method === "POST") {
      if (!isLecturer) return readOnly();
      if (!editable) return locked(sh);
      const x = await body<{ fileName?: string; size?: number }>(ctx.req);
      if (!(x.fileName ?? "").toLowerCase().endsWith(".csv")) return invalid({ fileName: "Upload a .csv file (download the template to start)." });
      if ((x.size ?? 0) > 2 * 1024 * 1024) return invalid({ size: "The file is over 2 MB." });
      const t = uploadTicket(x.fileName!, "text/csv");
      return json(200, { key: t.key, url: t.uploadUrl, method: "PUT", headers: t.headers, expiresAt: t.expiresAt });
    }
    if (rest === "/ca/check" && method === "POST") {
      if (!isLecturer) return readOnly();
      if (!editable) return locked(sh);
      const x = await body<{ key?: string; fileName?: string }>(ctx.req);
      const text = x.key ? readUpload(ctx, x.key) : null;
      if (text == null) return err(400, "file_missing", "We could not find the uploaded file. Upload it again.");
      const all = parseCsv(text);
      if (!all.length) return err(400, "empty_file", "The file is empty. Download the template and fill in the CA column.");
      const head = all.shift()!.map((h) => h.trim().toLowerCase());
      const mi = head.indexOf("matric_number");
      const ci = head.indexOf("ca");
      const ni = head.indexOf("full_name");
      if (mi < 0 || ci < 0) return err(400, "bad_header", "The file needs the columns matric_number and ca: download the template and copy your scores into it.");
      if (!all.length) return err(400, "empty_file", "The file has no rows under the header.");
      const seen = new Map<string, number>();
      const rows = all.map((cells, i) => {
        const row = i + 2;
        const matric = (cells[mi] ?? "").trim();
        const raw = (cells[ci] ?? "").trim();
        const st = b.students.find((y) => y.matric.toLowerCase() === matric.toLowerCase());
        const onSheet = st && sh.rows.some((r) => r.sid === st.id) ? st : null;
        const ca = raw === "" ? null : Number(raw);
        let problem: string | null = null;
        if (!onSheet) problem = `No student with matric number ${matric || "(empty)"} is on this sheet`;
        else if (seen.has(matric.toLowerCase())) problem = `Appears twice (rows ${seen.get(matric.toLowerCase())} and ${row})`;
        else if (raw === "") problem = "No coursework score";
        else if (ca == null || Number.isNaN(ca)) problem = `Coursework "${raw}" is not a number`;
        else if (ca < 0) problem = "Coursework is below 0";
        else if (ca > CA_MAX) problem = `Coursework is above ${CA_MAX}`;
        else if (Math.round(ca * 2) !== ca * 2) problem = "Use whole or half marks";
        if (onSheet && !seen.has(matric.toLowerCase())) seen.set(matric.toLowerCase(), row);
        return { row, matric, name: onSheet?.name ?? (ni >= 0 ? cells[ni] ?? null : null), ca: ca != null && !Number.isNaN(ca) ? ca : null, problem, sid: onSheet?.id ?? null };
      });
      const id = uid();
      b.uploads.set(id, { sheetId: sh.id, rows, confirmed: false });
      const ready = rows.filter((r) => !r.problem).length;
      const missingStudents = sh.rows.filter((r) => !rows.some((x) => x.sid === r.sid)).map((r) => ({ studentId: r.sid, matricNumber: stu(b, r.sid)!.matric, fullName: stu(b, r.sid)!.name }));
      return json(201, {
        id,
        rows: rows.map((r) => ({ row: r.row, matricNumber: r.matric, ...(r.name ? { fullName: r.name } : {}), ...(r.ca != null ? { ca: r.ca } : {}), status: r.problem ? "NEEDS_FIXING" : "READY", ...(r.problem ? { problem: r.problem } : {}) })),
        ready,
        needFixing: rows.length - ready,
        missingStudents,
        message: `${ready} ready · ${rows.length - ready} need fixing${missingStudents.length ? ` · ${missingStudents.length} student${missingStudents.length === 1 ? "" : "s"} not in the file` : ""}`,
      });
    }
    if ((m = rest.match(/^\/ca\/uploads\/([^/]+)\/confirm$/)) && method === "POST") {
      if (!isLecturer) return readOnly();
      if (!editable) return locked(sh);
      const up = b.uploads.get(m[1]);
      if (!up || up.sheetId !== sh.id) return notFound("that upload");
      if (sh.caSource === "COURSEWORK") return caFromAssessments(sh);
      if (up.confirmed) return err(409, "already_confirmed", "This file was already added to the sheet.");
      up.confirmed = true;
      let n = 0;
      for (const x of up.rows)
        if (!x.problem && x.sid) {
          const r = sh.rows.find((y) => y.sid === x.sid)!;
          r.ca = x.ca;
          if (r.ca != null && r.exam != null) r.decision = null;
          n++;
        }
      sh.caSource = "UPLOADED";
      audit(b, w, "RESULTS_CA_UPLOADED", sh.code, `${w.name} uploaded coursework for ${n} students on ${sh.code}`, null, { applied: n });
      return json(200, sheetView(b, w, sh));
    }
    if (rest === "/submit" && method === "POST") {
      if (!isLecturer) return w.role === "LECTURER" ? err(403, "not_your_course", `You do not lecture ${sh.code} this session. Ask the ODeL office to name you on Staffing.`) : readOnly();
      if (!editable) return err(409, "already_submitted", `${sh.code} is already submitted.`);
      const x = await body<{ confirm?: boolean; answer?: string | null }>(ctx.req);
      if (x.confirm !== true) return err(400, "confirm_needed", "Confirm that the scores are final: the sheet locks when you submit.");
      if ((x.answer ?? "").length > 1000) return invalid({ answer: "Keep your answer under 1,000 characters." });
      const undecided = sh.rows.filter((r) => computeRow(r).missing.length && !r.decision);
      if (undecided.length) {
        const ex = undecided.filter((r) => r.exam == null).length;
        const cw = undecided.filter((r) => r.ca == null).length;
        const parts = [ex ? `${ex} exam score${ex === 1 ? "" : "s"}` : null, cw ? `${cw} coursework` : null].filter(Boolean).join(", ");
        return err(409, "missing_scores", `${undecided.length} student${undecided.length === 1 ? " has" : "s have"} something missing (${parts}). Enter the score or choose Absent or Incomplete for each.`, {
          extra: { students: undecided.map((r) => ({ studentId: r.sid, fullName: stu(b, r.sid)!.name })) },
        });
      }
      const again = sh.status === "RETURNED";
      sh.status = "SUBMITTED";
      sh.step = 0;
      sh.submittedAt = Date.now();
      sh.updatedAt = Date.now();
      sh.returned = null;
      const answer = x.answer?.trim() || null;
      sh.timeline.push({ action: again ? "RESUBMITTED" : "SUBMITTED", step: null, by: w.name, at: Date.now(), comment: null, answer });
      audit(b, w, again ? "RESULTS_RESUBMITTED" : "RESULTS_SUBMITTED", sh.code, `${w.name} ${again ? "resubmitted" : "submitted"} ${sh.code}`, { status: again ? "RETURNED" : "DRAFT" }, { status: "SUBMITTED", ...(answer ? { answer } : {}) });
      return json(200, sheetView(b, w, sh));
    }
    if (rest === "/approve" && method === "POST") {
      const kind = atStep(b, sh);
      if (!kind || stepOf(w.role) !== kind || kind === "SENATE") return err(403, "not_your_step", `${sh.code} is ${statusLabel(b, sh).toLowerCase()}. You can act on it when it reaches you.`);
      sh.timeline.push({ action: "APPROVED", step: kind, by: w.name, at: Date.now(), comment: null, answer: null });
      advance(b, sh);
      audit(b, w, "RESULTS_APPROVED", sh.code, `${w.name} approved ${sh.code} (${STEP_LABEL[kind]})`, { step: kind }, { status: sh.status, step: sh.step != null ? b.steps[sh.step] : null });
      return json(200, sheetView(b, w, sh));
    }
    if (rest === "/return" && method === "POST") {
      const kind = atStep(b, sh);
      if (!kind || stepOf(w.role) !== kind || kind === "SENATE") return err(403, "not_your_step", `${sh.code} is ${statusLabel(b, sh).toLowerCase()}. You can act on it when it reaches you.`);
      const x = await body<{ comment?: string }>(ctx.req);
      const c = (x.comment ?? "").trim();
      if (c.length < 5 || c.length > 1000) return invalid({ comment: "Say what needs fixing (at least 5 characters)." });
      returnSheet(b, sh, kind, w.name, c);
      audit(b, w, "RESULTS_RETURNED", sh.code, `${w.name} returned ${sh.code} to ${sh.lecturer}`, { step: kind }, { status: "RETURNED", comment: c });
      return json(200, sheetView(b, w, sh));
    }
    if (rest === "/changes" && method === "POST") {
      if (!isLecturer) return w.role === "LECTURER" ? err(403, "not_your_course", `You do not lecture ${sh.code} this session. Ask the ODeL office to name you on Staffing.`) : readOnly();
      if (editable) return err(409, "sheet_editable", `${sh.code} is not submitted yet: change the score on the sheet.`);
      const x = await body<{ studentId?: string; part?: "CA" | "EXAM"; newScore?: number; reason?: string; evidence?: string; evidenceKey?: string | null }>(ctx.req);
      const fields: Record<string, string> = {};
      const r = sh.rows.find((y) => y.sid === x.studentId);
      if (!r) fields.studentId = "Choose a student on this sheet.";
      if (x.part !== "CA" && x.part !== "EXAM") fields.part = "Choose coursework or exam.";
      const max = x.part === "CA" ? CA_MAX : EXAM_MAX;
      const v = Number(x.newScore);
      if (x.newScore == null || !Number.isFinite(v) || v < 0 || v > max || Math.round(v * 2) !== v * 2) fields.newScore = x.part === "CA" ? `Coursework is out of ${CA_MAX}: enter 0 to ${CA_MAX}.` : `Exam is out of ${EXAM_MAX}: enter 0 to ${EXAM_MAX}.`;
      if ((x.reason ?? "").trim().length < 10) fields.reason = "Say why the score changes (at least 10 characters).";
      if ((x.evidence ?? "").trim().length < 5) fields.evidence = "Say what shows it (at least 5 characters), for example the script page.";
      if (Object.keys(fields).length) return invalid(fields);
      if (b.changes.some((c) => c.sid === r!.sid && c.sheetId === sh.id && (c.status === "WAITING_HOD" || c.status === "WAITING_DIRECTOR"))) return err(409, "change_open", `${stu(b, r!.sid)!.name} already has a change waiting for ${sh.code}. Wait for it to be decided.`);
      const c: MChange = { id: uid(), sheetId: sh.id, sid: r!.sid, part: x.part!, oldScore: x.part === "CA" ? r!.ca : r!.exam, newScore: v, reason: x.reason!.trim(), evidence: x.evidence!.trim(), evidenceKey: x.evidenceKey ?? null, status: "WAITING_HOD", requestedBy: w.name, requestedAt: Date.now(), hod: null, director: null, declined: null, effect: null, senateNoted: null };
      b.changes.unshift(c);
      audit(b, w, "RESULTS_CHANGE_REQUESTED", sh.code, `${w.name} asked to change ${stu(b, r!.sid)!.name}'s ${x.part === "CA" ? "coursework" : "exam"} on ${sh.code}`, { [x.part === "CA" ? "ca" : "exam"]: c.oldScore }, { [x.part === "CA" ? "ca" : "exam"]: v });
      return json(201, changeView(b, c));
    }
    return notFound();
  }

  // ---- approvals
  if (path === "/results/approvals" && method === "GET") {
    const kind = stepOf(w.role);
    if (!kind) return readOnly();
    const idx = b.steps.indexOf(kind);
    const mine = b.sheets.filter((s) => s.status === "SUBMITTED" && s.step === idx && sees(b, w, s));
    const key = (s: MSheet) => (kind === "HOD" || kind === "FACULTY_BOARD" ? `DEPARTMENT:${s.dept}` : kind === "DIRECTOR" ? `FACULTY:${deptOf(b, s.dept).facultyId}` : `SEMESTER:${SEM}`);
    const groups = new Map<string, MSheet[]>();
    for (const s of mine) groups.set(key(s), [...(groups.get(key(s)) ?? []), s]);
    const reached = (s: MSheet) => (s.status === "SUBMITTED" ? (s.step ?? 0) >= idx : s.status === "APPROVED" || s.status === "PUBLISHED");
    const out = [...groups.entries()].map(([k, list]) => {
      const scope = b.sheets.filter((s) => key(s) === k && sees(b, w, s));
      const inN = scope.filter(reached).length;
      const d = deptOf(b, list[0].dept);
      const f = facOf(b, list[0].dept);
      const left = scope.length - inN;
      return {
        key: k,
        label: kind === "HOD" || kind === "FACULTY_BOARD" ? `Department of ${d.name}` : kind === "DIRECTOR" ? f.name : SEM_LABEL,
        department: { id: d.id, name: d.name },
        faculty: { id: f.id, name: f.name },
        semesterId: SEM,
        semesterLabel: SEM_LABEL,
        sheets: list.map((s) => {
          const st = stats(s.rows);
          const inc = s.rows.filter((r) => r.decision === "INCOMPLETE").length;
          const fixed = s.rows.filter((r) => sinceReturn(r)).length;
          const flags = [...(st.passRate != null && st.passRate < 50 ? [`Pass rate ${st.passRate}%`] : []), ...(inc ? [`${inc} incomplete`] : []), ...(fixed ? [`Changed since the return: ${fixed} student${fixed === 1 ? "" : "s"}`] : [])];
          return { id: s.id, course: { id: `c-${s.code.replace(" ", "").toLowerCase()}`, code: s.code, title: s.title, units: s.units, level: s.level }, lecturer: s.lecturer, students: s.rows.length, ...(st.passRate != null ? { passRate: st.passRate } : {}), waitingSince: iso(s.updatedAt), waitingLabel: waiting(s.updatedAt), flags };
        }),
        coursesIn: inN,
        coursesTotal: scope.length,
        students: new Set(list.flatMap((s) => s.rows.map((r) => r.sid))).size,
        summary: `${inN} of ${scope.length} courses in${left > 0 ? ` · ${left} waiting` : ""}`,
      };
    });
    const changes = b.changes.filter((c) => (kind === "HOD" && c.status === "WAITING_HOD") || (kind === "DIRECTOR" && c.status === "WAITING_DIRECTOR")).map((c) => changeView(b, c));
    return json(200, { semester: { id: SEM, label: SEM_LABEL }, step: kind, stepLabel: STEP_LABEL[kind], groups: out, changes, counts: { sheets: mine.length, changes: changes.length } });
  }
  if (path === "/results/approvals/approve" && method === "POST") {
    const kind = stepOf(w.role);
    if (!kind || kind === "SENATE") return err(403, "not_your_step", "Senate's decision is recorded under Senate, with the minute reference.");
    const x = await body<{ semesterId?: string; departmentId?: string | null; facultyId?: string | null; confirm?: boolean }>(ctx.req);
    if (x.confirm !== true) return err(400, "confirm_needed", "Confirm the approval: the course sheets lock at this step.");
    const idx = b.steps.indexOf(kind);
    const scope = b.sheets.filter((s) => sees(b, w, s) && (!x.departmentId || s.dept === x.departmentId) && (!x.facultyId || deptOf(b, s.dept).facultyId === x.facultyId));
    const here = scope.filter((s) => s.status === "SUBMITTED" && s.step === idx);
    if (!here.length) return err(409, "nothing_to_approve", "No course sheets are waiting for you here.");
    const notYet = scope.filter((s) => s.status === "DRAFT" || s.status === "RETURNED" || (s.status === "SUBMITTED" && (s.step ?? 0) < idx)).length;
    for (const s of here) {
      s.timeline.push({ action: "APPROVED", step: kind, by: w.name, at: Date.now(), comment: null, answer: null });
      advance(b, s);
      audit(b, w, "RESULTS_APPROVED", s.code, `${w.name} approved ${s.code} (${STEP_LABEL[kind]})`, { step: kind }, { status: s.status, step: s.step != null ? b.steps[s.step] : null });
    }
    const next = b.steps[idx + 1] ?? null;
    return json(200, { approved: here.length, notYetHere: notYet, ...(next ? { nextStep: next } : {}), message: `${here.length} course sheet${here.length === 1 ? "" : "s"} approved · ${next ? WITH[next].toLowerCase().replace("odel", "ODeL") : "ready to publish"}` });
  }
  if (path === "/results/approvals/return" && method === "POST") {
    const kind = stepOf(w.role);
    if (!kind || kind === "SENATE") return err(403, "not_your_step", "Senate's decision is recorded under Senate.");
    const x = await body<{ sheetIds?: string[]; comment?: string }>(ctx.req);
    const c = (x.comment ?? "").trim();
    if (c.length < 5 || c.length > 1000) return invalid({ comment: "Say what needs fixing (at least 5 characters)." });
    const list = (x.sheetIds ?? []).map(findSheet).filter((s): s is MSheet => !!s && atStep(b, s) === kind && sees(b, w, s));
    if (!list.length) return err(409, "nothing_to_return", "None of these course sheets are with you.");
    for (const s of list) {
      returnSheet(b, s, kind, w.name, c);
      audit(b, w, "RESULTS_RETURNED", s.code, `${w.name} returned ${s.code} to ${s.lecturer}`, { step: kind }, { status: "RETURNED", comment: c });
    }
    const lecturers = new Set(list.map((s) => s.lecturer)).size;
    return json(200, { returned: list.length, message: `Returned to ${lecturers === 1 ? list[0].lecturer : `${lecturers} lecturers`}` });
  }

  // ---- Senate
  if (path === "/results/senate" && method === "GET") {
    if (!["REGISTRY", "ODEL_ADMIN", "ODEL_DIRECTOR", "MANAGEMENT"].includes(w.role)) return forbidden();
    const idx = b.steps.indexOf("SENATE");
    const wait = b.sheets.filter((s) => s.status === "SUBMITTED" && s.step === idx);
    return json(200, {
      waiting: { sheets: wait.length, students: new Set(wait.flatMap((s) => s.rows.map((r) => r.sid))).size, faculties: b.faculties.map((f) => ({ id: f.id, name: f.name, sheets: wait.filter((s) => deptOf(b, s.dept).facultyId === f.id).length })).filter((f) => f.sheets) },
      decisions: b.senate.map((d) => ({ ...d, at: iso(d.at), ...(d.comment ? {} : { comment: undefined }) })),
      changesToNote: b.changes.filter((c) => c.status === "APPLIED" && !c.senateNoted).map((c) => changeView(b, c)),
    });
  }
  if (path === "/results/senate/waiting" && method === "GET") {
    if (!["REGISTRY", "ODEL_ADMIN", "ODEL_DIRECTOR", "MANAGEMENT"].includes(w.role)) return err(403, "forbidden", "Senate's list is for the Registry, the ODeL office and management. Your sheets are in your approvals inbox.");
    const idx = b.steps.indexOf("SENATE");
    const wait = b.sheets.filter((s) => s.status === "SUBMITTED" && s.step === idx);
    const count = (list: MSheet[]) => new Set(list.flatMap((s) => s.rows.map((r) => r.sid))).size;
    const item = (s: MSheet) => {
      const st = stats(s.rows);
      return { id: s.id, course: { id: `c-${s.code.replace(" ", "").toLowerCase()}`, code: s.code, title: s.title, units: s.units, level: s.level }, lecturer: s.lecturer, students: s.rows.length, ...(st.passRate != null ? { passRate: st.passRate } : {}), waitingSince: iso(s.updatedAt), waitingLabel: waiting(s.updatedAt), flags: st.passRate != null && st.passRate < 50 ? [`Pass rate ${st.passRate}%`] : [] };
    };
    const faculties = b.faculties
      .map((f) => {
        const inF = wait.filter((s) => deptOf(b, s.dept).facultyId === f.id);
        const depts = [...new Set(inF.map((s) => s.dept))].map((id) => deptOf(b, id)).sort((x, y) => x.name.localeCompare(y.name));
        return { id: f.id, name: f.name, count: inF.length, students: count(inF), departments: depts.map((d) => { const l = inF.filter((s) => s.dept === d.id).sort((x, y) => x.code.localeCompare(y.code)); return { id: d.id, name: d.name, count: l.length, students: count(l), sheets: l.map(item) }; }) };
      })
      .filter((f) => f.count)
      .sort((x, y) => x.name.localeCompare(y.name));
    const n = count(wait);
    return json(200, { semester: { id: SEM, label: SEM_LABEL }, sheets: wait.length, students: n, summary: wait.length ? `${wait.length} course sheet${wait.length === 1 ? "" : "s"} · ${n} student${n === 1 ? "" : "s"} · ${faculties.length} ${faculties.length === 1 ? "faculty" : "faculties"}` : "Nothing waiting for Senate", faculties });
  }
  if (path === "/results/senate/decisions" && method === "POST") {
    if (!["REGISTRY", "ODEL_ADMIN"].includes(w.role)) return err(403, "not_your_step", "Senate's decision is recorded by the Registry (or the ODeL admin).");
    const x = await body<{ semesterId?: string; decision?: string; minuteRef?: string; meetingOn?: string; comment?: string | null; sheetIds?: string[] | null }>(ctx.req);
    const fields: Record<string, string> = {};
    const ref = (x.minuteRef ?? "").trim();
    if (ref.length < 3 || ref.length > 60) fields.minuteRef = "Enter Senate's minute reference, for example SEN/2027/04/12.";
    if (!x.meetingOn || !/^\d{4}-\d{2}-\d{2}$/.test(x.meetingOn)) fields.meetingOn = "Enter the date of the Senate meeting.";
    else if (x.meetingOn > new Date(Date.now() + HOUR).toISOString().slice(0, 10)) fields.meetingOn = "The meeting date cannot be in the future.";
    if (x.decision !== "APPROVED" && x.decision !== "NOT_APPROVED") fields.decision = "Choose approved or not approved.";
    if (x.decision === "NOT_APPROVED" && (x.comment ?? "").trim().length < 5) fields.comment = "Say what Senate asked for (at least 5 characters).";
    if (Object.keys(fields).length) return invalid(fields);
    const idx = b.steps.indexOf("SENATE");
    const wait = b.sheets.filter((s) => s.status === "SUBMITTED" && s.step === idx && (!x.sheetIds?.length || x.sheetIds.includes(s.id)));
    if (!wait.length) return err(409, "nothing_waiting", "No course sheets are waiting for Senate.");
    for (const s of wait) {
      if (x.decision === "APPROVED") {
        s.status = "APPROVED";
        s.step = null;
        s.updatedAt = Date.now();
        s.timeline.push({ action: "SENATE_APPROVED", step: "SENATE", by: w.name, at: Date.now(), comment: `Minute ${ref}`, answer: null });
      } else {
        s.timeline.push({ action: "SENATE_NOT_APPROVED", step: "SENATE", by: w.name, at: Date.now(), comment: `Senate: ${x.comment!.trim()}`, answer: null });
        s.status = "RETURNED";
        s.step = null;
        s.returned = { by: "Senate", kind: "SENATE", comment: `Senate: ${x.comment!.trim()}`, at: Date.now() };
        s.updatedAt = Date.now();
      }
    }
    const d = { id: uid(), decision: x.decision as "APPROVED" | "NOT_APPROVED", minuteRef: ref, meetingOn: x.meetingOn!, comment: x.comment?.trim() || null, recordedBy: w.name, at: Date.now(), sheets: wait.length };
    b.senate.unshift(d);
    audit(b, w, x.decision === "APPROVED" ? "RESULTS_SENATE_APPROVED" : "RESULTS_SENATE_NOT_APPROVED", wait.length === 1 ? wait[0].code : null, `${w.name} recorded Senate ${x.decision === "APPROVED" ? "approval" : "not approving"} of ${wait.length} course sheet${wait.length === 1 ? "" : "s"} (minute ${ref})`, null, { minuteRef: ref, sheets: wait.length });
    return json(201, { ...d, at: iso(d.at), ...(d.comment ? {} : { comment: undefined }) });
  }
  if (path === "/results/senate/changes/note" && method === "POST") {
    if (!["REGISTRY", "ODEL_ADMIN"].includes(w.role)) return forbidden();
    const x = await body<{ ids?: string[]; minuteRef?: string }>(ctx.req);
    const ref = (x.minuteRef ?? "").trim();
    if (ref.length < 3) return invalid({ minuteRef: "Enter Senate's minute reference, for example SEN/2027/07/03." });
    let n = 0;
    for (const c of b.changes) if ((x.ids ?? []).includes(c.id) && c.status === "APPLIED" && !c.senateNoted) {
      c.senateNoted = { minuteRef: ref, at: Date.now() };
      n++;
    }
    audit(b, w, "RESULTS_CHANGES_NOTED", null, `${w.name} recorded that Senate noted ${n} change${n === 1 ? "" : "s"} (minute ${ref})`, null, { noted: n, minuteRef: ref });
    return json(200, { noted: n });
  }

  // ---- broadsheets and summaries
  if ((path === "/results/broadsheet" || path === "/results/broadsheet.csv" || path === "/results/graduation.csv") && method === "GET") {
    if (!["HOD", "DEAN", "ODEL_DIRECTOR", "ODEL_ADMIN", "REGISTRY", "MANAGEMENT"].includes(w.role)) return forbidden();
    const deptId = url.searchParams.get("departmentId") ?? "d-csc";
    const level = Number(url.searchParams.get("level") ?? 200) || 200;
    const d = b.depts.find((x) => x.id === deptId);
    if (!d) return notFound("that department");
    if (w.role === "HOD" && deptId !== "d-csc") return err(403, "not_your_department", `${d.name} is not your department.`);
    const sheets = b.sheets.filter((s) => s.level === level && (s.dept === deptId || (level === 200 && s.code.startsWith("GST"))) && (s.dept === deptId || deptId === "d-csc"));
    const deptSheets = level === 200 && deptId === "d-csc" ? b.sheets.filter((s) => s.level === 200) : sheets;
    const sids = [...new Set(deptSheets.flatMap((s) => s.rows.map((r) => r.sid)))].filter((sid) => stu(b, sid)!.level === level);
    const finalLevel = level === 400;
    const students = sids.map((sid) => {
      const st = stu(b, sid)!;
      const lines = linesFor(b, sid, deptSheets);
      const g2 = gpaOf(lines);
      const e = st.earlier.reduce((a, x) => ({ u: a.u + x.units, p: a.p + x.points }), { u: 0, p: 0 });
      const cg = e.u + g2.units ? r2((e.p + g2.points) / (e.u + g2.units)) : null;
      const failed = lines.filter((l) => l.point === 0).map((l) => l.code);
      const flags = [...(failed.length ? [`Carry-over: ${failed.join(", ")}`] : []), ...(cg != null && cg < 1 ? ["Probation"] : []), ...(lines.some((l) => l.grade === "I") ? ["1 course incomplete"] : [])];
      let grad: Record<string, unknown> | null = null;
      if (finalLevel) {
        const passed = st.earlier.reduce((a, x) => a + x.passed, 0) + lines.filter((l) => (l.point ?? 0) > 0).reduce((a, l) => a + l.units, 0);
        const reasons: string[] = [];
        const co = failed.length + (st.earlier.some((x) => x.passed < x.units) ? 1 : 0);
        if (co) reasons.push(`${co} carry-over${co === 1 ? "" : "s"}`);
        if (passed < 120) reasons.push(`${passed} of 120 units passed`);
        grad = reasons.length ? { status: "NOT_ELIGIBLE", reasons } : { status: "ELIGIBLE", degreeClass: CLASSES.find(([, from]) => (cg ?? 0) >= from)?.[0] ?? "Pass", reasons: [] };
        flags.push(grad.status === "ELIGIBLE" ? `Eligible · ${grad.degreeClass}` : `Not eligible · ${reasons.join("; ")}`);
      }
      return {
        studentId: sid,
        matricNumber: st.matric,
        fullName: st.name,
        centre: st.centre,
        programme: "BSC-CSC-ODL",
        cells: deptSheets.map((s) => {
          const r = s.rows.find((x) => x.sid === sid);
          const c = r ? computeRow(r) : null;
          return { courseId: s.id, code: s.code, ...(c?.total != null ? { total: c.total } : {}), ...(c?.grade ? { grade: c.grade } : {}), missing: !!c && !c.grade };
        }),
        units: g2.units,
        ...(g2.gpa != null ? { gpa: g2.gpa } : {}),
        ...(cg != null ? { cgpa: cg } : {}),
        provisional: !deptSheets.every((s) => s.status === "PUBLISHED"),
        standing: cg != null && cg < 1 ? "PROBATION" : "GOOD",
        flags,
        ...(grad ? { graduation: grad } : {}),
      };
    });
    if (path === "/results/graduation.csv") return csvResponse(`graduation-${d.name.toLowerCase().replace(/\s+/g, "-")}-${level}.csv`, [["matric_number", "full_name", "centre", "cgpa", "status", "class", "reasons"], ...students.map((s) => [s.matricNumber, s.fullName, s.centre, s.cgpa ?? "", (s.graduation as { status?: string })?.status ?? "", (s.graduation as { degreeClass?: string })?.degreeClass ?? "", ((s.graduation as { reasons?: string[] })?.reasons ?? []).join("; ")])]);
    if (path === "/results/broadsheet.csv") return csvResponse(`broadsheet-${d.name.toLowerCase().replace(/\s+/g, "-")}-${level}.csv`, [["matric_number", "full_name", "centre", ...deptSheets.map((s) => s.code), "units", "gpa", "cgpa", "flags"], ...students.map((s) => [s.matricNumber, s.fullName, s.centre, ...s.cells.map((c) => (c.grade ? `${c.total ?? ""} ${c.grade}` : "")), s.units, s.gpa ?? "", s.cgpa ?? "", s.flags.join("; ")])]);
    const counted = students.flatMap((s) => s.cells.filter((c) => c.grade && c.grade !== "I"));
    const passRate = counted.length ? Math.round((counted.filter((c) => c.grade !== "F").length / counted.length) * 100) : null;
    const elig = finalLevel ? students.filter((s) => (s.graduation as { status?: string })?.status === "ELIGIBLE").length : 0;
    return json(200, {
      department: { id: d.id, name: d.name },
      level,
      semester: { id: SEM, label: SEM_LABEL },
      finalLevel,
      courses: deptSheets.map((s) => ({ id: s.id, code: s.code, units: s.units, status: s.status, statusLabel: statusLabel(b, s) })),
      students,
      cards: {
        students: students.length,
        coursesIn: deptSheets.filter((s) => s.status !== "DRAFT" && s.status !== "RETURNED").length,
        coursesTotal: deptSheets.length,
        ...(passRate != null ? { passRate } : {}),
        probation: students.filter((s) => s.standing === "PROBATION").length,
        carryOvers: students.reduce((a, s) => a + s.cells.filter((c) => c.grade === "F").length, 0),
        ...(finalLevel ? { eligibleToGraduate: { eligible: elig, of: students.length } } : {}),
      },
    });
  }
  if (path === "/results/summary" && method === "GET") {
    if (!["DEAN", "ODEL_DIRECTOR", "ODEL_ADMIN", "REGISTRY", "MANAGEMENT", "HOD"].includes(w.role)) return forbidden();
    const facultyId = url.searchParams.get("facultyId");
    const idx = Math.max(0, b.steps.indexOf(stepOf(w.role) ?? "HOD"));
    const groupBy = facultyId ? "DEPARTMENT" : "FACULTY";
    const units = facultyId ? b.depts.filter((d) => d.facultyId === facultyId).map((d) => ({ id: d.id, name: d.name, sheets: b.sheets.filter((s) => s.dept === d.id) })) : b.faculties.map((f) => ({ id: f.id, name: f.name, sheets: b.sheets.filter((s) => deptOf(b, s.dept).facultyId === f.id) }));
    const rowOf = (x: { id: string; name: string; sheets: MSheet[] }) => {
      const all = x.sheets.flatMap((s) => s.rows.map(computeRow)).filter((c) => c.point != null);
      const sids = new Set(x.sheets.flatMap((s) => s.rows.map((r) => r.sid)));
      const least = [...x.sheets].sort((p, q) => rank(b, p) - rank(b, q))[0];
      return {
        id: x.id,
        name: x.name,
        sheets: x.sheets.length,
        approvedHere: x.sheets.filter((s) => (s.status === "SUBMITTED" ? (s.step ?? 0) > idx : s.status === "APPROVED" || s.status === "PUBLISHED")).length,
        students: sids.size,
        ...(all.length ? { passRate: Math.round((all.filter((c) => (c.point ?? 0) > 0).length / all.length) * 100) } : {}),
        probation: [...sids].filter((sid) => {
          const st = stu(b, sid)!;
          const lines = linesFor(b, sid, b.sheets.filter((s) => s.level === st.level));
          const g2 = gpaOf(lines);
          const e = st.earlier.reduce((a, y) => ({ u: a.u + y.units, p: a.p + y.points }), { u: 0, p: 0 });
          return e.u + g2.units > 0 && (e.p + g2.points) / (e.u + g2.units) < 1;
        }).length,
        status: least ? (least.status === "SUBMITTED" ? `SUBMITTED:${b.steps[least.step ?? 0]}` : least.status) : "DRAFT",
        statusLabel: least ? statusLabel(b, least) : "No sheets",
      };
    };
    const rows = units.filter((x) => x.sheets.length).map(rowOf);
    const tot = rowOf({ id: "all", name: "All", sheets: units.flatMap((x) => x.sheets) });
    return json(200, { semester: { id: SEM, label: SEM_LABEL }, groupBy, rows, totals: tot });
  }

  // ---- changes
  if (path === "/results/changes" && method === "GET") {
    const status = url.searchParams.get("status");
    const list = b.changes.filter((c) => {
      const s = b.sheets.find((x) => x.id === c.sheetId)!;
      if (status && c.status !== status) return false;
      if (w.role === "LECTURER") return c.requestedBy === w.name;
      return sees(b, w, s);
    });
    return json(200, { items: list.map((c) => changeView(b, c)) });
  }
  if (path === "/results/changes/evidence-link" && method === "POST") {
    const x = await body<{ fileName?: string; size?: number }>(ctx.req);
    if (!/\.(pdf|png|jpe?g)$/i.test(x.fileName ?? "")) return invalid({ fileName: "Attach a PDF or a photo (JPG or PNG)." });
    if ((x.size ?? 0) > 5 * 1024 * 1024) return invalid({ size: "The file is over 5 MB. Attach a smaller scan or photo." });
    const t = uploadTicket(x.fileName!, "application/octet-stream");
    return json(200, { key: t.key, url: t.uploadUrl, method: "PUT", headers: t.headers, expiresAt: t.expiresAt });
  }
  if ((m = path.match(/^\/results\/changes\/([^/]+)\/(approve|sign-off|decline)$/)) && method === "POST") {
    const c = b.changes.find((x) => x.id === m![1]);
    if (!c) return notFound("that change request");
    const s = b.sheets.find((x) => x.id === c.sheetId)!;
    const action = m[2];
    if (action === "approve") {
      if (w.role !== "HOD" || !sees(b, w, s)) return err(403, "not_your_step", "The HOD of the course's department approves a change first.");
      if (c.status !== "WAITING_HOD") return err(409, "already_decided", "This change request is no longer waiting for the HOD.");
      c.status = "WAITING_DIRECTOR";
      c.hod = { by: w.name, at: Date.now() };
      audit(b, w, "RESULTS_CHANGE_HOD_APPROVED", s.code, `${w.name} approved the change to ${stu(b, c.sid)!.name}'s ${s.code} score`, null, { status: "WAITING_DIRECTOR" });
    } else if (action === "sign-off") {
      if (w.role !== "ODEL_DIRECTOR") return err(403, "not_your_step", "The ODeL director signs off a change after the HOD.");
      if (c.status !== "WAITING_DIRECTOR") return err(409, "already_decided", "This change request is not waiting for the director.");
      c.status = "APPLIED";
      c.director = { by: w.name, at: Date.now() };
      applyChange(b, c, w.name);
      audit(b, w, "RESULTS_CHANGE_APPLIED", s.code, `${w.name} signed off the change: ${stu(b, c.sid)!.name} ${s.code} ${c.part === "CA" ? "coursework" : "exam"} ${c.oldScore} → ${c.newScore}`, { [c.part === "CA" ? "ca" : "exam"]: c.oldScore, gpa: c.effect?.gpaBefore, cgpa: c.effect?.cgpaBefore }, { [c.part === "CA" ? "ca" : "exam"]: c.newScore, gpa: c.effect?.gpaAfter, cgpa: c.effect?.cgpaAfter });
    } else {
      const x = await body<{ reason?: string }>(ctx.req);
      if ((x.reason ?? "").trim().length < 5) return invalid({ reason: "Say why it is declined (at least 5 characters): the lecturer reads this." });
      const step = c.status === "WAITING_HOD" ? "HOD" : c.status === "WAITING_DIRECTOR" ? "DIRECTOR" : null;
      if (!step) return err(409, "already_decided", "This change request is already decided.");
      if ((step === "HOD" && w.role !== "HOD") || (step === "DIRECTOR" && w.role !== "ODEL_DIRECTOR")) return err(403, "not_your_step", `This change request is waiting for ${step === "HOD" ? "the HOD" : "the ODeL director"}.`);
      c.status = "DECLINED";
      c.declined = { by: w.name, at: Date.now(), reason: x.reason!.trim(), step };
      audit(b, w, "RESULTS_CHANGE_DECLINED", s.code, `${w.name} declined the change to ${stu(b, c.sid)!.name}'s ${s.code} score`, null, { reason: c.declined.reason });
    }
    return json(200, changeView(b, c));
  }

  // ---- publishing and holds
  const publisherOnly = () => err(403, "forbidden", "Only the ODeL director publishes results.");
  if (path === "/results/publish" && method === "GET") {
    if (!["ODEL_DIRECTOR", "ODEL_ADMIN", "REGISTRY", "MANAGEMENT"].includes(w.role)) return forbidden();
    const approved = b.sheets.filter((s) => s.status === "APPROVED");
    const sids = [...new Set(approved.flatMap((s) => s.rows.map((r) => r.sid)))];
    const held = sids.filter((sid) => heldNow(b, sid));
    const active = b.holds.filter((h) => h.status === "ACTIVE");
    return json(200, {
      semester: { id: SEM, label: SEM_LABEL },
      sheets: { approved: approved.length, total: b.sheets.length, waiting: b.sheets.filter((s) => s.status !== "APPROVED" && s.status !== "PUBLISHED").map((s) => ({ code: s.code, statusLabel: statusLabel(b, s) })) },
      students: { release: sids.length - held.length, held: held.length, total: sids.length },
      holds: { conduct: active.filter((h) => h.reason === "CONDUCT").length, university: active.filter((h) => h.reason === "UNIVERSITY").length },
      ...(b.scheduled ? { scheduled: { id: b.scheduled.id, at: iso(b.scheduled.at), label: at(b.scheduled.at) } } : {}),
      published: b.published.map((p) => ({ id: p.id, at: iso(p.at), label: at(p.at), released: p.released, held: p.held, sheets: p.sheets, by: p.by })),
      note: "Held results are never for fees. Corrections after publishing go through a change request.",
      canPublish: w.role === "ODEL_DIRECTOR" && approved.length > 0 && !b.scheduled,
    });
  }
  if (path === "/results/publish" && method === "POST") {
    if (w.role !== "ODEL_DIRECTOR") return publisherOnly();
    const x = await body<{ semesterId?: string; when?: "NOW" | "LATER"; at?: string; confirm?: boolean }>(ctx.req);
    if (x.confirm !== true) return err(400, "confirm_needed", "Confirm publishing: it cannot be undone.");
    if (!b.sheets.some((s) => s.status === "APPROVED")) return err(409, "nothing_to_publish", "No course sheets are approved by Senate yet.");
    if (x.when === "LATER") {
      const t = Date.parse(x.at ?? "");
      if (!Number.isFinite(t)) return invalid({ at: "Choose the date and time to publish." });
      if (t < Date.now()) return invalid({ at: "Choose a time in the future." });
      if (t > Date.now() + 60 * DAY) return invalid({ at: "Choose a time within the next 60 days." });
      if (b.scheduled) return err(409, "already_scheduled", `Publishing is already set for ${at(b.scheduled.at)}. Cancel it first to choose another time.`);
      b.scheduled = { id: uid(), at: t, by: w.name };
      audit(b, w, "RESULTS_PUBLISH_SCHEDULED", null, `${w.name} set publishing for ${at(t)}`, null, { at: iso(t) });
      return json(201, { id: b.scheduled.id, status: "SCHEDULED", scheduledFor: iso(t), scheduledLabel: at(t), released: 0, held: 0, sheets: b.sheets.filter((s) => s.status === "APPROVED").length, message: `Results will be published on ${at(t)}.` });
    }
    const p = publishNow(b, w.name)!;
    audit(b, w, "RESULTS_PUBLISHED", null, `${w.name} published ${SEM_LABEL}: ${p.released} released, ${p.held} held`, null, { released: p.released, held: p.held, sheets: p.sheets });
    return json(201, { id: p.id, status: "PUBLISHED", publishedAt: iso(p.at), released: p.released, held: p.held, sheets: p.sheets, message: `${p.released} ${p.released === 1 ? "student's results" : "students' results"} published · ${p.held} held` });
  }
  if ((m = path.match(/^\/results\/publish\/([^/]+)$/)) && method === "DELETE") {
    if (w.role !== "ODEL_DIRECTOR") return publisherOnly();
    if (!b.scheduled || b.scheduled.id !== m[1]) return notFound("that scheduled publishing");
    audit(b, w, "RESULTS_PUBLISH_CANCELLED", null, `${w.name} cancelled publishing set for ${at(b.scheduled.at)}`, { at: iso(b.scheduled.at) }, null);
    b.scheduled = null;
    return noContent();
  }
  const holdView = (h: MHold) => {
    const s = stu(b, h.sid)!;
    return { id: h.id, student: { id: s.id, matricNumber: s.matric, fullName: s.name }, centre: s.centre, semesterId: SEM, reason: h.reason, reasonLabel: h.reason === "CONDUCT" ? "Exam conduct case" : "Held at the university's request", note: h.note, since: iso(h.since), by: h.by, status: h.status, ...(h.releasedAt ? { releasedAt: iso(h.releasedAt), releasedBy: h.releasedBy } : {}) };
  };
  if (path === "/results/holds" && method === "GET") {
    if (!["ODEL_DIRECTOR", "ODEL_ADMIN", "REGISTRY", "MANAGEMENT"].includes(w.role)) return forbidden();
    return json(200, { items: b.holds.map(holdView) });
  }
  if (path === "/results/holds/students" && method === "GET") {
    if (!["ODEL_DIRECTOR", "ODEL_ADMIN", "REGISTRY"].includes(w.role)) return readOnly();
    const q = (url.searchParams.get("q") ?? "").trim();
    if (q.length < 2) return invalid({ q: "Type at least 2 letters of the name or matric number." });
    const size = Math.max(1, Math.min(20, Number(url.searchParams.get("size")) || 8));
    const norm = (x: string) => x.replace(/\s+/g, "").toUpperCase();
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    const items = b.students
      .filter((x) => norm(x.matric).includes(norm(q)) || words.every((wd) => x.name.toLowerCase().includes(wd)))
      .sort((x, y) => (norm(x.matric) === norm(q) ? 0 : 1) - (norm(y.matric) === norm(q) ? 0 : 1) || x.matric.localeCompare(y.matric))
      .slice(0, size)
      .map((x) => ({ id: x.id, matricNumber: x.matric, fullName: x.name, centre: x.centre, programme: "BSC-CSC-ODL", level: x.level, held: heldNow(b, x.id) }));
    return json(200, { items });
  }
  if (path === "/results/holds" && method === "POST") {
    if (!["ODEL_DIRECTOR", "ODEL_ADMIN", "REGISTRY"].includes(w.role)) return forbidden();
    const x = await body<{ studentId?: string; matricNumber?: string; semesterId?: string; reason?: string; note?: string }>(ctx.req);
    if (x.reason && x.reason !== "CONDUCT" && x.reason !== "UNIVERSITY") return err(400, "no_fee_holds", "Results are held only for a conduct case or at the university's request, never for fees.");
    const s = b.students.find((y) => y.id === x.studentId || (x.matricNumber && y.matric.toLowerCase() === x.matricNumber.trim().toLowerCase()));
    const fields: Record<string, string> = {};
    if (!s) fields.studentId = "Enter the matric number of a student with results this semester.";
    if (!x.reason) fields.reason = "Choose why the results are held.";
    if ((x.note ?? "").trim().length < 5) fields.note = "Add a note (at least 5 characters): the case or who asked.";
    if (Object.keys(fields).length) return invalid(fields);
    if (heldNow(b, s!.id)) return err(409, "already_held", `${s!.name}'s results are already held.`);
    const h: MHold = { id: uid(), sid: s!.id, reason: x.reason as MHold["reason"], note: x.note!.trim(), since: Date.now(), by: w.name, status: "ACTIVE", releasedAt: null, releasedBy: null };
    b.holds.unshift(h);
    audit(b, w, "RESULTS_HELD", null, `${w.name} held ${s!.name}'s results (${h.reason === "CONDUCT" ? "conduct case" : "university's request"})`, null, { studentId: s!.id, reason: h.reason });
    return json(201, holdView(h));
  }
  if ((m = path.match(/^\/results\/holds\/([^/]+)\/release$/)) && method === "POST") {
    if (!["ODEL_DIRECTOR", "ODEL_ADMIN", "REGISTRY"].includes(w.role)) return forbidden();
    const h = b.holds.find((y) => y.id === m![1]);
    if (!h) return notFound("that hold");
    if (h.status === "RELEASED") return err(409, "already_released", "These results are already released.");
    Object.assign(h, { status: "RELEASED", releasedAt: Date.now(), releasedBy: w.name });
    const t = termOf(b, h.sid);
    if (t) newBatch(b, "RELEASE", `Released · ${stu(b, h.sid)!.name}`, t.courses.map((c) => ({ sid: h.sid, sheet: b.sheets.find((s) => s.id === c.sheetId)! })));
    audit(b, w, "RESULTS_RELEASED", null, `${w.name} released ${stu(b, h.sid)!.name}'s results`, { status: "ACTIVE" }, { status: "RELEASED" });
    return json(200, holdView(h));
  }

  // ---- portal sync
  const batchItem = (bt: MBatch) => ({
    id: bt.id,
    kind: bt.kind,
    createdAt: iso(bt.createdAt),
    label: bt.label,
    records: bt.records.length,
    accepted: bt.records.filter((r) => r.status === "ACCEPTED").length,
    rejected: bt.records.filter((r) => r.status === "REJECTED").length,
    pending: bt.records.filter((r) => r.status === "PENDING").length,
    sentByFile: bt.records.filter((r) => r.status === "SENT_BY_FILE").length,
    mode: "fake",
  });
  const recordView = (r: MRecord) => {
    const s = stu(b, r.sid)!;
    return { id: r.id, student: { id: s.id, matricNumber: s.matric, fullName: s.name }, courseCode: r.courseCode, status: r.status, ...(r.reason ? { reason: r.reason } : {}), ...(r.fix ? { fix: r.fix } : {}), attempts: r.attempts, lastAttemptAt: iso(r.lastAttemptAt), ...(r.acceptedAt ? { acceptedAt: iso(r.acceptedAt) } : {}), log: r.log.map((l) => ({ at: iso(l.at), status: l.status, ...(l.reason ? { reason: l.reason } : {}) })) };
  };
  const retry = (r: MRecord) => {
    if (r.status !== "REJECTED") return false;
    const reason = portalCheck(b, stu(b, r.sid)!, r.courseCode);
    const t = Date.now();
    r.attempts++;
    r.lastAttemptAt = t;
    r.log.push({ at: t, status: reason ? "REJECTED" : "ACCEPTED", reason });
    if (!reason) Object.assign(r, { status: "ACCEPTED", reason: null, fix: null, acceptedAt: t });
    else r.reason = reason;
    return true;
  };
  if (path.startsWith("/results/sync")) {
    if (!["ODEL_DIRECTOR", "ODEL_ADMIN", "REGISTRY", "MANAGEMENT"].includes(w.role)) return forbidden();
    const held = b.holds.filter((h) => h.status === "ACTIVE" && termOf(b, h.sid)).length;
    if (path === "/results/sync" && method === "GET")
      return json(200, { items: b.batches.map(batchItem), withheld: held, ...(held ? { note: `${held} held record${held === 1 ? " is" : "s are"} sent when released.` } : {}) });
    if ((m = path.match(/^\/results\/sync\/batches\/([^/]+)(\/retry|\/portal\.csv)?$/))) {
      const bt = b.batches.find((x) => x.id === m![1]);
      if (!bt) return notFound("that sync batch");
      if (!m[2] && method === "GET") {
        const status = url.searchParams.get("status");
        return json(200, { batch: batchItem(bt), records: bt.records.filter((r) => !status || r.status === status).map(recordView) });
      }
      if (m[2] === "/retry" && method === "POST") {
        const rej = bt.records.filter((r) => r.status === "REJECTED");
        if (!rej.length) return json(200, { batch: batchItem(bt), records: [], message: `Nothing to send · all ${bt.records.length.toLocaleString("en-NG")} accepted` });
        rej.forEach(retry);
        audit(b, w, "RESULTS_SYNC_RETRIED", null, `${w.name} retried ${rej.length} rejected record${rej.length === 1 ? "" : "s"}`, null, { retried: rej.length });
        const still = bt.records.filter((r) => r.status === "REJECTED").length;
        return json(200, { batch: batchItem(bt), records: bt.records.filter((r) => r.status === "REJECTED").map(recordView), message: still ? `${still} still rejected: see the reason on each` : `All ${bt.records.length.toLocaleString("en-NG")} records accepted` });
      }
      if (m[2] === "/portal.csv" && method === "GET") {
        const rows = bt.records.map((r) => {
          const s = stu(b, r.sid)!;
          const sh = b.sheets.find((x) => x.id === r.sheetId)!;
          const row = sh.rows.find((x) => x.sid === r.sid)!;
          const c = computeRow(row);
          const t = termOf(b, r.sid);
          return [s.matric, s.name, "2026/2027", 1, sh.code, sh.title, sh.units, row.ca ?? "", row.exam ?? "", c.total ?? "", c.grade ?? "", c.point ?? "", t ? gpaOf(t.courses).gpa ?? "" : "", cgpaOf(b, r.sid) ?? ""];
        });
        return csvResponse(`portal-${bt.id.slice(0, 8)}.csv`, [["matric_number", "full_name", "session", "semester", "course_code", "course_title", "units", "ca", "exam", "total", "grade", "point", "gpa", "cgpa"], ...rows]);
      }
    }
    if ((m = path.match(/^\/results\/sync\/records\/([^/]+)(\/retry)?$/))) {
      const r = b.batches.flatMap((x) => x.records).find((x) => x.id === m![1]);
      if (!r) return notFound("that sync record");
      if (!m[2] && method === "GET") {
        const sh = b.sheets.find((x) => x.id === r.sheetId)!;
        const row = sh.rows.find((x) => x.sid === r.sid)!;
        const c = computeRow(row);
        return json(200, { record: recordView(r), payload: { matricNumber: stu(b, r.sid)!.matric, courseCode: r.courseCode, ca: row.ca, exam: row.exam, total: c.total, grade: c.grade } });
      }
      if (m[2] && method === "POST") {
        if (r.status !== "REJECTED") return json(200, recordView(r));
        retry(r);
        audit(b, w, "RESULTS_SYNC_RETRIED", r.courseCode, `${w.name} retried ${stu(b, r.sid)!.name}'s ${r.courseCode} record`, null, { status: r.status });
        return json(200, recordView(r));
      }
    }
    return notFound();
  }

  // ---- audit and settings
  if (path === "/results/audit" && method === "GET") {
    if (w.role === "LECTURER") return forbidden();
    const q = url.searchParams;
    const all = b.audit.filter((a) => (!q.get("courseId") || a.course === q.get("courseId")) && (!q.get("actorId") || a.actor.name === q.get("actorId")) && (!q.get("action") || a.action === q.get("action")) && (!q.get("from") || new Date(a.at + HOUR).toISOString().slice(0, 10) >= q.get("from")!) && (!q.get("to") || new Date(a.at + HOUR).toISOString().slice(0, 10) <= q.get("to")!));
    const page = Math.max(0, Number(q.get("page") ?? 0) || 0);
    const size = Math.min(200, Math.max(1, Number(q.get("size") ?? 50) || 50));
    const label = (a: string) => a.replace(/^RESULTS_/, "").toLowerCase().replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase()).replace("Ca ", "Coursework ").replace("Hod", "HOD");
    return json(200, {
      items: all.slice(page * size, page * size + size).map((a) => ({ at: iso(a.at), label: `${short(a.at)} · ${time(a.at)}`, action: a.action, actionLabel: label(a.action), actor: a.actor, ...(a.course ? { course: a.course } : {}), summary: a.summary, ...(a.old ? { old: a.old } : {}), ...(a.new ? { new: a.new } : {}) })),
      page,
      size,
      total: all.length,
      filters: {
        courses: [...new Set(b.audit.map((a) => a.course).filter((c): c is string => !!c))].sort().map((c) => ({ id: c, label: c })),
        people: [...new Set(b.audit.map((a) => a.actor.name))].sort().map((p) => ({ id: p, label: p })),
        actions: [...new Set(b.audit.map((a) => a.action))].sort().map((a) => ({ id: a, label: label(a) })),
      },
    });
  }
  if (path === "/results/settings" && method === "GET") {
    return json(200, { steps: b.steps.map((k) => ({ kind: k, label: STEP_LABEL[k] })), available: ["HOD", "FACULTY_BOARD", "DIRECTOR", "SENATE"], senateRecorders: ["REGISTRY", "ODEL_ADMIN"], publisher: "ODEL_DIRECTOR", portalMode: "fake" });
  }
  if (path === "/results/settings" && method === "PUT") {
    if (w.role !== "ODEL_ADMIN") return readOnly();
    const x = await body<{ steps?: Kind[] }>(ctx.req);
    const steps = x.steps ?? [];
    const bad = !steps.length ? "Choose at least one approval step." : steps.length > 4 ? "Choose at most four approval steps." : new Set(steps).size !== steps.length ? "Each step can appear only once." : steps.includes("SENATE") && steps.at(-1) !== "SENATE" ? "Senate must be the last step." : null;
    if (bad) return invalid({ steps: bad });
    const inChain = b.sheets.filter((s) => s.status === "SUBMITTED").length;
    if (inChain) return err(409, "in_progress", `${inChain} sheet${inChain === 1 ? " is" : "s are"} being approved. Change the order when they are approved or returned.`);
    b.steps = steps;
    audit(b, w, "RESULTS_SETTINGS_CHANGED", null, `${w.name} changed the approval order`, null, { steps });
    return json(200, { steps: b.steps.map((k) => ({ kind: k, label: STEP_LABEL[k] })), available: ["HOD", "FACULTY_BOARD", "DIRECTOR", "SENATE"], senateRecorders: ["REGISTRY", "ODEL_ADMIN"], publisher: "ODEL_DIRECTOR", portalMode: "fake" });
  }
  return notFound();
}

function advance(b: B6, s: MSheet) {
  const next = (s.step ?? 0) + 1;
  s.updatedAt = Date.now();
  if (next >= b.steps.length) {
    s.status = "APPROVED";
    s.step = null;
  } else s.step = next;
}
function returnSheet(b: B6, s: MSheet, kind: Kind, by: string, comment: string) {
  s.timeline.push({ action: "RETURNED", step: kind, by, at: Date.now(), comment, answer: null });
  s.status = "RETURNED";
  s.step = null;
  s.returned = { by, kind, comment, at: Date.now() };
  s.updatedAt = Date.now();
  // the API keeps every row as it is at the return; what she changes since shows old → new
  for (const r of s.rows) {
    const c = computeRow(r);
    r.was = { ca: r.ca, exam: r.exam, decision: r.decision, total: c.total ?? null, grade: c.grade ?? null, at: Date.now() };
  }
}
function rank(b: B6, s: MSheet) {
  return s.status === "DRAFT" || s.status === "RETURNED" ? -1 : s.status === "SUBMITTED" ? s.step ?? 0 : s.status === "APPROVED" ? 10 : 11;
}
