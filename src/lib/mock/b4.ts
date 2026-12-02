// B4 mock (ODEL_MOCK_API=1): live-service (docs/api-b4-live.md). In memory per university; shapes follow the contract.
// The demo (Wesley) has a CSC 201 class live now, an office hour tomorrow on a pasted Zoom link, a class whose Meet link
// failed, a cancelled class, and past classes: one with attendance and its recording on week 5, one waiting for the
// participant list. Connect Google in the mock connects at once (no consent page).
import type { MStudent, Uni } from "./b1-data";
import { b2For } from "./b2";
import { b3AddRecording, b3ItemInfo, b3SetHidden } from "./b3";
import { body, csvResponse, err, forbidden, invalid, json, noContent, notFound, parseCsv, readUpload, signedOut, uid, uploadTicket, type B1Ctx } from "./b1-util";

const SEM = "sem-2627-1";
const SEM_LABEL = "2026/2027 · 1st semester";
const SESSION = "s-2627";
const PRESENT = 30;
const MIN = 60_000;
const DAY = 86_400_000;
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// ---------------------------------------------------------------- Lagos labels

const lg = (t: number) => new Date(t + 3600_000);
const ymd = (t: number) => lg(t).toISOString().slice(0, 10);
const hhmm = (t: number) => lg(t).toISOString().slice(11, 16);
const time = (t: number) => {
  const d = lg(t);
  const h = d.getUTCHours();
  return `${h % 12 || 12}:${String(d.getUTCMinutes()).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;
};
const day = (t: number) => {
  const d = lg(t);
  return `${DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
};
const at = (t: number) => `${day(t)} · ${time(t)}`;
const when = (a: number, b: number) => {
  const x = time(a);
  const y = time(b);
  return `${day(a)} · ${x.slice(-2) === y.slice(-2) ? x.slice(0, -3) : x}–${y}`;
};
/** Epoch ms of a Lagos date and clock time. */
const lagosAt = (date: string, hm: string) => Date.parse(`${date}T${hm}:00+01:00`);
const inLabel = (ms: number) => {
  const m = Math.max(1, Math.ceil(ms / MIN));
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  if (h < 48) return `${h} h${m % 60 ? ` ${m % 60} min` : ""}`;
  return `${Math.round(h / 24)} days`;
};

// ---------------------------------------------------------------- state

type Mode = "GOOGLE_MEET" | "LINK";
interface MSeries {
  id: string;
  courseId: string;
  mode: Mode;
  provider: "GOOGLE_MEET" | "ZOOM" | "TEAMS" | "OTHER";
  joinUrl: string | null;
  linkStatus: "READY" | "FAILED";
  host: string;
}
interface MAtt {
  minutes: number;
  joinedAt: number | null;
  leftAt: number | null;
  status: "PRESENT" | "ABSENT";
  late: boolean;
  changed: { by: string; reason: string; at: string; fromStatus: string } | null;
}
interface MName {
  id: string;
  name: string;
  minutes: number;
  joinedAt: number;
  state: "UNMATCHED" | "MATCHED" | "DISMISSED";
  matchedTo: string | null;
}
interface MClass {
  id: string;
  seriesId: string;
  number: number;
  title: string;
  note: string | null;
  startsAt: number;
  minutes: number;
  status: "SCHEDULED" | "CANCELLED";
  told: { count: number; at: number } | null;
  moved: { from: number; at: number; message: string | null } | null;
  cancelled: { at: number; by: string; message: string; told: number } | null;
  attStatus: "NONE" | "COLLECTING" | "READY" | "NOT_AVAILABLE";
  attSource: "MEET" | "CSV" | null;
  att: Map<string, MAtt>;
  names: MName[];
  rec: { status: string; itemId: string | null; offeringId: string | null; weekNumber: number | null; changedBy: string | null; changedAt: number | null };
}
interface B4 {
  series: MSeries[];
  classes: MClass[];
  google: Map<string, { status: "CONNECTED" | "NEEDS_RECONNECT"; email: string; connectedAt: string }>;
}
interface Person {
  id: string;
  fullName: string;
  matricNumber: string;
  centre: string;
}

const g = globalThis as unknown as { __odelB4?: Map<Uni, B4> };

const FAKE: [string, string, string][] = [
  ["Chidi Nwosu", "WU/ODL/24/0177", "Ondo"],
  ["Grace Eze", "WU/ODL/24/0181", "Akure"],
  ["Musa Ibrahim", "WU/ODL/24/0190", "Abuja"],
  ["Tunde Adeyemi", "WU/ODL/24/0194", "Ibadan"],
  ["Blessing Okoro", "WU/ODL/24/0203", "Akure"],
  ["Ifeanyi Obi", "WU/ODL/24/0210", "Lagos"],
  ["Aisha Bello", "WU/ODL/24/0222", "Ondo"],
  ["Kemi Adebayo", "WU/ODL/24/0230", "Akure"],
];

const fullName = (s: MStudent) => [s.firstName, s.otherNames, s.surname].filter(Boolean).join(" ");
const shortMatric = (m: string) => m.split("/").slice(-2).join("/");

function roster(u: Uni, demo: boolean, courseId: string): Person[] {
  const real = b2For(u, demo)
    .regs.filter((r) => r.semesterId === SEM && r.courseIds.includes(courseId))
    .map((r) => u.students.find((s) => s.id === r.studentId))
    .filter((s): s is MStudent => !!s)
    .map((s) => ({ id: s.id, fullName: fullName(s), matricNumber: s.matricNumber, centre: u.centres.find((c) => c.code === s.centreCode)?.name ?? s.centreCode }));
  return [...real, ...FAKE.map(([n, m, c]) => ({ id: `fk-${m.slice(-4)}`, fullName: n, matricNumber: m, centre: c }))];
}

function lecturerOf(u: Uni, courseId: string) {
  const pid = u.staffing[SESSION]?.courses[courseId]?.lecturerId;
  return u.people.find((p) => p.id === pid)?.fullName ?? "Dr Funmi Bello";
}

function b4For(u: Uni, demo: boolean): B4 {
  g.__odelB4 ??= new Map();
  let b = g.__odelB4.get(u);
  if (b) return b;
  b = { series: [], classes: [], google: new Map() };
  g.__odelB4.set(u, b);
  if (demo) seed(u, b, demo);
  return b;
}

function newClass(s: MSeries, number: number, title: string, startsAt: number, minutes: number, note: string | null = null): MClass {
  return { id: uid(), seriesId: s.id, number, title, note, startsAt, minutes, status: "SCHEDULED", told: { count: 0, at: Date.now() - 3 * DAY }, moved: null, cancelled: null, attStatus: "NONE", attSource: null, att: new Map(), names: [], rec: { status: s.mode === "LINK" ? "MANUAL" : "NONE", itemId: null, offeringId: null, weekNumber: null, changedBy: null, changedAt: null } };
}

function seed(u: Uni, b: B4, demo: boolean) {
  const now = Date.now();
  const round = (t: number) => Math.floor(t / (5 * MIN)) * 5 * MIN;
  const people = roster(u, demo, "c-csc201");
  b.google.set("funmi.bello@wesleyuni.edu.ng", { status: "CONNECTED", email: "funmi.bello@gmail.com", connectedAt: new Date(now - 10 * DAY).toISOString() });
  // Weekly CSC 201 Q&A: last week (done), live now, next week, the week after.
  const weekly: MSeries = { id: uid(), courseId: "c-csc201", mode: "GOOGLE_MEET", provider: "GOOGLE_MEET", joinUrl: "https://meet.google.com/wzu-ftpq-kxa", linkStatus: "READY", host: "Dr Funmi Bello" };
  b.series.push(weekly);
  const liveStart = round(now - 15 * MIN);
  const titles = ["Linked lists I Q&A", "Linked lists Q&A", "Stacks and queues Q&A", "Binary trees Q&A"];
  titles.forEach((t, i) => {
    const c = newClass(weekly, i + 1, t, liveStart + (i - 1) * 7 * DAY, 60, i === 1 ? "Watch Lecture 5 first. Bring your questions on insertion and deletion; we will do practice questions together." : null);
    c.told = { count: people.length + 160, at: liveStart - 9 * DAY };
    b.classes.push(c);
  });
  const done = b.classes[0];
  done.attStatus = "READY";
  done.attSource = "MEET";
  people.forEach((p, i) => {
    const minutes = [62, 50, 16, 0, 58, 45, 20, 61, 55, 0][i % 10];
    const joined = minutes ? done.startsAt + ((i * 3) % 14) * MIN - 2 * MIN : null;
    done.att.set(p.id, { minutes, joinedAt: joined, leftAt: joined ? joined + minutes * MIN : null, status: minutes >= PRESENT ? "PRESENT" : "ABSENT", late: !!joined && joined - done.startsAt > 10 * MIN, changed: null });
  });
  done.names = [
    { id: uid(), name: "Ade O.", minutes: 41, joinedAt: done.startsAt + 3 * MIN, state: "UNMATCHED", matchedTo: null },
    { id: uid(), name: "Tunde's iPhone", minutes: 35, joinedAt: done.startsAt + 6 * MIN, state: "UNMATCHED", matchedTo: null },
  ];
  const r = b3AddRecording(u, demo, "c-csc201", done.title, 4);
  if (r) done.rec = { status: "PUBLISHED", ...r, changedBy: null, changedAt: null };
  // Tomorrow: an office hour on a pasted Zoom link (one-off).
  const zoom: MSeries = { id: uid(), courseId: "c-csc201", mode: "LINK", provider: "ZOOM", joinUrl: "https://us06web.zoom.us/j/81234567890?pwd=wesley", linkStatus: "READY", host: "Dr Funmi Bello" };
  b.series.push(zoom);
  const tomorrow = ymd(now + DAY);
  const oh = newClass(zoom, 1, "Office hour: assignment 2", lagosAt(tomorrow, "16:00"), 60, "Bring the part of assignment 2 you are stuck on.");
  oh.told = { count: people.length + 160, at: now - 2 * DAY };
  b.classes.push(oh);
  // A one-off class whose Meet link failed (LC-03b).
  const failed: MSeries = { id: uid(), courseId: "c-csc201", mode: "GOOGLE_MEET", provider: "GOOGLE_MEET", joinUrl: null, linkStatus: "FAILED", host: "Dr Funmi Bello" };
  b.series.push(failed);
  const f = newClass(failed, 1, "Week 6 intro", lagosAt(ymd(now + 4 * DAY), "18:00"), 60);
  f.told = null;
  b.classes.push(f);
  // A cancelled CSC 203 class (Dr Musa Lawal) for the student's E-17.
  const arch: MSeries = { id: uid(), courseId: "c-csc203", mode: "GOOGLE_MEET", provider: "GOOGLE_MEET", joinUrl: "https://meet.google.com/pqe-rrta-mnb", linkStatus: "READY", host: lecturerOf(u, "c-csc203") };
  b.series.push(arch);
  const cx = newClass(arch, 1, "Pipelining", lagosAt(ymd(now + 2 * DAY), "16:00"), 60);
  cx.status = "CANCELLED";
  cx.cancelled = { at: now - 3 * 3600_000, by: arch.host, message: "I am at an external examiners' meeting. Watch the Week 5 recording instead; we will cover your questions next week.", told: 96 };
  b.classes.push(cx);
  // Three days ago: a pasted Teams class waiting for its participant list and recording.
  const teams: MSeries = { id: uid(), courseId: "c-csc201", mode: "LINK", provider: "TEAMS", joinUrl: "https://teams.microsoft.com/l/meetup-join/19%3ameeting_wesley", linkStatus: "READY", host: "Dr Funmi Bello" };
  b.series.push(teams);
  const t = newClass(teams, 1, "Revision: arrays and records", lagosAt(ymd(now - 3 * DAY), "17:00"), 60);
  b.classes.push(t);
}

// ---------------------------------------------------------------- views

const seriesOf = (b: B4, c: MClass) => b.series.find((s) => s.id === c.seriesId)!;
const endsAt = (c: MClass) => c.startsAt + c.minutes * MIN;
const ofCount = (b: B4, c: MClass) => b.classes.filter((x) => x.seriesId === c.seriesId).length;
const providerName = (p: MSeries["provider"]) => ({ GOOGLE_MEET: "Google Meet", ZOOM: "Zoom", TEAMS: "Microsoft Teams", OTHER: "Meeting" })[p];
const modeLabel = (s: MSeries, staff: boolean) => (s.mode === "GOOGLE_MEET" ? (staff ? "Google Meet · created for you" : "Google Meet") : staff ? `${providerName(s.provider)} link pasted by ${s.host}` : providerName(s.provider));

function state(c: MClass, now = Date.now()) {
  if (c.status === "CANCELLED") return ["CANCELLED", "Cancelled"];
  if (now >= endsAt(c)) return ["ENDED", "Ended"];
  if (now >= c.startsAt) {
    const m = Math.floor((now - c.startsAt) / MIN);
    return ["LIVE", `Live now · started ${m < 1 ? "just now" : `${m} min ago`}`];
  }
  return [now >= c.startsAt - 10 * MIN ? "STARTING_SOON" : "UPCOMING", `Starts in ${inLabel(c.startsAt - now)}`];
}

function course(u: Uni, id: string) {
  const c = u.courses.find((x) => x.id === id);
  return { id, code: c?.code ?? id, title: c?.title ?? "" };
}

function counts(c: MClass) {
  const rows = [...c.att.values()];
  return {
    all: rows.length,
    present: rows.filter((r) => r.status === "PRESENT").length,
    absent: rows.filter((r) => r.status === "ABSENT").length,
    namesToCheck: c.names.filter((n) => n.state === "UNMATCHED").length,
    late: rows.filter((r) => r.late).length,
    changed: rows.filter((r) => r.changed).length,
  };
}

const REC_LABEL: Record<string, string> = { NONE: "After the class", WAITING: "Waiting for Meet's recording", COPYING: "Copying from Google Drive", PREPARING: "Being prepared", PUBLISHED: "On the course page", HIDDEN: "Hidden from students", NOT_FOUND: "No recording found", NOT_RECORDED: "Not recorded", FAILED: "Could not be copied", MANUAL: "Upload the recording" };
const REC_MSG: Record<string, string> = {
  NONE: "",
  WAITING: "We check Meet every 30 minutes for 24 hours after the class. Remember to press Record in Meet.",
  COPYING: "Copying the recording from Google Drive to the course page.",
  PREPARING: "Preparing it for low data, usually about 25 minutes.",
  NOT_FOUND: "Meet had no recording 24 hours after the class. Upload the recording file to the course week, or mark it as not recorded.",
  NOT_RECORDED: "Students see that this class was not recorded.",
  FAILED: "The copy failed. Try again.",
  MANUAL: "Upload the recording to the course week, then attach it here.",
};

/** The fake jobs: after the end a Meet class waits for its recording; the mock "finds" it 2 minutes after the end. */
function tick(u: Uni, demo: boolean, b: B4) {
  const now = Date.now();
  for (const c of b.classes) {
    if (c.status === "CANCELLED" || now < endsAt(c)) continue;
    const s = seriesOf(b, c);
    if (s.mode === "GOOGLE_MEET" && c.rec.status === "NONE") c.rec.status = "WAITING";
    if (s.mode === "GOOGLE_MEET" && c.rec.status === "WAITING" && now > endsAt(c) + 2 * MIN) {
      const r = b3AddRecording(u, demo, s.courseId, c.title, 5);
      if (r) c.rec = { ...c.rec, status: "PUBLISHED", ...r };
    }
    // As the API: a pasted link gives no attendance by itself, so it is NOT_AVAILABLE at once (upload the list).
    if (c.attStatus === "NONE") c.attStatus = s.mode === "GOOGLE_MEET" ? "COLLECTING" : "NOT_AVAILABLE";
  }
}

function staffView(u: Uni, b: B4, c: MClass, canEdit: boolean, demo: boolean) {
  const s = seriesOf(b, c);
  const [st, stLabel] = state(c);
  const n = counts(c);
  const people = roster(u, demo, s.courseId).length + (s.courseId === "c-csc201" ? 160 : 86);
  const recWeek = c.rec.weekNumber;
  return {
    id: c.id,
    seriesId: c.seriesId,
    number: c.number,
    ofCount: ofCount(b, c),
    course: course(u, s.courseId),
    title: c.title,
    note: c.note,
    date: ymd(c.startsAt),
    startTime: hhmm(c.startsAt),
    endTime: hhmm(endsAt(c)),
    startsAt: new Date(c.startsAt).toISOString(),
    endsAt: new Date(endsAt(c)).toISOString(),
    durationMinutes: c.minutes,
    whenLabel: when(c.startsAt, endsAt(c)),
    mode: s.mode,
    modeLabel: modeLabel(s, true),
    linkProvider: s.provider,
    joinUrl: s.joinUrl,
    linkStatus: s.linkStatus,
    linkError: s.linkStatus === "FAILED" ? "The classes are saved but Google did not create the Meet link. Try again, or paste a meeting link." : null,
    access: s.mode === "GOOGLE_MEET" ? "OPEN" : null,
    accessLabel: s.mode === "GOOGLE_MEET" ? 'Open access: students join straight away, no "Ask to join".' : null,
    status: c.status,
    state: st,
    stateLabel: stLabel,
    canStart: canEdit,
    canEdit,
    students: people,
    told: c.told ? { count: c.told.count, at: new Date(c.told.at).toISOString(), label: `Told ${at(c.told.at)} · push and email` } : null,
    reminders: {
      dayBefore: c.status === "CANCELLED" ? "STOPPED" : Date.now() > c.startsAt - DAY ? "SENT" : "DUE",
      dayBeforeAt: new Date(c.startsAt - DAY).toISOString(),
      soon: c.status === "CANCELLED" ? "STOPPED" : Date.now() > c.startsAt - 30 * MIN ? "SENT" : "DUE",
      soonAt: new Date(c.startsAt - 30 * MIN).toISOString(),
      label: c.status === "CANCELLED" ? "Reminders stopped: the class is cancelled" : "1 day before by push and email · 30 minutes before by push and email",
    },
    moved: c.moved ? { from: new Date(c.moved.from).toISOString(), fromLabel: at(c.moved.from), at: new Date(c.moved.at).toISOString(), message: c.moved.message } : null,
    cancelled: c.cancelled ? { at: new Date(c.cancelled.at).toISOString(), by: c.cancelled.by, message: c.cancelled.message, told: c.cancelled.told } : null,
    attendance: {
      status: c.attStatus,
      source: c.attSource,
      present: n.present,
      absent: n.absent,
      namesToCheck: n.namesToCheck,
      total: n.all,
      label:
        c.attStatus === "READY"
          ? `Present (${PRESENT} minutes or more) ${n.present} of ${n.all}${n.all ? `, ${Math.round((100 * n.present) / n.all)}%` : ""}`
          : c.attStatus === "COLLECTING"
            ? "Collecting from Meet"
            : c.attStatus === "NOT_AVAILABLE"
              ? s.mode === "LINK"
                ? "This class used a pasted link. Upload the participant list (CSV) from the meeting; then change any student by hand if you need to."
                : "Meet gave no attendance for this class. Upload the participant list from Meet, Teams or Zoom."
              : c.status === "CANCELLED"
                ? "No attendance: the class was cancelled"
                : s.mode === "LINK" && Date.now() > endsAt(c)
                  ? "Upload the participant list from Teams or Zoom to take attendance."
                  : "After the class",
    },
    recording: {
      status: c.rec.status,
      statusLabel: REC_LABEL[c.rec.status] + (c.rec.status === "PUBLISHED" && recWeek ? ` · Week ${recWeek}` : ""),
      itemId: c.rec.itemId,
      offeringId: c.rec.offeringId,
      weekNumber: recWeek,
      durationSeconds: c.rec.itemId ? 3720 : null,
      sizeBytes: c.rec.itemId ? 75 * 1024 * 1024 : null,
      checksLeft: c.rec.status === "WAITING" ? 47 : null,
      message: c.rec.status === "PUBLISHED" ? `Students can watch it in Week ${recWeek}.` : c.rec.status === "HIDDEN" ? `Hidden by ${c.rec.changedBy ?? "staff"}${c.rec.changedAt ? `, ${at(c.rec.changedAt)}` : ""} · students no longer see it.` : REC_MSG[c.rec.status],
    },
  };
}

function studentView(u: Uni, b: B4, c: MClass, st: MStudent) {
  const s = seriesOf(b, c);
  const [state0] = state(c);
  const now = Date.now();
  const opens = c.startsAt - 10 * MIN;
  const stt = state0 === "STARTING_SOON" ? "JOIN_OPEN" : state0;
  const joinAs = `${st.firstName} ${st.surname} ${shortMatric(st.matricNumber)}`;
  const a = c.att.get(st.id);
  const ended = now >= endsAt(c);
  return {
    id: c.id,
    course: course(u, s.courseId),
    title: c.title,
    note: c.note,
    lecturer: s.host,
    date: ymd(c.startsAt),
    startTime: hhmm(c.startsAt),
    endTime: hhmm(endsAt(c)),
    startsAt: new Date(c.startsAt).toISOString(),
    endsAt: new Date(endsAt(c)).toISOString(),
    whenLabel: when(c.startsAt, endsAt(c)),
    status: c.status,
    state: stt,
    modeLabel: modeLabel(s, false),
    joinOpensAt: new Date(opens).toISOString(),
    joinOpen: c.status !== "CANCELLED" && now >= opens && now < endsAt(c),
    joinLabel: stt === "CANCELLED" ? "Cancelled" : stt === "ENDED" ? `Ended at ${time(endsAt(c))}` : stt === "LIVE" || stt === "JOIN_OPEN" ? (s.linkStatus === "READY" ? "Join class" : "The meeting link is not ready yet") : `Join opens at ${time(opens)}`,
    joinAs,
    joinAdvice: `Join as "${joinAs}" so your attendance is counted. Stay ${PRESENT} minutes or more to be marked present.`,
    moved: c.moved ? { from: new Date(c.moved.from).toISOString(), fromLabel: at(c.moved.from), at: new Date(c.moved.at).toISOString(), message: c.moved.message } : null,
    cancelled: c.cancelled ? { at: new Date(c.cancelled.at).toISOString(), by: c.cancelled.by, message: c.cancelled.message } : null,
    attendance: ended && c.attStatus === "READY" ? (a ? { status: a.status, minutes: a.minutes, label: a.minutes ? `You attended for ${a.minutes} minutes` : "You did not join this class" } : { status: "ABSENT", minutes: 0, label: "You did not join this class" }) : null,
    recording: ended && c.status !== "CANCELLED" ? { status: c.rec.status === "HIDDEN" || c.rec.status === "MANUAL" || c.rec.status === "COPYING" || c.rec.status === "FAILED" ? "WAITING" : c.rec.status, itemId: c.rec.status === "PUBLISHED" ? c.rec.itemId : null, offeringId: c.rec.status === "PUBLISHED" ? c.rec.offeringId : null, weekNumber: c.rec.weekNumber, label: c.rec.status === "PUBLISHED" ? `Recording on Week ${c.rec.weekNumber}` : c.rec.status === "NOT_RECORDED" || c.rec.status === "NOT_FOUND" ? "This class was not recorded" : "The recording will be on the course page within a day" } : null,
    reminders: "1 day before by push and email · 30 minutes before by push and email · if it moves or is cancelled: push and email at once",
  };
}

// ---------------------------------------------------------------- the router

export async function b4Route(ctx: B1Ctx, opts: { demo: boolean }): Promise<Response | null> {
  if (!ctx.path.startsWith("/live/") && ctx.path !== "/live") return null;
  const { path, method, url, uni: u } = ctx;
  const demo = opts.demo;
  const b = b4For(u, demo);
  tick(u, demo, b);
  let m: RegExpMatchArray | null;

  // ---- student
  if (path.startsWith("/live/me/")) {
    const sid = ctx.studentId;
    if (!sid) return ctx.staff ? forbidden() : signedOut();
    const st = u.students.find((s) => s.id === sid);
    if (!st) return signedOut();
    const reg = b2For(u, demo).regs.find((r) => r.studentId === sid && r.semesterId === SEM);
    const mine = (c: MClass) => !!reg?.courseIds.includes(seriesOf(b, c).courseId);
    const view = (c: MClass) => studentView(u, b, c, st);
    if (method === "GET" && path === "/live/me/classes") {
      if (!reg) return err(403, "not_registered", "Register your courses first. Live classes show here for the courses you are registered for.");
      const today = ymd(Date.now());
      const dow = (new Date(`${today}T12:00:00Z`).getUTCDay() + 6) % 7;
      const monday = ymd(Date.parse(`${today}T12:00:00Z`) - dow * DAY);
      const from = url.searchParams.get("from") ?? monday;
      const to = url.searchParams.get("to") ?? ymd(Date.parse(`${from}T12:00:00Z`) + 6 * DAY);
      const cid = url.searchParams.get("courseId");
      const items = b.classes.filter((c) => mine(c) && ymd(c.startsAt) >= from && ymd(c.startsAt) <= to && (!cid || seriesOf(b, c).courseId === cid)).sort((a, c) => a.startsAt - c.startsAt).map(view);
      const f = new Date(`${from}T12:00:00Z`);
      const t = new Date(`${to}T12:00:00Z`);
      const range = f.getUTCMonth() === t.getUTCMonth() ? `${f.getUTCDate()} – ${t.getUTCDate()} ${MONTHS[t.getUTCMonth()]}` : `${f.getUTCDate()} ${MONTHS[f.getUTCMonth()]} – ${t.getUTCDate()} ${MONTHS[t.getUTCMonth()]}`;
      return json(200, { from, to, weekLabel: `${!url.searchParams.get("from") ? "This week · " : ""}${range}`, items });
    }
    if (method === "GET" && path === "/live/me/recordings") {
      const cid = url.searchParams.get("courseId");
      const items = b.classes
        .filter((c) => mine(c) && c.status !== "CANCELLED" && endsAt(c) <= Date.now() && seriesOf(b, c).mode === "GOOGLE_MEET" && c.rec.status !== "HIDDEN" && (!cid || seriesOf(b, c).courseId === cid))
        .sort((a, c) => c.startsAt - a.startsAt)
        .map((c) => {
          const co = course(u, seriesOf(b, c).courseId);
          const pub = c.rec.status === "PUBLISHED";
          return { classId: c.id, course: co, title: c.title, date: ymd(c.startsAt), label: `${co.code} · ${day(c.startsAt)} · ${pub ? "62 min" : "not recorded"}`, status: pub ? "PUBLISHED" : c.rec.status === "NOT_RECORDED" || c.rec.status === "NOT_FOUND" ? c.rec.status : "PREPARING", itemId: pub ? c.rec.itemId : null, offeringId: pub ? c.rec.offeringId : null, weekNumber: c.rec.weekNumber, durationSeconds: pub ? 3720 : null, sizeBytes: pub ? 75 * 1024 * 1024 : null, sizeLabel: pub ? "75 MB" : null };
        });
      return json(200, { items });
    }
    if (method === "GET" && path === "/live/me/summary") {
      const now = Date.now();
      const all = b.classes.filter((c) => mine(c) && c.status !== "CANCELLED").sort((a, c) => a.startsAt - c.startsAt);
      const live = all.find((c) => now >= c.startsAt - 10 * MIN && now < endsAt(c));
      const next = all.find((c) => c.startsAt > now && c !== live);
      const missed = [...all].reverse().find((c) => endsAt(c) < now && endsAt(c) > now - 7 * DAY && c.attStatus === "READY" && (c.att.get(sid)?.status ?? "ABSENT") === "ABSENT");
      return json(200, { liveNow: live ? view(live) : null, next: live ? null : next ? view(next) : null, missed: missed ? view(missed) : null });
    }
    if ((m = path.match(/^\/live\/me\/classes\/([^/]+)(\/join)?$/))) {
      const c = b.classes.find((x) => x.id === m![1]);
      if (!c) return notFound("that class");
      if (!mine(c)) return err(403, "not_registered", `You are not registered for ${course(u, seriesOf(b, c).courseId).code} this semester.`);
      if (!m[2] && method === "GET") return json(200, view(c));
      if (m[2] && method === "POST") {
        const s = seriesOf(b, c);
        const now = Date.now();
        if (c.status === "CANCELLED") return err(409, "cancelled", "This class was cancelled. See the lecturer's message on the class page.");
        if (now < c.startsAt - 10 * MIN) return err(409, "not_open_yet", `Join opens at ${time(c.startsAt - 10 * MIN)}, 10 minutes before the class.`, { opensAt: new Date(c.startsAt - 10 * MIN).toISOString() });
        if (now >= endsAt(c)) return err(409, "class_ended", `This class ended at ${time(endsAt(c))}. The recording will be on the course page within a day.`);
        if (s.linkStatus !== "READY" || !s.joinUrl) return err(409, "no_link", `${s.host}'s meeting link is not ready yet. Try again in a few minutes.`);
        const v = view(c);
        return json(200, { url: s.joinUrl, joinAs: v.joinAs, advice: v.joinAdvice, fallback: s.mode === "GOOGLE_MEET" ? "If Meet does not open, copy the link into Chrome, or install the Google Meet app. You do not need a Google account." : `If the meeting does not open, copy the link into your browser, or install the ${providerName(s.provider)} app.` });
      }
    }
    return notFound();
  }

  // ---- staff
  if (!ctx.staff) return signedOut();
  const role = ctx.staff.role ?? "";
  const me = ctx.staff;
  const lecturerCourse = (courseId: string) => lecturerOf(u, courseId) === me.fullName;
  const canRead = (courseId: string) => role === "ODEL_ADMIN" || ["ODEL_DIRECTOR", "MANAGEMENT", "CENTRE_COORDINATOR", "FACILITATOR"].includes(role) || (role === "LECTURER" && lecturerCourse(courseId));
  const canEdit = (courseId: string) => role === "ODEL_ADMIN" || (role === "LECTURER" && lecturerCourse(courseId));
  if (!["ODEL_ADMIN", "ODEL_DIRECTOR", "MANAGEMENT", "CENTRE_COORDINATOR", "FACILITATOR", "LECTURER"].includes(role)) return forbidden();
  const readOnly = () => err(403, "read_only", "You can view this class but not change it. Ask the course lecturer or the ODeL office.");
  const view = (c: MClass) => staffView(u, b, c, canEdit(seriesOf(b, c).courseId), demo);
  const googleOf = () => b.google.get(me.email) ?? null;

  if (path === "/live/google" && method === "GET") {
    const gg = googleOf();
    return json(200, {
      mode: "fake",
      status: gg?.status ?? "NOT_CONNECTED",
      email: gg?.email ?? null,
      connectedAt: gg?.connectedAt ?? null,
      message: gg?.status === "NEEDS_RECONNECT" ? "Your Google connection has expired. Reconnect your Google account to keep creating Meet links." : gg ? null : "Connect your Google account so we can create Meet links for your classes.",
      defaultMode: "GOOGLE_MEET",
      staffSignIn: "GOOGLE",
      canRecord: false,
      recordingNote: "Meet records only on Google Workspace accounts. On a personal Gmail account, upload the recording by hand.",
    });
  }
  if (path === "/live/google/connect" && method === "GET") {
    const back = url.searchParams.get("returnTo") || "/staff/live-classes";
    if (role !== "LECTURER" && role !== "ODEL_ADMIN") return new Response(null, { status: 302, headers: { location: `${back}?google=error&reason=forbidden` } });
    b.google.set(me.email, { status: "CONNECTED", email: me.email.replace(/@.*/, "@gmail.com"), connectedAt: new Date().toISOString() });
    return new Response(null, { status: 302, headers: { location: `${back}?google=connected` } });
  }
  if (path === "/live/google" && method === "DELETE") {
    b.google.delete(me.email);
    return noContent();
  }

  if (path === "/live/courses" && method === "GET") {
    const items = u.courses
      .filter((c) => c.semester === 1 && u.staffing[SESSION]?.courses[c.id]?.lecturerId && canRead(c.id))
      .map((c) => {
        const n = roster(u, demo, c.id).length + (c.id === "c-csc201" ? 160 : 66);
        return { courseId: c.id, code: c.code, title: c.title, students: n, label: `${c.code} · ${n} students`, canSchedule: canEdit(c.id), lecturer: { id: u.staffing[SESSION].courses[c.id].lecturerId, fullName: lecturerOf(u, c.id) } };
      });
    return json(200, { semester: { id: SEM, label: SEM_LABEL, startsOn: ymd(Date.now() - 30 * DAY), endsOn: ymd(Date.now() + 100 * DAY) }, items });
  }

  type ScheduleIn = { courseId?: string; title?: string; date?: string; startTime?: string; durationMinutes?: number; repeatWeekly?: boolean; until?: string | null; note?: string | null; mode?: Mode; meetingUrl?: string | null; notifyStudents?: boolean; allowClash?: boolean };
  const datesOf = (x: ScheduleIn) => {
    const out: string[] = [];
    if (!x.date) return out;
    let d = x.date;
    const last = x.repeatWeekly && x.until ? x.until : x.date;
    while (d <= last && out.length < 30) {
      out.push(d);
      d = ymd(Date.parse(`${d}T12:00:00Z`) + 7 * DAY);
    }
    return out;
  };
  const clashesOf = (courseId: string, dates: string[], hm: string, minutes: number, skip: string[] = []) => {
    const out: { date: string; label: string; with: string; kind: string }[] = [];
    for (const d of dates) {
      const a = lagosAt(d, hm);
      const z = a + minutes * MIN;
      const hit = b.classes.find((c) => !skip.includes(c.id) && c.status !== "CANCELLED" && c.startsAt < z && endsAt(c) > a && (seriesOf(b, c).courseId === courseId || seriesOf(b, c).host === me.fullName));
      if (hit) out.push({ date: d, label: at(a), with: `${course(u, seriesOf(b, hit).courseId).code} · ${hit.title}`, kind: seriesOf(b, hit).courseId === courseId ? "COURSE_CLASS" : "OWN_CLASS" });
    }
    return out;
  };
  const suggest = (courseId: string, dates: string[], hm: string, minutes: number, skip: string[] = []) => {
    const [h, mm] = hm.split(":").map(Number);
    for (const step of [30, 60, 90, 120, -60, -120]) {
      const t = h * 60 + mm + step;
      if (t < 7 * 60 || t + minutes > 22 * 60) continue;
      const s = `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
      if (!clashesOf(courseId, dates, s, minutes, skip).length) return { startTime: s, label: `${time(lagosAt(dates[0], s))} is free on every date` };
    }
    return null;
  };
  const check = (x: ScheduleIn) => {
    const f: Record<string, string> = {};
    const title = (x.title ?? "").trim();
    if (!title || title.length > 120) f.title = "Give the class a title students will see (up to 120 characters).";
    if ((x.note ?? "").length > 500) f.note = "Keep the note to 500 characters.";
    if (!x.date) f.date = "Choose a date.";
    else if (x.date < ymd(Date.now())) f.date = "Choose today or a later date.";
    const len = x.durationMinutes ?? 0;
    if (len < 15 || len > 240) f.durationMinutes = "A class is 15 minutes to 4 hours.";
    if (x.repeatWeekly && (!x.until || (x.date && x.until < x.date))) f.until = "Choose a last date on or after the first class.";
    if (x.mode === "LINK" && !/^https:\/\/\S+\.\S+/.test(x.meetingUrl ?? "")) f.meetingUrl = "Paste the full meeting link, starting with https://.";
    return f;
  };

  if (path === "/live/classes/preview" && method === "POST") {
    const x = await body<ScheduleIn>(ctx.req);
    // Half filled: 200 with the problems and no dates (the real API does the same; only Schedule shows them).
    const problems = check(x);
    if (Object.keys(problems).length) return json(200, { dates: [], count: 0, untilLabel: null, buttonLabel: "Schedule class", clashes: [], suggestion: null, problems });
    const dates = datesOf(x);
    const clashes = x.courseId && x.startTime ? clashesOf(x.courseId, dates, x.startTime, x.durationMinutes ?? 60) : [];
    const last = dates[dates.length - 1];
    return json(200, { dates, count: dates.length, untilLabel: x.repeatWeekly && last ? `${day(lagosAt(last, "12:00"))} · ${dates.length} classes` : null, buttonLabel: dates.length > 1 ? `Schedule ${dates.length} classes` : "Schedule class", clashes, suggestion: clashes.length ? suggest(x.courseId!, dates, x.startTime!, x.durationMinutes ?? 60) : null, problems: {} });
  }
  if (path === "/live/classes" && method === "POST") {
    const x = await body<ScheduleIn>(ctx.req);
    if (!x.courseId || !u.courses.some((c) => c.id === x.courseId)) return invalid({ courseId: "Choose a course." });
    if (!canRead(x.courseId)) return err(403, "not_your_course", `You do not teach ${course(u, x.courseId).code} this session. Ask the ODeL office if that is wrong.`);
    if (!canEdit(x.courseId)) return readOnly();
    const f = check(x);
    if (Object.keys(f).length) return invalid(f);
    const host = lecturerOf(u, x.courseId);
    if (x.mode === "GOOGLE_MEET") {
      const gg = role === "LECTURER" ? googleOf() : [...b.google.values()][0];
      if (!gg) return err(409, "google_not_connected", "Connect your Google account to create Meet links, or paste a meeting link instead.");
      if (gg.status === "NEEDS_RECONNECT") return err(409, "google_reconnect", "Your Google connection has expired. Reconnect your Google account to keep creating Meet links.");
    }
    const dates = datesOf(x);
    const clashes = clashesOf(x.courseId, dates, x.startTime!, x.durationMinutes!);
    if (clashes.length && !x.allowClash) return err(409, "clash", `${clashes[0].label} clashes with your ${clashes[0].with.split(" · ")[0]} class. Pick another time, or schedule anyway.`, { clashes, suggestion: suggest(x.courseId, dates, x.startTime!, x.durationMinutes!) });
    const url0 = (x.meetingUrl ?? "").toLowerCase();
    const s: MSeries = {
      id: uid(),
      courseId: x.courseId,
      mode: x.mode === "LINK" ? "LINK" : "GOOGLE_MEET",
      provider: x.mode === "LINK" ? (url0.includes("zoom") ? "ZOOM" : url0.includes("teams") ? "TEAMS" : url0.includes("meet.google") ? "GOOGLE_MEET" : "OTHER") : "GOOGLE_MEET",
      joinUrl: x.mode === "LINK" ? x.meetingUrl!.trim() : `https://meet.google.com/${Math.random().toString(36).slice(2, 5)}-${Math.random().toString(36).slice(2, 6)}-${Math.random().toString(36).slice(2, 5)}`,
      linkStatus: "READY",
      host,
    };
    b.series.push(s);
    const n = roster(u, demo, x.courseId).length + (x.courseId === "c-csc201" ? 160 : 66);
    const made = dates.map((d, i) => {
      const c = newClass(s, i + 1, x.title!.trim(), lagosAt(d, x.startTime!), x.durationMinutes!, x.note?.trim() || null);
      c.told = x.notifyStudents === false ? null : { count: n, at: Date.now() };
      b.classes.push(c);
      return c;
    });
    return json(201, { series: { id: s.id, mode: s.mode, modeLabel: modeLabel(s, true), linkStatus: s.linkStatus, joinUrl: s.joinUrl, count: made.length, until: dates[dates.length - 1] }, classes: made.map(view), message: `${made.length} class${made.length === 1 ? "" : "es"} scheduled${x.notifyStudents === false ? "" : ` · ${n} students told`}` });
  }
  if (path === "/live/classes" && method === "GET") {
    const tab = url.searchParams.get("tab") === "past" ? "past" : "upcoming";
    const cid = url.searchParams.get("courseId");
    const now = Date.now();
    const visible = b.classes.filter((c) => canRead(seriesOf(b, c).courseId) && (!cid || seriesOf(b, c).courseId === cid));
    const up = visible.filter((c) => endsAt(c) > now).sort((a, c) => a.startsAt - c.startsAt);
    const past = visible.filter((c) => endsAt(c) <= now).sort((a, c) => c.startsAt - a.startsAt);
    return json(200, { items: (tab === "past" ? past : up).map(view), counts: { upcoming: up.length, past: past.length }, subtitle: `${SEM_LABEL} · classes run on Google Meet; links are created for you` });
  }
  if (path === "/live/attendance/by-student" && method === "GET") {
    const cid = url.searchParams.get("courseId");
    const q = (url.searchParams.get("q") ?? "").toLowerCase();
    const held = b.classes.filter((c) => c.attStatus === "READY" && canRead(seriesOf(b, c).courseId) && (!cid || seriesOf(b, c).courseId === cid));
    const people = new Map<string, Person>();
    held.forEach((c) => roster(u, demo, seriesOf(b, c).courseId).forEach((p) => people.set(p.id, p)));
    const items = [...people.values()]
      .filter((p) => !q || p.fullName.toLowerCase().includes(q) || p.matricNumber.toLowerCase().includes(q))
      .map((p) => {
        const mine = held.filter((c) => c.att.has(p.id));
        const attended = mine.filter((c) => c.att.get(p.id)!.status === "PRESENT").length;
        const pct = mine.length ? Math.round((100 * attended) / mine.length) : 0;
        return { studentId: p.id, fullName: p.fullName, matricNumber: p.matricNumber, centre: p.centre, attended, held: mine.length, percent: pct, label: `${attended} of ${mine.length} · ${pct}%`, flag: pct < 50 };
      });
    return json(200, { classesHeld: held.length, items });
  }

  const cm = path.match(/^\/live\/classes\/([^/]+)(.*)$/);
  if (!cm) return notFound();
  const c = b.classes.find((x) => x.id === cm[1]);
  if (!c) return notFound("that class");
  const s = seriesOf(b, c);
  if (!canRead(s.courseId)) return err(403, "not_your_course", `You do not teach ${course(u, s.courseId).code} this session. Ask the ODeL office if that is wrong.`);
  const action = cm[2];
  const edit = canEdit(s.courseId);
  if (method !== "GET" && !edit) return readOnly();
  const series = b.classes.filter((x) => x.seriesId === c.seriesId).sort((a, z) => a.startsAt - z.startsAt);
  const scoped = (scope?: string) => (scope === "THIS_AND_LATER" ? series.filter((x) => x.number >= c.number) : [c]);
  const people = roster(u, demo, s.courseId);
  const attList = () => {
    const st = url.searchParams.get("status") ?? "ALL";
    const q = (url.searchParams.get("q") ?? "").toLowerCase();
    const rows = people
      .filter((p) => c.att.has(p.id))
      .map((p) => {
        const a = c.att.get(p.id)!;
        return { studentId: p.id, fullName: p.fullName, matricNumber: p.matricNumber, centre: p.centre, joinedAt: a.joinedAt ? new Date(a.joinedAt).toISOString() : null, leftAt: a.leftAt ? new Date(a.leftAt).toISOString() : null, joinedLabel: a.joinedAt ? time(a.joinedAt) : null, leftLabel: a.leftAt ? time(a.leftAt) : null, minutes: a.minutes, status: a.status, statusLabel: a.status === "PRESENT" ? "Present" : a.minutes ? `Absent · ${a.minutes} min in class` : "Absent", late: a.late, changed: a.changed };
      })
      .filter((r) => (st === "ALL" ? true : st === "PRESENT" ? r.status === "PRESENT" : st === "ABSENT" ? r.status === "ABSENT" : st === "LATE" ? r.late : st === "CHANGED" ? !!r.changed : true))
      .filter((r) => !q || r.fullName.toLowerCase().includes(q) || r.matricNumber.toLowerCase().includes(q));
    return { status: c.attStatus, source: c.attSource, rule: `Present = ${PRESENT} minutes or more, a rule set by the ODeL office.`, counts: counts(c), items: rows };
  };

  if (!action && method === "GET") return json(200, view(c));
  if (!action && method === "PATCH") {
    const x = await body<{ scope?: string; title?: string; note?: string | null; notifyStudents?: boolean }>(ctx.req);
    const title = (x.title ?? "").trim();
    if (!title || title.length > 120) return invalid({ title: "Give the class a title students will see (up to 120 characters)." });
    if ((x.note ?? "").length > 500) return invalid({ note: "Keep the note to 500 characters." });
    scoped(x.scope).forEach((k) => Object.assign(k, { title, note: x.note?.trim() || null }));
    return json(200, { ...view(c), message: x.notifyStudents ? "Saved · students told" : "Saved" });
  }
  if (action === "/start" && method === "POST") {
    if (c.status === "CANCELLED") return err(409, "cancelled", "This class is cancelled. Put it back on first.");
    if (s.linkStatus !== "READY" || !s.joinUrl) return err(409, "no_link", "There is no meeting link yet. Try again, or paste a link.");
    return json(200, { url: s.joinUrl });
  }
  if (action === "/move" && method === "POST") {
    const x = await body<{ scope?: string; date?: string | null; weekday?: string | null; startTime?: string; durationMinutes?: number; message?: string | null; allowClash?: boolean }>(ctx.req);
    const list = scoped(x.scope);
    const W = ["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY", "SUNDAY"];
    const target = (k: MClass) => {
      if (x.scope !== "THIS_AND_LATER") return x.date ?? ymd(k.startsAt);
      const d = ymd(k.startsAt);
      const dow = (new Date(`${d}T12:00:00Z`).getUTCDay() + 6) % 7;
      const want = Math.max(0, W.indexOf(x.weekday ?? ""));
      return ymd(Date.parse(`${d}T12:00:00Z`) + (want - dow) * DAY);
    };
    if (x.scope !== "THIS_AND_LATER" && (!x.date || x.date < ymd(Date.now()))) return invalid({ date: "Choose today or a later date." });
    if (!x.startTime) return invalid({ startTime: "Choose a start time." });
    if ((x.message ?? "").length > 500) return invalid({ message: "Keep the message to 500 characters." });
    const dates = list.map(target);
    const clashes = clashesOf(s.courseId, dates, x.startTime, x.durationMinutes ?? c.minutes, list.map((k) => k.id));
    if (clashes.length && !x.allowClash) return err(409, "clash", `${clashes[0].label} clashes with your ${clashes[0].with.split(" · ")[0]} class. Pick another time, or move anyway.`, { clashes, suggestion: suggest(s.courseId, dates, x.startTime, x.durationMinutes ?? c.minutes, list.map((k) => k.id)) });
    list.forEach((k, i) => {
      k.moved = { from: k.startsAt, at: Date.now(), message: x.message?.trim() || null };
      k.startsAt = lagosAt(dates[i], x.startTime!);
      k.minutes = x.durationMinutes ?? k.minutes;
    });
    return json(200, { classes: list.map(view), message: `${list.length === 1 ? "Class moved" : `${list.length} classes moved`} · ${people.length + 160} students told` });
  }
  if (action === "/cancel" && method === "POST") {
    const x = await body<{ scope?: string; message?: string }>(ctx.req);
    const msg = (x.message ?? "").trim();
    if (!msg) return invalid({ message: "Tell students why, in a sentence or two." });
    if (msg.length > 500) return invalid({ message: "Keep the message to 500 characters." });
    const list = scoped(x.scope);
    list.forEach((k) => Object.assign(k, { status: "CANCELLED", cancelled: { at: Date.now(), by: me.fullName, message: msg, told: people.length + 160 } }));
    return json(200, { classes: list.map(view), message: `${list.length === 1 ? "Class cancelled" : `${list.length} classes cancelled`} · ${people.length + 160} students told` });
  }
  if (action === "/restore" && method === "POST") {
    if (c.status !== "CANCELLED") return err(409, "not_cancelled", "This class is not cancelled.");
    if (Date.now() >= endsAt(c)) return err(409, "class_ended", "This class would already have ended, so it cannot be put back on.");
    Object.assign(c, { status: "SCHEDULED", cancelled: null });
    return json(200, { ...view(c), message: "The class is back on · students told" });
  }
  if (action === "/link/retry" && method === "POST") {
    s.linkStatus = "READY";
    s.joinUrl = "https://meet.google.com/kyt-pzar-wbe";
    series.forEach((k) => (k.told = { count: people.length + 160, at: Date.now() }));
    return json(200, { ...view(c), message: "Meet link created · students told" });
  }
  if (action === "/link" && method === "PUT") {
    const x = await body<{ meetingUrl?: string }>(ctx.req);
    if (!/^https:\/\/\S+\.\S+/.test(x.meetingUrl ?? "")) return invalid({ meetingUrl: "Paste the full meeting link, starting with https://." });
    const low = x.meetingUrl!.toLowerCase();
    Object.assign(s, { mode: "LINK", provider: low.includes("zoom") ? "ZOOM" : low.includes("teams") ? "TEAMS" : low.includes("meet.google") ? "GOOGLE_MEET" : "OTHER", joinUrl: x.meetingUrl!.trim(), linkStatus: "READY" });
    series.forEach((k) => {
      k.told = { count: people.length + 160, at: Date.now() };
      if (k.rec.status === "NONE") k.rec.status = "MANUAL";
    });
    return json(200, { ...view(c), message: "Link saved · students told" });
  }

  // ---- attendance
  if (action === "/attendance" && method === "GET") return json(200, attList());
  if (action === ".csv" || action === "/attendance.csv") {
    const rows = attList().items;
    return csvResponse(`attendance-${course(u, s.courseId).code.replace(" ", "")}-${ymd(c.startsAt)}.csv`, [["student", "matric_number", "centre", "joined", "left", "minutes", "status", "late", "changed_by", "reason"], ...rows.map((r) => [r.fullName, r.matricNumber, r.centre, r.joinedLabel, r.leftLabel, r.minutes, r.status, r.late ? "yes" : "no", r.changed?.by, r.changed?.reason])]);
  }
  if (action === "/attendance/names" && method === "GET") {
    return json(200, {
      items: c.names.map((n) => {
        const words = n.name.toLowerCase().split(/[^a-z]+/).filter((w) => w.length > 1);
        const sugg = people.filter((p) => words.some((w) => p.fullName.toLowerCase().split(" ").some((x) => x.startsWith(w) || w.startsWith(x)))).slice(0, 5);
        const to = n.matchedTo ? people.find((p) => p.id === n.matchedTo) : null;
        return { id: n.id, name: n.name, minutes: n.minutes, joinedLabel: time(n.joinedAt), state: n.state, matchedTo: to ? { studentId: to.id, fullName: to.fullName, matricNumber: to.matricNumber } : null, suggestions: sugg.map((p) => ({ studentId: p.id, fullName: p.fullName, matricNumber: p.matricNumber })) };
      }),
    });
  }
  if (action === "/attendance/names/match" && method === "POST") {
    const x = await body<{ matches?: { nameId: string; studentId: string }[] }>(ctx.req);
    let n = 0;
    for (const mt of x.matches ?? []) {
      const nm = c.names.find((k) => k.id === mt.nameId);
      const p = people.find((k) => k.id === mt.studentId);
      if (!nm || !p) continue;
      nm.state = "MATCHED";
      nm.matchedTo = p.id;
      const prev = c.att.get(p.id);
      const minutes = (prev?.minutes ?? 0) + nm.minutes;
      if (!prev?.changed) c.att.set(p.id, { minutes, joinedAt: prev?.joinedAt ?? nm.joinedAt, leftAt: (prev?.joinedAt ?? nm.joinedAt) + minutes * MIN, status: minutes >= PRESENT ? "PRESENT" : "ABSENT", late: prev?.late ?? nm.joinedAt - c.startsAt > 10 * MIN, changed: null });
      n++;
    }
    return json(200, { matched: n, message: `${n} student${n === 1 ? "" : "s"} matched`, counts: counts(c) });
  }
  if ((m = action?.match(/^\/attendance\/names\/([^/]+)\/dismiss$/) ?? null) && method === "POST") {
    const nm = c.names.find((k) => k.id === m![1]);
    if (!nm) return notFound("that name");
    nm.state = "DISMISSED";
    return noContent();
  }
  if (action === "/attendance/refresh" && method === "POST") return json(200, { ...view(c).attendance });
  if (action === "/attendance/uploads" && method === "POST") {
    const x = await body<{ fileName?: string; contentType?: string; size?: number }>(ctx.req);
    if ((x.size ?? 0) > 5 * 1024 * 1024) return invalid({ file: "That file is over 5 MB. Export only the participant list." });
    return json(200, uploadTicket(x.fileName ?? "participants.csv", x.contentType ?? "text/csv"));
  }
  if (action === "/attendance/csv" && method === "POST") {
    const x = await body<{ key?: string; fileName?: string }>(ctx.req);
    const text = readUpload(ctx, x.key ?? "");
    if (!text) return err(400, "not_csv", "We could not find the names in this file. Upload the participant list exported from Meet, Teams or Zoom as CSV.");
    const rows = parseCsv(text.replace(/\t/g, ","));
    const hi = rows.findIndex((r) => r.some((h) => /name/i.test(h)));
    if (hi < 0) return err(400, "not_csv", "We could not find the names in this file. Upload the participant list exported from Meet, Teams or Zoom as CSV.");
    const head = rows[hi].map((h) => h.toLowerCase());
    const ni = head.findIndex((h) => h.includes("name"));
    const di = head.findIndex((h) => h.includes("duration") || h.includes("minutes"));
    const format = head.some((h) => h.includes("in-meeting duration") || h.includes("first join")) ? "TEAMS" : head.some((h) => h.includes("original name") || h.includes("duration (minutes)")) ? "ZOOM" : head.some((h) => h.includes("time exited")) ? "MEET" : "GENERIC";
    const parseMin = (v: string) => {
      const h = /(\d+)\s*h/.exec(v)?.[1];
      const mi = /(\d+)\s*m/.exec(v)?.[1];
      if (h || mi) return Number(h ?? 0) * 60 + Number(mi ?? 0);
      if (/^\d+:\d+:\d+$/.test(v)) {
        const [a, bb] = v.split(":").map(Number);
        return a * 60 + bb;
      }
      return Number(v) || 0;
    };
    const by = new Map<string, number>();
    rows.slice(hi + 1).filter((r) => r[ni]?.trim()).forEach((r) => by.set(r[ni].trim(), (by.get(r[ni].trim()) ?? 0) + (di >= 0 ? parseMin(r[di] ?? "") : 60)));
    c.names = [];
    for (const p of people) if (!c.att.get(p.id)?.changed) c.att.set(p.id, { minutes: 0, joinedAt: null, leftAt: null, status: "ABSENT", late: false, changed: null });
    let matched = 0;
    for (const [name, minutes] of by) {
      const tail = /(\d{2})\s*[/ -]\s*(\d{4})\s*$/.exec(name);
      const p = tail ? people.find((k) => k.matricNumber.endsWith(`${tail[1]}/${tail[2]}`)) : null;
      if (p) {
        matched++;
        const prev = c.att.get(p.id);
        if (prev?.changed) continue;
        const total = (prev?.minutes ?? 0) + minutes;
        c.att.set(p.id, { minutes: total, joinedAt: c.startsAt, leftAt: c.startsAt + total * MIN, status: total >= PRESENT ? "PRESENT" : "ABSENT", late: false, changed: null });
      } else if (!name.toLowerCase().includes(s.host.toLowerCase().replace(/^dr /, ""))) c.names.push({ id: uid(), name, minutes, joinedAt: c.startsAt, state: "UNMATCHED", matchedTo: null });
    }
    c.attStatus = "READY";
    c.attSource = "CSV";
    const fmt = { TEAMS: "Teams", ZOOM: "Zoom", MEET: "Meet", GENERIC: "uploaded" }[format];
    return json(200, { format, rows: rows.length - hi - 1, participants: by.size, matched, namesToCheck: c.names.length, summary: counts(c), message: `${by.size} people read from the ${fmt} report · ${matched} matched · ${c.names.length} name${c.names.length === 1 ? "" : "s"} to check` });
  }
  if ((m = action?.match(/^\/attendance\/([^/]+)$/) ?? null) && method === "PUT") {
    const x = await body<{ status?: "PRESENT" | "ABSENT"; reason?: string }>(ctx.req);
    const reason = (x.reason ?? "").trim();
    if (reason.length < 3 || reason.length > 300) return invalid({ reason: "Give a reason (3 to 300 characters)." });
    if (x.status !== "PRESENT" && x.status !== "ABSENT") return invalid({ status: "Choose present or absent." });
    const a = c.att.get(m[1]);
    if (!a) return notFound("that student");
    a.changed = { by: me.fullName, reason, at: new Date().toISOString(), fromStatus: a.status };
    a.status = x.status;
    return json(200, attList());
  }

  // ---- recordings
  if ((m = action?.match(/^\/recording\/(hide|show|not-recorded|retry)$/) ?? null) && method === "POST") {
    const a = m[1];
    if (a === "hide" || a === "show") {
      if (!c.rec.itemId) return err(409, "no_recording", "There is no recording to hide or show yet.");
      b3SetHidden(u, demo, c.rec.itemId, a === "hide");
      Object.assign(c.rec, { status: a === "hide" ? "HIDDEN" : "PUBLISHED", changedBy: me.fullName, changedAt: Date.now() });
      return json(200, { ...view(c), message: a === "hide" ? "Hidden from students" : "Students can watch it again" });
    }
    if (a === "not-recorded") {
      c.rec.status = "NOT_RECORDED";
      return json(200, { ...view(c), message: "Marked as not recorded" });
    }
    c.rec.status = "COPYING";
    return json(200, { ...view(c), message: "Copying again" });
  }
  if (action === "/recording" && method === "PUT") {
    const x = await body<{ itemId?: string }>(ctx.req);
    const info = x.itemId ? b3ItemInfo(u, demo, x.itemId) : null;
    if (!info || info.kind !== "VIDEO" || info.courseId !== s.courseId) return err(400, "not_this_course", "Choose a video in this course's weeks.");
    c.rec = { status: info.status === "READY" ? "PUBLISHED" : "PREPARING", itemId: info.itemId, offeringId: info.offeringId, weekNumber: info.weekNumber, changedBy: me.fullName, changedAt: Date.now() };
    return json(200, { ...view(c), message: `Recording attached to Week ${info.weekNumber}` });
  }
  return notFound();
}
