// B11 mock (ODEL_MOCK_API=1): close the semester, open the 2nd, start the next session (docs/api-b11-semester-close.md).
// The demo is Wesley's 2026/2027. A spec sets a scenario with PUT /dev/academic/mock {scenario}, which makes 2026/2027 the
// active session; POST /dev/academic/mock/reset puts the sessions and students back as they were, so other specs are untouched.
// Without a scenario nothing is closed: the sessions list only gains each semester's status.
//
// The people: Dr Ronke Afolabi (director) closes; Adeola Okafor (200L, STA 201 carried over) moves to 300L; Tunde Ajayi
// graduates; Chidinma Okeke has an earlier semester's fee unpaid; Kemi Ade has an Incomplete; Prof. Bayo Adebayo (management)
// reads everything and changes nothing.
import type { MSemester, MSession, Uni } from "./b1-data";
import { sessionView as baseView } from "./b1-academic";
import { body, err, forbidden, json, notFound, record, uid, type B1Ctx } from "./b1-util";

const HOUR = 3_600_000;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const fullDate = (t: number) => {
  const d = new Date(t + HOUR); // Lagos
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
};
const dayLabel = (ymd: string) => `${Number(ymd.slice(8, 10))} ${MONTHS[Number(ymd.slice(5, 7)) - 1]} ${ymd.slice(0, 4)}`;
const iso = (t: number) => new Date(t).toISOString();
const FEE = { amount: 15000, amountLabel: "₦15,000" };
const DIRECTOR = "Dr Ronke Afolabi";

interface Effects {
  registrationsFrozen: number;
  coursesArchived: number;
  liveClassesCancelled: number;
  tutorialsCancelled: number;
  carryOverStudents: number;
  carryOverCourses: number;
  probation: number;
  advisedToWithdraw: number;
  eligibleToGraduate: number;
  studentsTold: number;
  staffTold: number;
}
interface Promotion {
  id: string;
  sessionId: string;
  appliedAt: number;
  by: string;
  undoneAt: number | null;
  undoneBy: string | null;
  levels: { studentId: string; from: number }[];
  graduated: string[];
}
interface World {
  snapshot: string | null;
  closed: Map<string, { at: number; by: string; effects: Effects }>;
  opened: Map<string, { at: number; by: string }>;
  blockers: boolean;
  graduated: Set<string>;
  earlierUnpaid: Set<string>;
  draftId: string | null;
  fromId: string | null;
  promotions: Promotion[];
}

const g = globalThis as unknown as { __odelB11?: Map<Uni, World> };
function world(u: Uni): World {
  g.__odelB11 ??= new Map();
  let w = g.__odelB11.get(u);
  if (!w) {
    w = { snapshot: null, closed: new Map(), opened: new Map(), blockers: false, graduated: new Set(), earlierUnpaid: new Set(), draftId: null, fromId: null, promotions: [] };
    g.__odelB11.set(u, w);
  }
  return w;
}

// ---------------------------------------------------------------- semesters

const ord = (n: number) => (n === 1 ? "1st" : "2nd");
const labelOf = (s: MSession, x: MSemester) => `${s.name} · ${ord(x.number)} semester`;
const sem2 = (s: MSession) => s.semesters.find((x) => x.number === 2);
const sem1 = (s: MSession) => s.semesters.find((x) => x.number === 1);
const activeSession = (u: Uni) => u.sessions.find((s) => s.status === "ACTIVE") ?? null;

function findSemester(u: Uni, id: string): { s: MSession; x: MSemester } | null {
  for (const s of u.sessions) {
    const x = s.semesters.find((y) => y.id === id);
    if (x) return { s, x };
  }
  return null;
}

function semRef(w: World, s: MSession, x: MSemester) {
  const c = w.closed.get(x.id);
  return { id: x.id, sessionId: s.id, sessionName: s.name, number: x.number, label: labelOf(s, x), status: c ? "CLOSED" : "OPEN", startsOn: x.startsOn, endsOn: x.endsOn, closedAt: c ? iso(c.at) : null, closedByName: c?.by ?? null };
}

function effectsFor(x: MSemester): Effects {
  const second = x.number === 2;
  return { registrationsFrozen: 1190, coursesArchived: 46, liveClassesCancelled: 2, tutorialsCancelled: 3, carryOverStudents: 214, carryOverCourses: 251, probation: 37, advisedToWithdraw: 4, eligibleToGraduate: second ? 8 : 0, studentsTold: 1190, staffTold: 212 };
}

// ---------------------------------------------------------------- close check

interface Item { key: string; state: "DONE" | "WARNING" | "BLOCKING"; count: number; title: string; message: string; link: string; list: { id: string | null; label: string; detail: string }[] }

function orderProblem(u: Uni, w: World, s: MSession, x: MSemester): string | null {
  if (s.status !== "ACTIVE") return `${s.name} is not the active session, so its semesters cannot be closed.`;
  const first = sem1(s);
  if (x.number === 2 && first && !w.closed.has(first.id)) return `Close the 1st semester of ${s.name} first.`;
  return null;
}

function checkItems(u: Uni, w: World, s: MSession, x: MSemester): Item[] {
  const items: Item[] = [];
  const order = orderProblem(u, w, s, x);
  if (order) items.push({ key: "order", state: "BLOCKING", count: 1, title: "Semester order", message: order, link: "/staff/academic/sessions", list: [] });
  items.push(
    w.blockers
      ? { key: "results", state: "BLOCKING", count: 1, title: "Results published", message: "1 of 46 courses have results not yet published. Publish them before closing.", link: `/staff/results/publish?semesterId=${x.id}`, list: [{ id: "c-sta201", label: "STA 201 Statistics for Computing", detail: "With the lecturer" }] }
      : { key: "results", state: "DONE", count: 0, title: "Results published", message: "All 46 courses have published results.", link: `/staff/results/publish?semesterId=${x.id}`, list: [] },
  );
  items.push({ key: "exams", state: "DONE", count: 0, title: "Exams finished", message: "Every exam is marked and every CBT hall has sent its answers.", link: "/staff/exams", list: [] });
  items.push(
    w.blockers
      ? { key: "approvals", state: "BLOCKING", count: 2, title: "Pending approvals", message: "2 requests are waiting for a decision. Decide them before closing.", link: "/staff/registration/approvals", list: [{ id: null, label: "Late registration", detail: "2 waiting" }] }
      : { key: "approvals", state: "DONE", count: 0, title: "Pending approvals", message: "Nothing is waiting for approval.", link: "/staff/registration/approvals", list: [] },
  );
  items.push({ key: "incomplete", state: "WARNING", count: 1, title: "Incomplete grades", message: "1 Incomplete grade is still open. Each becomes a carry-over when the semester closes; a later result change still replaces it.", link: "/staff/results/changes", list: [{ id: "st-kemi", label: "Kemi Ade · WU/ODL/24/0301", detail: "STA 201: Incomplete (I)" }] });
  items.push({ key: "unpaid", state: "WARNING", count: 12, title: "Registered but not paid", message: "12 students registered but have not paid. They cannot register next semester until they pay.", link: `/staff/payments?semesterId=${x.id}&status=NOT_PAID`, list: [] });
  items.push({ key: "upcoming", state: "WARNING", count: 5, title: "Classes after the close", message: "2 live classes and 3 tutorials are planned after today. They will be cancelled and students told.", link: "/staff/live", list: [{ id: null, label: "MTH 211 Mathematical Methods", detail: "Live classes" }, { id: null, label: "CSC 201 Data Structures", detail: "Live classes" }, { id: null, label: "Akure Study Centre", detail: "Tutorials" }] });
  return items;
}

function closeCheck(u: Uni, w: World, s: MSession, x: MSemester) {
  if (w.closed.has(x.id)) return { semester: semRef(w, s, x), canClose: false, blocking: 0, warnings: 0, items: [] };
  const items = checkItems(u, w, s, x);
  const blocking = items.filter((i) => i.state === "BLOCKING").length;
  return { semester: semRef(w, s, x), canClose: blocking === 0, blocking, warnings: items.filter((i) => i.state === "WARNING").length, items };
}

// ---------------------------------------------------------------- the student's view

/** The newest closed semester of the active session (or of the newest session that has one). */
function newestClosed(u: Uni, w: World) {
  const sessions = [...u.sessions].sort((a, z) => z.name.localeCompare(a.name));
  for (const s of sessions) {
    for (const x of [...s.semesters].sort((a, z) => z.number - a.number)) if (w.closed.has(x.id)) return { s, x };
  }
  return null;
}

function semesterSummary(u: Uni, w: World, studentId: string) {
  const st = u.students.find((x) => x.id === studentId);
  if (w.graduated.has(studentId)) {
    return {
      state: "GRADUATED",
      status: "GRADUATED",
      semester: null,
      results: { semesterId: "sem-2627-2", gpa: 3.62, cgpa: 3.58, standing: "GOOD", standingLabel: "Good standing" },
      carryOvers: [],
      next: null,
      graduated: {
        programme: "B.Sc. Computer Science",
        message: `Congratulations, ${st?.firstName ?? ""}: you have met the requirements of B.Sc. Computer Science with Second class upper. Your results and statements stay under Results.`,
        statementPath: "/api/v1/results/me/semesters/sem-2627-2/statement.pdf",
        progressPath: "/results/progress",
      },
      message: null,
    };
  }
  const c = newestClosed(u, w);
  if (!c) return { state: "NONE", status: "ACTIVE", semester: null, results: null, carryOvers: [], next: null, graduated: null, message: null };
  const adeola = studentId === "st-1";
  const results = { semesterId: c.x.id, gpa: adeola ? 3.28 : 2.5, cgpa: adeola ? 3.5 : 2.5, standing: "GOOD", standingLabel: "Good standing" };
  // the next semester: the 2nd once opened, or the new session's 1st once started
  const after = c.x.number === 1 ? sem2(c.s) : null;
  const active = activeSession(u);
  const nextSem = after && w.opened.has(after.id) ? { s: c.s, x: after } : active && active.id !== c.s.id ? { s: active, x: sem1(active)! } : null;
  const next = nextSem?.x.registration
    ? { semester: semRef(w, nextSem.s, nextSem.x), opensOn: nextSem.x.registration.opensOn, closesOn: nextSem.x.registration.closesOn, fee: FEE.amount, feeLabel: FEE.amountLabel }
    : null;
  const label = labelOf(c.s, c.x);
  return {
    state: "CLOSED",
    status: "ACTIVE",
    semester: semRef(w, c.s, c.x),
    results,
    carryOvers: adeola ? ["STA 201"] : [],
    next,
    graduated: null,
    message: next ? `${label} is closed. Registration for ${next.semester.label} opens on ${dayLabel(next.opensOn!)}; the platform fee is ${FEE.amountLabel}.` : `${label} is closed. We tell you when registration for the next semester opens.`,
  };
}

// ---------------------------------------------------------------- the next session

function suggested(s: MSession) {
  const plus = (d: string | null) => (d ? `${Number(d.slice(0, 4)) + 1}${d.slice(4)}` : null);
  return s.semesters.map((x) => ({ number: x.number, startsOn: plus(x.startsOn), endsOn: plus(x.endsOn), registration: x.number === 1 && x.registration ? { opensOn: plus(x.registration.opensOn)!, closesOn: plus(x.registration.closesOn)!, lateClosesOn: plus(x.registration.lateClosesOn) } : null }));
}
const nextName = (name: string) => name.replace(/^(\d{4})\/(\d{4})$/, (_, a, b) => `${Number(a) + 1}/${Number(b) + 1}`);

function secondOpen(w: World, s: MSession | null): string | null {
  if (!s) return "There is no active session yet. Make a session active first.";
  const second = sem2(s);
  if (!second || !w.closed.has(second.id)) return `Close the 2nd semester of ${s.name} before starting the next session.`;
  return null;
}

const PROGRAMMES = [
  { programmeId: "pg-csc", programme: "B.Sc. Computer Science" },
  { programmeId: "pg-ift", programme: "B.Sc. Information Technology" },
  { programmeId: "pg-acc", programme: "B.Sc. Accounting" },
];
const FIRST = ["Adaeze", "Babatunde", "Chiamaka", "Damilola", "Ebuka", "Folake", "Gbenga", "Hadiza", "Ifeanyi", "Jumoke", "Kelechi", "Lola", "Mustapha", "Nkechi", "Olumide", "Precious", "Rasheed", "Sola", "Temitope", "Uche", "Victoria", "Wale", "Yetunde", "Zainab", "Ayodele", "Bolanle", "Chinedu", "Dayo", "Funke", "Ibrahim", "Kehinde", "Moses", "Ngozi", "Seun", "Taiwo"];
const LAST = ["Adeyemi", "Balogun", "Chukwu", "Danjuma", "Eze", "Fashola", "Garba", "Ige", "Johnson", "Kalu", "Lawal", "Mohammed", "Nwankwo", "Obi", "Okonkwo", "Olaniyan", "Peters", "Salami", "Tijani", "Udoh", "Williams", "Yakubu"];

/** Everyone who is not simply promoted: 8 graduates first, then 30 who stay (Kemi Ade on probation among them). */
function exceptions() {
  const out: { studentId: string; matricNumber: string; fullName: string; programme: string; level: number; outcome: "GRADUATE" | "STAY"; reason: string }[] = [];
  out.push({ studentId: "st-2", matricNumber: "WU/ODL/24/0166", fullName: "Tunde Ajayi", programme: "B.Sc. Computer Science", level: 400, outcome: "GRADUATE", reason: "Eligible to graduate · Second class upper" });
  for (let i = 0; i < 7; i++) out.push({ studentId: `st-g${i}`, matricNumber: `WU/ODL/22/${String(410 + i).padStart(4, "0")}`, fullName: `${FIRST[i * 3 % FIRST.length]} ${LAST[i * 5 % LAST.length]}`, programme: PROGRAMMES[i % 3].programme, level: 400, outcome: "GRADUATE", reason: `Eligible to graduate · ${i % 2 ? "Second class lower" : "Second class upper"}` });
  out.push({ studentId: "st-kemi", matricNumber: "WU/ODL/24/0301", fullName: "Kemi Ade", programme: "B.Sc. Computer Science", level: 200, outcome: "STAY", reason: "On probation: stays at 200L" });
  for (let i = 0; i < 29; i++) {
    const level = [100, 200, 300, 400][i % 4];
    const reason = i % 7 === 0 ? `Advised to withdraw: stays at ${level}L` : level === 400 ? "Final level, not yet eligible to graduate (Units passed 118 of 120): stays at 400L" : i % 5 === 0 ? "No published results in 2026/2027: stays" : `On probation: stays at ${level}L`;
    out.push({ studentId: `st-x${i}`, matricNumber: `WU/ODL/${24 - (level / 100 - 1)}/${String(500 + i).padStart(4, "0")}`, fullName: `${FIRST[(i + 9) % FIRST.length]} ${LAST[(i * 7 + 3) % LAST.length]}`, programme: PROGRAMMES[i % 3].programme, level, outcome: "STAY", reason });
  }
  return out;
}

function byProgramme() {
  const rows = [];
  for (const p of PROGRAMMES) {
    for (const level of [100, 200, 300, 400]) {
      const base = p.programmeId === "pg-csc" ? 160 : p.programmeId === "pg-ift" ? 110 : 82;
      const students = base - level / 10;
      const stayed = 2 + (level / 100) % 3;
      const graduating = level === 400 ? (p.programmeId === "pg-csc" ? 4 : 2) : 0;
      rows.push({ ...p, level, students, promoted: level === 400 ? 0 : students - stayed, stayed: level === 400 ? students - graduating : stayed, graduating, toLevel: level + 100 });
    }
  }
  return rows;
}

function counts() {
  const rows = byProgramme();
  const sum = (k: "students" | "promoted" | "stayed" | "graduating") => rows.reduce((a, r) => a + r[k], 0);
  return { students: sum("students"), promoted: sum("promoted"), stayed: sum("stayed"), graduating: sum("graduating") };
}

function appliedView(p: Promotion) {
  const until = p.appliedAt + 24 * HOUR;
  return { id: p.id, status: p.undoneAt ? "UNDONE" : "APPLIED", appliedAt: iso(p.appliedAt), appliedByName: p.by, undoUntil: iso(until), canUndo: !p.undoneAt && Date.now() < until, undoneAt: p.undoneAt ? iso(p.undoneAt) : null, undoneByName: p.undoneBy, counts: counts() };
}

// ---------------------------------------------------------------- dates

interface Win { opensOn?: string; closesOn?: string; lateClosesOn?: string | null }
const isDate = (d: unknown): d is string => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d);

/** The B1 session view with each semester's status (OPEN / CLOSED, when and by whom). */
function sessionView(u: Uni, w: World, s: MSession) {
  const base = baseView(u, s);
  return {
    ...base,
    semesters: base.semesters.map((x) => {
      const c = w.closed.get(x.id);
      return { ...x, status: c ? "CLOSED" : "OPEN", closedAt: c ? iso(c.at) : null, closedByName: c?.by ?? null, opened: x.number === 1 || w.opened.has(x.id) };
    }),
  };
}

// ---------------------------------------------------------------- the route

/** B11's own paths; every other path goes on to `next` (the earlier mocks). */
export async function b11Route(ctx: B1Ctx, next: () => Promise<Response | null>): Promise<Response | null> {
  const { path, method, url, uni: u } = ctx;
  const w = world(u);
  const role = ctx.staff?.role;
  const me = ctx.staff?.fullName ?? "";
  const director = role === "ODEL_DIRECTOR" || role === "ODEL_ADMIN";
  const reader = director || role === "MANAGEMENT";
  /** Management reads; other staff are refused; writes are the director's and admin's. */
  const canWrite = () => (director ? null : role === "MANAGEMENT" ? err(403, "read_only", "Management can view this but not change it.") : forbidden());
  const canRead = () => (reader ? null : ctx.staff || ctx.studentId ? forbidden() : err(401, "signed_out", "You were signed out. Sign in again to continue."));
  let m: RegExpMatchArray | null;

  // ---- dev
  if (path === "/dev/academic/mock" && method === "PUT") {
    const x = await body<{ scenario?: string; earlierUnpaid?: boolean }>(ctx.req);
    if (w.snapshot === null) w.snapshot = JSON.stringify({ sessions: u.sessions, levels: u.students.map((st) => [st.id, st.level]) });
    const s = u.sessions.find((y) => y.id === "s-2627");
    if (!s) return notFound("2026/2027");
    u.sessions.forEach((y) => { if (y.status === "ACTIVE") y.status = "ARCHIVED"; });
    s.status = "ACTIVE";
    w.blockers = x.scenario === "blocked";
    const at = Date.now() - 2 * 24 * HOUR;
    const first = sem1(s)!;
    const second = sem2(s)!;
    if (["first-closed", "second-open", "both-closed"].includes(x.scenario ?? "")) w.closed.set(first.id, { at, by: DIRECTOR, effects: effectsFor(first) });
    if (["second-open", "both-closed"].includes(x.scenario ?? "")) {
      second.registration = { opensOn: "2027-03-01", closesOn: "2027-03-15", lateClosesOn: null };
      w.opened.set(second.id, { at, by: DIRECTOR });
    }
    if (x.scenario === "both-closed") w.closed.set(second.id, { at: at + HOUR, by: DIRECTOR, effects: effectsFor(second) });
    if (x.earlierUnpaid) w.earlierUnpaid.add("st-3");
    return json(200, { scenario: x.scenario ?? "ready" });
  }
  if (path === "/dev/academic/mock/resolve" && method === "POST") {
    w.blockers = false;
    return json(200, { blockers: false });
  }
  if (path === "/dev/academic/mock/reset" && method === "POST") {
    if (w.snapshot) {
      const snap = JSON.parse(w.snapshot) as { sessions: MSession[]; levels: [string, number][] };
      u.sessions = snap.sessions;
      snap.levels.forEach(([id, level]) => { const st = u.students.find((y) => y.id === id); if (st) st.level = level; });
    }
    g.__odelB11?.delete(u);
    return json(200, { reset: true });
  }
  if ((m = path.match(/^\/dev\/academic\/promotions\/([^/]+)\/backdate$/)) && method === "POST") {
    const p = w.promotions.find((y) => y.id === m![1]);
    if (!p) return notFound("that promotion");
    const x = await body<{ hours?: number }>(ctx.req);
    p.appliedAt -= (x.hours ?? 25) * HOUR;
    return json(200, appliedView(p));
  }

  // ---- the sessions list gains each semester's status
  if (path === "/academic/sessions" && method === "GET") {
    const res = await next();
    if (!res || res.status !== 200) return res;
    const data = (await res.json()) as { items: { id: string }[] };
    return json(200, { items: data.items.map((s) => sessionView(u, w, u.sessions.find((y) => y.id === s.id)!)) });
  }
  // an archived session is read-only
  if ((m = path.match(/^\/academic\/sessions\/([^/]+)$/)) && method === "PUT") {
    const s = u.sessions.find((y) => y.id === m![1]);
    if (s?.status === "ARCHIVED") return err(409, "archived", `${s.name} is archived and read-only.`);
    return next();
  }

  // ---- 1. close check · 2. close
  if ((m = path.match(/^\/academic\/semesters\/([^/]+)\/(close-check|close|open)$/))) {
    const f = findSemester(u, m[1]);
    if (!f) return notFound("that semester");
    const { s, x } = f;
    const what = m[2];
    if (what === "close-check" && method === "GET") return canRead() ?? json(200, closeCheck(u, w, s, x));
    if (what === "close" && method === "POST") {
      const preview = url.searchParams.get("preview") === "true";
      const refused = preview ? canRead() : canWrite();
      if (refused) return refused;
      const label = labelOf(s, x);
      const done = w.closed.get(x.id);
      if (done) {
        return json(200, { result: "already_closed", semester: semRef(w, s, x), canClose: false, blocking: [], effects: done.effects, message: `${label} was already closed on ${fullDate(done.at)} by ${done.by}.` });
      }
      const blocking = checkItems(u, w, s, x).filter((i) => i.state === "BLOCKING");
      if (preview) {
        return json(200, {
          result: "preview",
          semester: semRef(w, s, x),
          canClose: !blocking.length,
          blocking,
          effects: effectsFor(x),
          message: blocking.length ? `${blocking.length === 1 ? "1 thing" : `${blocking.length} things`} must be done before ${label} can close.` : `Ready to close ${label}.`,
        });
      }
      const b = await body<{ confirm?: boolean }>(ctx.req);
      if (b.confirm !== true) return err(400, "confirm_needed", "Tick the box to confirm, then close the semester.");
      if (blocking.length) return err(409, "not_ready", `The semester cannot close yet: ${blocking.map((i) => i.title).join(", ")}. Open the checklist to see what to do.`, { items: blocking });
      const effects = effectsFor(x);
      w.closed.set(x.id, { at: Date.now(), by: me, effects });
      record(ctx, "SEMESTER_CLOSED", `Closed ${label}`);
      return json(200, { result: "closed", semester: semRef(w, s, x), canClose: false, blocking: [], effects, message: `${label} is closed.` });
    }

    // ---- 3. open the 2nd semester
    if (what === "open") {
      const first = sem1(s);
      const reason =
        x.number !== 2
          ? "Only the 2nd semester is opened here. A new session's 1st semester opens with Start the next session."
          : s.status !== "ACTIVE"
            ? `${s.name} is not the active session.`
            : w.closed.has(x.id)
              ? `${labelOf(s, x)} is already closed.`
              : first && !w.closed.has(first.id)
                ? `Close the 1st semester of ${s.name} before opening the 2nd.`
                : null;
      const form = () => {
        const o = w.opened.get(x.id);
        return { semester: semRef(w, s, x), previous: first ? semRef(w, s, first) : null, registration: x.registration, fee: FEE, previousFee: FEE, canOpen: !reason, reason, openedAt: o ? iso(o.at) : null, openedByName: o?.by ?? null };
      };
      if (method === "GET") return canRead() ?? json(200, form());
      if (method === "POST") {
        const refused = canWrite();
        if (refused) return refused;
        if (reason) return err(409, "cannot_open", reason);
        const b = await body<{ startsOn?: string; endsOn?: string; registration?: Win; confirm?: boolean }>(ctx.req);
        if (b.confirm !== true) return err(400, "confirm_needed", "Confirm to open the semester.");
        const f2: Record<string, string> = {};
        const r = b.registration ?? {};
        if (!isDate(b.startsOn)) f2.startsOn = "Enter the date the second semester starts.";
        if (!isDate(b.endsOn)) f2.endsOn = "Enter the date the second semester ends.";
        if (!isDate(r.opensOn)) f2["registration.opensOn"] = "Enter the date registration opens.";
        if (!isDate(r.closesOn)) f2["registration.closesOn"] = "Enter the date registration closes.";
        if (isDate(b.startsOn) && first?.endsOn && b.startsOn <= first.endsOn) f2.startsOn = `The second semester must start after the first one ends (${dayLabel(first.endsOn)}).`;
        if (isDate(b.startsOn) && isDate(b.endsOn) && b.endsOn <= b.startsOn) f2.endsOn = "The end date must be after the start date.";
        if (isDate(r.closesOn) && isDate(b.endsOn) && r.closesOn >= b.endsOn) f2["registration.closesOn"] = `Registration must close before the second semester ends (${dayLabel(b.endsOn)}).`;
        if (isDate(r.opensOn) && isDate(r.closesOn) && r.closesOn < r.opensOn) f2["registration.closesOn"] = "Registration must close after it opens.";
        if (r.lateClosesOn && isDate(r.closesOn) && r.lateClosesOn <= r.closesOn) f2["registration.lateClosesOn"] = "Late registration must close after normal registration closes.";
        if (Object.keys(f2).length) return err(400, "invalid", Object.values(f2)[0], { fields: f2 });
        x.startsOn = b.startsOn!;
        x.endsOn = b.endsOn!;
        x.registration = { opensOn: r.opensOn!, closesOn: r.closesOn!, lateClosesOn: r.lateClosesOn || null };
        w.opened.set(x.id, { at: Date.now(), by: me });
        record(ctx, "SEMESTER_OPENED", `Opened ${labelOf(s, x)}`);
        return json(200, form());
      }
    }
  }

  if (path === "/academic/close-notice" && method === "GET") {
    if (!ctx.staff) return forbidden();
    const active = activeSession(u);
    const c = active ? [...active.semesters].sort((a, z) => z.number - a.number).find((x) => w.closed.has(x.id)) : null;
    if (!active || !c) return json(200, { semester: null, message: null });
    const d = w.closed.get(c.id)!;
    return json(200, { semester: semRef(w, active, c), message: `${labelOf(active, c)} was closed on ${fullDate(d.at)} by ${d.by}. Its registrations are frozen and its course content is read-only.` });
  }

  // ---- 4. the next session
  if (path === "/academic/sessions/next") {
    const refused = method === "GET" ? canRead() : canWrite();
    if (refused) return refused;
    const from = w.fromId ? u.sessions.find((y) => y.id === w.fromId)! : activeSession(u);
    const draft = w.draftId ? u.sessions.find((y) => y.id === w.draftId && y.status === "DRAFT") ?? null : null;
    const view = (d: MSession | null) => {
      const reason = secondOpen(w, from);
      return { from: from ? sessionView(u, w, from) : null, draft: d ? sessionView(u, w, d) : null, canStart: !reason, reason, suggestedName: from ? nextName(from.name) : "", suggestedSemesters: from ? suggested(from) : [], fee: FEE };
    };
    if (method === "GET") return json(200, view(draft));
    if (method === "POST") {
      const reason = secondOpen(w, from);
      if (reason) return err(409, "second_semester_open", reason);
      const b = await body<{ name?: string; semesters?: { number: 1 | 2; startsOn?: string; endsOn?: string; registration?: Win | null }[] }>(ctx.req);
      const f2: Record<string, string> = {};
      const name = (b.name ?? "").trim();
      if (!/^\d{4}\/\d{4}$/.test(name)) f2.name = "Enter the session as two years, like 2027/2028.";
      else if (u.sessions.some((y) => y.name === name && y.id !== w.draftId)) return err(409, "name_taken", `There is already a ${name} session.`);
      const sems = [1, 2].map((n) => b.semesters?.find((y) => y.number === n));
      sems.forEach((y, i) => {
        if (!isDate(y?.startsOn)) f2[`semesters[${i}].startsOn`] = `Enter the date the ${ord(i + 1)} semester starts.`;
        if (!isDate(y?.endsOn)) f2[`semesters[${i}].endsOn`] = `Enter the date the ${ord(i + 1)} semester ends.`;
        else if (isDate(y?.startsOn) && y.endsOn! <= y.startsOn!) f2[`semesters[${i}].endsOn`] = "The end date must be after the start date.";
      });
      const r = sems[0]?.registration ?? {};
      if (!isDate(r.opensOn)) f2["semesters[0].registration.opensOn"] = "Enter the date registration opens.";
      if (!isDate(r.closesOn)) f2["semesters[0].registration.closesOn"] = "Enter the date registration closes.";
      const s1End = sems[0]?.endsOn;
      if (isDate(sems[1]?.startsOn) && isDate(s1End) && sems[1]!.startsOn! <= s1End) f2["semesters[1].startsOn"] = `The second semester must start after the first one ends (${dayLabel(s1End)}).`;
      const fromEnd = from ? sem2(from)?.endsOn : null;
      if (isDate(sems[0]?.startsOn) && fromEnd && sems[0]!.startsOn! <= fromEnd) f2["semesters[0].startsOn"] = `${name || "The new session"} must start after ${from!.name} ends (${dayLabel(fromEnd)}).`;
      if (Object.keys(f2).length) return err(400, "invalid", Object.values(f2)[0], { fields: f2 });
      const semesters: MSemester[] = sems.map((y, i) => ({ id: `${w.draftId ?? "new"}-${i + 1}`, number: (i + 1) as 1 | 2, startsOn: y!.startsOn!, endsOn: y!.endsOn!, registration: i === 0 ? { opensOn: r.opensOn!, closesOn: r.closesOn!, lateClosesOn: r.lateClosesOn || null } : null }));
      let saved = draft;
      if (saved) {
        const d = saved;
        d.name = name;
        d.semesters = semesters.map((y, i) => ({ ...y, id: d.semesters[i]?.id ?? uid() }));
        record(ctx, "SESSION_UPDATED", `Changed the dates of ${name}`);
      } else {
        saved = { id: uid(), name, status: "DRAFT", createdAt: Date.now(), semesters: semesters.map((y) => ({ ...y, id: uid() })) };
        u.sessions.push(saved);
        w.draftId = saved.id;
        w.fromId = from!.id;
        record(ctx, "SESSION_CREATED", `Created ${name} as the next session`);
        record(ctx, "STAFFING_COPIED", `Copied 58 staffing places from ${from!.name} to ${name}`);
      }
      return json(200, view(saved));
    }
  }

  if ((m = path.match(/^\/academic\/sessions\/([^/]+)\/(copy-review|promotion|start)$/))) {
    const s = u.sessions.find((y) => y.id === m![1]);
    if (!s || s.id !== w.draftId) return notFound("that session");
    const from = u.sessions.find((y) => y.id === w.fromId)!;
    const what = m[2];
    if (what === "copy-review" && method === "GET") {
      return canRead() ?? json(200, {
        session: { id: s.id, name: s.name },
        from: { id: from.id, name: from.name },
        courses: 46,
        coursesByLevel: [
          { level: 100, semester: 1, courses: 7 }, { level: 100, semester: 2, courses: 6 },
          { level: 200, semester: 1, courses: 7 }, { level: 200, semester: 2, courses: 6 },
          { level: 300, semester: 1, courses: 6 }, { level: 300, semester: 2, courses: 5 },
          { level: 400, semester: 1, courses: 5 }, { level: 400, semester: 2, courses: 4 },
        ],
        staffing: { copied: 58, lecturers: 44, facilitators: 6, examOfficers: 3, coordinators: 5, skipped: [{ what: "CSC 305 lecturer: Dr Musa Lawal", reason: "Suspended, so not copied" }] },
        needsAttentionCount: 2,
        needsAttention: [
          { kind: "COURSE", id: "c-csc301", label: "CSC 301 Software Engineering", issue: "No lecturer" },
          { kind: "CENTRE", id: "ce-lag", label: "Lagos (Ikeja) Study Centre", issue: "No coordinator" },
        ],
        grading: "Grading rules carry over: the default rules (version 1, coursework 30 / exam 70).",
        roles: "3 heads of department and 1 dean stay as they are: university roles are not tied to a session.",
        editPath: `/staff/academic/staffing?sessionId=${s.id}`,
      });
    }
    const live = w.promotions.find((p) => p.sessionId === s.id && !p.undoneAt);
    if (what === "promotion" && method === "GET") {
      const refused = canRead();
      if (refused) return refused;
      const named = { session: { id: s.id, name: s.name }, from: { id: from.id, name: from.name } };
      if (live) return json(200, { ...named, counts: counts(), byProgramme: [], exceptions: [], page: 0, size: 25, exceptionsTotal: 0, applied: appliedView(live), canStart: false, reason: "The promotion is applied." });
      const all = exceptions();
      const page = Math.max(0, Number(url.searchParams.get("page") ?? 0) || 0);
      const size = Math.min(100, Math.max(1, Number(url.searchParams.get("size") ?? 25) || 25));
      const reason = secondOpen(w, from);
      const undone = [...w.promotions].reverse().find((p) => p.sessionId === s.id);
      return json(200, { ...named, counts: counts(), byProgramme: byProgramme(), exceptions: all.slice(page * size, page * size + size), page, size, exceptionsTotal: all.length, applied: undone ? appliedView(undone) : null, canStart: !reason, reason });
    }
    if (what === "start" && method === "POST") {
      const refused = canWrite();
      if (refused) return refused;
      const b = await body<{ confirm?: boolean }>(ctx.req);
      if (b.confirm !== true) return err(400, "confirm_needed", "Tick the box to confirm, then start the session.");
      if (live) return json(200, { result: "already_started", session: sessionView(u, w, s), promotion: appliedView(live), message: `${s.name} has already started.` });
      const reason = secondOpen(w, from);
      if (reason) return err(409, "second_semester_open", reason);
      if (!(s.semesters.every((y) => y.startsOn && y.endsOn) && sem1(s)?.registration)) return err(400, "incomplete", "Both semesters' dates and the 1st semester's registration window are needed. Go back to Dates and fill them in.");
      // apply: Adeola and every 200L student in good standing move up; Tunde graduates
      const levels: Promotion["levels"] = [];
      for (const st of u.students) {
        if (st.id === "st-2" || st.status !== "ACTIVE" && st.status !== "INVITED") continue;
        levels.push({ studentId: st.id, from: st.level });
        st.level = Math.min(400, st.level + 100);
      }
      const p: Promotion = { id: uid(), sessionId: s.id, appliedAt: Date.now(), by: me, undoneAt: null, undoneBy: null, levels, graduated: ["st-2"] };
      w.promotions.push(p);
      w.graduated.add("st-2");
      u.sessions.forEach((y) => { if (y.status === "ACTIVE") y.status = "ARCHIVED"; });
      s.status = "ACTIVE";
      record(ctx, "SESSION_STARTED", `Started ${s.name}: ${counts().promoted} moved up, ${counts().stayed} stayed, ${counts().graduating} graduated`);
      return json(200, { result: "started", session: sessionView(u, w, s), promotion: appliedView(p), message: `${s.name} has started. The promotion can be undone until ${fullDate(p.appliedAt + 24 * HOUR)}.` });
    }
  }

  if ((m = path.match(/^\/academic\/promotions\/([^/]+)\/undo$/)) && method === "POST") {
    const refused = canWrite();
    if (refused) return refused;
    const p = w.promotions.find((y) => y.id === m![1]);
    if (!p) return notFound("that promotion");
    const b = await body<{ confirm?: boolean }>(ctx.req);
    if (b.confirm !== true) return err(400, "confirm_needed", "Tick the box to confirm, then undo the promotion.");
    if (p.undoneAt) return err(409, "already_undone", `This promotion was already undone on ${fullDate(p.undoneAt)} by ${p.undoneBy}.`);
    if (Date.now() >= p.appliedAt + 24 * HOUR) return err(409, "undo_expired", `A promotion can only be undone within 24 hours, and this one was applied on ${fullDate(p.appliedAt)}. Change individual students' levels in Students instead.`);
    p.levels.forEach((l) => { const st = u.students.find((y) => y.id === l.studentId); if (st) st.level = l.from; });
    p.graduated.forEach((id) => w.graduated.delete(id));
    p.undoneAt = Date.now();
    p.undoneBy = me;
    record(ctx, "PROMOTION_UNDONE", "Undid the promotion");
    return json(200, appliedView(p));
  }

  // ---- 5. the student's card
  if (path === "/academic/me/semester-summary" && method === "GET") {
    if (!ctx.studentId) return ctx.staff ? forbidden() : err(401, "signed_out", "You were signed out. Sign in again to continue.");
    return json(200, semesterSummary(u, w, ctx.studentId));
  }

  // ---- 6. registration: graduated, an earlier fee not paid, every semester closed
  if (ctx.studentId && (path === "/registration/me" || path === "/registration/me/submit")) {
    const sid = ctx.studentId;
    const active = activeSession(u);
    const first = active ? sem1(active) : null;
    const second = active ? sem2(active) : null;
    const allClosed = !!active && active.semesters.length > 0 && active.semesters.every((x) => w.closed.has(x.id));
    const blocked = w.graduated.has(sid)
      ? { status: 403, code: "graduated", message: "You have graduated, so there is nothing more to register. Your results and statements stay under Results." }
      : w.earlierUnpaid.has(sid)
        ? { status: 402, code: "earlier_fee_not_paid", message: `Pay the ${FEE.amountLabel} platform fee for 2025/2026 · 2nd semester first: you registered for that semester but its fee is not paid. Registration opens as soon as it is confirmed.` }
        : allClosed
          ? { status: 409, code: "semester_closed", message: `${active!.name} · 2nd semester is closed, so registrations can no longer change. Your registered courses and slip stay as they are.` }
          : null;
    if (method === "POST") return blocked ? err(blocked.status, blocked.code, blocked.message, blocked.code === "earlier_fee_not_paid" ? { payPath: "/payments" } : {}) : next();
    // once the 1st semester is closed the current registration semester is the 2nd (the earlier mock only knows the 1st)
    const onSecond = !!(first && second && w.closed.has(first.id));
    if (!blocked && !onSecond) return next();
    const res = await next();
    if (!res || res.status !== 200) return res;
    const me2 = (await res.json()) as Record<string, unknown> & { registration?: Record<string, unknown> | null };
    let out: Record<string, unknown> = { ...me2, canRegister: false, registration: me2.registration ? { ...me2.registration, canRequestChange: false } : null };
    if (onSecond) {
      const r = second!.registration;
      out = {
        ...out,
        semester: { id: second!.id, sessionId: active!.id, sessionName: active!.name, number: 2, label: labelOf(active!, second!), name: "Second semester" },
        registration: null,
        window: r ? { state: "NOT_OPEN", opensOn: r.opensOn, closesOn: r.closesOn, lateClosesOn: r.lateClosesOn, changesCloseOn: null, label: `Opens ${dayLabel(r.opensOn)}`, registerBy: null } : { state: "NOT_SET", opensOn: null, closesOn: null, lateClosesOn: null, changesCloseOn: null, label: "Not set", registerBy: null },
        blocked: r ? { code: "not_open", message: `Registration opens ${dayLabel(r.opensOn)}.` } : { code: "not_set", message: "Registration for this semester is not set up yet. Check back later." },
      };
    }
    if (blocked) out = { ...out, blocked: { code: blocked.code, message: blocked.message } };
    return json(200, out);
  }

  // ---- a closed semester's courses stay readable (the mock's content has one semester: 2026/2027 · 1st)
  if (ctx.studentId && path === "/content/me/courses" && method === "GET") {
    const first = u.sessions.find((y) => y.id === "s-2627");
    const closedFirst = first && w.closed.has(sem1(first)!.id);
    const asked = url.searchParams.get("semesterId");
    if (!closedFirst || asked === "sem-2627-1") return next();
    // the current semester is now the next one, which she has not registered for yet
    const active = activeSession(u)!;
    const x = active.id === first!.id ? sem2(first!)! : sem1(active)!;
    const label = labelOf(active, x);
    return json(200, { semester: { id: x.id, sessionId: active.id, sessionName: active.name, number: x.number, label }, registered: false, items: [], message: `You have not registered your courses for ${label} yet. Register first and your courses appear here.`, registerPath: "/registration" });
  }
  if (ctx.studentId && path === "/registration/me/registrations" && method === "GET") {
    const res = await next();
    if (!res || res.status !== 200) return res;
    const data = (await res.json()) as { items: { semester?: { id: string } }[] };
    const first = u.sessions.find((y) => y.id === "s-2627");
    // she took the closed 1st semester's courses (the mock's content), so it is in her list
    if (first && w.closed.has(sem1(first)!.id) && !data.items.some((r) => r.semester?.id === "sem-2627-1")) {
      data.items.push({ id: "reg-b11-1", semester: { id: "sem-2627-1", sessionId: first.id, sessionName: first.name, number: 1, label: `${first.name} · 1st semester`, name: "First semester" } } as never);
    }
    return json(200, data);
  }

  return next();
}
