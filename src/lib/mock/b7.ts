// B7 mock (ODEL_MOCK_API=1): centre-service (docs/api-b7-centres.md), reporting-service (docs/api-b7-reporting.md) and the
// small cbt-service additions (back in service, checks, faults), in memory per university.
// The demo (Wesley), 2026/2027 · 1st semester, week 5: Akure Study Centre (Mrs Bisi Ade) has 412 students, 389 paid, 371
// registered, 71% active this week and 37 inactive; CBT Room 1 has 30 computers; Saturday's MTH 211 revision tutorial in Hall B
// has 24 students on its list (Adeola Okafor among them, Grace Eze not); a GST 201 tutorial is today and last Saturday's CSC 201
// study group was saved 15 of 18. Dr Ronke Afolabi's director view covers 28 centres (Port Harcourt at 48%), 194 courses
// (MTH 211 has had no content for two weeks). Prof. Bayo Adebayo (management) reads everything and changes nothing.
import type { Uni } from "./b1-data";
import { pdf } from "./b2";
import { b5For } from "./b5";
import { body, err, forbidden, invalid, json, notFound, uid, type B1Ctx } from "./b1-util";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const MIN = 60_000;
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const CODE_CHARS = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
const SEM = { id: "sem-2627-1", label: "2026/2027 · 1st semester", week: 5, startsOn: "", endsOn: "" };
const QR_SECONDS = 20;

// ---------------------------------------------------------------- Lagos labels (UTC+1, no summer time)
const lg = (t: number) => new Date(t + HOUR);
const ymd = (t: number) => lg(t).toISOString().slice(0, 10);
const hhmm = (t: number) => lg(t).toISOString().slice(11, 16);
const time12 = (t: number) => {
  const d = lg(t);
  const h = d.getUTCHours();
  return `${h % 12 || 12}:${String(d.getUTCMinutes()).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;
};
const short = (t: number) => `${lg(t).getUTCDate()} ${MONTHS[lg(t).getUTCMonth()]}`;
const dayShort = (t: number) => `${DAYS[lg(t).getUTCDay()]} ${short(t)}`;
const fullDate = (t: number) => `${short(t)} ${lg(t).getUTCFullYear()}`;
const at = (date: string, hm: string) => Date.parse(`${date}T${hm}:00+01:00`);
const iso = (t: number) => new Date(t).toISOString();
const todayStr = () => ymd(Date.now());
const sessLabel = (s: { startsAt: number; endsAt: number }) => `${dayShort(s.startsAt)} · ${time12(s.startsAt)} – ${time12(s.endsAt)}`;
const ago = (days: number | null) => (days == null ? "Never" : days === 0 ? "Today" : days === 1 ? "Yesterday" : `${days} days ago`);
const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : undefined);

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}
const rnd = (seed: string) => (hash(seed) % 10000) / 10000;

// ---------------------------------------------------------------- names
const FIRST = ["Adaeze", "Babatunde", "Chiamaka", "Damilola", "Ebuka", "Folake", "Gbenga", "Hadiza", "Ifeanyi", "Jumoke", "Kelechi", "Lola", "Mustapha", "Nkechi", "Olumide", "Precious", "Rasheed", "Sola", "Temitope", "Uche", "Victoria", "Wale", "Yetunde", "Zainab", "Ayodele", "Bolanle", "Chinedu", "Dayo", "Funke", "Ibrahim", "Kehinde", "Moses", "Ngozi", "Seun", "Taiwo", "Yusuf"];
const LAST = ["Adeyemi", "Balogun", "Chukwu", "Danjuma", "Eze", "Fashola", "Garba", "Ige", "Johnson", "Kalu", "Lawal", "Mohammed", "Nwankwo", "Obi", "Okonkwo", "Olaniyan", "Peters", "Salami", "Tijani", "Udoh", "Williams", "Yakubu", "Ade", "Bakare", "Ogunleye", "Akinola", "Effiong", "Okoro", "Ajibola", "Musa"];

// ---------------------------------------------------------------- reporting world: centres, programmes, courses
interface RCentre { id: string; code: string; name: string; short: string; coordinator: string | null; count: number; active: number; paid: number; reg: number; inactive: number; pass: number | null; computers: number; rooms: number }
const C = (id: string, code: string, short: string, name: string, coordinator: string | null, count: number, active: number, paid: number, reg: number, inactive: number, pass: number | null, computers = 30, rooms = 2): RCentre => ({ id, code, short, name, coordinator, count, active, paid, reg, inactive, pass, computers, rooms });
const OTHER = ["Ilorin", "Kano", "Enugu", "Benin", "Owerri", "Jos", "Kaduna", "Calabar", "Uyo", "Abeokuta", "Osogbo", "Ado-Ekiti", "Lokoja", "Makurdi", "Minna", "Sokoto", "Maiduguri", "Yola", "Bauchi", "Asaba", "Warri", "Awka"];
function rCentres(): RCentre[] {
  const out = [
    C("ce-akr", "AKR", "Akure", "Akure Study Centre", "Mrs Bisi Ade", 412, 0.71, 0.944, 0.9, 0.09, 78, 70, 3),
    C("ce-ond", "OND", "Ondo (main campus)", "Ondo (main campus)", "Mr Femi Ola", 388, 0.62, 0.92, 0.88, 0.1, 69, 120, 2),
    C("ce-lag", "LAG", "Lagos (Ikeja)", "Lagos (Ikeja) Study Centre", null, 356, 0.66, 0.9, 0.86, 0.11, 72, 40, 2),
    C("ce-ibd", "IBD", "Ibadan", "Ibadan Study Centre", "Dr Sade Aina", 301, 0.58, 0.93, 0.85, 0.12, 74, 0, 1),
    C("ce-abj", "ABJ", "Abuja", "Abuja Study Centre", "Mr Musa Bello", 244, 0.76, 0.95, 0.9, 0.07, 80, 30, 1),
    C("ce-phc", "PHC", "Port Harcourt", "Port Harcourt Study Centre", "Ibim George", 186, 0.48, 0.88, 0.8, 0.2, 61, 40, 2),
  ];
  let left = 3512 - out.reduce((a, c) => a + c.count, 0);
  OTHER.forEach((n, i) => {
    const count = i === OTHER.length - 1 ? left : 62 + ((hash(n) % 30) | 0);
    left -= count;
    out.push(C(`ce-${n.toLowerCase().replace(/[^a-z]/g, "")}`, n.slice(0, 3).toUpperCase(), n, `${n} Study Centre`, `${FIRST[hash(n) % FIRST.length]} ${LAST[hash(n + "x") % LAST.length]}`, count, n === "Ilorin" ? 0.68 : 0.7 + (hash(n) % 12) / 100, 0.94, 0.89, 0.08, 70 + (hash(n) % 15), 30, 1));
  });
  return out;
}
interface RProg { id: string; code: string; name: string; faculty: string; facultyId: string; pass: number }
const PROGS: RProg[] = [
  { id: "pg-csc", code: "BSC-CSC-ODL", name: "B.Sc. Computer Science", faculty: "Science", facultyId: "f-sci", pass: 74 },
  { id: "pg-ift", code: "BSC-IFT-ODL", name: "B.Sc. Information Technology", faculty: "Science", facultyId: "f-sci", pass: 76 },
  { id: "pg-acc", code: "BSC-ACC-ODL", name: "B.Sc. Accounting", faculty: "Management Sciences", facultyId: "f-mgt", pass: 71 },
  { id: "pg-edm", code: "BED-MTH-ODL", name: "B.Ed. Mathematics", faculty: "Education", facultyId: "f-edu", pass: 69 },
  { id: "pg-edb", code: "BED-BIO-ODL", name: "B.Ed. Biology", faculty: "Education", facultyId: "f-edu", pass: 73 },
  { id: "pg-eco", code: "BSC-ECO-ODL", name: "B.Sc. Economics", faculty: "Social Sciences", facultyId: "f-soc", pass: 70 },
  { id: "pg-pol", code: "BSC-POL-ODL", name: "B.Sc. Political Science", faculty: "Social Sciences", facultyId: "f-soc", pass: 78 },
  { id: "pg-bus", code: "BSC-BUS-ODL", name: "B.Sc. Business Administration", faculty: "Management Sciences", facultyId: "f-mgt", pass: 75 },
  { id: "pg-mcm", code: "BSC-MCM-ODL", name: "B.Sc. Mass Communication", faculty: "Social Sciences", facultyId: "f-soc", pass: 77 },
  { id: "pg-pha", code: "BSC-PHA-ODL", name: "B.Sc. Public Health", faculty: "Science", facultyId: "f-sci", pass: 80 },
  { id: "pg-edp", code: "BED-PHY-ODL", name: "B.Ed. Physics", faculty: "Education", facultyId: "f-edu", pass: 66 },
  { id: "pg-pad", code: "BSC-PAD-ODL", name: "B.Sc. Public Administration", faculty: "Management Sciences", facultyId: "f-mgt", pass: 72 },
];
interface RCourse { id: string; code: string; title: string; lecturer: { id: string; name: string } | null; hod: { id: string; name: string } | null; lastWeek: number | null; contentThisWeek: boolean; noContent2Weeks: boolean; liveHeld: number; liveThisWeek: boolean; students: number; results: { status: string; step?: string; label: string } | null; programmeId: string; level: number }
function rCourses(): RCourse[] {
  const fixed: RCourse[] = [
    { id: "c-mth211", code: "MTH 211", title: "Linear Algebra I", lecturer: { id: "p-kade", name: "Prof. Kunle Ade" }, hod: { id: "p-bojo", name: "Dr Bola Ojo" }, lastWeek: 3, contentThisWeek: false, noContent2Weeks: true, liveHeld: 1, liveThisWeek: false, students: 612, results: { status: "SUBMITTED", step: "HOD", label: "With the HOD" }, programmeId: "pg-csc", level: 200 },
    { id: "c-csc201", code: "CSC 201", title: "Data Structures and Algorithms", lecturer: { id: "p-bello", name: "Dr Funmi Bello" }, hod: { id: "p-kadeyemi", name: "Prof. Kehinde Adeyemi" }, lastWeek: 5, contentThisWeek: true, noContent2Weeks: false, liveHeld: 5, liveThisWeek: true, students: 540, results: { status: "PUBLISHED", label: "Published" }, programmeId: "pg-csc", level: 200 },
    { id: "c-csc203", code: "CSC 203", title: "Computer Architecture", lecturer: { id: "p-lawal", name: "Dr Musa Lawal" }, hod: { id: "p-kadeyemi", name: "Prof. Kehinde Adeyemi" }, lastWeek: 5, contentThisWeek: true, noContent2Weeks: false, liveHeld: 4, liveThisWeek: true, students: 498, results: { status: "PUBLISHED", label: "Published" }, programmeId: "pg-csc", level: 200 },
    { id: "c-gst201", code: "GST 201", title: "Entrepreneurship Studies", lecturer: { id: "p-tade", name: "Dr Tade Ogunleye" }, hod: { id: "p-hgst", name: "Dr Ronke Ajayi" }, lastWeek: 5, contentThisWeek: true, noContent2Weeks: false, liveHeld: 5, liveThisWeek: true, students: 1650, results: { status: "PUBLISHED", label: "Published" }, programmeId: "pg-acc", level: 200 },
    { id: "c-eco203", code: "ECO 203", title: "Intermediate Microeconomics", lecturer: null, hod: { id: "p-heco", name: "Dr Chika Obi" }, lastWeek: 4, contentThisWeek: false, noContent2Weeks: false, liveHeld: 2, liveThisWeek: false, students: 312, results: { status: "DRAFT", label: "Draft" }, programmeId: "pg-eco", level: 200 },
  ];
  const subj = [["MTH", "Mathematics"], ["CSC", "Computing"], ["ACC", "Accounting"], ["EDU", "Education"], ["BIO", "Biology"], ["ECO", "Economics"], ["POL", "Politics"], ["BUS", "Business"], ["MCM", "Media"], ["PHY", "Physics"], ["PAD", "Administration"], ["PHS", "Health"]];
  const out = [...fixed];
  let i = 0;
  while (out.length < 194) {
    const [code, word] = subj[i % subj.length];
    const num = 101 + Math.floor(i / subj.length) * 2 + (i % 2) * 100;
    i++;
    const c = `${code} ${num}`;
    if (out.some((x) => x.code === c)) continue;
    const r = hash(c);
    const n2 = out.length;
    // 176 with content this week, 151 with a live class this week, 9 with no content for two weeks, 12 results pending, 3 no lecturer
    const content = n2 < 177;
    const live = n2 < 152;
    out.push({
      id: `c-${code.toLowerCase()}${num}`, code: c, title: `${word} ${["Foundations", "Methods", "Practice", "Theory", "Studies"][r % 5]} ${["I", "II", "III"][r % 3]}`,
      lecturer: n2 >= 191 ? null : { id: `p-l${n2}`, name: `${["Dr", "Prof.", "Mr", "Mrs"][r % 4]} ${FIRST[r % FIRST.length]} ${LAST[(r >>> 3) % LAST.length]}` },
      hod: { id: `p-h${code}`, name: `Dr ${FIRST[(r >>> 5) % FIRST.length]} ${LAST[(r >>> 7) % LAST.length]}` },
      lastWeek: content ? 5 : n2 >= 186 ? 2 : 4, contentThisWeek: content, noContent2Weeks: n2 >= 186, liveHeld: live ? 5 : 3, liveThisWeek: live, students: 40 + (r % 400),
      results: n2 >= 183 && n2 < 190 ? { status: "SUBMITTED", step: "HOD", label: "With the HOD" } : { status: "PUBLISHED", label: "Published" },
      programmeId: PROGS[i % PROGS.length].id, level: [100, 200, 300, 400][r % 4],
    });
  }
  return out;
}

// ---------------------------------------------------------------- students (one generator for every centre)
interface Stu {
  id: string;
  name: string;
  matric: string;
  centreId: string;
  programmeId: string;
  level: number;
  registered: boolean;
  courseIds: string[];
  fee: "PAID" | "NOT_PAID" | "CONFIRMING";
  paidAt: number | null;
  /** days since last activity; null = never active */
  lastDays: number | null;
  attendance: number | null;
  email: string | null;
  real: boolean;
}
const UNITS: Record<string, number> = { "c-csc201": 3, "c-csc203": 3, "c-csc205": 2, "c-gst201": 2, "c-mth211": 3, "c-sta201": 3, "c-csc207": 3 };
const CORE_200 = ["c-csc201", "c-csc203", "c-csc205", "c-csc207", "c-gst201", "c-sta201"];

function genStudents(u: Uni, rc: RCentre): Stu[] {
  const out: Stu[] = [];
  if (rc.id === "ce-akr") {
    const real = (id: string, extra: Partial<Stu>): Stu | null => {
      const s = u.students.find((x) => x.id === id);
      if (!s) return null;
      const p = u.programmes.find((x) => x.code === s.programmeCode);
      return { id: s.id, name: `${s.firstName} ${s.surname}`, matric: s.matricNumber, centreId: rc.id, programmeId: p?.id ?? "pg-csc", level: s.level, registered: true, courseIds: [...CORE_200, "c-mth211"], fee: "PAID", paidAt: Date.parse("2026-12-04T09:12:00+01:00"), lastDays: 0, attendance: 83, email: s.email, real: true, ...extra };
    };
    for (const s of [real("st-1", {}), real("st-2", { lastDays: 1, attendance: 75 }), real("st-6", { courseIds: ["c-gst201"], lastDays: 2, attendance: 50 })]) if (s) out.push(s);
  }
  const n = rc.count;
  for (let i = out.length; i < n; i++) {
    const r = hash(`${rc.id}-${i}`);
    const name = `${FIRST[r % FIRST.length]} ${LAST[(r >>> 6) % LAST.length]}`;
    const prog = PROGS[(r >>> 3) % (rc.id === "ce-akr" ? 4 : PROGS.length)];
    const level = [100, 200, 200, 300, 400][(r >>> 9) % 5];
    let registered: boolean, fee: Stu["fee"], lastDays: number | null;
    if (rc.id === "ce-akr") {
      // exactly: 41 not registered, 23 not paid, 37 inactive (14+ days), 71 between 7 and 13 days, the rest this week
      registered = !(i >= 200 && i < 241);
      fee = i >= 100 && i < 123 ? (i === 100 ? "CONFIRMING" : "NOT_PAID") : "PAID";
      lastDays = i >= 3 && i < 40 ? (i % 6 === 0 ? null : 14 + (r % 30)) : i >= 40 && i < 111 ? 7 + (r % 7) : r % 6;
    } else {
      registered = rnd(`${rc.id}r${i}`) < rc.reg;
      fee = rnd(`${rc.id}f${i}`) < rc.paid ? "PAID" : "NOT_PAID";
      const x = rnd(`${rc.id}a${i}`);
      lastDays = x < rc.inactive ? (x < rc.inactive / 4 ? null : 14 + (r % 25)) : x < rc.inactive + rc.active ? r % 7 : 7 + (r % 7);
    }
    const isCsc200 = prog.id === "pg-csc" && level === 200;
    const courseIds = !registered ? [] : isCsc200 ? [...CORE_200, ...(rc.id === "ce-akr" && out.filter((s) => s.courseIds.includes("c-mth211")).length < 24 ? ["c-mth211"] : [])] : ["c-gst201", `c-${prog.code.slice(4, 7).toLowerCase()}${level + 1}`];
    out.push({
      id: `${rc.id}-s${i}`, name, matric: `WU/ODL/${24 - Math.floor(level / 100) + 2}/${String(1000 + ((r >>> 4) % 8999)).padStart(4, "0")}`, centreId: rc.id, programmeId: prog.id, level, registered, courseIds, fee,
      paidAt: fee === "PAID" ? Date.parse("2026-12-04T09:00:00+01:00") + (r % 40) * DAY : null, lastDays,
      attendance: lastDays == null ? null : lastDays > 13 ? 10 + (r % 30) : 45 + (r % 55),
      email: r % 23 === 0 ? null : `${name.toLowerCase().replace(/[^a-z]+/g, ".")}${r % 97}@gmail.com`, real: false,
    });
  }
  // a student at Lagos (another centre): Kola Obi
  if (rc.id === "ce-lag" && out[0]) Object.assign(out[0], { id: "ce-lag-kola", name: "Kola Obi", matric: "WU/ODL/25/0310", programmeId: "pg-csc", level: 200, registered: true, courseIds: [...CORE_200, "c-mth211"] });
  return out;
}

// ---------------------------------------------------------------- centre-service state
interface MarkRec { mark: "PRESENT" | "LATE" | "ABSENT" | null; source: string | null; at: number | null; by: string | null; script: boolean }
interface Sess {
  id: string;
  centreId: string;
  kind: "TUTORIAL" | "PAPER_EXAM";
  courseId: string;
  title: string;
  roomId: string | null;
  startsAt: number;
  endsAt: number;
  facilitator: string | null;
  status: "SCHEDULED" | "CANCELLED";
  cancelReason: string | null;
  lateAfter: number;
  list: string[];
  marks: Map<string, MarkRec>;
  savedAt: number | null;
  checkIn: { open: boolean; closesAt: number | null; closedAt: number | null; key: string };
  refused: { name: string; matricNumber: string; reason: string; at: number }[];
  corrections: { studentId: string; fullName: string; from: string | null; to: string | null; reason: string; by: string; at: number }[];
}
interface CR { id: string; centreId: string; field: "OPENING_HOURS" | "PHONE" | "POWER_BACKUP"; current: string | null; proposed: string; reason: string | null; status: "PENDING" | "APPROVED" | "DECLINED" | "WITHDRAWN"; requestedBy: string; requestedById: string; requestedAt: number; decidedBy: string | null; decidedAt: number | null; declineReason: string | null }
interface Msg { id: string; centreId: string | null; subject: string; body: string; from: { name: string; role: string }; audience: string; sentAt: number; recipients: { name: string; matricNumber: string | null; role: string; copy: boolean; email: string | null; status: string; bell: boolean }[] }
interface Fault { roomId: string; seat: string; note: string | null; reportedAt: number; reportedBy: string; backBy: string | null; fixedOn: string | null; fixedBy: string | null; fixNote: string | null }
interface Check { id: string; roomId: string; checkedOn: string; allWorking: boolean; faultySeats: string[]; note: string | null; by: string; at: number }

interface B7 {
  demo: boolean;
  newSession: boolean;
  centres: RCentre[];
  courses: RCourse[];
  students: Map<string, Stu[]>;
  sessions: Sess[];
  notes: Map<string, { id: string; body: string; by: string; at: number }[]>;
  requests: CR[];
  hours: Map<string, { openingHours: string | null; powerBackup: string | null; phone: string | null }>;
  messages: Msg[];
  batches: Map<string, { sessionId: string; answer: unknown }>;
  faults: Fault[];
  checks: Check[];
  tries: Map<string, number[]>;
  computedAt: number;
  lastManual: number | null;
}

const g = globalThis as unknown as { __odelB7?: Map<Uni, B7> };

export function b7For(u: Uni, demo: boolean): B7 {
  g.__odelB7 ??= new Map();
  let b = g.__odelB7.get(u);
  if (!b) {
    b = seed(u, demo);
    g.__odelB7.set(u, b);
  }
  return b;
}

function nextSaturday(): string {
  const now = Date.now();
  const dow = lg(now).getUTCDay();
  return ymd(now + ((6 - dow + 7) % 7) * DAY);
}

function seed(u: Uni, demo: boolean): B7 {
  const b: B7 = { demo, newSession: false, centres: demo ? rCentres() : [], courses: demo ? rCourses() : [], students: new Map(), sessions: [], notes: new Map(), requests: [], hours: new Map(), messages: [], batches: new Map(), faults: [], checks: [], tries: new Map(), computedAt: Date.now() - 6 * MIN, lastManual: null };
  if (!demo) return b;
  // Akure's rooms for CD-04 and the sessions: CBT Room 1 (30 computers) and Hall B (tutorials and paper exams)
  if (!u.rooms.some((r) => r.id === "r-akr-cbt1")) u.rooms.push({ id: "r-akr-cbt1", centreId: "ce-akr", name: "CBT Room 1", seats: 30, computers: 30 }, { id: "r-akr-hallb", centreId: "ce-akr", name: "Hall B", seats: 120, computers: 0 });
  b5For(u, demo); // the out-of-order seats live in the B5 mock
  b.hours.set("ce-akr", { openingHours: "Mon–Sat 8:00 am – 6:00 pm", powerBackup: "Generator, 20 kVA", phone: "0803 412 7712" });
  b.faults.push({ roomId: (u.rooms.find((r) => r.centreId === "ce-akr" && r.name === "CBT Lab 1") ?? { id: "" }).id, seat: "A-27", note: "Monitor does not power on", reportedAt: Date.now() - 9 * DAY, reportedBy: "Mrs Bisi Ade", backBy: null, fixedOn: null, fixedBy: null, fixNote: null });
  b.checks.push({ id: uid(), roomId: "r-akr-cbt1", checkedOn: ymd(Date.now() - 7 * DAY), allWorking: true, faultySeats: [], note: null, by: "Bisi Ade", at: Date.now() - 7 * DAY });
  const akr = studentsOf(u, b, "ce-akr");
  const mthList = akr.filter((s) => s.courseIds.includes("c-mth211")).map((s) => s.id);
  const gstList = akr.filter((s) => s.courseIds.includes("c-gst201")).slice(0, 26).map((s) => s.id);
  const cscList = akr.filter((s) => s.courseIds.includes("c-csc201")).slice(0, 18).map((s) => s.id);
  const sat = nextSaturday();
  const mk = (id: string, courseId: string, title: string, roomId: string | null, date: string, from: string, to: string, list: string[], facilitator: string | null, kind: Sess["kind"] = "TUTORIAL"): Sess => ({
    id, centreId: "ce-akr", kind, courseId, title, roomId, startsAt: at(date, from), endsAt: at(date, to), facilitator, status: "SCHEDULED", cancelReason: null, lateAfter: 15, list,
    marks: new Map(list.map((sid) => [sid, { mark: null, source: null, at: null, by: null, script: false }])), savedAt: null, checkIn: { open: false, closesAt: null, closedAt: null, key: uid() }, refused: [], corrections: [],
  });
  const mth = mk("se-mth211", "c-mth211", "MTH 211 revision tutorial", "r-akr-hallb", sat, "10:00", "12:00", mthList, "Mr Dele Ojo");
  // today's GST 201 tutorial starts at the next whole hour after the next (before 10 pm), so it is always "today"
  const h = Math.min(22, lg(Date.now()).getUTCHours() + 2);
  const gst = mk("se-gst201", "c-gst201", "GST 201 tutorial", "r-akr-hallb", todayStr(), `${String(h).padStart(2, "0")}:00`, h >= 22 ? "23:30" : `${String(h + 1).padStart(2, "0")}:30`, gstList, "Mr Dele Ojo");
  const lastSat = ymd(at(sat, "10:00") - 7 * DAY);
  const csc = mk("se-csc201", "c-csc201", "CSC 201 study group", "r-akr-cbt1", lastSat, "10:00", "12:00", cscList, "Mrs Bisi Ade");
  csc.list.forEach((sid, i) => csc.marks.set(sid, { mark: i < 14 ? "PRESENT" : i === 14 ? "LATE" : "ABSENT", source: "TICK", at: csc.startsAt + 20 * MIN, by: "Mrs Bisi Ade", script: false }));
  csc.savedAt = csc.startsAt + 40 * MIN;
  const exam = mk("se-gst201-exam", "c-gst201", "GST 201 paper exam", "r-akr-hallb", ymd(Date.now() + 16 * DAY), "09:00", "11:00", gstList, null, "PAPER_EXAM");
  b.sessions.push(mth, gst, csc, exam);
  b.notes.set("st-1", [{ id: uid(), body: "Phone screen cracked; uses the centre lab for live classes.", by: "Mrs Bisi Ade", at: Date.now() - 12 * DAY }]);
  b.requests.push({ id: uid(), centreId: "ce-lag", field: "PHONE", current: "0803 555 0142", proposed: "0809 555 0142", reason: "The old line was disconnected.", status: "PENDING", requestedBy: "Mr Tayo Lawal", requestedById: "p-tlawal", requestedAt: Date.now() - 2 * DAY, decidedBy: null, decidedAt: null, declineReason: null });
  return b;
}

function studentsOf(u: Uni, b: B7, centreId: string): Stu[] {
  let list = b.students.get(centreId);
  if (!list) {
    const rc = b.centres.find((c) => c.id === centreId);
    list = rc && !b.newSession ? genStudents(u, rc) : [];
    b.students.set(centreId, list);
  }
  return list;
}
const allStudents = (u: Uni, b: B7) => b.centres.flatMap((c) => studentsOf(u, b, c.id));
function findStudent(u: Uni, b: B7, id: string): Stu | undefined {
  for (const c of b.centres) {
    const s = studentsOf(u, b, c.id).find((x) => x.id === id);
    if (s) return s;
  }
  return undefined;
}

// ---------------------------------------------------------------- roles
function myCentreIds(ctx: B1Ctx, b: B7): string[] | "ALL" {
  const role = ctx.staff?.role;
  if (role !== "CENTRE_COORDINATOR") return "ALL";
  if (ctx.staff?.fullName === "Mr Femi Ola") return ["ce-ond", "ce-ibd"];
  return b.centres.some((c) => c.id === "ce-akr") || ctx.uni.centres.some((c) => c.id === "ce-akr") ? ["ce-akr"] : [];
}
const centreName = (u: Uni, b: B7, id: string) => b.centres.find((c) => c.id === id)?.name ?? u.centres.find((c) => c.id === id)?.name ?? "that centre";
const readOnly = () => err(403, "read_only", "You can view this but not change it.");
const progOf = (id: string) => PROGS.find((p) => p.id === id) ?? PROGS[0];

// ---------------------------------------------------------------- centre-service views
function activityView(s: Stu) {
  return {
    ...(s.lastDays != null ? { lastActiveAt: iso(Date.now() - s.lastDays * DAY) } : {}),
    lastActiveLabel: ago(s.lastDays),
    inactive: s.lastDays == null || s.lastDays >= 14,
    daysInactive: s.lastDays ?? 30,
    ...(s.attendance != null ? { attendancePercent: s.attendance } : {}),
  };
}
const feeLabel = (f: string) => (f === "PAID" ? "Paid" : f === "CONFIRMING" ? "Confirming" : "Not paid");
function studentRow(s: Stu) {
  const p = progOf(s.programmeId);
  return {
    studentId: s.id, fullName: s.name, matricNumber: s.matric, programme: { id: p.id, code: p.code, name: p.name }, level: s.level, levelLabel: `${s.level} level`, status: "ACTIVE",
    registration: { registered: s.registered, courses: s.courseIds.length, units: s.courseIds.reduce((a, c) => a + (UNITS[c] ?? 2), 0), label: s.registered ? `Registered · ${s.courseIds.length} courses` : "Not registered" },
    fee: { status: s.fee, label: feeLabel(s.fee) },
    activity: activityView(s),
  };
}
function filterStudents(list: Stu[], f: Record<string, string | null | undefined>) {
  const q = (f.q ?? "").trim().toLowerCase();
  return list.filter((s) => {
    if (q && !`${s.name} ${s.matric}`.toLowerCase().includes(q)) return false;
    if (f.programmeId && s.programmeId !== f.programmeId) return false;
    if (f.level && String(s.level) !== String(f.level)) return false;
    if (f.registration === "REGISTERED" && !s.registered) return false;
    if (f.registration === "NOT_REGISTERED" && s.registered) return false;
    if (f.fee === "PAID" && s.fee !== "PAID") return false;
    if (f.fee === "NOT_PAID" && s.fee === "PAID") return false;
    if (f.fee === "CONFIRMING" && s.fee !== "CONFIRMING") return false;
    const inactive = s.lastDays == null || s.lastDays >= 14;
    if (f.activity === "INACTIVE" && !inactive) return false;
    if (f.activity === "ACTIVE" && (s.lastDays == null || s.lastDays >= 7)) return false;
    return true;
  });
}
function sortStudents(list: Stu[], sort: string | null) {
  const out = [...list];
  if (sort === "matric") out.sort((a, z) => a.matric.localeCompare(z.matric));
  else if (sort === "lastActive") out.sort((a, z) => (z.lastDays ?? 999) - (a.lastDays ?? 999));
  else if (sort === "attendance") out.sort((a, z) => (a.attendance ?? -1) - (z.attendance ?? -1));
  else if (sort === "daysInactive") out.sort((a, z) => (z.lastDays ?? 999) - (a.lastDays ?? 999));
  else out.sort((a, z) => (a.real === z.real ? a.name.localeCompare(z.name) : a.real ? -1 : 1));
  return out;
}

function sessView(u: Uni, b: B7, s: Sess) {
  const now = Date.now();
  autoClose(s);
  const room = s.roomId ? u.rooms.find((r) => r.id === s.roomId) : null;
  const course = courseOf(u, b, s.courseId);
  const marks = [...s.marks.values()];
  const present = marks.filter((m) => m.mark === "PRESENT").length;
  const late = marks.filter((m) => m.mark === "LATE").length;
  const absent = marks.filter((m) => m.mark === "ABSENT").length;
  const notMarked = s.list.length - present - late - absent;
  return {
    id: s.id, kind: s.kind, course, title: s.title, centre: { id: s.centreId, name: centreName(u, b, s.centreId) },
    ...(room ? { room: { id: room.id, name: room.name } } : {}),
    date: ymd(s.startsAt), startTime: hhmm(s.startsAt), endTime: hhmm(s.endsAt), label: sessLabel(s),
    ...(s.facilitator ? { facilitator: s.facilitator } : {}),
    status: s.status, when: s.endsAt < now ? "PAST" : ymd(s.startsAt) === todayStr() ? "TODAY" : "UPCOMING",
    ...(s.cancelReason ? { cancelReason: s.cancelReason } : {}),
    expected: s.list.length, marked: { present, late, absent, notMarked }, saved: s.savedAt != null,
    ...(s.savedAt != null ? { savedLabel: `${present + late} of ${s.list.length} · saved ${time12(s.savedAt)}` } : {}),
    lateAfterMinutes: s.lateAfter,
    checkIn: { open: s.checkIn.open, ...(s.checkIn.closesAt ? { closesAt: iso(s.checkIn.closesAt) } : {}), lateAfterMinutes: s.lateAfter, checkedIn: present + late },
  };
}
function courseOf(u: Uni, b: B7, id: string) {
  const c = b.courses.find((x) => x.id === id) ?? u.courses.find((x) => x.id === id);
  return c ? { id: c.id, code: c.code, title: c.title } : { id, code: "—", title: "Course" };
}
function autoClose(s: Sess) {
  if (s.checkIn.open && Date.now() > s.endsAt) {
    s.checkIn.open = false;
    s.checkIn.closedAt = s.endsAt;
  }
}

function attendanceView(u: Uni, b: B7, s: Sess) {
  const v = sessView(u, b, s);
  return {
    session: v,
    counts: { ...v.marked, expected: s.list.length },
    items: s.list.map((sid) => {
      const st = findStudent(u, b, sid);
      const m = s.marks.get(sid)!;
      return { studentId: sid, fullName: st?.name ?? "Student", matricNumber: st?.matric ?? "", ...(m.mark ? { mark: m.mark } : {}), ...(m.source ? { source: m.source } : {}), ...(m.at ? { markedAt: iso(m.at) } : {}), ...(m.by ? { markedBy: m.by } : {}), scriptCollected: m.script };
    }).sort((a, z) => a.fullName.localeCompare(z.fullName)),
    corrections: s.corrections.map((c) => ({ ...c, at: iso(c.at), atLabel: `${dayShort(c.at)} · ${time12(c.at)}` })),
    refused: s.refused.map((r) => ({ ...r, at: iso(r.at) })),
  };
}

const window20 = (t: number) => Math.floor(t / (QR_SECONDS * 1000));
const tokenOf = (s: Sess, w: number) => `${s.id}.${w}.${hash(`${s.checkIn.key}|${w}`).toString(36)}`;
const codeOf = (s: Sess, w: number) => {
  let h = hash(`${s.checkIn.key}#${s.id}#${w}`);
  let out = "";
  for (let i = 0; i < 6; i++) {
    out += CODE_CHARS[h % CODE_CHARS.length];
    h = (Math.floor(h / CODE_CHARS.length) ^ hash(`${h}${i}`)) >>> 0;
  }
  return out;
};

function checkInView(u: Uni, b: B7, s: Sess, portal: string) {
  autoClose(s);
  const marks = [...s.marks.entries()];
  const checkedIn = marks.filter(([, m]) => m.mark === "PRESENT" || m.mark === "LATE").length;
  const recent = marks
    .filter(([, m]) => (m.source === "QR" || m.source === "CODE") && (m.mark === "PRESENT" || m.mark === "LATE"))
    .sort((a, z) => (z[1].at ?? 0) - (a[1].at ?? 0))
    .slice(0, 8)
    .map(([sid, m]) => {
      const st = findStudent(u, b, sid);
      return { fullName: st?.name ?? "Student", matricNumber: st?.matric ?? "", mark: m.mark, at: iso(m.at!), atLabel: hhmm(m.at!) };
    });
  const refused = s.refused.map((r) => ({ name: r.name, matricNumber: r.matricNumber, reason: r.reason, label: `Not on this ${s.kind === "PAPER_EXAM" ? "exam" : "tutorial"}'s list` }));
  const base = { checkedIn, expected: s.list.length, label: `${checkedIn} of ${s.list.length} checked in`, recent, refused, lateAfterMinutes: s.lateAfter, lateFrom: time12(s.startsAt + s.lateAfter * MIN) };
  if (!s.checkIn.open) return { open: false, ...(s.checkIn.closedAt ? { closedAt: iso(s.checkIn.closedAt) } : {}), ...base };
  const now = Date.now();
  const w = window20(now);
  const token = tokenOf(s, w);
  const code = codeOf(s, w);
  const expires = (w + 1) * QR_SECONDS * 1000;
  return { open: true, token, code, codeLabel: `${code.slice(0, 3)} ${code.slice(3)}`, url: `${portal}/check-in?t=${encodeURIComponent(token)}`, expiresAt: iso(expires), refreshInSeconds: Math.max(1, Math.ceil((expires - now) / 1000)), rotateSeconds: QR_SECONDS, closesAt: iso(s.checkIn.closesAt ?? s.endsAt), ...base };
}

function crView(u: Uni, b: B7, r: CR, withCentre = false) {
  const fieldLabel = r.field === "OPENING_HOURS" ? "Opening hours" : r.field === "PHONE" ? "Phone" : "Power backup";
  const banner =
    r.status === "PENDING" ? `${fieldLabel}: change requested ${short(r.requestedAt)} · waiting for the ODeL office`
    : r.status === "APPROVED" ? `${fieldLabel}: approved ${short(r.decidedAt!)} by ${r.decidedBy}`
    : r.status === "DECLINED" ? `${fieldLabel}: declined ${short(r.decidedAt!)} · ${r.declineReason}`
    : `${fieldLabel}: request withdrawn`;
  return {
    id: r.id, field: r.field, fieldLabel, ...(r.current ? { current: r.current } : {}), proposed: r.proposed, ...(r.reason ? { reason: r.reason } : {}), status: r.status, requestedBy: r.requestedBy, requestedAt: iso(r.requestedAt), requestedLabel: short(r.requestedAt),
    ...(r.decidedBy ? { decidedBy: r.decidedBy, decidedAt: iso(r.decidedAt!) } : {}), ...(r.declineReason ? { declineReason: r.declineReason } : {}), banner,
    ...(withCentre ? { centre: { id: r.centreId, name: centreName(u, b, r.centreId) } } : {}),
  };
}

function msgView(m: Msg, full = false) {
  const count = m.recipients.filter((r) => !r.copy).length;
  const d = { sent: 0, queued: 0, failed: 0, notSent: 0 };
  for (const r of m.recipients) {
    if (r.status === "SENT") d.sent++;
    else if (r.status === "QUEUED") d.queued++;
    else if (r.status === "FAILED") d.failed++;
    else d.notSent++;
  }
  return {
    id: m.id, ...(m.centreId ? { centre: { id: m.centreId, name: "" } } : {}), subject: m.subject, body: m.body, from: m.from, audience: m.audience, sentAt: iso(m.sentAt), count, delivery: d,
    message: `Message sent to ${count} ${m.recipients[0]?.role === "Student" ? (count === 1 ? "student" : "students") : count === 1 ? "person" : "people"}`,
    ...(full ? { recipients: m.recipients.map((r) => ({ ...r, email: r.email ? `${r.email[0]}•••@${r.email.split("@")[1]}` : null })) } : {}),
  };
}
const statusFor = (email: string | null) => (!email ? "NO_EMAIL" : /\.test$/.test(email) ? "SKIPPED" : "SENT");

function cbtRoomsOf(u: Uni, b: B7, centreId: string) {
  const b5 = b5For(u, b.demo);
  return u.rooms
    .filter((r) => r.centreId === centreId)
    .sort((a, z) => a.name.localeCompare(z.name))
    .map((r, i) => {
      const ooo = b5.outOfOrder.get(r.id) ?? [];
      const count = r.computers || r.seats;
      return { id: r.id, name: r.name, letter: "ABCDEFGHIJ"[i] ?? "Z", seats: r.seats, computers: r.computers, outOfOrder: ooo, workingSeats: Math.max(0, count - ooo.length), working: r.computers ? Math.max(0, r.computers - ooo.length) : 0 };
    });
}

// ---------------------------------------------------------------- reporting numbers (worked out at refresh time)
function centreNumbers(u: Uni, b: B7, c: RCentre) {
  const list = studentsOf(u, b, c.id);
  const registered = list.filter((s) => s.registered);
  const activeWeek = registered.filter((s) => s.lastDays != null && s.lastDays < 7).length;
  const inactive = list.filter((s) => s.lastDays == null || s.lastDays >= 14).length;
  const paid = list.filter((s) => s.fee === "PAID").length;
  const wa = pct(activeWeek, registered.length || list.length);
  const status = !registered.length ? "NO_DATA" : (wa ?? 0) < 50 ? "NEEDS_A_CALL" : (wa ?? 0) < 65 ? "LOW_ACTIVITY" : "HEALTHY";
  const statusLabel = { NO_DATA: "No data yet", NEEDS_A_CALL: "Needs a call", LOW_ACTIVITY: "Low activity", HEALTHY: "Healthy" }[status];
  return {
    id: c.id, code: c.code, name: c.short, ...(c.coordinator ? { coordinator: { id: `p-${c.code}`, name: c.coordinator } } : {}), coordinatorLabel: c.coordinator ?? "No coordinator",
    students: list.length, registered: registered.length, feePaid: paid, ...(list.length ? { feePaidPercent: pct(paid, list.length) } : {}), ...(wa != null ? { weeklyActivePercent: wa } : {}), inactive,
    computers: c.computers, rooms: c.rooms, ...(c.pass != null && !b.newSession ? { passRate: c.pass } : {}), status, statusLabel, needsAttention: status !== "HEALTHY" || !c.coordinator,
  };
}
type CentreNums = ReturnType<typeof centreNumbers>;
const freshness = (b: B7) => ({ computedAt: iso(b.computedAt), computedAtLabel: `Today · ${time12(b.computedAt)}` });

function rStudentRow(u: Uni, b: B7, s: Stu) {
  const p = progOf(s.programmeId);
  return {
    studentId: s.id, matricNumber: s.matric, fullName: s.name, programme: { id: p.id, code: p.code, name: p.name }, level: s.level, centre: { id: s.centreId, name: centreName(u, b, s.centreId) }, status: "ACTIVE",
    registered: s.registered, courseCount: s.courseIds.length, units: s.courseIds.reduce((a, c) => a + (UNITS[c] ?? 2), 0), fee: s.fee === "PAID" ? "PAID" : "NOT_PAID",
    ...(s.lastDays != null ? { lastActiveAt: iso(Date.now() - s.lastDays * DAY) } : {}), lastActiveLabel: ago(s.lastDays), inactive: s.lastDays == null || s.lastDays >= 14, daysInactive: s.lastDays ?? 30,
    ...(s.attendance != null ? { attendancePercent: s.attendance } : {}),
  };
}

function trendTo(final: number) {
  const pts = [58, 64, 69, 74, final].map((p, i) => ({ week: i + 1, percent: i === 4 ? final : Math.round(p + (final - 71) * (i / 4)) }));
  return { points: pts, weeks: 12 };
}

function reportRows(u: Uni, b: B7, type: string, groupBy: string, scope: string[] | "ALL", f: URLSearchParams) {
  const centres = b.centres.filter((c) => scope === "ALL" || scope.includes(c.id)).filter((c) => !f.get("centreId") || c.id === f.get("centreId"));
  const studs = centres.flatMap((c) => studentsOf(u, b, c.id)).filter((s) => (!f.get("programmeId") || s.programmeId === f.get("programmeId")) && (!f.get("level") || String(s.level) === f.get("level")));
  const keyOf = (s: Stu) => (groupBy === "PROGRAMME" ? progOf(s.programmeId).name : groupBy === "LEVEL" ? `${s.level} level` : centres.find((c) => c.id === s.centreId)?.short ?? "");
  const groups = new Map<string, Stu[]>();
  for (const s of studs) groups.set(keyOf(s), [...(groups.get(keyOf(s)) ?? []), s]);
  const P = (a: number, z: number) => (z ? Math.round((a / z) * 100) : "–");
  const cols: Record<string, string[]> = {
    ENROLMENT: ["Students", "Registered", "Registered %", "Not registered"],
    ATTENDANCE: ["Students", "Average attendance %", "Below 50%", "No attendance taken yet"],
    FEES: ["Students", "Paid", "Not paid", "Paid %"],
    RESULTS: ["Students", "Pass rate %"],
    ENGAGEMENT: ["Students", "Active this week %", "Inactive", "Never active"],
  };
  const row = (name: string, g: Stu[]): (string | number)[] => {
    const reg = g.filter((s) => s.registered).length;
    const att = g.filter((s) => s.attendance != null);
    if (type === "ENROLMENT") return [name, g.length, reg, P(reg, g.length), g.length - reg];
    if (type === "ATTENDANCE") return [name, g.length, att.length ? Math.round(att.reduce((a, s) => a + (s.attendance ?? 0), 0) / att.length) : "–", att.filter((s) => (s.attendance ?? 0) < 50).length, g.length - att.length];
    if (type === "FEES") {
      const paid = g.filter((s) => s.fee === "PAID").length;
      return [name, g.length, paid, g.length - paid, P(paid, g.length)];
    }
    if (type === "RESULTS") return [name, g.length, b.centres.find((c) => c.short === name)?.pass ?? PROGS.find((p) => p.name === name)?.pass ?? 72];
    return [name, g.length, P(g.filter((s) => s.lastDays != null && s.lastDays < 7).length, reg || g.length), g.filter((s) => s.lastDays == null || s.lastDays >= 14).length, g.filter((s) => s.lastDays == null).length];
  };
  if (type === "STUDENTS") {
    const rows = sortStudents(studs, "name").map((s) => [s.matric, s.name, progOf(s.programmeId).name, s.level, centreName(u, b, s.centreId), s.registered ? "Yes" : "No", s.fee === "PAID" ? "Paid" : "Not paid", ago(s.lastDays), s.attendance ?? "–"]);
    return { columns: ["Matric number", "Name", "Programme", "Level", "Centre", "Registered", "Fee", "Last active", "Attendance %"], rows, totals: null };
  }
  if (type === "CENTRES") {
    const rows = centres.map((c) => centreNumbers(u, b, c)).map((n) => [n.name, n.coordinatorLabel, n.students, n.feePaidPercent ?? "–", n.weeklyActivePercent ?? "–", n.inactive, n.computers, n.passRate ?? "–", n.statusLabel]);
    return { columns: ["Centre", "Coordinator", "Students", "Fee paid %", "Weekly active %", "Inactive", "Computers", "Pass rate %", "Status"], rows, totals: null };
  }
  if (type === "COURSES") {
    const rows = b.courses.map((c) => [c.code, c.title, c.lecturer?.name ?? "No lecturer yet", c.lastWeek ? `Week ${c.lastWeek}` : "None", `${c.liveHeld} of 5`, c.students, c.results?.label ?? "—"]);
    return { columns: ["Course", "Title", "Lecturer", "Last content", "Live classes held", "Students", "Results"], rows, totals: null };
  }
  const rows = [...groups.entries()].sort((a, z) => a[0].localeCompare(z[0])).map(([k, g]) => row(k, g));
  return { columns: ["Group", ...cols[type]], rows, totals: row("All", studs) };
}

// ---------------------------------------------------------------- the route
export async function b7Route(ctx: B1Ctx, opts: { demo: boolean }): Promise<Response | null> {
  const { path, method, url, uni: u } = ctx;
  const isCbt = /^\/cbt\/rooms\/[^/]+\/(seats\/[^/]+\/back-in-service|checks|faults)$/.test(path);
  if (!path.startsWith("/centre/") && !path.startsWith("/reporting/") && !path.startsWith("/dev/centre/") && !path.startsWith("/dev/reporting/") && !isCbt && path !== "/centre") return null;
  const b = b7For(u, opts.demo);
  const role = ctx.staff?.role;
  const me = ctx.staff?.fullName ?? "";
  const sp = url.searchParams;
  let m: RegExpMatchArray | null;

  // ---- dev
  if (path === "/dev/centre/mock/reset" && method === "POST") {
    const b5 = b5For(u, b.demo);
    b5.outOfOrder.delete("r-akr-cbt1");
    g.__odelB7?.delete(u);
    b7For(u, opts.demo);
    return json(200, { reset: true });
  }
  if ((m = path.match(/^\/dev\/centre\/sessions\/([^/]+)\/old-token$/)) && method === "GET") {
    const s = b.sessions.find((x) => x.id === m![1]);
    if (!s) return notFound("that session");
    return json(200, { token: tokenOf(s, window20(Date.now()) - 3) });
  }
  if (path === "/dev/centre/mock" && method === "PUT") {
    const x = await body<{ newSession?: boolean }>(ctx.req);
    b.newSession = !!x.newSession;
    b.students.clear();
    return json(200, { newSession: b.newSession });
  }
  if ((m = path.match(/^\/dev\/centre\/sessions\/([^/]+)\/shift$/)) && method === "POST") {
    const s = b.sessions.find((x) => x.id === m![1]);
    if (!s) return notFound("that session");
    const x = await body<{ minutes?: number; startInMinutes?: number }>(ctx.req);
    const d = x.startInMinutes != null ? Date.now() + x.startInMinutes * MIN - s.startsAt : (x.minutes ?? 0) * MIN;
    s.startsAt += d;
    s.endsAt += d;
    return json(200, sessView(u, b, s));
  }
  if (path === "/dev/reporting/refresh" && method === "POST") {
    b.computedAt = Date.now();
    return json(200, { computedAt: iso(b.computedAt), durationMs: 412, students: allStudents(u, b).length });
  }

  // ---- student check-in (/centre/me/**)
  if (path.startsWith("/centre/me/")) {
    if (!ctx.studentId) return ctx.staff ? forbidden() : err(401, "signed_out", "You were signed out. Sign in again to continue.");
    const sid = ctx.studentId;
    if (path === "/centre/me/sessions" && method === "GET") {
      const today = todayStr();
      const items = b.sessions
        .filter((s) => s.status === "SCHEDULED" && s.list.includes(sid) && ymd(s.startsAt) >= today && s.startsAt <= Date.now() + 8 * DAY)
        .sort((a, z) => a.startsAt - z.startsAt)
        .map((s) => {
          autoClose(s);
          const mk = s.marks.get(sid)!;
          const room = s.roomId ? u.rooms.find((r) => r.id === s.roomId)?.name : null;
          return { id: s.id, title: s.title, label: sessLabel(s), course: courseOf(u, b, s.courseId), ...(room ? { room } : {}), centre: centreName(u, b, s.centreId), checkIn: { open: s.checkIn.open }, mark: mk.mark, ...(mk.mark === "PRESENT" || mk.mark === "LATE" ? { checkedInAt: iso(mk.at!), checkedInLabel: `Checked in · ${hhmm(mk.at!)}` } : {}) };
        });
      return json(200, { items });
    }
    if (path === "/centre/me/check-ins" && method === "POST") {
      const x = await body<{ token?: string; code?: string }>(ctx.req);
      const now = Date.now();
      const w = window20(now);
      let s: Sess | undefined;
      if (x.token) {
        const [id, wStr] = x.token.split(".");
        s = b.sessions.find((y) => y.id === id);
        if (!s || tokenOf(s, Number(wStr)) !== x.token) return err(400, "wrong_code", "This is not a check-in code from your university. Scan the code on the screen.");
        autoClose(s);
        if (!s.checkIn.open) return closedErr(s);
        if (Number(wStr) < w - 1) return err(410, "qr_expired", "This code has changed. Scan the code on the screen again.");
      } else {
        const tries = (b.tries.get(sid) ?? []).filter((t) => t > now - 10 * MIN);
        if (tries.length >= 5) return err(429, "too_many_tries", "Too many wrong codes. Wait 10 minutes, or ask the coordinator to mark you.");
        const code = (x.code ?? "").replace(/\s+/g, "").toUpperCase();
        let old = false;
        for (const y of b.sessions.filter((z) => z.checkIn.open)) {
          autoClose(y);
          for (let k = w; k >= w - 6; k--)
            if (codeOf(y, k) === code) {
              if (k >= w - 1) s = y;
              else old = true;
            }
          if (s) break;
        }
        if (!s) {
          if (old) return err(410, "qr_expired", "This code has changed. Type the code on the screen now.");
          b.tries.set(sid, [...tries, now]);
          return err(400, "wrong_code", "That code is not right. Check the code under the QR and try again.");
        }
      }
      const course = courseOf(u, b, s.courseId);
      if (!s.list.includes(sid)) {
        const st = u.students.find((y) => y.id === sid);
        s.refused.push({ name: st ? `${st.firstName} ${st.surname}` : "A student", matricNumber: st?.matricNumber ?? "", reason: "NOT_ON_LIST", at: now });
        return err(403, "not_on_list", `You are not on the list for ${s.title}. It is for students registered for ${course.code} at ${centreName(u, b, s.centreId)}.`);
      }
      const room = s.roomId ? u.rooms.find((r) => r.id === s!.roomId)?.name : null;
      const sv = { id: s.id, title: s.title, label: sessLabel(s), ...(room ? { room } : {}), centre: centreName(u, b, s.centreId) };
      const rec = s.marks.get(sid)!;
      if (rec.mark === "PRESENT" || rec.mark === "LATE") return json(200, { result: "ALREADY", session: sv, at: iso(rec.at!), atLabel: hhmm(rec.at!), message: `You checked in at ${hhmm(rec.at!)}.` });
      const mark = now > s.startsAt + s.lateAfter * MIN ? "LATE" : "PRESENT";
      s.marks.set(sid, { mark, source: x.token ? "QR" : "CODE", at: now, by: null, script: false });
      return json(200, { result: mark, session: sv, at: iso(now), atLabel: hhmm(now), message: `You're marked ${mark === "LATE" ? "late" : "present"} for ${s.title} · ${dayShort(s.startsAt)}.` });
    }
    return null;
  }

  if (!ctx.staff) return err(401, "signed_out", "You were signed out. Sign in again to continue.");
  const allowed = role === "CENTRE_COORDINATOR" || role === "ODEL_ADMIN" || role === "ODEL_DIRECTOR" || role === "MANAGEMENT";
  if (!allowed) return forbidden();
  const mine = myCentreIds(ctx, b);
  const canSee = (cid: string) => mine === "ALL" || mine.includes(cid);
  const notYours = (cid: string) => err(403, "not_your_centre", `This is ${centreName(u, b, cid)}. You can only see the centres you coordinate.`);
  const write = role === "CENTRE_COORDINATOR" || role === "ODEL_ADMIN";
  const writeOr = () => (role === "MANAGEMENT" ? readOnly() : role === "ODEL_DIRECTOR" ? err(403, "read_only", "You can view this but not change it. The centre's coordinator or the ODeL office makes changes.") : null);
  const roleLabel = role === "CENTRE_COORDINATOR" ? "Centre coordinator" : role === "ODEL_DIRECTOR" ? "ODeL director" : "ODeL admin";

  // ======== cbt-service additions
  if (isCbt) {
    const roomId = path.split("/")[3];
    const room = u.rooms.find((r) => r.id === roomId);
    if (!room) return notFound("that room");
    if (!canSee(room.centreId)) return notYours(room.centreId);
    const b5 = b5For(u, b.demo);
    if (path.endsWith("/faults") && method === "GET") {
      const open = sp.get("open");
      const items = b.faults.filter((f) => f.roomId === roomId && (open === "true" ? !f.fixedOn : open === "false" ? !!f.fixedOn : true));
      // seats marked out of order through B5's PUT without a fault record
      for (const seat of b5.outOfOrder.get(roomId) ?? []) if (!b.faults.some((f) => f.roomId === roomId && f.seat === seat && !f.fixedOn) && open !== "false") items.push({ roomId, seat, note: null, reportedAt: Date.now(), reportedBy: "—", backBy: null, fixedOn: null, fixedBy: null, fixNote: null });
      return json(200, { items: items.map((f) => ({ seat: f.seat, ...(f.note ? { note: f.note } : {}), reportedAt: iso(f.reportedAt), reportedBy: f.reportedBy, ...(f.backBy ? { backBy: f.backBy } : {}), ...(f.fixedOn ? { fixedOn: f.fixedOn, fixedBy: f.fixedBy, ...(f.fixNote ? { fixNote: f.fixNote } : {}) } : {}) })) });
    }
    if (path.endsWith("/checks") && method === "GET") {
      const items = b.checks.filter((c) => c.roomId === roomId).sort((a, z) => z.at - a.at);
      const last = items[0];
      return json(200, { ...(last ? { last: { ...last, at: iso(last.at) }, label: `Last checked ${short(Date.parse(last.checkedOn))} by ${last.by}` } : { label: "Not checked yet" }), items: items.map((c) => ({ ...c, at: iso(c.at) })) });
    }
    const w = writeOr();
    if (w) return w;
    if (!write) return forbidden();
    const view = () => cbtRoomsOf(u, b, room.centreId).find((r) => r.id === roomId)!;
    if ((m = path.match(/\/seats\/([^/]+)\/back-in-service$/)) && method === "POST") {
      const seat = decodeURIComponent(m[1]).toUpperCase();
      const ooo = b5.outOfOrder.get(roomId) ?? [];
      if (!ooo.includes(seat)) return err(409, "not_out_of_service", `${seat} is not out of service.`);
      const x = await body<{ fixedOn?: string; note?: string }>(ctx.req);
      if (x.fixedOn && x.fixedOn > todayStr()) return invalid({ fixedOn: "The date it was fixed cannot be in the future." });
      b5.outOfOrder.set(roomId, ooo.filter((s) => s !== seat));
      const f = b.faults.find((y) => y.roomId === roomId && y.seat === seat && !y.fixedOn);
      if (f) Object.assign(f, { fixedOn: x.fixedOn ?? todayStr(), fixedBy: me, fixNote: x.note ?? null });
      const v = view();
      return json(200, { ...v, message: `${seat} back in service · ${room.name} has ${v.workingSeats} working` });
    }
    if (path.endsWith("/checks") && method === "POST") {
      const x = await body<{ checkedOn?: string; allWorking?: boolean; faultySeats?: string[]; note?: string }>(ctx.req);
      if (!x.checkedOn) return invalid({ checkedOn: "Choose the date of the check." });
      if (x.checkedOn > todayStr()) return invalid({ checkedOn: "The check cannot be in the future." });
      const faulty = (x.allWorking ? [] : x.faultySeats ?? []).map((s) => s.toUpperCase());
      const v0 = view();
      for (const s of faulty) {
        const mm = s.match(/^([A-Z])-(\d{1,3})$/);
        if (!mm || mm[1] !== v0.letter || Number(mm[2]) < 1 || Number(mm[2]) > (room.computers || room.seats)) return invalid({ faultySeats: `${s} is not a seat in ${room.name} (${v0.letter}-01 to ${v0.letter}-${String(room.computers || room.seats).padStart(2, "0")}).` });
      }
      if (!x.allWorking && !faulty.length) return invalid({ faultySeats: "Choose the faulty computers, or say all are working." });
      const ooo = new Set(b5.outOfOrder.get(roomId) ?? []);
      for (const s of faulty) {
        if (!ooo.has(s)) b.faults.push({ roomId, seat: s, note: x.note ?? null, reportedAt: Date.now(), reportedBy: me, backBy: null, fixedOn: null, fixedBy: null, fixNote: null });
        ooo.add(s);
      }
      b5.outOfOrder.set(roomId, [...ooo]);
      const c: Check = { id: uid(), roomId, checkedOn: x.checkedOn, allWorking: !!x.allWorking, faultySeats: faulty, note: x.note ?? null, by: me.replace(/^(Mrs|Mr|Dr|Prof\.?|Ms)\s+/, ""), at: Date.now() };
      b.checks.push(c);
      return json(200, { room: view(), check: { ...c, at: iso(c.at) }, message: `Check recorded · ${short(Date.parse(x.checkedOn))}` });
    }
    return null;
  }

  // ======== reporting-service
  if (path.startsWith("/reporting/")) return reporting(ctx, b, mine, sp);

  // ======== centre-service
  if (path === "/centre/centres" && method === "GET") {
    const ids = mine === "ALL" ? u.centres.map((c) => c.id) : mine;
    return json(200, { items: ids.map((id) => {
      const rc = b.centres.find((c) => c.id === id);
      const c = u.centres.find((x) => x.id === id);
      return { id, code: c?.code ?? rc?.code ?? "", name: c?.name ?? rc?.name ?? "", ...(rc?.coordinator ? { coordinator: { id: `p-${rc.code}`, fullName: rc.coordinator } } : {}), students: studentsOf(u, b, id).length };
    }) });
  }
  if ((m = path.match(/^\/centre\/centres\/([^/]+)(\/.*)?$/))) {
    const cid = m[1];
    const sub = m[2] ?? "";
    const centre = u.centres.find((c) => c.id === cid);
    if (!centre) return notFound("that centre");
    if (!canSee(cid)) return notYours(cid);
    const list = studentsOf(u, b, cid);
    const filterFrom = (src: URLSearchParams | Record<string, unknown>) => {
      const get = (k: string) => (src instanceof URLSearchParams ? src.get(k) : (src[k] as string | null | undefined) ?? null);
      return { q: get("q"), programmeId: get("programmeId"), level: get("level") == null ? null : String(get("level")), registration: get("registration"), fee: get("fee"), activity: get("activity") };
    };

    if (sub === "/overview" && method === "GET") {
      const ns = b.newSession || !list.length;
      const rooms = cbtRoomsOf(u, b, cid);
      const comps = rooms.filter((r) => r.computers > 0);
      const out = comps.flatMap((r) => r.outOfOrder.map((seat) => ({ roomId: r.id, room: r.name, seat })));
      const total = comps.reduce((a, r) => a + r.computers, 0);
      const sess = b.sessions.filter((s) => s.centreId === cid && s.status === "SCHEDULED").sort((a, z) => a.startsAt - z.startsAt);
      const today = todayStr();
      const weekEnd = ymd(Date.now() + 7 * DAY);
      const registered = list.filter((s) => s.registered);
      const activeW = registered.filter((s) => s.lastDays != null && s.lastDays < 7).length;
      const inactive = list.filter((s) => s.lastDays == null || s.lastDays >= 14).length;
      const pending = b.requests.find((r) => r.centreId === cid && r.status === "PENDING");
      return json(200, {
        centre: { id: cid, code: centre.code, name: centre.name }, semester: { id: SEM.id, label: ns ? "2027/2028 · 1st semester" : SEM.label }, state: ns ? "NO_STUDENTS" : "READY",
        cards: {
          students: { count: list.length, filter: {} }, feePaid: { count: list.filter((s) => s.fee === "PAID").length, filter: { fee: "PAID" } }, registered: { count: registered.length, filter: { registration: "REGISTERED" } },
          active: { ...(registered.length ? { percent: pct(activeW, registered.length) } : {}), filter: { activity: "ACTIVE" } }, inactive: { count: inactive, label: `${inactive} inactive student${inactive === 1 ? "" : "s"}`, filter: { activity: "INACTIVE" } },
        },
        activity: { available: true, computedAt: iso(b.computedAt) },
        today: ns ? [] : sess.filter((s) => ymd(s.startsAt) === today).map((s) => sessView(u, b, s)),
        thisWeek: ns ? [] : sess.filter((s) => ymd(s.startsAt) > today && ymd(s.startsAt) <= weekEnd).map((s) => sessView(u, b, s)),
        computers: { total, working: total - out.length, outOfService: out, label: out.length ? `${out.length} computer${out.length === 1 ? "" : "s"} out of service` : "All computers working" },
        ...(pending ? { changeRequest: crView(u, b, pending) } : {}),
        checklist: ns
          ? [{ key: "STUDENTS_IMPORTED", label: "Students imported · by the ODeL office · 20 Sep", done: false }, { key: "REGISTRATION", label: "Registration · 27 Sep – 16 Oct", done: false }, { key: "ROOMS", label: `${rooms.length} rooms, ${total} computers`, done: rooms.length > 0 }]
          : [],
      });
    }
    if (sub === "/students" && method === "GET") {
      const rows = sortStudents(filterStudents(list, filterFrom(sp)), sp.get("sort"));
      const p = Math.max(0, Number(sp.get("page") ?? 0) || 0);
      const size = Math.min(100, Math.max(1, Number(sp.get("size") ?? 25) || 25));
      const shown = rows.slice(p * size, p * size + size);
      return json(200, {
        items: shown.map(studentRow), page: p, size, total: rows.length, showing: rows.length ? `Showing ${p * size + 1}–${p * size + shown.length} of ${rows.length}` : "Showing 0 of 0",
        counts: { all: list.length, inactive: list.filter((s) => s.lastDays == null || s.lastDays >= 14).length, notPaid: list.filter((s) => s.fee !== "PAID").length, notRegistered: list.filter((s) => !s.registered).length },
        filters: { programmes: [...new Set(list.map((s) => s.programmeId))].map(progOf).map((x) => ({ id: x.id, code: x.code, name: x.name })), levels: [...new Set(list.map((s) => s.level))].sort() },
        activity: { available: true, computedAt: iso(b.computedAt) }, ...(rows.length ? {} : { empty: "No students match. Clear the search or a filter." }),
      });
    }
    if (sub === "/students/export" && method === "GET") {
      const ids = sp.get("ids")?.split(",").filter(Boolean);
      const rows = ids?.length ? list.filter((s) => ids.includes(s.id)) : sortStudents(filterStudents(list, filterFrom(sp)), "name");
      const name = `${centre.name.split(" ")[0].toLowerCase()}-students.${sp.get("format") === "pdf" ? "pdf" : "xlsx"}`;
      if (sp.get("format") === "pdf") return pdf(name, [`${centre.name} · students`, ...rows.slice(0, 30).map((s) => `${s.matric}  ${s.name}  ${s.registered ? "Registered" : "Not registered"}  ${feeLabel(s.fee)}`)]);
      return new Response(["Name,Matric number,Programme,Level,Registered,Fee,Last active,Attendance %", ...rows.map((s) => [s.name, s.matric, progOf(s.programmeId).name, s.level, s.registered ? "Yes" : "No", feeLabel(s.fee), ago(s.lastDays), s.attendance ?? ""].join(","))].join("\n"), {
        status: 200, headers: { "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "content-disposition": `attachment; filename="${name}"` },
      });
    }
    if ((m = sub.match(/^\/students\/([^/]+)(\/notes)?$/))) {
      const sid = m[1];
      const st = list.find((s) => s.id === sid);
      if (!st) {
        const other = findStudent(u, b, sid);
        if (other) return err(403, "not_your_centre", `${other.name} is a student at ${centreName(u, b, other.centreId)}, not ${centre.name}.`);
        return notFound("that student");
      }
      const notes = () => (b.notes.get(sid) ?? []).slice().sort((a, z) => z.at - a.at).map((n) => ({ ...n, at: iso(n.at), atLabel: `${short(n.at)} · ${time12(n.at)}` }));
      if (m[2] && method === "GET") return json(200, { items: notes() });
      if (m[2] && method === "POST") {
        const w = writeOr();
        if (w) return w;
        const x = await body<{ body?: string }>(ctx.req);
        const text = (x.body ?? "").trim();
        if (!text) return invalid({ body: "Write the note." });
        if (text.length > 2000) return invalid({ body: "Keep the note to 2,000 characters." });
        const n = { id: uid(), body: text, by: me, at: Date.now() };
        b.notes.set(sid, [...(b.notes.get(sid) ?? []), n]);
        return json(201, { ...n, at: iso(n.at), atLabel: `${short(n.at)} · ${time12(n.at)}` });
      }
      if (!m[2] && method === "GET") {
        const p = progOf(st.programmeId);
        const tut = b.sessions.filter((s) => s.list.includes(sid) && s.kind === "TUTORIAL" && s.status === "SCHEDULED");
        const held = tut.filter((s) => s.endsAt < Date.now());
        return json(200, {
          student: { id: st.id, fullName: st.name, matricNumber: st.matric, ...(st.email ? { email: st.email } : {}), programme: { id: p.id, code: p.code, name: p.name }, level: st.level, levelLabel: `${st.level} level`, status: "ACTIVE", centre: { id: cid, name: centre.name } },
          registration: { registered: st.registered, semesterLabel: SEM.label, courses: st.courseIds.map((c) => ({ ...courseOf(u, b, c), units: UNITS[c] ?? 2 })), units: st.courseIds.reduce((a, c) => a + (UNITS[c] ?? 2), 0), ...(st.registered ? { slipNumber: `WU-REG-${hash(st.id) % 90000 + 10000}` } : {}) },
          fee: { status: st.fee, label: st.fee === "PAID" && st.paidAt ? `Paid · ${fullDate(st.paidAt)}` : feeLabel(st.fee), ...(st.fee === "PAID" ? { reference: `WU-PF-${88213 + (hash(st.id) % 500)}`, paidAt: iso(st.paidAt ?? Date.now()) } : {}) },
          activity: activityView(st),
          tutorials: { held: held.length, attended: held.filter((s) => ["PRESENT", "LATE"].includes(s.marks.get(sid)?.mark ?? "")).length, items: tut.map((s) => ({ sessionId: s.id, label: `${s.title} · ${dayShort(s.startsAt)}`, startsAt: iso(s.startsAt), ...(s.marks.get(sid)?.mark ? { mark: s.marks.get(sid)!.mark } : {}) })) },
          notes: notes(),
        });
      }
    }
    if (sub === "/sessions" && method === "GET") {
      const when = sp.get("when") ?? "ALL";
      const now = Date.now();
      const rows = b.sessions
        .filter((s) => s.centreId === cid && (!sp.get("kind") || s.kind === sp.get("kind")))
        .filter((s) => (when === "PAST" ? s.endsAt < now : when === "UPCOMING" ? s.endsAt >= now : true))
        .sort((a, z) => (when === "PAST" ? z.startsAt - a.startsAt : a.startsAt - z.startsAt));
      const p = Math.max(0, Number(sp.get("page") ?? 0) || 0);
      const size = Math.min(100, Number(sp.get("size") ?? 25) || 25);
      return json(200, { items: rows.slice(p * size, p * size + size).map((s) => sessView(u, b, s)), page: p, size, total: rows.length });
    }
    if (sub === "/sessions" && method === "POST") {
      const w = writeOr();
      if (w) return w;
      const x = await body<{ kind?: string; courseId?: string; title?: string; roomId?: string; date?: string; startTime?: string; endTime?: string; facilitator?: string; lateAfterMinutes?: number; tellStudents?: boolean }>(ctx.req);
      const r = validSession(u, b, cid, x);
      if (r instanceof Response) return r;
      const course = courseOf(u, b, x.courseId!);
      const listIds = list.filter((s) => s.registered && s.courseIds.includes(x.courseId!)).map((s) => s.id);
      const s: Sess = { id: uid(), centreId: cid, kind: x.kind === "PAPER_EXAM" ? "PAPER_EXAM" : "TUTORIAL", courseId: x.courseId!, title: x.title?.trim() || `${course.code} ${x.kind === "PAPER_EXAM" ? "paper exam" : "tutorial"}`, roomId: x.roomId || null, startsAt: r.startsAt, endsAt: r.endsAt, facilitator: x.facilitator?.trim() || null, status: "SCHEDULED", cancelReason: null, lateAfter: x.lateAfterMinutes ?? 15, list: listIds, marks: new Map(listIds.map((id) => [id, { mark: null, source: null, at: null, by: null, script: false }])), savedAt: null, checkIn: { open: false, closesAt: null, closedAt: null, key: uid() }, refused: [], corrections: [] };
      b.sessions.push(s);
      return json(201, { ...sessView(u, b, s), message: x.tellStudents ? `Tutorial added · ${listIds.length} students told` : "Tutorial added" });
    }
    if (sub === "/profile" && method === "GET") {
      const rooms = cbtRoomsOf(u, b, cid);
      const h = b.hours.get(cid) ?? { openingHours: null, powerBackup: null, phone: centre.phone ?? null };
      const comps = rooms.filter((r) => r.computers > 0);
      const lc = b.checks.filter((c) => rooms.some((r) => r.id === c.roomId)).sort((a, z) => z.at - a.at)[0];
      const reqs = b.requests.filter((r) => r.centreId === cid).sort((a, z) => (a.status === "PENDING" ? -1 : 0) - (z.status === "PENDING" ? -1 : 0) || z.requestedAt - a.requestedAt);
      return json(200, {
        centre: { id: cid, code: centre.code, name: centre.name, ...(h.phone ?? centre.phone ? { phone: h.phone ?? centre.phone } : {}) },
        ...(b.centres.find((c) => c.id === cid)?.coordinator ? { coordinator: { id: "p-ade", fullName: b.centres.find((c) => c.id === cid)!.coordinator! } } : {}),
        rooms: rooms.map((r) => ({ id: r.id, name: r.name, seats: r.seats, computers: r.computers, working: r.working })),
        computers: { total: comps.reduce((a, r) => a + r.computers, 0), working: comps.reduce((a, r) => a + r.working, 0) },
        ...(lc ? { lastCheck: { checkedOn: lc.checkedOn, by: lc.by, label: `Last checked ${short(Date.parse(lc.checkedOn))} by ${lc.by}` } } : {}),
        ...(h.openingHours ? { openingHours: h.openingHours } : {}), ...(h.powerBackup ? { powerBackup: h.powerBackup } : {}),
        requests: [...reqs.filter((r) => r.status === "PENDING"), ...reqs.filter((r) => r.status !== "PENDING").slice(0, 5)].map((r) => crView(u, b, r)),
      });
    }
    if (sub === "/change-requests" && method === "POST") {
      if (role === "ODEL_DIRECTOR" || role === "MANAGEMENT") return readOnly();
      const x = await body<{ field?: string; proposed?: string; reason?: string }>(ctx.req);
      if (!x.field || !["OPENING_HOURS", "PHONE", "POWER_BACKUP"].includes(x.field)) return invalid({ field: "Choose what to change." });
      if (!x.proposed?.trim()) return invalid({ proposed: "Write the new value." });
      const label = x.field === "OPENING_HOURS" ? "opening hours" : x.field === "PHONE" ? "the phone number" : "power backup";
      if (b.requests.some((r) => r.centreId === cid && r.field === x.field && r.status === "PENDING")) return err(409, "request_open", `There is already a request for ${label} waiting. Withdraw it first.`);
      const h = b.hours.get(cid) ?? { openingHours: null, powerBackup: null, phone: centre.phone ?? null };
      const cur = x.field === "OPENING_HOURS" ? h.openingHours : x.field === "PHONE" ? h.phone : h.powerBackup;
      const r: CR = { id: uid(), centreId: cid, field: x.field as CR["field"], current: cur, proposed: x.proposed.trim(), reason: x.reason?.trim() || null, status: "PENDING", requestedBy: me, requestedById: ctx.staff.id, requestedAt: Date.now(), decidedBy: null, decidedAt: null, declineReason: null };
      b.requests.push(r);
      return json(201, crView(u, b, r));
    }
    if (sub === "/messages" && method === "POST") {
      if (role === "MANAGEMENT") return readOnly();
      const x = await body<{ to?: { studentIds?: string[]; filter?: Record<string, unknown> }; subject?: string; body?: string }>(ctx.req);
      const f: Record<string, string> = {};
      if (!x.subject?.trim()) f.subject = "Write a subject.";
      else if (x.subject.length > 150) f.subject = "Keep the subject to 150 characters.";
      if (!x.body?.trim()) f.body = "Write the message.";
      else if (x.body.length > 5000) f.body = "Keep the message to 5,000 characters.";
      if (Object.keys(f).length) return invalid(f);
      let to: Stu[];
      let audience: string;
      if (x.to?.studentIds?.length) {
        to = [];
        for (const id of x.to.studentIds) {
          const st = list.find((s) => s.id === id);
          if (!st) {
            const other = findStudent(u, b, id);
            return err(403, "not_your_centre", other ? `${other.name} is a student at ${centreName(u, b, other.centreId)}, not ${centre.name}.` : "One of these students is not at this centre.");
          }
          to.push(st);
        }
        audience = to.length === 1 ? `${to[0].name} · ${to[0].matric}` : `${to.length} students · chosen`;
      } else if (x.to?.filter) {
        to = filterStudents(list, filterFrom(x.to.filter));
        audience = `${to.length} students${x.to.filter.activity === "INACTIVE" ? " · inactive 14+ days" : ""}`;
      } else return invalid({ to: "Choose who gets the message." });
      if (!to.length) return invalid({ to: "Nobody matches. Choose students first." });
      const msg: Msg = { id: uid(), centreId: cid, subject: x.subject!.trim(), body: x.body!.trim(), from: { name: me, role: roleLabel }, audience, sentAt: Date.now(), recipients: to.map((s) => ({ name: s.name, matricNumber: s.matric, role: "Student", copy: false, email: s.email, status: statusFor(s.email), bell: true })) };
      b.messages.unshift(msg);
      return json(201, { ...msgView(msg), centre: { id: cid, name: centre.name } });
    }
    if (sub === "/payments" && method === "GET") {
      const q = (sp.get("q") ?? "").toLowerCase();
      const st = sp.get("status");
      const rows = sortStudents(list, "name").filter((s) => (!q || `${s.name} ${s.matric}`.toLowerCase().includes(q)) && (!st || (st === "NOT_PAID" ? s.fee === "NOT_PAID" : s.fee === st)));
      const p = Math.max(0, Number(sp.get("page") ?? 0) || 0);
      const size = 25;
      return json(200, {
        semester: { id: SEM.id, label: SEM.label }, counts: { paid: list.filter((s) => s.fee === "PAID").length, notPaid: list.filter((s) => s.fee === "NOT_PAID").length, confirming: list.filter((s) => s.fee === "CONFIRMING").length },
        items: rows.slice(p * size, p * size + size).map((s) => ({ studentId: s.id, fullName: s.name, matricNumber: s.matric, status: s.fee, label: feeLabel(s.fee), ...(s.fee === "PAID" ? { reference: `WU-PF-${88213 + (hash(s.id) % 500)}`, paidAt: iso(s.paidAt!), paidLabel: fullDate(s.paidAt!), amount: 15000 } : {}) })),
        page: p, size, total: rows.length,
      });
    }
    return null;
  }

  // ---- one session
  if ((m = path.match(/^\/centre\/sessions\/([^/]+)(\/.*)?$/))) {
    const s = b.sessions.find((x) => x.id === m![1]);
    if (!s) return notFound("that session");
    if (!canSee(s.centreId)) return notYours(s.centreId);
    const sub = m[2] ?? "";
    const now = Date.now();
    if (sub === "" && method === "GET") return json(200, sessView(u, b, s));
    if (sub === "/attendance" && method === "GET") return json(200, attendanceView(u, b, s));
    if (sub === "/attendance/export" && method === "GET") {
      const v = attendanceView(u, b, s);
      return pdf(`${s.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-register.pdf`, [`${s.title} · ${sessLabel(s)}`, ...v.items.map((i) => `${i.matricNumber}  ${i.fullName}  ${i.mark ?? "Not marked"}`)]);
    }
    if (sub === "/check-in" && method === "GET") return json(200, checkInView(u, b, s, ctx.tenant.portalUrl));
    const w = writeOr();
    if (w) return w;
    if (sub === "" && method === "PUT") {
      if (s.status === "CANCELLED" || s.endsAt < now) return err(409, "session_closed", "This session has ended or was cancelled. It cannot be changed.");
      const x = await body<{ kind?: string; courseId?: string; title?: string; roomId?: string; date?: string; startTime?: string; endTime?: string; facilitator?: string; lateAfterMinutes?: number; tellStudents?: boolean }>(ctx.req);
      const r = validSession(u, b, s.centreId, { ...x, courseId: x.courseId ?? s.courseId }, s.id);
      if (r instanceof Response) return r;
      Object.assign(s, { title: x.title?.trim() || s.title, roomId: x.roomId || null, startsAt: r.startsAt, endsAt: r.endsAt, facilitator: x.facilitator?.trim() || null, lateAfter: x.lateAfterMinutes ?? s.lateAfter });
      return json(200, { ...sessView(u, b, s), message: x.tellStudents ? `Tutorial changed · ${s.list.length} students told` : "Tutorial changed" });
    }
    if (sub === "/cancel" && method === "POST") {
      if (s.status === "CANCELLED" || s.endsAt < now) return err(409, "session_closed", "This session has ended or was cancelled already.");
      const x = await body<{ reason?: string; tellStudents?: boolean }>(ctx.req);
      if (!x.reason?.trim()) return invalid({ reason: "Say why it is cancelled. Students see the reason." });
      Object.assign(s, { status: "CANCELLED", cancelReason: x.reason.trim() });
      s.checkIn.open = false;
      return json(200, { ...sessView(u, b, s), message: x.tellStudents ? `Tutorial cancelled · ${s.list.length} students told` : "Tutorial cancelled" });
    }
    if (sub === "/attendance" && method === "PUT") {
      if (s.status === "CANCELLED") return err(409, "session_closed", "This session was cancelled. There is no register to save.");
      if (now < s.startsAt - HOUR) return err(409, "not_started", `You can mark the register from an hour before ${s.title} starts (${dayShort(s.startsAt)} · ${time12(s.startsAt)}).`);
      if (s.savedAt) return err(409, "already_saved", "This register is saved. Use Correct attendance to change a mark.");
      const x = await body<{ marks?: { studentId: string; mark: string | null; scriptCollected?: boolean }[]; notMarked?: string }>(ctx.req);
      for (const mk of x.marks ?? []) {
        if (!s.list.includes(mk.studentId)) {
          const st = findStudent(u, b, mk.studentId);
          return invalid({ marks: `${st?.name ?? "That student"} is not on this ${s.kind === "PAPER_EXAM" ? "exam" : "tutorial"}'s list.` });
        }
      }
      const next = new Map(s.marks);
      for (const mk of x.marks ?? []) next.set(mk.studentId, { ...next.get(mk.studentId)!, mark: (mk.mark as MarkRec["mark"]) ?? null, source: mk.mark ? (next.get(mk.studentId)?.mark === mk.mark ? next.get(mk.studentId)!.source ?? "TICK" : "TICK") : null, at: mk.mark ? next.get(mk.studentId)?.at ?? now : null, by: mk.mark ? next.get(mk.studentId)?.by ?? me : null, script: !!mk.scriptCollected });
      const missing = s.list.filter((id) => !next.get(id)?.mark);
      const mode = x.notMarked ?? "ASK";
      if (missing.length && mode === "ASK")
        return err(409, "some_not_marked", `${missing.length} student${missing.length === 1 ? " is" : "s are"} not marked. Mark them absent, or go back and mark them.`, { notMarked: missing.length, names: missing.map((id) => findStudent(u, b, id)?.name ?? "") });
      if (mode === "ABSENT") for (const id of missing) next.set(id, { mark: "ABSENT", source: "TICK", at: now, by: me, script: false });
      s.marks = next;
      s.savedAt = now;
      s.checkIn.open = false;
      if (!s.checkIn.closedAt && s.checkIn.closesAt) s.checkIn.closedAt = now;
      const v = sessView(u, b, s);
      return json(200, { session: v, message: `Attendance saved · ${v.marked.present + v.marked.late} of ${s.list.length} present` });
    }
    if (sub === "/attendance/offline" && method === "POST") {
      const x = await body<{ batchId?: string; marks?: { studentId: string; mark: string | null; markedAt?: string; scriptCollected?: boolean }[]; save?: boolean }>(ctx.req);
      if (!x.batchId) return invalid({ batchId: "The batch needs an id." });
      const seen = b.batches.get(x.batchId);
      if (seen) return seen.sessionId === s.id ? json(200, seen.answer) : err(409, "batch_reused", "This batch was sent for another session.");
      let applied = 0;
      let ignored = 0;
      for (const mk of x.marks ?? []) {
        const cur = s.marks.get(mk.studentId);
        if (!cur) {
          ignored++;
          continue;
        }
        const t = Math.max(s.startsAt - HOUR, Math.min(now, mk.markedAt ? Date.parse(mk.markedAt) : now));
        if (s.savedAt && cur.mark) {
          ignored++;
          continue;
        }
        if (cur.mark && cur.at && cur.at > t) {
          ignored++;
          continue;
        }
        s.marks.set(mk.studentId, { mark: (mk.mark as MarkRec["mark"]) ?? null, source: mk.mark ? "OFFLINE" : null, at: mk.mark ? t : null, by: mk.mark ? me : null, script: !!mk.scriptCollected });
        applied++;
      }
      if (x.save && !s.savedAt) {
        s.savedAt = now;
        s.checkIn.open = false;
      }
      const answer = { batchId: x.batchId, applied, ignored, message: "Back online · attendance sent" };
      b.batches.set(x.batchId, { sessionId: s.id, answer });
      return json(200, answer);
    }
    if (sub === "/attendance/corrections" && method === "POST") {
      const x = await body<{ studentId?: string; mark?: string; reason?: string }>(ctx.req);
      if (!s.savedAt && s.endsAt > now) return err(409, "not_saved", "The register is still open. Mark the student on the register and save it.");
      if (!x.reason?.trim()) return invalid({ reason: "Say why the mark is changing." });
      const cur = x.studentId ? s.marks.get(x.studentId) : undefined;
      if (!cur) return invalid({ studentId: "Choose a student on this list." });
      if (cur.mark === (x.mark ?? null)) return err(409, "no_change", "That is already the mark. Choose a different one.");
      s.corrections.push({ studentId: x.studentId!, fullName: findStudent(u, b, x.studentId!)?.name ?? "", from: cur.mark, to: (x.mark as MarkRec["mark"]) ?? null, reason: x.reason.trim(), by: me, at: now });
      s.marks.set(x.studentId!, { mark: (x.mark as MarkRec["mark"]) ?? null, source: "CORRECTION", at: now, by: me, script: cur.script });
      return json(200, attendanceView(u, b, s));
    }
    if (sub === "/check-in/open" && method === "POST") {
      if (s.status === "CANCELLED" || s.endsAt < now) return err(409, "session_closed", "This session has ended or was cancelled. Check-in cannot open.");
      if (now < s.startsAt - HOUR) return err(409, "too_early", `Check-in opens from an hour before the start (${time12(s.startsAt - HOUR)}).`);
      const x = await body<{ lateAfterMinutes?: number }>(ctx.req);
      if (x.lateAfterMinutes != null) s.lateAfter = x.lateAfterMinutes;
      s.checkIn = { ...s.checkIn, open: true, closesAt: s.endsAt, closedAt: null };
      return json(200, checkInView(u, b, s, ctx.tenant.portalUrl));
    }
    if (sub === "/check-in/close" && method === "POST") {
      s.checkIn.open = false;
      s.checkIn.closedAt = now;
      return json(200, attendanceView(u, b, s));
    }
    return null;
  }

  // ---- change requests (ODeL admin)
  if (path === "/centre/change-requests" && method === "GET") {
    if (role !== "ODEL_ADMIN" && role !== "ODEL_DIRECTOR" && role !== "MANAGEMENT") return forbidden();
    const st = sp.get("status");
    return json(200, { items: b.requests.filter((r) => (!st || r.status === st) && (!sp.get("centreId") || r.centreId === sp.get("centreId"))).sort((a, z) => z.requestedAt - a.requestedAt).map((r) => crView(u, b, r, true)) });
  }
  if ((m = path.match(/^\/centre\/change-requests\/([^/]+)\/(approve|decline|withdraw)$/)) && method === "POST") {
    const r = b.requests.find((x) => x.id === m![1]);
    if (!r) return notFound("that request");
    if (role === "MANAGEMENT" || role === "ODEL_DIRECTOR") return readOnly();
    if (r.status !== "PENDING") return err(409, "decided", "This request was already decided.");
    if (m[2] === "withdraw") {
      if (role !== "ODEL_ADMIN" && r.requestedById !== ctx.staff.id) return forbidden();
      r.status = "WITHDRAWN";
      return json(200, crView(u, b, r, true));
    }
    if (role !== "ODEL_ADMIN") return forbidden();
    if (m[2] === "decline") {
      const x = await body<{ reason?: string }>(ctx.req);
      if (!x.reason?.trim()) return invalid({ reason: "Say why. The coordinator sees the reason." });
      Object.assign(r, { status: "DECLINED", declineReason: x.reason.trim(), decidedBy: me, decidedAt: Date.now() });
    } else {
      Object.assign(r, { status: "APPROVED", decidedBy: me, decidedAt: Date.now() });
      const h = b.hours.get(r.centreId) ?? { openingHours: null, powerBackup: null, phone: null };
      if (r.field === "OPENING_HOURS") h.openingHours = r.proposed;
      else if (r.field === "PHONE") h.phone = r.proposed;
      else h.powerBackup = r.proposed;
      b.hours.set(r.centreId, h);
    }
    return json(200, crView(u, b, r, true));
  }

  // ---- messages
  if (path === "/centre/messages/staff" && method === "POST") {
    if (role === "MANAGEMENT") return readOnly();
    if (role !== "ODEL_DIRECTOR" && role !== "ODEL_ADMIN") return forbidden();
    const x = await body<{ to?: string; courseId?: string; centreId?: string; copyHod?: boolean; subject?: string; body?: string }>(ctx.req);
    const f: Record<string, string> = {};
    if (!x.subject?.trim()) f.subject = "Write a subject.";
    if (!x.body?.trim()) f.body = "Write the message.";
    if (Object.keys(f).length) return invalid(f);
    const recipients: Msg["recipients"] = [];
    let audience = "";
    if (x.to === "COORDINATOR") {
      const c = b.centres.find((y) => y.id === x.centreId);
      if (!c) return notFound("that centre");
      if (!c.coordinator) return err(409, "no_recipient", `${c.name} has no coordinator this session. Ask the ODeL office to name one on Staffing.`);
      recipients.push({ name: c.coordinator, matricNumber: null, role: "Coordinator", copy: false, email: `coordinator.${c.code.toLowerCase()}@wesleyuni.edu.ng`, status: "SENT", bell: true });
      audience = `${c.coordinator} (coordinator, ${c.short})`;
    } else {
      const c = b.courses.find((y) => y.id === x.courseId);
      if (!c) return notFound("that course");
      if (x.to === "LECTURER") {
        if (!c.lecturer) return err(409, "no_recipient", `${c.code} has no lecturer this session. Ask the ODeL office to name one on Staffing.`);
        recipients.push({ name: c.lecturer.name, matricNumber: null, role: "Lecturer", copy: false, email: "lecturer@wesleyuni.edu.ng", status: "SENT", bell: true });
        if (x.copyHod && c.hod) recipients.push({ name: c.hod.name, matricNumber: null, role: "HOD", copy: true, email: "hod@wesleyuni.edu.ng", status: "SENT", bell: true });
        audience = `${c.lecturer.name} (lecturer, ${c.code})${x.copyHod && c.hod ? ` · copy: ${c.hod.name} (HOD)` : ""}`;
      } else {
        if (!c.hod) return err(409, "no_recipient", `${c.code}'s department has no HOD this session. Ask the ODeL office to name one on Staffing.`);
        recipients.push({ name: c.hod.name, matricNumber: null, role: "HOD", copy: false, email: "hod@wesleyuni.edu.ng", status: "SENT", bell: true });
        if (c.lecturer) recipients.push({ name: c.lecturer.name, matricNumber: null, role: "Lecturer", copy: true, email: "lecturer@wesleyuni.edu.ng", status: "SENT", bell: true });
        audience = `${c.hod.name} (HOD, ${c.code})${c.lecturer ? ` · copy: ${c.lecturer.name} (lecturer)` : ""}`;
      }
    }
    const msg: Msg = { id: uid(), centreId: null, subject: x.subject!.trim(), body: x.body!.trim(), from: { name: me, role: roleLabel }, audience, sentAt: Date.now(), recipients };
    b.messages.unshift(msg);
    return json(201, { ...msgView(msg), message: `Message sent to ${recipients[0].name}` });
  }
  if (path === "/centre/messages" && method === "GET") {
    const rows = b.messages.filter((x) => (mine === "ALL" ? true : x.centreId != null && mine.includes(x.centreId)) && (!sp.get("centreId") || x.centreId === sp.get("centreId")));
    const p = Math.max(0, Number(sp.get("page") ?? 0) || 0);
    return json(200, { items: rows.slice(p * 25, p * 25 + 25).map((x) => ({ ...msgView(x), ...(x.centreId ? { centre: { id: x.centreId, name: centreName(u, b, x.centreId) } } : {}) })), page: p, size: 25, total: rows.length });
  }
  if ((m = path.match(/^\/centre\/messages\/([^/]+)$/)) && method === "GET") {
    const x = b.messages.find((y) => y.id === m![1]);
    if (!x || (mine !== "ALL" && (x.centreId == null || !mine.includes(x.centreId)))) return notFound("that message");
    return json(200, { ...msgView(x, true), ...(x.centreId ? { centre: { id: x.centreId, name: centreName(u, b, x.centreId) } } : {}) });
  }
  return null;
}

function closedErr(s: Sess) {
  return err(409, "check_in_closed", `Check-in for ${s.title} closed${s.checkIn.closedAt ? ` at ${hhmm(s.checkIn.closedAt)}` : ""}. Ask the coordinator to mark you.`);
}

function validSession(u: Uni, b: B7, cid: string, x: { kind?: string; courseId?: string; roomId?: string; date?: string; startTime?: string; endTime?: string }, selfId?: string): { startsAt: number; endsAt: number } | Response {
  const f: Record<string, string> = {};
  if (!x.courseId) f.courseId = "Choose the course.";
  else if (!b.courses.some((c) => c.id === x.courseId) && !u.courses.some((c) => c.id === x.courseId)) f.courseId = "We could not find that course. Choose one from the list.";
  if (!x.date || !/^\d{4}-\d{2}-\d{2}$/.test(x.date)) f.date = "Choose the date.";
  else if (x.date < todayStr()) f.date = "The date is in the past. Choose today or later.";
  if (!x.startTime || !/^\d{2}:\d{2}$/.test(x.startTime)) f.startTime = "Choose the start time.";
  if (!x.endTime || !/^\d{2}:\d{2}$/.test(x.endTime)) f.endTime = "Choose the end time.";
  else if (x.startTime && x.endTime <= x.startTime) f.endTime = "The end time must be after the start time.";
  const room = x.roomId ? u.rooms.find((r) => r.id === x.roomId) : null;
  if (x.roomId && (!room || room.centreId !== cid)) f.roomId = "Choose a room at this centre.";
  if (Object.keys(f).length) return invalid(f);
  const startsAt = at(x.date!, x.startTime!);
  const endsAt = at(x.date!, x.endTime!);
  if (room) {
    const clash = b.sessions.find((s) => s.id !== selfId && s.roomId === room.id && s.status === "SCHEDULED" && s.startsAt < endsAt && s.endsAt > startsAt);
    if (clash) return err(409, "room_busy", `${room.name} has ${clash.title} at that time.`);
  }
  return { startsAt, endsAt };
}

// ---------------------------------------------------------------- reporting-service routes
function reporting(ctx: B1Ctx, b: B7, mine: string[] | "ALL", sp: URLSearchParams): Response | null {
  const { path, method, uni: u } = ctx;
  const role = ctx.staff?.role;
  const coord = role === "CENTRE_COORDINATOR";
  const first = coord && mine !== "ALL" && mine[0] ? centreName(u, b, mine[0]) : "";
  const wide = () => (coord ? err(403, "not_your_centre", `${first} is the only centre you coordinate. Ask the ODeL office if you also look after another centre.`) : null);
  const scope: string[] | "ALL" = mine;
  const nd = b.newSession;
  const F = freshness(b);
  let m: RegExpMatchArray | null;
  const nums = () => b.centres.filter((c) => scope === "ALL" || scope.includes(c.id)).map((c) => centreNumbers(u, b, c));
  const paged = <T,>(rows: T[]) => {
    const p = Math.max(0, Number(sp.get("page") ?? 0) || 0);
    const size = Math.min(100, Math.max(1, Number(sp.get("size") ?? 25) || 25));
    return { items: rows.slice(p * size, p * size + size), page: p, size, total: rows.length };
  };
  const sem = { ...SEM, label: nd ? "2027/2028 · 1st semester" : SEM.label, week: nd ? 1 : 5, startsOn: "2026-12-07", endsOn: "2027-04-30" };

  if (path === "/reporting/status" && method === "GET") {
    const avail = b.lastManual ? b.lastManual + 5 * MIN : null;
    return json(200, { ...F, running: false, lastRun: { trigger: b.lastManual ? "MANUAL" : "SCHEDULE", startedAt: iso(b.computedAt - 2000), finishedAt: iso(b.computedAt), durationMs: 2100, status: "DONE" }, nextRunAt: iso(b.computedAt + 15 * MIN), nightlyAt: "02:00", canRefresh: (role === "ODEL_ADMIN" || role === "ODEL_DIRECTOR") && (!avail || avail < Date.now()), ...(avail && avail > Date.now() ? { refreshAvailableAt: iso(avail) } : {}) });
  }
  if (path === "/reporting/refresh" && method === "POST") {
    if (role === "MANAGEMENT") return readOnly();
    if (role !== "ODEL_ADMIN" && role !== "ODEL_DIRECTOR") return forbidden();
    if (b.lastManual && b.lastManual + 5 * MIN > Date.now()) return err(429, "too_soon", `The numbers were refreshed at ${time12(b.lastManual)}. You can refresh again from ${time12(b.lastManual + 5 * MIN)}.`);
    b.lastManual = Date.now();
    b.computedAt = Date.now();
    return json(202, { status: "STARTED" });
  }
  if (path === "/reporting/settings" && method === "GET") return json(200, { inactiveDays: 14, weeklyActiveTarget: 65 });

  if (path === "/reporting/coordinator/centres" && method === "GET") return json(200, { items: (scope === "ALL" ? b.centres.map((c) => c.id) : scope).map((id) => ({ id, code: b.centres.find((c) => c.id === id)?.code ?? "", name: centreName(u, b, id) })) });
  if (path === "/reporting/coordinator/dashboard" && method === "GET") {
    const cid = sp.get("centreId") ?? (scope !== "ALL" && scope.length === 1 ? scope[0] : null);
    if (!cid) return invalid({ centreId: "Choose a centre." }, "Choose a centre.");
    if (scope !== "ALL" && !scope.includes(cid)) return err(403, "not_your_centre", `${first} is the only centre you coordinate. Ask the ODeL office if you also look after ${centreName(u, b, cid)}.`);
    const rc = b.centres.find((c) => c.id === cid);
    if (!rc) return notFound("that centre");
    const n = centreNumbers(u, b, rc);
    const q = { centreId: cid };
    return json(200, {
      centre: { id: cid, code: rc.code, name: rc.name }, semester: sem, state: nd || !n.students ? "NO_DATA" : "READY",
      cards: {
        students: { value: n.students, change: nd ? 0 : 38, changeLabel: nd ? "" : "+38 on last semester", open: { list: "students", query: q } },
        feePaid: { value: n.feePaid, percent: n.feePaidPercent ?? 0, other: n.students - n.feePaid, otherLabel: `${n.students - n.feePaid} not paid`, open: { list: "students", query: { ...q, fee: "PAID" } }, openOther: { list: "students", query: { ...q, fee: "NOT_PAID" } } },
        registered: { value: n.registered, percent: pct(n.registered, n.students) ?? 0, other: n.students - n.registered, otherLabel: `${n.students - n.registered} not registered`, open: { list: "students", query: { ...q, registered: "true" } }, openOther: { list: "students", query: { ...q, registered: "false" } } },
        activeThisWeek: { ...(n.weeklyActivePercent != null ? { percent: n.weeklyActivePercent } : {}), change: -4, changeLabel: "-4 pts on last week", open: { list: "students", query: { ...q, active: "true" } }, openOther: { list: "students", query: { ...q, active: "false" } } },
      },
      inactive: { value: n.inactive, days: 14, label: `${n.inactive} inactive students`, hint: "No activity for 14 days", open: { list: "students", query: { ...q, inactive: "true" } } },
      liveClassesThisWeek: nd ? [] : [{ classId: "lc-csc201-6", courseId: "c-csc201", courseCode: "CSC 201", startsAt: iso(Date.now() + 2 * DAY), label: `6:00 pm ${DAYS[lg(Date.now() + 2 * DAY).getUTCDay()]}`, students: 34 }],
      ...(nd || !n.students ? { newSession: { imported: 0, registrationOpensOn: "2027-09-27", registrationClosesOn: "2027-10-16", rooms: 3, computers: 70 } } : {}),
      ...F,
    });
  }
  if (path === "/reporting/students" && method === "GET") {
    const cid = sp.get("centreId");
    if (cid && scope !== "ALL" && !scope.includes(cid)) return err(403, "not_your_centre", `${first} is the only centre you coordinate. Ask the ODeL office if you also look after ${centreName(u, b, cid)}.`);
    const base = (cid ? [cid] : scope === "ALL" ? b.centres.map((c) => c.id) : scope).flatMap((id) => studentsOf(u, b, id));
    const rows = sortStudents(
      filterStudents(base, { q: sp.get("q"), programmeId: sp.get("programmeId"), level: sp.get("level"), fee: sp.get("fee"), registration: sp.get("registered") === "true" ? "REGISTERED" : sp.get("registered") === "false" ? "NOT_REGISTERED" : null, activity: sp.get("inactive") === "true" ? "INACTIVE" : sp.get("active") === "true" ? "ACTIVE" : null }).filter((s) => sp.get("active") !== "false" || s.lastDays == null || s.lastDays >= 7),
      sp.get("sort") ?? "name",
    );
    const pg = paged(rows);
    return json(200, {
      ...pg, items: pg.items.map((s) => rStudentRow(u, b, s)), showing: rows.length ? `Showing ${pg.page * pg.size + 1}–${pg.page * pg.size + pg.items.length} of ${rows.length}` : "Showing 0 of 0",
      counts: { all: base.length, inactive: base.filter((s) => s.lastDays == null || s.lastDays >= 14).length, notPaid: base.filter((s) => s.fee !== "PAID").length, notRegistered: base.filter((s) => !s.registered).length },
      filters: { programmes: [...new Set(base.map((s) => s.programmeId))].map(progOf).map((p) => ({ id: p.id, label: p.name })), levels: [100, 200, 300, 400] },
      ...(rows.length ? {} : { empty: "No students match. Clear a filter or search again." }), ...F,
    });
  }
  if (path === "/reporting/reports" && method === "GET") {
    const all = [
      { type: "ENROLMENT", label: "Enrolment", groupBy: ["CENTRE", "PROGRAMME", "LEVEL"], filters: ["centreId", "programmeId", "level"] },
      { type: "ATTENDANCE", label: "Attendance", groupBy: ["CENTRE", "PROGRAMME", "LEVEL"], filters: ["centreId", "programmeId", "level"] },
      { type: "FEES", label: "Fee status (paid or not)", groupBy: ["CENTRE", "PROGRAMME", "LEVEL"], filters: ["centreId", "programmeId", "level"] },
      { type: "RESULTS", label: "Results (pass rate)", groupBy: ["CENTRE", "PROGRAMME", "COURSE"], filters: ["centreId", "programmeId"] },
      { type: "ASSESSMENT_COMPLETION", label: "Assessment completion", groupBy: ["CENTRE", "PROGRAMME", "LEVEL"], filters: ["centreId", "programmeId", "level"] },
      { type: "ENGAGEMENT", label: "Engagement", groupBy: ["CENTRE", "PROGRAMME", "LEVEL"], filters: ["centreId", "programmeId", "level"] },
      { type: "STUDENTS", label: "Students list", filters: ["centreId", "programmeId", "level"] },
      { type: "CENTRES", label: "All centres" },
      { type: "COURSES", label: "Course readiness" },
    ];
    return json(200, { items: coord ? all.filter((t) => ["STUDENTS", "ATTENDANCE", "FEES", "ENGAGEMENT"].includes(t.type)) : all });
  }
  if ((m = path.match(/^\/reporting\/reports\/([A-Z]+)(\/download)?$/)) && method === "GET") {
    const type = m[1];
    if (!["ENROLMENT", "ATTENDANCE", "FEES", "RESULTS", "ENGAGEMENT", "STUDENTS", "CENTRES", "COURSES"].includes(type)) return notFound("that report");
    if (coord && !["STUDENTS", "ATTENDANCE", "FEES", "ENGAGEMENT"].includes(type)) return wide();
    const cid = sp.get("centreId");
    if (cid && scope !== "ALL" && !scope.includes(cid)) return wide();
    const groupBy = sp.get("groupBy") ?? "CENTRE";
    const r = reportRows(u, b, type, groupBy, scope, sp);
    const names: Record<string, string> = { ENROLMENT: "Enrolment", ATTENDANCE: "Attendance", FEES: "Fee status", RESULTS: "Results", ENGAGEMENT: "Engagement", STUDENTS: "Students list", CENTRES: "All centres", COURSES: "Course readiness" };
    const by = { CENTRE: "centre", PROGRAMME: "programme", LEVEL: "level", COURSE: "course" }[groupBy] ?? "centre";
    const title = ["STUDENTS", "CENTRES", "COURSES"].includes(type) ? `${names[type]} · ${sem.label}` : `${names[type]} by ${by} · ${sem.label}`;
    if (m[2]) {
      const fmt = sp.get("format");
      if (fmt !== "xlsx" && fmt !== "pdf") return invalid({ format: "Choose Excel or PDF." });
      const file = `${names[type].toLowerCase().replace(/[^a-z]+/g, "-")}${["STUDENTS", "CENTRES", "COURSES"].includes(type) ? "" : `-by-${by}`}.${fmt}`;
      if (fmt === "pdf") return pdf(file, [title, r.columns.join(" | "), ...r.rows.slice(0, 30).map((x) => x.join(" | "))]);
      return new Response([r.columns.join(","), ...r.rows.map((x) => x.join(",")), ...(r.totals ? [r.totals.join(",")] : [])].join("\n"), { status: 200, headers: { "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "content-disposition": `attachment; filename="${file}"` } });
    }
    return json(200, { type, title, columns: r.columns.map((l, i) => ({ key: `c${i}`, label: l })), rows: r.rows.slice(0, 200), ...(r.totals ? { totals: r.totals } : {}), rowCount: r.rows.length, truncated: r.rows.length > 200, ...F });
  }

  // director-wide (the coordinator gets her centres on /reporting/centres; the rest is refused)
  if (path === "/reporting/centres" && method === "GET") {
    const sort = sp.get("sort") ?? "students";
    const dir = sp.get("dir") ?? (sort === "weeklyActive" || sort === "passRate" || sort === "name" ? "asc" : "desc");
    const q = (sp.get("q") ?? "").toLowerCase();
    const all = nums();
    let rows = all.filter((r) => (!q || r.name.toLowerCase().includes(q) || r.coordinatorLabel.toLowerCase().includes(q)) && (sp.get("status") !== "NEEDS_ATTENTION" || r.needsAttention));
    const key = (r: CentreNums): number | string => (sort === "name" ? r.name : sort === "feePaid" ? r.feePaidPercent ?? -1 : sort === "weeklyActive" ? r.weeklyActivePercent ?? -1 : sort === "passRate" ? r.passRate ?? 999 : sort === "computers" ? r.computers : r.students);
    rows = rows.sort((a, z) => {
      const x = key(a);
      const y = key(z);
      const c = typeof x === "string" ? x.localeCompare(String(y)) : x - (y as number);
      return dir === "asc" ? c : -c;
    });
    return json(200, { ...paged(rows), counts: { all: all.length, needsAttention: all.filter((r) => r.needsAttention).length }, ...F });
  }
  if ((m = path.match(/^\/reporting\/centres\/([^/]+)(\/courses)?$/)) && method === "GET") {
    const rc = b.centres.find((c) => c.id === m![1]);
    if (!rc) return notFound("that centre");
    if (scope !== "ALL" && !scope.includes(rc.id)) return wide();
    const n = centreNumbers(u, b, rc);
    if (m[2]) {
      const q = (sp.get("q") ?? "").toLowerCase();
      const rows = b.courses.slice(0, 40).filter((c) => !q || `${c.code} ${c.title}`.toLowerCase().includes(q)).map((c) => ({ courseId: c.id, code: c.code, title: c.title, ...(c.lecturer ? { lecturer: c.lecturer } : {}), facilitators: [{ id: "p-dojo", name: rc.id === "ce-akr" ? "Mr Dele Ojo" : `Mr ${LAST[hash(rc.id + c.id) % LAST.length]}` }], studentsHere: 10 + (hash(rc.id + c.id) % 40), weeklyActivePercent: Math.max(20, (n.weeklyActivePercent ?? 60) + ((hash(c.id) % 20) - 10)), ...(c.liveHeld ? { liveAttendancePercent: 50 + (hash(c.id + rc.id) % 40) } : {}) }));
      return json(200, { ...paged(rows), ...F });
    }
    const all = b.centres.map((c) => centreNumbers(u, b, c));
    const avg = Math.round(all.reduce((a, c) => a + (c.weeklyActivePercent ?? 0), 0) / all.length);
    return json(200, {
      centre: n,
      cards: { students: { value: n.students }, feePaid: { value: n.feePaid, percent: n.feePaidPercent }, weeklyActive: { percent: n.weeklyActivePercent, programme: 71 }, inactive: { value: n.inactive }, passRate: { value: n.passRate ?? null, programme: 74, semesterLabel: "2025/2026 · 2nd semester" } },
      trend: { centre: trendTo(n.weeklyActivePercent ?? 0).points, all: trendTo(avg).points }, ...F,
    });
  }
  const w = wide();
  if (w && (path.startsWith("/reporting/director") || path.startsWith("/reporting/courses") || path.startsWith("/reporting/programmes") || path.startsWith("/reporting/management") || path === "/reporting/results")) return w;

  if (path === "/reporting/director/dashboard" && method === "GET") {
    const all = nums();
    const total = all.reduce((a, c) => a + c.students, 0);
    const paid = all.reduce((a, c) => a + c.feePaid, 0);
    const reg = all.reduce((a, c) => a + c.registered, 0);
    const wa = Math.round(all.reduce((a, c) => a + (c.weeklyActivePercent ?? 0) * c.registered, 0) / Math.max(1, reg));
    const lowest = [...all].filter((c) => c.weeklyActivePercent != null).sort((a, z) => (a.weeklyActivePercent ?? 0) - (z.weeklyActivePercent ?? 0)).slice(0, 6);
    const pass = [...all].filter((c) => c.passRate != null).sort((a, z) => (a.passRate ?? 0) - (z.passRate ?? 0)).slice(0, 3);
    const cs = b.courses;
    if (nd)
      return json(200, {
        semester: sem, state: "NO_DATA", centreCount: b.centres.length,
        newSession: { items: b.centres.slice(0, 6).map((c) => ({ centreId: c.id, name: c.short, imported: Math.round(c.count * 1.11), paid: 0, registered: 0 })), registrationOpensOn: "2027-09-27", registrationClosesOn: "2027-10-16" },
      });
    return json(200, {
      semester: sem, state: "READY", centreCount: b.centres.length,
      cards: {
        students: { value: total, change: 9, changeLabel: "+9% on last session", open: { list: "centres", query: { sort: "students" } } },
        feePaid: { value: paid, percent: pct(paid, total), other: total - paid, otherLabel: `${total - paid} not paid`, open: { list: "centres", query: { sort: "feePaid" } } },
        weeklyActive: { percent: wa, change: -3, changeLabel: "-3 pts on last week", open: { list: "centres", query: { sort: "weeklyActive" } } },
        resultsWaiting: { value: 2, unit: "faculties", label: "2 faculties", hint: "in the approval chain", other: 12, otherLabel: "12 courses in the approval chain", semesterLabel: "2025/2026 · 2nd semester" },
      },
      activeByCentre: { items: lowest.map((c) => ({ centreId: c.id, name: c.name, percent: c.weeklyActivePercent })), label: `Week 5 · lowest 6 of ${all.length}`, open: { list: "centres", query: { sort: "weeklyActive" } } },
      trend: trendTo(wa),
      readiness: { total: cs.length, contentThisWeek: cs.filter((c) => c.contentThisWeek).length, liveThisWeek: cs.filter((c) => c.liveThisWeek).length, noContent2Weeks: cs.filter((c) => c.noContent2Weeks).length, open: { list: "courses", query: { filter: "ALL" } } },
      resultsChain: { semesterLabel: "2025/2026 · 2nd semester", steps: [{ kind: "LECTURER", label: "With lecturers", count: 12, unit: "courses" }, { kind: "HOD", label: "With HODs", count: 38, unit: "courses" }, { kind: "FACULTY_BOARD", label: "With faculty boards", count: 2, unit: "faculties" }, { kind: "DIRECTOR", label: "With the ODeL director", count: 2, unit: "courses" }, { kind: "SENATE", label: "With Senate", count: 0, unit: "courses" }] },
      passRateLowest: { items: pass.map((c) => ({ centreId: c.id, name: c.name, passRate: c.passRate })), open: { list: "centres", query: { sort: "passRate" } } },
      ...F,
    });
  }
  if (path === "/reporting/courses" && method === "GET") {
    const f = sp.get("filter") ?? "ALL";
    const q = (sp.get("q") ?? "").toLowerCase();
    const cs = b.courses;
    const pend = (c: RCourse) => c.results != null && c.results.status !== "PUBLISHED";
    const rows = cs.filter((c) => (!q || `${c.code} ${c.title} ${c.lecturer?.name ?? ""}`.toLowerCase().includes(q)) && (f === "ALL" || (f === "CONTENT_THIS_WEEK" && c.contentThisWeek) || (f === "NO_CONTENT" && c.noContent2Weeks) || (f === "LIVE_THIS_WEEK" && c.liveThisWeek) || (f === "NO_LIVE_THIS_WEEK" && !c.liveThisWeek) || (f === "RESULTS_PENDING" && pend(c)) || (f === "NO_LECTURER" && !c.lecturer)));
    return json(200, {
      ...paged(rows.map(courseRow)),
      counts: { all: cs.length, noContent: cs.filter((c) => c.noContent2Weeks).length, noLiveThisWeek: cs.filter((c) => !c.liveThisWeek).length, resultsPending: cs.filter(pend).length, noLecturer: cs.filter((c) => !c.lecturer).length, contentThisWeek: cs.filter((c) => c.contentThisWeek).length, liveThisWeek: cs.filter((c) => c.liveThisWeek).length },
      resultsSemesterLabel: "2025/2026 · 2nd semester", ...F,
    });
  }
  if ((m = path.match(/^\/reporting\/courses\/([^/]+)$/)) && method === "GET") {
    const c = b.courses.find((x) => x.id === m![1]);
    if (!c) return notFound("that course");
    const weeks = [1, 2, 3, 4, 5].map((n) => ({ number: n, title: `Week ${n}`, opensOn: ymd(Date.parse("2026-12-07T12:00:00Z") + (n - 1) * 7 * DAY), opened: true, items: c.lastWeek != null && n <= c.lastWeek ? 3 + (n % 3) : 0 }));
    return json(200, { course: courseRow(c), weeks, live: { held: c.liveHeld, scheduled: 12, attendancePercent: 64 }, byCentre: b.centres.slice(0, 8).map((rc) => ({ centreId: rc.id, name: rc.short, students: 10 + (hash(rc.id + c.id) % 60), weeklyActivePercent: 40 + (hash(c.id + rc.id) % 50) })), passRate: 71, ...F });
  }
  if (path === "/reporting/programmes" && method === "GET") {
    const q = (sp.get("q") ?? "").toLowerCase();
    const studs = allStudents(u, b);
    const sort = sp.get("sort") ?? "students";
    const rows = PROGS.filter((p) => !q || p.name.toLowerCase().includes(q)).map((p) => {
      const g2 = studs.filter((s) => s.programmeId === p.id);
      const reg = g2.filter((s) => s.registered);
      return { id: p.id, code: p.code, name: p.name, faculty: { id: p.facultyId, name: p.faculty }, students: g2.length, feePaidPercent: pct(g2.filter((s) => s.fee === "PAID").length, g2.length), weeklyActivePercent: pct(reg.filter((s) => s.lastDays != null && s.lastDays < 7).length, reg.length), passRate: p.pass };
    });
    rows.sort((a, z) => (sort === "name" ? a.name.localeCompare(z.name) : sort === "passRate" ? (a.passRate ?? 0) - (z.passRate ?? 0) : sort === "weeklyActive" ? (a.weeklyActivePercent ?? 0) - (z.weeklyActivePercent ?? 0) : z.students - a.students));
    return json(200, { ...paged(rows), ...F });
  }
  if (path === "/reporting/management/overview" && method === "GET") {
    const all = nums();
    const total = all.reduce((a, c) => a + c.students, 0);
    const reg = all.reduce((a, c) => a + c.registered, 0);
    const wa = Math.round(all.reduce((a, c) => a + (c.weeklyActivePercent ?? 0) * c.registered, 0) / Math.max(1, reg));
    return json(200, {
      semester: sem, sessionLabel: "2026/2027",
      cards: { students: { value: total, change: 9, changeLabel: "+9% on last session", open: { list: "centres" } }, centres: { value: all.length, open: { list: "centres" } }, weeklyActive: { percent: wa, target: 65, targetLabel: "target 65%", open: { list: "centres", query: { sort: "weeklyActive" } } }, passRate: { value: 74, change: 3, semesterLabel: "2025/2026 · 2nd semester", open: { list: "programmes", query: { sort: "passRate" } } } },
      byFaculty: [{ facultyId: "f-sci", name: "Science", students: 1240 }, { facultyId: "f-edu", name: "Education", students: 1108 }, { facultyId: "f-soc", name: "Social Sciences", students: 864 }, { facultyId: "f-mgt", name: "Management Sciences", students: 300 }],
      trend: trendTo(wa),
      indicators: [
        { key: "STUDENTS_PER_LECTURER", label: "Students per lecturer", thisSession: "38", lastSession: "41", note: "NUC guide for ODL: 60 or fewer" },
        { key: "FULL_CONTENT", label: "Courses with full content", thisSession: "91%", lastSession: "84%" },
        { key: "RESULTS_PUBLISHED", label: "Results published · 2025/2026 · 2nd semester", thisSession: "180 of 194 courses", lastSession: "On track · due 28 Jun" },
      ],
      ...F,
    });
  }
  if (path === "/reporting/management/overview.pdf" && method === "GET") return pdf("odel-overview-2026-2027.pdf", ["ODeL overview · 2026/2027", `Students ${allStudents(u, b).length}`, `Study centres ${b.centres.length}`, "Pass rate 74% · 2025/2026 · 2nd semester"]);
  if (path === "/reporting/results" && method === "GET") {
    return json(200, { semesterLabel: "2025/2026 · 2nd semester", passRate: 74, byFaculty: [{ id: "f-sci", name: "Science", passRate: 76 }, { id: "f-edu", name: "Education", passRate: 70 }, { id: "f-soc", name: "Social Sciences", passRate: 75 }, { id: "f-mgt", name: "Management Sciences", passRate: 73 }], byProgramme: PROGS.map((p) => ({ id: p.id, name: p.name, passRate: p.pass })), publication: { total: 194, published: 180, inChain: 12, draft: 2 }, ...F });
  }
  return null;
}

function courseRow(c: RCourse) {
  return {
    courseId: c.id, code: c.code, title: c.title, ...(c.lecturer ? { lecturer: c.lecturer } : {}), ...(c.hod ? { hod: c.hod } : {}),
    ...(c.lastWeek ? { lastContent: { week: c.lastWeek, opensOn: ymd(Date.parse("2026-12-07T12:00:00Z") + (c.lastWeek - 1) * 7 * DAY), label: `Week ${c.lastWeek} · ${short(Date.parse("2026-12-07T12:00:00Z") + (c.lastWeek - 1) * 7 * DAY)}` } } : {}),
    contentThisWeek: c.contentThisWeek, noContent2Weeks: c.noContent2Weeks, liveHeld: c.liveHeld, liveWeeks: 5, liveLabel: `${c.liveHeld} of 5`, liveThisWeek: c.liveThisWeek, students: c.students,
    ...(c.results ? { results: c.results } : {}), messageTo: c.lecturer ? "LECTURER" : "HOD",
  };
}
