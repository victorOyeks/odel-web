// B3 mock (ODEL_MOCK_API=1): content-service (docs/api-b3-content.md) and the student profile and the ODeL office's
// review (docs/api-b3-profile.md). In memory per university; shapes follow the contracts. Media links are fake: the
// player shows its states but nothing plays. A fake video is "ready" 20 seconds after its upload.
import type { MStudent, Uni } from "./b1-data";
import { b2For } from "./b2";
import { body, csvResponse, err, forbidden, invalid, json, noContent, notFound, page, signedOut, uid, uploadTicket, type B1Ctx } from "./b1-util";
import type { ItemKind, ItemStatus, ProfileRequest } from "@/lib/types-b3";

// ---------------------------------------------------------------- helpers

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const asDate = (d: string) => new Date(`${d.slice(0, 10)}T12:00:00Z`);
const shortDay = (d: string) => {
  const x = asDate(d);
  return `${DAYS[x.getUTCDay()]} ${x.getUTCDate()} ${MONTHS[x.getUTCMonth()]}`;
};
const todayLagos = () => new Date(Date.now() + 3600_000).toISOString().slice(0, 10);
const addDays = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86400_000).toISOString().slice(0, 10);
const now = () => new Date().toISOString();
const MB = 1024 * 1024;
const sizeLabel = (n: number) => (n >= MB ? `${(n / MB).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
const fullName = (s: MStudent) => [s.firstName, s.otherNames, s.surname].filter(Boolean).join(" ");
const initials = (n: string) => {
  const p = n.replace(/^(Dr|Prof\.?|Mr|Mrs|Ms)\s+/i, "").split(/\s+/).filter(Boolean);
  return ((p[0]?.[0] ?? "") + (p.length > 1 ? p[p.length - 1][0] : "")).toUpperCase();
};
const mins = (s: number) => Math.max(1, Math.round(s / 60));
const postedLabel = (iso: string) => {
  const d = new Date(Date.parse(iso) + 3600_000);
  const h = d.getUTCHours();
  return `${DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} · ${h % 12 || 12}:${String(d.getUTCMinutes()).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;
};

// ---------------------------------------------------------------- state

interface MOffering {
  id: string;
  courseId: string;
  semesterId: string;
  outline: string | null;
  objectives: string[];
  copiedFrom: { offeringId: string; label: string } | null;
}
interface MWeek {
  id: string;
  offeringId: string;
  number: number;
  title: string;
  opensOn: string | null;
  note: string | null;
  hidden: boolean;
}
interface MItem {
  id: string;
  weekId: string;
  position: number;
  kind: ItemKind;
  title: string;
  hidden: boolean;
  status: ItemStatus;
  readyAt: number | null;
  durationSeconds: number | null;
  sizeBytes: number | null;
  pages: number | null;
  file: { name: string; contentType: string; sizeBytes: number } | null;
  converted: { fromBytes: number; toBytes: number; label: string } | null;
  url: string | null;
  note: string | null;
  warnData: boolean;
  body: string | null;
  failure: { code: string; message: string } | null;
  uploadedAt: string | null;
  updatedAt: string;
  openedBy: Set<string>;
  uploader: string;
}
interface MProgress {
  done: boolean;
  position: number;
  watched: Set<number>;
  watchedSeconds: number;
  openedAt: string | null;
  lastAt: string | null;
}
interface MAnnouncement {
  id: string;
  offeringId: string;
  title: string;
  body: string;
  author: string;
  postedAt: string;
  editedAt: string | null;
  audience: "ALL" | "INACTIVE" | "STUDENTS";
  recipients: number;
  email: boolean;
}
interface MRequest extends ProfileRequest {
  studentId: string;
  proofKey: string | null;
  photoKey: string | null;
}
interface MChange {
  studentId: string;
  at: string;
  field: string;
  fieldLabel: string;
  oldValue: string | null;
  newValue: string | null;
  source: "STUDENT" | "REQUEST" | "OFFICE";
  sourceLabel: string;
  by: { fullName: string } | null;
  requestId: string | null;
}
interface MExtra {
  address: { line: string; town: string; state: string } | null;
  nextOfKin: { name: string; relationship: string; phone: string } | null;
  photoKey: string | null;
  recovery: { total: number; left: number; createdAt: string; codes: string[] } | null;
  passwordChangedAt: string | null;
  emailChange: { id: string; email: string; code: string; createdAt: number } | null;
  devices: { id: string; device: string; ip: string; signedInAt: string }[];
}
/** Pretend classmates for the progress table (the mock has only one registered student). */
interface MFakeStudent {
  id: string;
  fullName: string;
  matricNumber: string;
  centre: { id: string; code: string; name: string };
  percent: number;
  weeksDone: number;
  videosWatched: number;
  minutesWatched: number;
  lastActiveAt: string | null;
}
interface B3 {
  offerings: MOffering[];
  weeks: MWeek[];
  items: MItem[];
  progress: Map<string, MProgress>;
  announcements: MAnnouncement[];
  fake: MFakeStudent[];
  extra: Map<string, MExtra>;
  requests: MRequest[];
  changes: MChange[];
}

const g = globalThis as unknown as { __odelB3?: Map<Uni, B3> };

const SEM = "sem-2627-1";
const SEM_LABEL = "2026/2027 · 1st semester";
const OLD_SEM = "sem-2526-1";

function b3For(u: Uni, demo: boolean): B3 {
  g.__odelB3 ??= new Map();
  let b = g.__odelB3.get(u);
  if (b) return b;
  b = { offerings: [], weeks: [], items: [], progress: new Map(), announcements: [], fake: [], extra: new Map(), requests: [], changes: [] };
  g.__odelB3.set(u, b);
  if (demo) seed(u, b);
  return b;
}

function seed(u: Uni, b: B3) {
  const t = todayLagos();
  const csc = offeringFor(b, "c-csc201", SEM);
  csc.outline = "How programs store and organise data: arrays, linked lists, stacks, queues, trees and hashing, and how to judge an algorithm's cost.";
  csc.objectives = ["Choose a data structure that fits a problem", "Work out the running time of simple algorithms", "Write and test linked lists, stacks and queues"];
  const titles = ["Introduction to data structures", "Analysis of algorithms", "Arrays and records", "Linked lists I", "Linked lists II", "Stacks and queues", "Hashing"];
  titles.forEach((title, i) => {
    const w: MWeek = { id: `wk-${i + 1}`, offeringId: csc.id, number: i + 1, title, opensOn: addDays(t, (i - 4) * 7), note: i === 4 ? "Watch lecture 5 before Thursday's live class. The quiz opens on Friday." : null, hidden: false };
    b.weeks.push(w);
    if (i < 4) {
      add(b, w, { kind: "VIDEO", title: `Lecture ${i + 1}: ${title}`, status: "READY", durationSeconds: 900 + i * 60, sizeBytes: (900 + i * 60) / 60 * 2.3 * MB });
      add(b, w, { kind: "PDF", title: `Week ${i + 1} notes`, status: "READY", sizeBytes: 1.1 * MB, pages: 10 + i, file: { name: `week-0${i + 1}-notes.pdf`, contentType: "application/pdf", sizeBytes: 1.1 * MB } });
    }
  });
  const w5 = b.weeks.find((w) => w.id === "wk-5")!;
  add(b, w5, { kind: "VIDEO", title: "Lecture 5: Linked lists", status: "READY", durationSeconds: 1084, sizeBytes: 41 * MB });
  add(b, w5, { kind: "VIDEO", title: "Lecture 5b: Doubly linked lists", status: "PROCESSING", durationSeconds: null, uploadedAt: new Date(Date.now() - 20 * 60_000).toISOString(), readyAt: null });
  add(b, w5, { kind: "PDF", title: "Week 5 notes", status: "READY", sizeBytes: 1.2 * MB, pages: 14, file: { name: "week-05-notes.pdf", contentType: "application/pdf", sizeBytes: 1.2 * MB } });
  add(b, w5, { kind: "SLIDES", title: "Week 5 slides", status: "READY", sizeBytes: 1.1 * MB, pages: 22, file: { name: "week-05-slides.pptx", contentType: "application/vnd.openxmlformats-officedocument.presentationml.presentation", sizeBytes: 3.4 * MB }, converted: { fromBytes: 3.4 * MB, toBytes: 1.1 * MB, label: "PowerPoint → PDF · 3.4 MB → 1.1 MB" } });
  add(b, w5, { kind: "LINK", title: "Visualgo: linked lists", status: "READY", url: "https://visualgo.net/en/list", note: "Step through inserting and deleting nodes before the quiz.", warnData: true });
  add(b, w5, { kind: "PAGE", title: "How to prepare for Thursday's Q&A", status: "READY", body: "Bring one question about linked lists you could not answer on your own.\n\nRe-read pages 4 to 9 of the Week 5 notes, then try practice questions 1 to 3. We will go through question 3 together in the live class." });
  b.announcements.push({ id: uid(), offeringId: csc.id, title: "Week 5 slides are up; live class on Thursday", body: "The Week 5 slides and notes are in Week 5. This week's live class is on Thursday at 6:00 pm.", author: "Dr Funmi Bello", postedAt: new Date(Date.now() - 26 * 3600_000).toISOString(), editedAt: null, audience: "ALL", recipients: 168, email: true });
  // Chidinma has done weeks 1–4 and is 7 minutes into lecture 5.
  b.items.filter((i) => ["wk-1", "wk-2", "wk-3", "wk-4"].includes(i.weekId)).forEach((i) => b.progress.set(`st-3|${i.id}`, { done: true, position: 0, watched: new Set(), watchedSeconds: i.durationSeconds ?? 0, openedAt: now(), lastAt: now() }));
  const l5 = b.items.find((i) => i.title === "Lecture 5: Linked lists")!;
  b.progress.set(`st-3|${l5.id}`, { done: false, position: 422, watched: new Set(Array.from({ length: 42 }, (_, k) => k)), watchedSeconds: 422, openedAt: now(), lastAt: new Date(Date.now() - 3600_000).toISOString() });
  // Last session's CSC 305 for the T-06 copy; this session's is empty.
  const old = offeringFor(b, "c-csc305", OLD_SEM);
  old.outline = "Software processes, requirements, design, testing and maintenance, with a team project.";
  ["Software processes", "Requirements", "Design", "Testing"].forEach((title, i) => {
    const w: MWeek = { id: uid(), offeringId: old.id, number: i + 1, title, opensOn: "2025-10-13", note: null, hidden: false };
    b.weeks.push(w);
    add(b, w, { kind: "PDF", title: `${title} notes`, status: "READY", sizeBytes: 0.9 * MB, pages: 12, file: { name: "notes.pdf", contentType: "application/pdf", sizeBytes: 0.9 * MB } });
  });
  const centres = [
    { id: "ce-ond", code: "OND", name: "Ondo" },
    { id: "ce-akr", code: "AKR", name: "Akure" },
    { id: "ce-abj", code: "ABJ", name: "Abuja" },
    { id: "ce-ibd", code: "IBD", name: "Ibadan" },
    { id: "ce-lag", code: "LAG", name: "Lagos" },
  ];
  const fake: [string, string, number, number, number, number, number | null][] = [
    ["Chidi Nwosu", "WU/ODL/24/0177", 0, 12, 0, 1, 16],
    ["Grace Eze", "WU/ODL/24/0181", 1, 8, 0, 0, 23],
    ["Musa Ibrahim", "WU/ODL/24/0190", 2, 20, 1, 1, 15],
    ["Tunde Adeyemi", "WU/ODL/24/0194", 3, 5, 0, 0, 27],
    ["Blessing Okoro", "WU/ODL/24/0203", 1, 80, 4, 4, 0],
    ["Ifeanyi Obi", "WU/ODL/24/0210", 4, 60, 3, 3, 2],
    ["Aisha Bello", "WU/ODL/24/0222", 0, 0, 0, 0, null],
    ["Kemi Adebayo", "WU/ODL/24/0230", 1, 40, 2, 2, 5],
  ];
  b.fake = fake.map(([name, matric, c, pct, wk, v, days]) => ({
    id: `fk-${matric.slice(-4)}`,
    fullName: name,
    matricNumber: matric,
    centre: centres[c],
    percent: pct,
    weeksDone: wk,
    videosWatched: v,
    minutesWatched: v * 14,
    lastActiveAt: days === null ? null : new Date(Date.now() - days * 86400_000).toISOString(),
  }));
  seedRequests(u, b);
}

function add(b: B3, w: MWeek, x: Partial<MItem> & { kind: ItemKind; title: string; status: ItemStatus }): MItem {
  const it: MItem = {
    id: uid(),
    weekId: w.id,
    position: b.items.filter((i) => i.weekId === w.id).length + 1,
    hidden: false,
    readyAt: null,
    durationSeconds: null,
    sizeBytes: null,
    pages: null,
    file: null,
    converted: null,
    url: null,
    note: null,
    warnData: false,
    body: null,
    failure: null,
    uploadedAt: now(),
    updatedAt: now(),
    openedBy: new Set(),
    uploader: "Dr Funmi Bello",
    ...x,
  };
  b.items.push(it);
  return it;
}

function offeringFor(b: B3, courseId: string, semesterId: string): MOffering {
  let o = b.offerings.find((x) => x.courseId === courseId && x.semesterId === semesterId);
  if (!o) {
    o = { id: `of-${courseId.replace(/^c-/, "")}-${semesterId.slice(4)}`, courseId, semesterId, outline: null, objectives: [], copiedFrom: null };
    b.offerings.push(o);
  }
  return o;
}

/** Fake host: an uploaded video is ready after 20 seconds; slides are "converted" after 8. */
function tick(b: B3) {
  const t = Date.now();
  for (const i of b.items) {
    if (i.readyAt && t >= i.readyAt) {
      i.readyAt = null;
      if (i.status === "PROCESSING") Object.assign(i, { status: "READY", durationSeconds: 754, sizeBytes: 29 * MB });
      if (i.status === "CONVERTING") {
        const from = i.file?.sizeBytes ?? 3 * MB;
        Object.assign(i, { status: "READY", sizeBytes: Math.round(from / 3), pages: 18, converted: { fromBytes: from, toBytes: Math.round(from / 3), label: `${i.kind === "SLIDES" ? "PowerPoint" : "Word"} → PDF · ${sizeLabel(from)} → ${sizeLabel(from / 3)}` } });
      }
    }
  }
}

// ---------------------------------------------------------------- views

const statusLabel = (i: MItem) =>
  i.status === "READY" ? (i.kind === "SLIDES" || i.kind === "NOTES" ? (i.converted ? "Converted" : "Ready") : i.kind === "PAGE" ? "Published" : "Ready") : { UPLOADING: "Uploading", PROCESSING: "Processing", CONVERTING: "Converting", KEPT_ORIGINAL: "Kept as the original file", FAILED: "Failed", READY: "Ready" }[i.status];

function meta(i: MItem): string {
  switch (i.kind) {
    case "VIDEO":
      if (i.status === "PROCESSING") return `Video · uploaded ${Math.max(1, Math.round((Date.now() - Date.parse(i.uploadedAt ?? now())) / 60000))} minutes ago · making 240p/360p/480p + audio`;
      if (i.status === "UPLOADING") return "Video · waiting for the upload";
      if (i.status === "FAILED") return "Video · could not be prepared";
      return `Video · ${mins(i.durationSeconds ?? 0)} min · 240p/360p/480p + audio ready`;
    case "AUDIO":
      return `Audio · ${sizeLabel(i.sizeBytes ?? 0)}`;
    case "PDF":
      return `PDF · ${i.pages ? `${i.pages} ${i.pages === 1 ? "page" : "pages"} · ` : ""}${sizeLabel(i.sizeBytes ?? 0)}`;
    case "SLIDES":
    case "NOTES":
      return i.converted ? i.converted.label : i.status === "CONVERTING" ? "Converting to a compressed PDF" : `${i.file?.name ?? ""} · ${sizeLabel(i.file?.sizeBytes ?? 0)}`;
    case "LINK":
      return `Link · ${hostOf(i.url)}${i.warnData ? " · students are warned it uses data" : ""}`;
    case "PAGE":
      return `Text page · ${readMinutes(i.body)} min read`;
  }
}
const hostOf = (u: string | null) => {
  try {
    return new URL(u ?? "").host.replace(/^www\./, "");
  } catch {
    return "";
  }
};
const readMinutes = (t: string | null) => Math.max(1, Math.round((t ?? "").split(/\s+/).filter(Boolean).length / 200));

function staffItem(b: B3, i: MItem) {
  return {
    id: i.id,
    weekId: i.weekId,
    position: i.position,
    kind: i.kind,
    title: i.title,
    hidden: i.hidden,
    status: i.status,
    statusLabel: statusLabel(i),
    meta: meta(i),
    durationSeconds: i.durationSeconds,
    sizeBytes: i.sizeBytes,
    pages: i.pages,
    file: i.file,
    converted: i.converted,
    url: i.url,
    note: i.note,
    warnData: i.warnData,
    body: i.body,
    readMinutes: i.kind === "PAGE" ? readMinutes(i.body) : null,
    openedBy: i.openedBy.size,
    failure: i.failure,
    uploadedAt: i.uploadedAt,
    updatedAt: i.updatedAt,
  };
  void b;
}

const weekItems = (b: B3, weekId: string) => b.items.filter((i) => i.weekId === weekId).sort((a, c) => a.position - c.position);
const isOpen = (w: MWeek) => !w.hidden && !!w.opensOn && w.opensOn <= todayLagos();

function weekSummary(b: B3, w: MWeek) {
  const items = weekItems(b, w.id);
  const ready = items.filter((i) => i.status === "READY" || i.status === "KEPT_ORIGINAL").length;
  const n = items.length;
  const statusLabel = w.hidden ? "Hidden from students" : !w.opensOn ? "No open date" : isOpen(w) ? (n ? `${n} item${n === 1 ? "" : "s"} · released` : "Empty · released") : `${n ? `${n} item${n === 1 ? "" : "s"}` : "Empty"} · opens ${shortDay(w.opensOn)}`;
  return { id: w.id, number: w.number, title: w.title, opensOn: w.opensOn, open: isOpen(w), hidden: w.hidden, itemCount: n, readyCount: ready, statusLabel, note: w.note };
}

const courseOf = (u: Uni, o: MOffering) => {
  const c = u.courses.find((x) => x.id === o.courseId);
  return { id: o.courseId, code: c?.code ?? o.courseId, title: c?.title ?? "", units: c?.units ?? 0, level: c?.level ?? 0 };
};
function lecturerOf(u: Uni, courseId: string, semesterId: string) {
  const sessionId = u.sessions.find((s) => s.semesters.some((x) => x.id === semesterId))?.id ?? "";
  const pid = u.staffing[sessionId]?.courses[courseId]?.lecturerId;
  const p = u.people.find((x) => x.id === pid);
  return p ? { id: p.id, fullName: p.fullName, initials: initials(p.fullName) } : { id: "p-bello", fullName: "Dr Funmi Bello", initials: "FB" };
}
const semesterRef = (id: string) => ({ id, sessionId: id === SEM ? "s-2627" : "s-2526", sessionName: id === SEM ? "2026/2027" : "2025/2026", number: 1, label: id === SEM ? SEM_LABEL : "2025/2026 · 1st semester" });

function registered(u: Uni, demo: boolean, courseId: string) {
  return b2For(u, demo).regs.filter((r) => r.semesterId === SEM && r.courseIds.includes(courseId)).map((r) => r.studentId);
}

function readyWeek(b: B3, w: MWeek) {
  return weekItems(b, w.id).some((i) => !i.hidden && (i.status === "READY" || i.status === "KEPT_ORIGINAL"));
}

function offeringView(u: Uni, b: B3, o: MOffering, canEdit: boolean, demo: boolean) {
  const weeks = b.weeks.filter((w) => w.offeringId === o.id);
  const ready = weeks.filter((w) => readyWeek(b, w)).length;
  const pct = weeks.length ? Math.round((ready / weeks.length) * 100) : 0;
  const hasOld = b.offerings.some((x) => x.courseId === o.courseId && x.semesterId !== o.semesterId && b.weeks.some((w) => w.offeringId === x.id));
  const students = registered(u, demo, o.courseId).length + (o.courseId === "c-csc201" ? 167 : 0);
  return {
    id: o.id,
    course: courseOf(u, o),
    semester: semesterRef(o.semesterId),
    lecturer: lecturerOf(u, o.courseId, o.semesterId),
    canEdit,
    myRole: canEdit ? "LECTURER" : null,
    outline: o.outline,
    objectives: o.objectives,
    assessment: "Coursework 30% · Exam 70% · set by the ODeL office",
    weeks: weeks.length,
    weeksReady: ready,
    items: b.items.filter((i) => weeks.some((w) => w.id === i.weekId)).length,
    students,
    empty: !weeks.length,
    contentComplete: pct,
    contentLabel: `${ready} of ${weeks.length} weeks ready · ${pct}%`,
    copiedFrom: o.copiedFrom,
    canCopy: !weeks.length && hasOld,
  };
}

// student side

const visible = (i: MItem) => !i.hidden;
const studentReady = (i: MItem) => i.status === "READY" || i.status === "KEPT_ORIGINAL";

function prog(b: B3, studentId: string, itemId: string): MProgress {
  const k = `${studentId}|${itemId}`;
  let p = b.progress.get(k);
  if (!p) {
    p = { done: false, position: 0, watched: new Set(), watchedSeconds: 0, openedAt: null, lastAt: null };
    b.progress.set(k, p);
  }
  return p;
}

function studentItem(b: B3, i: MItem, studentId: string) {
  const p = b.progress.get(`${studentId}|${i.id}`);
  const dur = i.durationSeconds ?? 0;
  const cost =
    i.kind === "VIDEO"
      ? studentReady(i)
        ? `about ${Math.round((dur / 60) * 2.3)} MB at 360p · ${Math.max(1, Math.round((dur / 60) * 0.35))} MB audio only`
        : null
      : i.kind === "LINK"
        ? "opens your browser, uses data"
        : i.kind === "PAGE"
          ? "under 10 KB"
          : sizeLabel(i.sizeBytes ?? i.file?.sizeBytes ?? 0);
  const m = i.kind === "VIDEO" ? (studentReady(i) ? `Video · ${mins(dur)} min` : "Video · being prepared") : i.kind === "LINK" ? `Link · ${hostOf(i.url)}` : i.kind === "PAGE" ? `Page · ${readMinutes(i.body)} min read` : i.kind === "AUDIO" ? `Audio · ${sizeLabel(i.sizeBytes ?? 0)}` : `PDF · ${i.pages ? `${i.pages} ${i.pages === 1 ? "page" : "pages"} · ` : ""}${sizeLabel(i.sizeBytes ?? 0)}`;
  return {
    id: i.id,
    kind: i.kind,
    title: i.title,
    ready: studentReady(i),
    statusLabel: studentReady(i) ? null : "Not ready",
    meta: m,
    dataCost: cost,
    durationSeconds: i.durationSeconds,
    sizeBytes: i.sizeBytes,
    sizeLabel: i.sizeBytes ? sizeLabel(i.sizeBytes) : null,
    pages: i.pages,
    readMinutes: i.kind === "PAGE" ? readMinutes(i.body) : null,
    url: i.kind === "LINK" ? i.url : null,
    note: i.note,
    warnData: i.warnData,
    linkHost: i.kind === "LINK" ? hostOf(i.url) : null,
    progress: p ? { done: p.done, positionSeconds: p.position, percentWatched: dur ? Math.min(100, Math.round((p.watched.size * 10 * 100) / dur)) : null, openedAt: p.openedAt } : null,
  };
}

function weekProgress(b: B3, w: MWeek, studentId: string) {
  const items = weekItems(b, w.id).filter((i) => visible(i) && studentReady(i));
  const done = items.filter((i) => b.progress.get(`${studentId}|${i.id}`)?.done).length;
  return { itemsDone: done, itemsTotal: items.length, done: items.length > 0 && done === items.length };
}

function courseProgress(b: B3, o: MOffering, studentId: string) {
  const weeks = b.weeks.filter((w) => w.offeringId === o.id && !w.hidden);
  let itemsDone = 0;
  let itemsTotal = 0;
  let weeksDone = 0;
  weeks.forEach((w) => {
    const p = weekProgress(b, w, studentId);
    itemsDone += p.itemsDone;
    itemsTotal += p.itemsTotal;
    if (p.done) weeksDone++;
  });
  const percent = weeks.length ? Math.round((weeksDone / weeks.length) * 100) : 0;
  return { percent, weeksDone, weeksTotal: weeks.length, itemsDone, itemsTotal, label: `${weeksDone} of ${weeks.length} weeks done · ${percent}%` };
}

function announcementView(u: Uni, a: MAnnouncement) {
  return {
    id: a.id,
    title: a.title,
    body: a.body,
    author: { fullName: a.author, initials: initials(a.author) },
    postedAt: a.postedAt,
    postedLabel: postedLabel(a.postedAt),
    edited: !!a.editedAt,
    editedAt: a.editedAt,
    audience: a.audience,
    audienceLabel: a.audience === "ALL" ? `All ${a.recipients} students` : a.audience === "INACTIVE" ? `${a.recipients} inactive students` : `${a.recipients} chosen student${a.recipients === 1 ? "" : "s"}`,
    recipients: a.recipients,
    email: a.email,
  };
  void u;
}

// staff progress rows

function progressRows(u: Uni, b: B3, o: MOffering, demo: boolean) {
  const weeks = b.weeks.filter((w) => w.offeringId === o.id);
  const videos = b.items.filter((i) => i.kind === "VIDEO" && weeks.some((w) => w.id === i.weekId) && studentReady(i) && !i.hidden);
  const openWeeks = weeks.filter((w) => isOpen(w) && readyWeek(b, w)).length;
  const statusOf = (started: boolean, lastAt: string | null, weeksDone: number) =>
    !started ? "NOT_STARTED" : lastAt && Date.now() - Date.parse(lastAt) > 14 * 86400_000 ? "INACTIVE" : weeksDone < openWeeks - 1 ? "BEHIND" : "ON_TRACK";
  const label = { NOT_STARTED: "Not started", INACTIVE: "Inactive", BEHIND: "Behind", ON_TRACK: "On track" } as const;
  const lastLabel = (iso: string | null) => {
    if (!iso) return null;
    const d = Math.floor((Date.now() - Date.parse(iso)) / 86400_000);
    return `${new Date(Date.parse(iso) + 3600_000).getUTCDate()} ${MONTHS[new Date(Date.parse(iso) + 3600_000).getUTCMonth()]} · ${d === 0 ? "today" : `${d} day${d === 1 ? "" : "s"}`}`;
  };
  const real = registered(u, demo, o.courseId).map((sid) => {
    const s = u.students.find((x) => x.id === sid)!;
    const cp = courseProgress(b, o, sid);
    const ps = [...b.progress.entries()].filter(([k]) => k.startsWith(`${sid}|`)).map(([, v]) => v);
    const last = ps.map((p) => p.lastAt).filter(Boolean).sort().pop() ?? null;
    const watched = videos.filter((v) => b.progress.get(`${sid}|${v.id}`)?.done).length;
    const minutes = Math.round(videos.reduce((a, v) => a + (b.progress.get(`${sid}|${v.id}`)?.watchedSeconds ?? 0), 0) / 60);
    const status = statusOf(ps.length > 0, last, cp.weeksDone);
    const centre = u.centres.find((c) => c.code === s.centreCode);
    return { studentId: sid, fullName: fullName(s), matricNumber: s.matricNumber, centre: centre ? { id: centre.id, code: centre.code, name: centre.shortName } : null, percent: cp.percent, weeksDone: cp.weeksDone, videosWatched: watched, videosLabel: `${watched} of ${videos.length}`, minutesWatched: minutes, lastActiveAt: last, lastActiveLabel: lastLabel(last), status, statusLabel: label[status] };
  });
  const fake = o.courseId === "c-csc201"
    ? b.fake.map((f) => {
        const status = statusOf(f.lastActiveAt !== null, f.lastActiveAt, f.weeksDone);
        return { studentId: f.id, fullName: f.fullName, matricNumber: f.matricNumber, centre: f.centre, percent: f.percent, weeksDone: f.weeksDone, videosWatched: f.videosWatched, videosLabel: `${f.videosWatched} of ${videos.length}`, minutesWatched: f.minutesWatched, lastActiveAt: f.lastActiveAt, lastActiveLabel: lastLabel(f.lastActiveAt), status, statusLabel: label[status] };
      })
    : [];
  return { rows: [...real, ...fake], videos: videos.length, openWeeks };
}

// ---------------------------------------------------------------- access

function staffCan(u: Uni, ctx: B1Ctx, o: MOffering): { read: boolean; edit: boolean } {
  const r = ctx.staff?.role;
  if (r === "ODEL_ADMIN") return { read: true, edit: true };
  if (r === "ODEL_DIRECTOR" || r === "MANAGEMENT" || r === "CENTRE_COORDINATOR") return { read: true, edit: false };
  if (r === "LECTURER") {
    const lect = lecturerOf(u, o.courseId, o.semesterId);
    const mine = lect.fullName === ctx.staff?.fullName;
    return { read: mine, edit: mine };
  }
  return { read: false, edit: false };
}

const readOnly = () => err(403, "read_only", "You can view this course but not change it. Ask the course lecturer or the ODeL office.");

// ---------------------------------------------------------------- the router

export async function b3Route(ctx: B1Ctx, opts: { demo: boolean }): Promise<Response | null> {
  const { path } = ctx;
  if (path.startsWith("/content/") || path.startsWith("/dev/content/")) return content(ctx, opts.demo);
  if (path === "/student-profile" || path.startsWith("/student-profile/") || path.startsWith("/me/email-change") || path === "/me/security" || path === "/me/password" || path === "/me/recovery-codes" || path.startsWith("/me/sessions") || path === "/auth/student/password-reset/recovery")
    return profile(ctx, opts.demo);
  if (path.startsWith("/students/profile-requests") || /^\/students\/[^/]+\/profile-changes$/.test(path)) return office(ctx, opts.demo);
  return null;
}

async function content(ctx: B1Ctx, demo: boolean): Promise<Response> {
  const { path, method, url, uni: u } = ctx;
  const b = b3For(u, demo);
  tick(b);
  let m: RegExpMatchArray | null;

  // ---- dev: the fake video host
  if ((m = path.match(/^\/dev\/content\/videos\/([^/]+)\/upload$/)) && method === "PUT") {
    await ctx.req.arrayBuffer().catch(() => null);
    return noContent();
  }

  // ---- student
  if (path.startsWith("/content/me/")) {
    const sid = ctx.studentId;
    if (!sid) return ctx.staff ? forbidden() : signedOut();
    const regs = b2For(u, demo).regs.find((r) => r.studentId === sid && r.semesterId === SEM);
    const mine = (o: MOffering) => !!regs?.courseIds.includes(o.courseId) && o.semesterId === SEM;
    const notReg = (o: MOffering) => err(403, "not_registered", `You are not registered for ${courseOf(u, o).code} this semester. Register the course first, or ask your study centre.`);
    if (method === "GET" && path === "/content/me/courses") {
      if (!regs) return json(200, { semester: semesterRef(SEM), registered: false, items: [], message: `You have not registered your courses for ${SEM_LABEL} yet. Register first and your courses appear here.`, registerPath: "/registration" });
      const items = regs.courseIds.map((cid) => {
        const o = offeringFor(b, cid, SEM);
        const weeks = b.weeks.filter((w) => w.offeringId === o.id && !w.hidden);
        const cur = weeks.filter(isOpen).pop() ?? null;
        return { offeringId: o.id, course: courseOf(u, o), lecturer: lecturerOf(u, cid, SEM), progress: courseProgress(b, o, sid), currentWeek: cur ? { id: cur.id, number: cur.number, title: cur.title } : null, empty: !weeks.length };
      });
      const units = items.reduce((a, i) => a + (i.course.units ?? 0), 0);
      return json(200, { semester: semesterRef(SEM), registered: true, items, subtitle: `${items.length} registered courses · ${units} units` });
    }
    if (method === "GET" && path === "/content/me/continue") {
      const started = [...b.progress.entries()]
        .filter(([k, p]) => k.startsWith(`${sid}|`) && !p.done && p.position > 0)
        .map(([k, p]) => ({ p, i: b.items.find((x) => x.id === k.split("|")[1]) }))
        .filter((x) => x.i && (x.i.kind === "VIDEO" || x.i.kind === "AUDIO"))
        .sort((a, c) => (c.p.lastAt ?? "").localeCompare(a.p.lastAt ?? ""));
      const top = started[0];
      if (!top?.i) return noContent();
      const w = b.weeks.find((x) => x.id === top.i!.weekId)!;
      const o = b.offerings.find((x) => x.id === w.offeringId)!;
      return json(200, { itemId: top.i.id, offeringId: o.id, course: courseOf(u, o).code, title: top.i.title, positionSeconds: top.p.position, durationSeconds: top.i.durationSeconds ?? 0, label: `${mins(top.p.position)} of ${mins(top.i.durationSeconds ?? 0)} min` });
    }
    if ((m = path.match(/^\/content\/me\/offerings\/([^/]+)(\/announcements)?$/)) && method === "GET") {
      const o = b.offerings.find((x) => x.id === m![1]);
      if (!o) return notFound("that course");
      if (!mine(o)) return notReg(o);
      const anns = b.announcements.filter((a) => a.offeringId === o.id).sort((a, c) => c.postedAt.localeCompare(a.postedAt)).map((a) => announcementView(u, a));
      if (m[2]) return json(200, { items: anns });
      const weeks = b.weeks.filter((w) => w.offeringId === o.id && !w.hidden).sort((a, c) => a.number - c.number);
      const cur = weeks.filter(isOpen).pop();
      const lect = lecturerOf(u, o.courseId, o.semesterId);
      const cont = [...b.progress.entries()].filter(([k, p]) => k.startsWith(`${sid}|`) && !p.done && p.position > 0).map(([k, p]) => ({ p, i: b.items.find((x) => x.id === k.split("|")[1]) })).find((x) => x.i && weeks.some((w) => w.id === x.i!.weekId));
      return json(200, {
        id: o.id,
        course: courseOf(u, o),
        semester: semesterRef(o.semesterId),
        lecturer: lect,
        about: { outline: o.outline, objectives: o.objectives, assessment: "Coursework 30% · Exam 70%" },
        progress: courseProgress(b, o, sid),
        weeks: weeks.map((w) => ({ id: w.id, number: w.number, title: w.title, open: isOpen(w), opensOn: w.opensOn, openLabel: isOpen(w) ? null : w.opensOn ? `Opens ${shortDay(w.opensOn)}` : "Not open yet", ...weekProgress(b, w, sid), current: w === cur })),
        announcements: anns.slice(0, 3),
        continue: cont?.i ? { itemId: cont.i.id, title: cont.i.title, kind: cont.i.kind, positionSeconds: cont.p.position, weekNumber: weeks.find((w) => w.id === cont.i!.weekId)?.number ?? 0 } : null,
        empty: !weeks.length,
        emptyMessage: weeks.length ? null : `${lect.fullName} has not added anything to this course yet. You will get a notification when the first week is ready.`,
      });
    }
    if ((m = path.match(/^\/content\/me\/weeks\/([^/]+)$/)) && method === "GET") {
      const w = b.weeks.find((x) => x.id === m![1]);
      const o = w && b.offerings.find((x) => x.id === w.offeringId);
      if (!w || !o || w.hidden) return notFound("that week");
      if (!mine(o)) return notReg(o);
      if (!isOpen(w)) return err(409, "week_not_open", w.opensOn ? `Week ${w.number} opens ${shortDay(w.opensOn)}. Come back then.` : `Week ${w.number} is not open yet. Come back later.`, { opensOn: w.opensOn, openLabel: w.opensOn ? `Opens ${shortDay(w.opensOn)}` : null });
      const items = weekItems(b, w.id).filter(visible).map((i) => studentItem(b, i, sid));
      const wp = weekProgress(b, w, sid);
      const lect = lecturerOf(u, o.courseId, o.semesterId);
      return json(200, { id: w.id, number: w.number, title: w.title, note: w.note, lecturer: lect, opensOn: w.opensOn, itemsDone: wp.itemsDone, itemsTotal: wp.itemsTotal, progressLabel: `${wp.itemsDone} of ${wp.itemsTotal} done`, items, empty: !items.length, emptyMessage: items.length ? null : `Nothing here yet. ${lect.fullName} has not added this week's materials.` });
    }
    if ((m = path.match(/^\/content\/me\/items\/([^/]+)(\/playback|\/progress|\/open|\/done)?$/))) {
      const i = b.items.find((x) => x.id === m![1]);
      const w = i && b.weeks.find((x) => x.id === i.weekId);
      const o = w && b.offerings.find((x) => x.id === w.offeringId);
      if (!i || !w || !o || i.hidden || w.hidden) return notFound("that item");
      if (!mine(o)) return notReg(o);
      if (!isOpen(w)) return err(409, "week_not_open", `Week ${w.number} opens ${w.opensOn ? shortDay(w.opensOn) : "later"}. Come back then.`);
      const p = prog(b, ctx.studentId!, i.id);
      const action = m[2];
      if (method === "POST" && action === "/progress") {
        const x = await body<{ positionSeconds?: number; fromSeconds?: number; toSeconds?: number }>(ctx.req);
        const from = Math.max(0, x.fromSeconds ?? 0);
        const to = Math.min(from + 60, Math.max(from, x.toSeconds ?? from));
        for (let s = Math.floor(from / 10); s < Math.floor(to / 10); s++) p.watched.add(s);
        p.watchedSeconds += to - from;
        p.position = Math.max(0, x.positionSeconds ?? to);
        p.lastAt = now();
        p.openedAt ??= now();
        const dur = i.durationSeconds ?? 1;
        const pct = Math.min(100, Math.round((p.watched.size * 1000) / dur));
        if (pct >= 90) p.done = true;
        return json(200, { done: p.done, percentWatched: pct, watchedSeconds: p.watchedSeconds });
      }
      if (method === "POST" && (action === "/open" || action === "/done")) {
        p.openedAt ??= now();
        p.lastAt = now();
        i.openedBy.add(ctx.studentId!);
        if (i.kind !== "VIDEO" && (action === "/done" || i.kind !== "PAGE")) p.done = true;
        return json(200, { done: p.done });
      }
      const lect = lecturerOf(u, o.courseId, o.semesterId);
      const playback = () => {
        const d = i.durationSeconds ?? 0;
        const q = (quality: string, perMin: number) => ({ quality, ...(quality === "360p" ? { default: true } : {}), sizeBytes: Math.round((d / 60) * perMin * MB), sizeLabel: `${Math.round((d / 60) * perMin)} MB`, perMinuteLabel: `about ${perMin} MB a minute`, hlsUrl: `https://vz-mock.b-cdn.net/bcdn_token=mock/${i.id}/${quality}/video.m3u8`, mp4Url: `https://vz-mock.b-cdn.net/${i.id}/play_${quality}.mp4` });
        return {
          itemId: i.id,
          videoId: `vid-${i.id.slice(0, 8)}`,
          durationSeconds: d,
          defaultQuality: "360p",
          resumeAt: p.position || null,
          expiresAt: new Date(Date.now() + 4 * 3600_000).toISOString(),
          auto: { hlsUrl: `https://vz-mock.b-cdn.net/bcdn_token=mock/${i.id}/playlist.m3u8` },
          qualities: [q("240p", 1.5), q("360p", 2.3), q("480p", 4)],
          audio: { kind: "AUDIO_FILE", url: `/api/v1/dev/storage/audio/${i.id}.m4a`, sizeBytes: Math.round((d / 60) * 0.35 * MB), sizeLabel: `${Math.max(1, Math.round((d / 60) * 0.35))} MB`, perMinuteLabel: "about 0.35 MB a minute", saving: "saves about 85% of the data" },
          speeds: [1, 1.25, 1.5, 2],
          embedUrl: null,
        };
      };
      if (method === "GET" && action === "/playback") {
        if (i.kind !== "VIDEO" || !studentReady(i)) return err(409, "video_preparing", "This lecture is being prepared. Check back in about 20 minutes.");
        p.openedAt ??= now();
        return json(200, playback());
      }
      if (method === "GET" && !action) {
        const items = weekItems(b, w.id).filter(visible);
        const nx = items[items.indexOf(i) + 1];
        const out: Record<string, unknown> = { item: studentItem(b, i, ctx.studentId!), week: { id: w.id, number: w.number, title: w.title }, next: nx ? { id: nx.id, title: nx.title, kind: nx.kind } : null };
        if (i.kind === "VIDEO") {
          if (studentReady(i)) out.playback = playback();
          else {
            out.playback = null;
            out.notReady = i.status === "FAILED" ? { code: "video_failed", message: `This lecture could not be prepared. ${lect.fullName} has been told and will upload it again.` } : { code: "video_preparing", message: `Being prepared. ${lect.fullName} uploaded it ${Math.max(1, Math.round((Date.now() - Date.parse(i.uploadedAt ?? now())) / 60000))} minutes ago; check back in about 20 minutes.` };
          }
        } else if (i.kind === "PAGE") out.body = i.body;
        else if (i.kind === "LINK") Object.assign(out, { url: i.url, note: i.note, warning: "This leaves the portal and uses your mobile data." });
        else out.file = { url: `/api/v1/dev/storage/content/${i.id}.pdf`, contentType: i.kind === "AUDIO" ? "audio/mpeg" : "application/pdf", sizeBytes: i.sizeBytes ?? 0, sizeLabel: sizeLabel(i.sizeBytes ?? 0), name: i.status === "KEPT_ORIGINAL" ? (i.file?.name ?? "file") : `${i.title}.pdf`, converted: !!i.converted };
        return json(200, out);
      }
    }
    return notFound();
  }

  // ---- staff
  if (!ctx.staff) return signedOut();
  const role = ctx.staff.role;
  if (!["ODEL_ADMIN", "ODEL_DIRECTOR", "MANAGEMENT", "CENTRE_COORDINATOR", "LECTURER"].includes(role ?? "")) return forbidden();

  if (method === "GET" && path === "/content/courses") {
    const semId = url.searchParams.get("semesterId") || SEM;
    const courses = u.courses.filter((c) => c.semester === 1);
    const items = courses
      .map((c) => offeringFor(b, c.id, semId))
      .filter((o) => staffCan(u, ctx, o).read)
      .map((o) => {
        const v = offeringView(u, b, o, staffCan(u, ctx, o).edit, demo);
        return { offeringId: o.id, course: v.course, lecturer: v.lecturer, myRole: role === "LECTURER" ? "LECTURER" : null, canEdit: v.canEdit, students: v.students, weeks: v.weeks, weeksReady: v.weeksReady, readyLabel: v.weeks ? `${v.weeksReady} of ${v.weeks} weeks ready` : "Not started", empty: v.empty };
      });
    return json(200, { semester: semesterRef(semId), semesters: [semesterRef(SEM), semesterRef(OLD_SEM)], items, subtitle: `${items.length} course${items.length === 1 ? "" : "s"} · ${items.reduce((a, i) => a + i.students, 0)} students` });
  }

  const findOffering = (id: string) => {
    const o = b.offerings.find((x) => x.id === id);
    if (!o) return { res: notFound("that course") };
    const can = staffCan(u, ctx, o);
    if (!can.read) return { res: forbidden() };
    return { o, can };
  };
  const findWeek = (id: string) => {
    const w = b.weeks.find((x) => x.id === id);
    if (!w) return { res: notFound("that week") };
    const f = findOffering(w.offeringId);
    return f.res ? { res: f.res } : { w, o: f.o!, can: f.can! };
  };
  const findItem = (id: string) => {
    const i = b.items.find((x) => x.id === id);
    if (!i) return { res: notFound("that item") };
    const f = findWeek(i.weekId);
    return f.res ? { res: f.res } : { i, w: f.w!, o: f.o!, can: f.can! };
  };
  const ticket = (it: MItem, x: { fileName: string; contentType: string }) =>
    it.kind === "VIDEO"
      ? { protocol: "PUT", url: `/api/v1/dev/content/videos/vid-${it.id.slice(0, 8)}/upload`, method: "PUT", headers: {}, expiresAt: new Date(Date.now() + 86400_000).toISOString() }
      : (() => {
          const t = uploadTicket(x.fileName, x.contentType);
          return { protocol: "PUT", url: t.uploadUrl, method: "PUT", headers: t.headers, expiresAt: t.expiresAt };
        })();

  if ((m = path.match(/^\/content\/offerings\/([^/]+)(\/[a-z./-]+)?$/))) {
    const f = findOffering(m[1]);
    if (f.res) return f.res;
    const o = f.o!;
    const action = m[2] ?? "";
    if (method !== "GET" && !f.can!.edit && action !== "/progress") return readOnly();
    if (!action && method === "GET") return json(200, offeringView(u, b, o, f.can!.edit, demo));
    if (!action && method === "PUT") {
      const x = await body<{ outline?: string; objectives?: string[] }>(ctx.req);
      if ((x.outline ?? "").length > 600) return invalid({ outline: "Keep the outline to 600 characters." });
      const objs = (x.objectives ?? []).map((s) => s.trim()).filter(Boolean);
      if (objs.length > 8) return invalid({ objectives: "Up to 8 objectives." });
      o.outline = x.outline?.trim() || null;
      o.objectives = objs;
      return json(200, offeringView(u, b, o, true, demo));
    }
    if (action === "/weeks" && method === "GET") return json(200, { items: b.weeks.filter((w) => w.offeringId === o.id).sort((a, c) => a.number - c.number).map((w) => weekSummary(b, w)) });
    if (action === "/weeks" && method === "POST") {
      const x = await body<{ title?: string; opensOn?: string | null; note?: string | null }>(ctx.req);
      if (!x.title?.trim()) return invalid({ title: "Give the week a title, like “Hashing”." });
      const n = Math.max(0, ...b.weeks.filter((w) => w.offeringId === o.id).map((w) => w.number)) + 1;
      const w: MWeek = { id: uid(), offeringId: o.id, number: n, title: x.title.trim(), opensOn: x.opensOn || null, note: x.note?.trim() || null, hidden: false };
      b.weeks.push(w);
      return json(201, { ...weekSummary(b, w), message: `Week ${n} added${w.opensOn ? ` · opens ${shortDay(w.opensOn)}` : ""}` });
    }
    if (action === "/weeks/dates" && method === "POST") {
      const x = await body<{ firstOpensOn?: string; everyDays?: number; onlyEmpty?: boolean }>(ctx.req);
      if (!x.firstOpensOn) return invalid({ firstOpensOn: "Choose the day week 1 opens." });
      let n = 0;
      b.weeks.filter((w) => w.offeringId === o.id).sort((a, c) => a.number - c.number).forEach((w, k) => {
        if (x.onlyEmpty && w.opensOn) return;
        w.opensOn = addDays(x.firstOpensOn!, k * (x.everyDays || 7));
        n++;
      });
      return json(200, { updated: n, message: `${n} weeks dated, from ${shortDay(x.firstOpensOn)}` });
    }
    if (action === "/copy-sources" && method === "GET") {
      const src = b.offerings.filter((x) => x.courseId === o.courseId && x.id !== o.id && b.weeks.some((w) => w.offeringId === x.id));
      return json(200, { items: src.map((s) => ({ offeringId: s.id, label: semesterRef(s.semesterId).label, weeks: b.weeks.filter((w) => w.offeringId === s.id).length, items: b.items.filter((i) => b.weeks.some((w) => w.offeringId === s.id && w.id === i.weekId)).length, lecturer: lecturerOf(u, s.courseId, s.semesterId).fullName })) });
    }
    if (action === "/copy" && method === "POST") {
      if (b.weeks.some((w) => w.offeringId === o.id)) return err(409, "not_empty", "This course already has weeks. Copy only into an empty course.");
      const x = await body<{ fromOfferingId?: string | null }>(ctx.req);
      const src = b.offerings.find((s) => s.id === x.fromOfferingId) ?? b.offerings.find((s) => s.courseId === o.courseId && s.id !== o.id && b.weeks.some((w) => w.offeringId === s.id));
      if (!src) return err(404, "not_found", "There is no earlier session of this course to copy.");
      let items = 0;
      const skipped: { title: string; reason: string }[] = [];
      const weeks = b.weeks.filter((w) => w.offeringId === src.id).sort((a, c) => a.number - c.number);
      weeks.forEach((w) => {
        const nw: MWeek = { ...w, id: uid(), offeringId: o.id, opensOn: null };
        b.weeks.push(nw);
        weekItems(b, w.id).forEach((i) => {
          if (!studentReady(i)) return skipped.push({ title: i.title, reason: i.status === "FAILED" ? "The video failed" : "Still being prepared" });
          b.items.push({ ...i, id: uid(), weekId: nw.id, openedBy: new Set() });
          items++;
        });
      });
      if (!o.outline) o.outline = src.outline;
      if (!o.objectives.length) o.objectives = [...src.objectives];
      o.copiedFrom = { offeringId: src.id, label: semesterRef(src.semesterId).label };
      return json(200, { weeks: weeks.length, items, skipped, message: `Course copied · ${weeks.length} weeks into ${courseOf(u, o).code}` });
    }
    if (action === "/progress" && method === "GET") {
      const all = progressRows(u, b, o, demo);
      const filter = url.searchParams.get("filter") ?? "ALL";
      const q = (url.searchParams.get("q") ?? "").toLowerCase();
      const rows = all.rows.filter((r) => (filter === "ALL" || r.status === filter) && (!q || r.fullName.toLowerCase().includes(q) || r.matricNumber.toLowerCase().includes(q)));
      const c = (s: string) => all.rows.filter((r) => r.status === s).length;
      return json(200, { counts: { all: all.rows.length, inactive: c("INACTIVE"), behind: c("BEHIND"), notStarted: c("NOT_STARTED") }, videos: all.videos, openWeeks: all.openWeeks, items: rows });
    }
    if (action === "/progress.csv" && method === "GET") {
      const all = progressRows(u, b, o, demo);
      return csvResponse(`${courseOf(u, o).code.replace(/\s+/g, "")}-progress.csv`, [["student", "matric_number", "centre", "percent", "weeks_done", "videos_watched", "minutes_watched", "last_active", "status"], ...all.rows.map((r) => [r.fullName, r.matricNumber, r.centre?.name ?? "", r.percent, r.weeksDone, r.videosWatched, r.minutesWatched, r.lastActiveAt ?? "", r.status])]);
    }
    if (action.startsWith("/progress/") && method === "GET") {
      const sid = action.slice("/progress/".length);
      const row = progressRows(u, b, o, demo).rows.find((r) => r.studentId === sid);
      if (!row) return notFound("that student");
      const weeks = b.weeks.filter((w) => w.offeringId === o.id).sort((a, c) => a.number - c.number);
      const videos = b.items.filter((i) => i.kind === "VIDEO" && weeks.some((w) => w.id === i.weekId) && studentReady(i));
      return json(200, {
        ...row,
        weeks: weeks.map((w) => ({ number: w.number, title: w.title, ...weekProgress(b, w, sid) })),
        videos: videos.map((v) => {
          const p = b.progress.get(`${sid}|${v.id}`);
          return { itemId: v.id, title: v.title, minutesWatched: Math.round((p?.watchedSeconds ?? 0) / 60), percentWatched: p && v.durationSeconds ? Math.min(100, Math.round((p.watched.size * 1000) / v.durationSeconds)) : 0, done: !!p?.done };
        }),
      });
    }
    if (action === "/announcements" && method === "GET") return json(200, { items: b.announcements.filter((a) => a.offeringId === o.id).sort((a, c) => c.postedAt.localeCompare(a.postedAt)).map((a) => announcementView(u, a)) });
    if (action === "/announcements" && method === "POST") {
      const x = await body<{ title?: string; body?: string; audience?: "ALL" | "INACTIVE" | "STUDENTS"; studentIds?: string[]; email?: boolean }>(ctx.req);
      const fields: Record<string, string> = {};
      if (!x.title?.trim()) fields.title = "Give the announcement a title.";
      else if (x.title.length > 120) fields.title = "Keep the title to 120 characters.";
      if (!x.body?.trim()) fields.body = "Write the message students will read.";
      else if (x.body.length > 5000) fields.body = "Keep the message to 5,000 characters.";
      if (x.audience === "STUDENTS" && !x.studentIds?.length) fields.studentIds = "Choose at least one student.";
      if (Object.keys(fields).length) return invalid(fields);
      const rows = progressRows(u, b, o, demo).rows;
      if (!rows.length) return err(409, "no_students", `No students are registered for ${courseOf(u, o).code} yet. Post again once they register.`);
      const n = x.audience === "INACTIVE" ? rows.filter((r) => r.status === "INACTIVE").length : x.audience === "STUDENTS" ? x.studentIds!.length : o.courseId === "c-csc201" ? 168 : rows.length;
      const a: MAnnouncement = { id: uid(), offeringId: o.id, title: x.title!.trim(), body: x.body!.trim(), author: ctx.staff.fullName, postedAt: now(), editedAt: null, audience: x.audience ?? "ALL", recipients: n, email: x.email !== false };
      b.announcements.push(a);
      return json(201, { ...announcementView(u, a), message: `Sent to ${n} student${n === 1 ? "" : "s"}` });
    }
    if (action === "/weeks" || action === "/announcements") return err(405, "method", "Not allowed.");
  }

  if ((m = path.match(/^\/content\/announcements\/([^/]+)$/)) && method === "PUT") {
    const a = b.announcements.find((x) => x.id === m![1]);
    if (!a) return notFound("that announcement");
    const f = findOffering(a.offeringId);
    if (f.res) return f.res;
    if (a.author !== ctx.staff.fullName && role !== "ODEL_ADMIN") return err(403, "forbidden", "Only the person who posted it or an ODeL admin can edit it.");
    const x = await body<{ title?: string; body?: string }>(ctx.req);
    if (!x.title?.trim() || !x.body?.trim()) return invalid({ ...(x.title?.trim() ? {} : { title: "Give the announcement a title." }), ...(x.body?.trim() ? {} : { body: "Write the message students will read." }) });
    Object.assign(a, { title: x.title.trim(), body: x.body.trim(), editedAt: now() });
    return json(200, announcementView(u, a));
  }

  if ((m = path.match(/^\/content\/weeks\/([^/]+)(\/items|\/uploads|\/order)?$/))) {
    const f = findWeek(m[1]);
    if (f.res) return f.res;
    const w = f.w!;
    if (method !== "GET" && !f.can!.edit) return readOnly();
    const detail = (message?: string) => ({ id: w.id, number: w.number, title: w.title, opensOn: w.opensOn, open: isOpen(w), hidden: w.hidden, note: w.note, releaseLabel: w.hidden ? "Hidden" : w.opensOn ? (isOpen(w) ? `Released ${shortDay(w.opensOn)}` : `Opens ${shortDay(w.opensOn)}`) : "No open date", items: weekItems(b, w.id).map((i) => staffItem(b, i)), ...(message ? { message } : {}) });
    if (!m[2] && method === "GET") return json(200, detail());
    if (!m[2] && method === "PUT") {
      const x = await body<{ title?: string; opensOn?: string | null; note?: string | null; hidden?: boolean }>(ctx.req);
      if (x.title !== undefined && !x.title.trim()) return invalid({ title: "Give the week a title." });
      Object.assign(w, { title: x.title?.trim() ?? w.title, opensOn: x.opensOn === undefined ? w.opensOn : x.opensOn || null, note: x.note === undefined ? w.note : x.note?.trim() || null, hidden: x.hidden ?? w.hidden });
      return json(200, detail(w.hidden ? `Week ${w.number} is hidden from students` : w.opensOn ? `Week ${w.number} now opens ${shortDay(w.opensOn)}` : `Week ${w.number} saved`));
    }
    if (!m[2] && method === "DELETE") {
      const n = weekItems(b, w.id).length;
      if (n) return err(409, "not_empty", `Move or delete this week's ${n} item${n === 1 ? "" : "s"} first.`);
      b.weeks.splice(b.weeks.indexOf(w), 1);
      return noContent();
    }
    if (m[2] === "/order" && method === "PUT") {
      const x = await body<{ itemIds?: string[] }>(ctx.req);
      const items = weekItems(b, w.id);
      const ids = x.itemIds ?? [];
      if (ids.length !== items.length || !items.every((i) => ids.includes(i.id))) return err(400, "order_mismatch", "The page is out of date. Refresh and try again.");
      ids.forEach((id, k) => (b.items.find((i) => i.id === id)!.position = k + 1));
      return json(200, detail());
    }
    if (m[2] === "/items" && method === "POST") {
      const x = await body<{ kind?: string; title?: string; url?: string; note?: string; warnData?: boolean; body?: string }>(ctx.req);
      const fields: Record<string, string> = {};
      if (!x.title?.trim()) fields.title = "Give it a title students will recognise.";
      if (x.kind === "LINK" && !/^https?:\/\/\S+\.\S+/.test(x.url ?? "")) fields.url = "Paste the full address, starting with https://";
      if (x.kind === "PAGE" && !x.body?.trim()) fields.body = "Write the text students will read.";
      if (x.kind !== "LINK" && x.kind !== "PAGE") fields.kind = "Choose a link or a text page.";
      if (Object.keys(fields).length) return invalid(fields);
      const it = add(b, w, { kind: x.kind as ItemKind, title: x.title!.trim(), status: "READY", url: x.url ?? null, note: x.note?.trim() || null, warnData: !!x.warnData, body: x.body ?? null, uploader: ctx.staff.fullName });
      return json(201, staffItem(b, it));
    }
    if (m[2] === "/uploads" && method === "POST") {
      const x = await body<{ fileName?: string; contentType?: string; sizeBytes?: number; title?: string | null }>(ctx.req);
      const name = x.fileName ?? "";
      const ext = name.toLowerCase().split(".").pop() ?? "";
      const kind: ItemKind | null = ["mp4", "mov", "m4v", "webm", "mkv", "avi"].includes(ext) ? "VIDEO" : ["mp3", "m4a", "aac", "ogg", "wav"].includes(ext) ? "AUDIO" : ext === "pdf" ? "PDF" : ["pptx", "ppt", "odp"].includes(ext) ? "SLIDES" : ["docx", "doc", "odt", "rtf"].includes(ext) ? "NOTES" : null;
      if (ext === "key") return err(400, "unsupported_file", "Export Keynote files to PowerPoint or PDF first.");
      if (!kind) return err(400, "unsupported_file", `We cannot use .${ext} files. Upload a video, audio, PDF, PowerPoint or Word file.`);
      const limit = { VIDEO: 2048, AUDIO: 200, PDF: 50, SLIDES: 100, NOTES: 50, LINK: 0, PAGE: 0 }[kind] * MB;
      if ((x.sizeBytes ?? 0) > limit) return err(400, "file_too_large", kind === "VIDEO" ? "Videos can be up to 2 GB. Shorten the video or export it at a lower quality, then try again." : `This file is over ${limit / MB} MB. Make it smaller, then try again.`);
      const base = name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ").trim();
      const it = add(b, w, { kind, title: x.title?.trim() || base.charAt(0).toUpperCase() + base.slice(1), status: "UPLOADING", file: { name, contentType: x.contentType ?? "", sizeBytes: x.sizeBytes ?? 0 }, sizeBytes: x.sizeBytes ?? 0, uploader: ctx.staff.fullName });
      return json(201, { item: staffItem(b, it), upload: ticket(it, { fileName: name, contentType: x.contentType ?? "" }) });
    }
  }

  if ((m = path.match(/^\/content\/items\/([^/]+)(\/[a-z-]+)?$/))) {
    const f = findItem(m[1]);
    if (f.res) return f.res;
    const i = f.i!;
    if (method !== "GET" && !f.can!.edit) return readOnly();
    const action = m[2] ?? "";
    const withMsg = (message: string) => json(200, { ...staffItem(b, i), message });
    if (action === "/uploaded" && method === "POST") {
      i.uploadedAt = now();
      i.status = i.kind === "VIDEO" ? "PROCESSING" : i.kind === "SLIDES" || i.kind === "NOTES" ? "CONVERTING" : "READY";
      i.readyAt = i.status === "READY" ? null : Date.now() + (i.kind === "VIDEO" ? 20_000 : 8_000);
      if (i.kind === "PDF") i.pages = 12;
      return json(200, staffItem(b, i));
    }
    if ((action === "/upload-again" || action === "/replace") && method === "POST") {
      const x = action === "/replace" ? await body<{ fileName?: string; contentType?: string; sizeBytes?: number }>(ctx.req) : { fileName: i.file?.name, contentType: i.file?.contentType, sizeBytes: i.file?.sizeBytes };
      if (action === "/replace") i.file = { name: x.fileName ?? "", contentType: x.contentType ?? "", sizeBytes: x.sizeBytes ?? 0 };
      Object.assign(i, { status: "UPLOADING", failure: null });
      return json(200, { item: staffItem(b, i), upload: ticket(i, { fileName: x.fileName ?? "file", contentType: x.contentType ?? "" }) });
    }
    if (!action && method === "PUT") {
      const x = await body<{ title?: string; url?: string; note?: string; warnData?: boolean; body?: string }>(ctx.req);
      if (x.title !== undefined && !x.title.trim()) return invalid({ title: "Give it a title students will recognise." });
      if (i.kind === "LINK" && x.url !== undefined && !/^https?:\/\/\S+\.\S+/.test(x.url)) return invalid({ url: "Paste the full address, starting with https://" });
      Object.assign(i, { title: x.title?.trim() ?? i.title, url: x.url ?? i.url, note: x.note ?? i.note, warnData: x.warnData ?? i.warnData, body: x.body ?? i.body, updatedAt: now() });
      return json(200, staffItem(b, i));
    }
    if (action === "/hide" && method === "POST") {
      i.hidden = true;
      return withMsg("Hidden from students");
    }
    if (action === "/show" && method === "POST") {
      i.hidden = false;
      return withMsg("Visible to students");
    }
    if (action === "/move" && method === "POST") {
      const x = await body<{ weekId?: string }>(ctx.req);
      const to = b.weeks.find((w) => w.id === x.weekId && w.offeringId === f.o!.id);
      if (!to) return invalid({ weekId: "Choose a week of this course." });
      i.weekId = to.id;
      i.position = weekItems(b, to.id).length + 1;
      weekItems(b, f.w!.id).forEach((x2, k) => (x2.position = k + 1));
      return withMsg(`Moved to Week ${to.number}`);
    }
    if (!action && method === "DELETE") {
      b.items.splice(b.items.indexOf(i), 1);
      weekItems(b, f.w!.id).forEach((x2, k) => (x2.position = k + 1));
      return noContent();
    }
  }
  return notFound();
}

// ---------------------------------------------------------------- profile

function extraOf(b: B3, s: MStudent): MExtra {
  let e = b.extra.get(s.id);
  if (!e) {
    e = {
      address: null,
      nextOfKin: null,
      photoKey: null,
      recovery: null,
      passwordChangedAt: s.activatedAt,
      emailChange: null,
      devices: [{ id: "dev-android", device: "Android phone", ip: "105.112.•.•", signedInAt: new Date(Date.now() - 3 * 86400_000).toISOString() }],
    };
    b.extra.set(s.id, e);
  }
  return e;
}

const maskEmail = (e: string | null) => {
  if (!e) return null;
  const [a, d] = e.split("@");
  return `${a.slice(0, Math.min(8, Math.max(1, a.length - 3)))}•••@${d}`;
};
const maskPhone = (p: string | null) => (p ? `${p.replace(/\s/g, "").slice(0, 4)} *** ${p.replace(/\s/g, "").slice(-4)}` : null);
const fmtPhone = (p: string) => {
  const d = p.replace(/\D/g, "").replace(/^234/, "0");
  return `${d.slice(0, 4)} ${d.slice(4, 7)} ${d.slice(7)}`;
};
const GENDER: Record<string, string> = { M: "Male", F: "Female" };
const FIELD_LABEL: Record<string, string> = { SURNAME: "Surname spelling", FIRST_NAME: "First name spelling", OTHER_NAMES: "Other names", DATE_OF_BIRTH: "Date of birth", GENDER: "Gender" };
const NG_STATES = ["abia", "adamawa", "akwa ibom", "anambra", "bauchi", "bayelsa", "benue", "borno", "cross river", "delta", "ebonyi", "edo", "ekiti", "enugu", "fct", "gombe", "imo", "jigawa", "kaduna", "kano", "katsina", "kebbi", "kogi", "kwara", "lagos", "nasarawa", "niger", "ogun", "ondo", "osun", "oyo", "plateau", "rivers", "sokoto", "taraba", "yobe", "zamfara"];

function profileBody(u: Uni, b: B3, s: MStudent) {
  const e = extraOf(b, s);
  const name = fullName(s);
  const c = u.centres.find((x) => x.code === s.centreCode);
  const prog = u.programmes.find((x) => x.code === s.programmeCode);
  const pending = b.requests.find((r) => r.studentId === s.id && r.kind === "PHOTO" && r.status === "PENDING");
  return {
    id: s.id,
    matricNumber: s.matricNumber,
    fullName: name,
    firstName: s.firstName,
    initials: initials(name),
    surname: s.surname,
    otherNames: s.otherNames,
    dateOfBirth: s.dateOfBirth,
    gender: s.gender,
    programme: { code: s.programmeCode, name: prog?.name ?? s.programmeCode },
    level: s.level,
    levelLabel: `${s.level}L`,
    centre: { code: s.centreCode, name: c?.name ?? s.centreCode, shortName: c?.shortName },
    email: s.email,
    maskedEmail: maskEmail(s.email),
    phone: s.phone,
    maskedPhone: maskPhone(s.phone),
    address: e.address,
    nextOfKin: e.nextOfKin,
    photo: e.photoKey ? { url: `/api/v1/dev/storage/${e.photoKey}`, updatedAt: now() } : null,
    pendingPhoto: pending ? { requestId: pending.id, url: `/api/v1/dev/storage/${pending.photoKey}`, submittedAt: pending.submittedAt } : null,
    openRequests: b.requests.filter((r) => r.studentId === s.id && r.status === "PENDING").map(reqView),
    status: s.status,
    consent: s.consent,
    readOnly: { programme: "Set by the university", centre: "Only the ODeL office can change this" },
  };
}

function reqView(r: MRequest): ProfileRequest {
  const { studentId: _s, proofKey: _p, photoKey: _k, ...rest } = r;
  void _s;
  void _p;
  void _k;
  return rest;
}

function change(b: B3, s: MStudent, field: string, oldValue: string | null, newValue: string | null, source: MChange["source"], by: string, requestId: string | null = null) {
  b.changes.unshift({ studentId: s.id, at: now(), field, fieldLabel: { PHONE: "Phone", EMAIL: "Email", ADDRESS: "Home address", NEXT_OF_KIN: "Next of kin", PHOTO: "Photo", ...FIELD_LABEL }[field] ?? field, oldValue, newValue, source, sourceLabel: source === "STUDENT" ? (field === "EMAIL" ? "By the student (code sent to the new address)" : "By the student") : source === "REQUEST" ? "Approved request" : "By the ODeL office", by: { fullName: by }, requestId });
}

async function profile(ctx: B1Ctx, demo: boolean): Promise<Response> {
  const { path, method, url, uni: u } = ctx;
  const b = b3For(u, demo);
  let m: RegExpMatchArray | null;

  if (method === "POST" && path === "/auth/student/password-reset/recovery") {
    const x = await body<{ login?: string; recoveryCode?: string }>(ctx.req);
    const login = (x.login ?? "").trim().toLowerCase();
    const s = u.students.find((st) => st.matricNumber.toLowerCase() === login || (st.email ?? "").toLowerCase() === login);
    if (!s) return err(404, "not_found", "We could not find that matric number or email. Check it and try again.");
    if (!s.activatedAt && s.status !== "ACTIVE") return err(409, "not_activated", "This account is not active yet. Activate it first.");
    const e = extraOf(b, s);
    if (!e.recovery?.codes.length) return err(409, "no_recovery_codes", `You have no recovery codes. Ask the ODeL office at ${u.centres.find((c) => c.code === s.centreCode)?.name ?? "your study centre"} to check your admission letter and update your email.`);
    const code = (x.recoveryCode ?? "").trim();
    const k = e.recovery.codes.indexOf(code);
    if (k < 0) {
      s.wrongPasswords += 1;
      const left = Math.max(0, 5 - s.wrongPasswords);
      return err(401, "wrong_recovery_code", `That recovery code is not right. ${left} tries left before sign-in pauses for 15 minutes.`, { attemptsLeft: left });
    }
    e.recovery.codes.splice(k, 1);
    e.recovery.left = e.recovery.codes.length;
    const token = uid();
    u.tokens.set(token, { kind: "reset", studentId: s.id, passwordSet: false });
    return json(200, { resetToken: token, expiresInSeconds: 1800, student: { fullName: fullName(s), matricNumber: s.matricNumber }, codesLeft: e.recovery.left });
  }

  const s = u.students.find((x) => x.id === ctx.studentId);
  if (path.startsWith("/me/sessions")) {
    if (!s) return ctx.staff ? json(200, { items: [], summary: "This browser" }) : signedOut();
  }
  if (!s) return ctx.staff ? forbidden() : signedOut();
  const e = extraOf(b, s);
  const name = fullName(s);
  const checkPassword = (pw: string | undefined, field = "password") => {
    if (!pw) return invalid({ [field]: "Enter your password to confirm it is you." });
    if (pw !== s.password) {
      s.wrongPasswords += 1;
      if (s.wrongPasswords >= 5) return err(423, "locked", "Too many wrong passwords. Your account is paused for 15 minutes.");
      const left = 5 - s.wrongPasswords;
      return err(401, "wrong_password", `That password is not right. ${left} tries left before your account pauses for 15 minutes.`, { attemptsLeft: left, fields: { [field]: `That password is not right. ${left} tries left.` } });
    }
    s.wrongPasswords = 0;
    return null;
  };

  if (path === "/student-profile" && method === "GET") return json(200, profileBody(u, b, s));
  if (path === "/student-profile" && method === "PATCH") {
    const x = await body<{ phone?: string; password?: string; address?: MExtra["address"]; nextOfKin?: MExtra["nextOfKin"] }>(ctx.req);
    const fields: Record<string, string> = {};
    if (x.phone !== undefined) {
      const d = x.phone.replace(/[\s-]/g, "");
      if (d && !/^(0[789][01]\d{8}|\+234[789][01]\d{8})$/.test(d)) fields.phone = "Enter a Nigerian mobile number, like 0803 412 4417.";
      else if (d && fmtPhone(d) === s.phone) return err(400, "no_change", "That is already your phone number.");
    }
    if (x.address) {
      if (!x.address.line?.trim() || x.address.line.length > 200) fields["address.line"] = "Enter the house number and street (up to 200 characters).";
      if (!x.address.town?.trim()) fields["address.town"] = "Enter the town or city.";
      if (!NG_STATES.includes((x.address.state ?? "").toLowerCase())) fields["address.state"] = "Choose a state.";
    }
    if (x.nextOfKin) {
      if ((x.nextOfKin.name ?? "").trim().length < 2) fields["nextOfKin.name"] = "Enter their full name.";
      if (!x.nextOfKin.relationship?.trim()) fields["nextOfKin.relationship"] = "Say how they are related to you, like Mother.";
      if (!/^(0[789][01]\d{8}|\+234[789][01]\d{8})$/.test((x.nextOfKin.phone ?? "").replace(/[\s-]/g, ""))) fields["nextOfKin.phone"] = "Enter a Nigerian mobile number, like 0805 111 2233.";
    }
    if (Object.keys(fields).length) return invalid(fields);
    if (x.phone !== undefined) {
      const bad = checkPassword(x.password);
      if (bad) return bad;
      const old = s.phone;
      s.phone = x.phone.trim() ? fmtPhone(x.phone) : null;
      change(b, s, "PHONE", old, s.phone, "STUDENT", name);
    }
    if (x.address !== undefined) {
      const old = e.address;
      e.address = x.address ? { line: x.address.line.trim(), town: x.address.town.trim(), state: x.address.state } : null;
      change(b, s, "ADDRESS", old ? `${old.line}, ${old.town}, ${old.state}` : null, e.address ? `${e.address.line}, ${e.address.town}, ${e.address.state}` : null, "STUDENT", name);
    }
    if (x.nextOfKin !== undefined) {
      const old = e.nextOfKin;
      e.nextOfKin = x.nextOfKin ? { ...x.nextOfKin, phone: fmtPhone(x.nextOfKin.phone) } : null;
      const line = (k: MExtra["nextOfKin"]) => (k ? `${k.name} (${k.relationship}) · ${k.phone}` : null);
      change(b, s, "NEXT_OF_KIN", line(old), line(e.nextOfKin), "STUDENT", name);
    }
    return json(200, profileBody(u, b, s));
  }
  if (path === "/student-profile/uploads" && method === "POST") {
    const x = await body<{ purpose?: string; fileName?: string; contentType?: string; size?: number }>(ctx.req);
    const photo = x.purpose === "PHOTO";
    if (photo && !/^image\/(jpeg|png)$/.test(x.contentType ?? "")) return invalid({ fileName: "Choose a JPG or PNG photo." });
    if (!photo && !/^(image\/(jpeg|png)|application\/pdf)$/.test(x.contentType ?? "")) return invalid({ fileName: "Choose a JPG, PNG or PDF file." });
    if ((x.size ?? 0) > (photo ? 2 : 5) * MB) return invalid({ size: photo ? "The photo is over 2 MB. Choose a smaller one." : "The file is over 5 MB. Scan it at a lower resolution or take a photo." });
    return json(200, uploadTicket(x.fileName ?? "file", x.contentType ?? ""));
  }
  if (path === "/student-profile/photo" && method === "POST") {
    const x = await body<{ key?: string }>(ctx.req);
    if (!x.key || !ctx.uploads.has(x.key)) return invalid({ key: "Upload the photo again." });
    b.requests.filter((r) => r.studentId === s.id && r.kind === "PHOTO" && r.status === "PENDING").forEach((r) => Object.assign(r, { status: "WITHDRAWN", statusLabel: "Withdrawn" }));
    const r: MRequest = { id: uid(), studentId: s.id, kind: "PHOTO", field: null, fieldLabel: "Photo", currentValue: null, requestedValue: null, note: null, proof: null, status: "PENDING", statusLabel: "Waiting for the ODeL office", submittedAt: now(), decision: null, proofKey: null, photoKey: x.key };
    b.requests.unshift(r);
    return json(201, reqView(r));
  }
  if (path === "/student-profile/correction-fields" && method === "GET") {
    return json(200, [
      { key: "SURNAME", label: FIELD_LABEL.SURNAME, current: s.surname },
      { key: "FIRST_NAME", label: FIELD_LABEL.FIRST_NAME, current: s.firstName },
      { key: "OTHER_NAMES", label: FIELD_LABEL.OTHER_NAMES, current: s.otherNames ?? "" },
      { key: "DATE_OF_BIRTH", label: FIELD_LABEL.DATE_OF_BIRTH, current: s.dateOfBirth ?? "" },
      { key: "GENDER", label: FIELD_LABEL.GENDER, current: GENDER[s.gender ?? ""] ?? "" },
    ]);
  }
  if (path === "/student-profile/corrections" && method === "POST") {
    const x = await body<{ field?: string; requestedValue?: string; note?: string; proof?: { key: string; fileName: string; contentType: string; size: number } }>(ctx.req);
    const fields: Record<string, string> = {};
    if (!x.field || !FIELD_LABEL[x.field]) fields.field = "Choose what is wrong.";
    const v = (x.requestedValue ?? "").trim();
    if (x.field === "DATE_OF_BIRTH" && !/^\d{4}-\d{2}-\d{2}$/.test(v)) fields.requestedValue = "Enter the date of birth.";
    else if (x.field === "GENDER" && !["M", "F"].includes(v)) fields.requestedValue = "Choose male or female.";
    else if (x.field && !["DATE_OF_BIRTH", "GENDER", "OTHER_NAMES"].includes(x.field) && !/^[A-Za-z' -]{1,100}$/.test(v)) fields.requestedValue = "Use letters, spaces, hyphens and apostrophes only.";
    if ((x.note ?? "").length > 500) fields.note = "Keep it to 500 characters.";
    if (!x.proof?.key) fields.proof = "Add a document that shows the right spelling (proof is required).";
    else if (!ctx.uploads.has(x.proof.key)) fields.proof = "Upload the file again.";
    if (Object.keys(fields).length) return invalid(fields);
    const current = { SURNAME: s.surname, FIRST_NAME: s.firstName, OTHER_NAMES: s.otherNames ?? "", DATE_OF_BIRTH: s.dateOfBirth ?? "", GENDER: s.gender ?? "" }[x.field as "SURNAME"];
    if (current === v) return err(400, "no_change", "That is what we have on record now.");
    if (b.requests.some((r) => r.studentId === s.id && r.field === x.field && r.status === "PENDING")) return err(409, "request_pending", `You already asked to correct your ${FIELD_LABEL[x.field!].replace(" spelling", "").toLowerCase()}. Wait for the ODeL office, or withdraw that request first.`);
    const p = x.proof!;
    const r: MRequest = { id: uid(), studentId: s.id, kind: "CORRECTION", field: x.field as MRequest["field"], fieldLabel: FIELD_LABEL[x.field!], currentValue: x.field === "GENDER" ? GENDER[current] ?? current : current, requestedValue: x.field === "GENDER" ? GENDER[v] : v, note: x.note?.trim() || null, proof: { fileName: p.fileName, size: p.size, sizeLabel: sizeLabel(p.size), contentType: p.contentType, type: p.contentType === "application/pdf" ? "PDF" : "Image" }, status: "PENDING", statusLabel: "Waiting for the ODeL office", submittedAt: now(), decision: null, proofKey: p.key, photoKey: null };
    b.requests.unshift(r);
    return json(201, reqView(r));
  }
  if (path === "/student-profile/requests" && method === "GET") {
    const mine = b.requests.filter((r) => r.studentId === s.id);
    const st = (url.searchParams.get("status") ?? "").toUpperCase();
    const list = st === "PENDING" ? mine.filter((r) => r.status === "PENDING") : st === "DONE" ? mine.filter((r) => r.status !== "PENDING") : mine;
    const size = url.searchParams.get("size") ? Math.min(Math.max(Number(url.searchParams.get("size")), 1), 100) : null;
    const page = Math.max(Number(url.searchParams.get("page") ?? 0), 0);
    const items = size ? list.slice(page * size, page * size + size) : list;
    const pending = mine.filter((r) => r.status === "PENDING").length;
    return json(200, { items: items.map(reqView), page: size ? page : 0, size: size ?? items.length, total: list.length, counts: { all: mine.length, pending, done: mine.length - pending } });
  }
  if ((m = path.match(/^\/student-profile\/requests\/([^/]+)(\/proof|\/withdraw)?$/))) {
    const r = b.requests.find((x) => x.id === m![1] && x.studentId === s.id);
    if (!r) return notFound("that request");
    if (m[2] === "/proof") return json(200, { url: `/api/v1/dev/storage/${r.proofKey ?? r.photoKey}`, expiresAt: new Date(Date.now() + 300_000).toISOString() });
    if (m[2] === "/withdraw" && method === "POST") {
      if (r.status !== "PENDING") return err(409, "not_pending", "This request was already decided.");
      Object.assign(r, { status: "WITHDRAWN", statusLabel: "Withdrawn" });
      return json(200, reqView(r));
    }
    return json(200, reqView(r));
  }

  if (path === "/me/security" && method === "GET")
    return json(200, { passwordChangedAt: e.passwordChangedAt, recoveryCodes: e.recovery ? { total: e.recovery.total, left: e.recovery.left, createdAt: e.recovery.createdAt } : null, sessions: { count: 1 + e.devices.length, summary: e.devices.length ? `This browser and ${e.devices.length === 1 ? "an Android phone" : `${e.devices.length} other devices`}` : "This browser only" } });
  if (path === "/me/password" && method === "POST") {
    const x = await body<{ currentPassword?: string; newPassword?: string; confirmPassword?: string }>(ctx.req);
    const bad = checkPassword(x.currentPassword, "currentPassword");
    if (bad) return bad;
    const np = x.newPassword ?? "";
    if (np.length < 8 || !/\d/.test(np) || !/[A-Za-z]/.test(np)) return err(400, "weak_password", "Use at least 8 characters with a letter and a number.", { fields: { newPassword: "Use at least 8 characters with a letter and a number." } });
    if (np !== x.confirmPassword) return err(400, "weak_password", "The two passwords do not match.", { fields: { confirmPassword: "The two passwords do not match." } });
    if (np === s.password) return err(400, "same_password", "Your new password must be different from the current one.", { fields: { newPassword: "Your new password must be different from the current one." } });
    s.password = np;
    e.passwordChangedAt = now();
    e.devices = [];
    ctx.endStudentSessions(s.id, true);
    return noContent();
  }
  if (path === "/me/recovery-codes" && method === "GET") return json(200, e.recovery ? { total: e.recovery.total, left: e.recovery.left, createdAt: e.recovery.createdAt, codes: null } : { total: 0, left: 0, createdAt: null, codes: null });
  if (path === "/me/recovery-codes" && method === "POST") {
    const x = await body<{ password?: string }>(ctx.req);
    const bad = checkPassword(x.password);
    if (bad) return bad;
    const codes = Array.from({ length: 8 }, () => `${String(Math.floor(1000 + Math.random() * 9000))}-${String(Math.floor(1000 + Math.random() * 9000))}`);
    e.recovery = { total: 8, left: 8, createdAt: now(), codes };
    return json(200, { total: 8, left: 8, createdAt: e.recovery.createdAt, codes });
  }
  if (path === "/me/sessions" && method === "GET") {
    const items = [{ id: "dev-this", device: "Chrome on Windows", ip: "102.89.•.•", signedInAt: new Date(Date.now() - 3600_000).toISOString(), current: true }, ...e.devices.map((d) => ({ ...d, current: false }))];
    return json(200, { items, summary: e.devices.length ? "This browser and an Android phone" : "This browser only" });
  }
  if (path === "/me/sessions/sign-out-others" && method === "POST") {
    const n = e.devices.length;
    e.devices = [];
    ctx.endStudentSessions(s.id, true);
    return json(200, { signedOut: n });
  }
  if ((m = path.match(/^\/me\/sessions\/([^/]+)$/)) && method === "DELETE") {
    const k = e.devices.findIndex((d) => d.id === m![1]);
    if (k < 0) return notFound("that device");
    e.devices.splice(k, 1);
    return noContent();
  }
  if (path === "/me/email-change" && method === "POST") {
    const x = await body<{ newEmail?: string; password?: string }>(ctx.req);
    const em = (x.newEmail ?? "").trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) return invalid({ newEmail: "Enter an email address, like adeola@gmail.com." });
    if (em === (s.email ?? "").toLowerCase()) return err(400, "same_email", "That is already your email.", { fields: { newEmail: "That is already your email." } });
    if (u.students.some((o) => o.id !== s.id && (o.email ?? "").toLowerCase() === em)) return err(409, "email_taken", "This email is already used by another account. Use a different one.", { fields: { newEmail: "This email is already used by another account. Use a different one." } });
    const bad = checkPassword(x.password);
    if (bad) return bad;
    e.emailChange = { id: uid(), email: em, code: "472913", createdAt: Date.now() };
    return json(200, { changeId: e.emailChange.id, maskedEmail: maskEmail(em), codeSent: true, expiresInSeconds: 900, resendInSeconds: 60, sendsLeftThisHour: 4 });
  }
  if (path === "/me/email-change/resend" && method === "POST") {
    if (!e.emailChange) return err(410, "expired", "This took too long. Start again.");
    return json(200, { changeId: e.emailChange.id, maskedEmail: maskEmail(e.emailChange.email), codeSent: true, expiresInSeconds: 900, resendInSeconds: 60, sendsLeftThisHour: 3 });
  }
  if (path === "/me/email-change/verify" && method === "POST") {
    const x = await body<{ changeId?: string; code?: string }>(ctx.req);
    if (!e.emailChange || e.emailChange.id !== x.changeId) return err(410, "expired", "This took too long. Start again.");
    if (!/^\d{6}$/.test(x.code ?? "") || x.code === "000000") return err(400, "wrong_code", "That code is not right. 2 tries left.", { attemptsLeft: 2 });
    const old = s.email;
    s.email = e.emailChange.email;
    e.emailChange = null;
    change(b, s, "EMAIL", old, s.email, "STUDENT", name);
    return json(200, { email: s.email, maskedEmail: maskEmail(s.email), changedAt: now() });
  }
  return notFound();
}

// ---------------------------------------------------------------- the ODeL office

async function office(ctx: B1Ctx, demo: boolean): Promise<Response> {
  const { path, method, url, uni: u } = ctx;
  const b = b3For(u, demo);
  if (!ctx.staff) return signedOut();
  const role = ctx.staff.role;
  if (role !== "ODEL_ADMIN" && role !== "ODEL_DIRECTOR") return forbidden();
  const studentRef = (sid: string) => {
    const s = u.students.find((x) => x.id === sid)!;
    const c = u.centres.find((x) => x.code === s.centreCode);
    return { id: s.id, matricNumber: s.matricNumber, fullName: fullName(s), centre: c ? { code: c.code, name: c.name, shortName: c.shortName } : null };
  };
  let m: RegExpMatchArray | null;
  if ((m = path.match(/^\/students\/([^/]+)\/profile-changes$/)) && method === "GET") {
    return json(200, page(b.changes.filter((c) => c.studentId === m![1]).map(({ studentId: _x, ...c }) => (void _x, c)), url, 25));
  }
  if (method === "GET" && path === "/students/profile-requests") {
    const status = url.searchParams.get("status") || "PENDING";
    const kind = url.searchParams.get("kind") || "";
    const q = (url.searchParams.get("q") ?? "").toLowerCase();
    let all = b.requests.filter((r) => (status === "ALL" || r.status === status) && (!kind || r.kind === kind));
    if (q) all = all.filter((r) => { const st = studentRef(r.studentId); return st.fullName.toLowerCase().includes(q) || st.matricNumber.toLowerCase().includes(q); });
    all = [...all].sort((a, c) => (status === "PENDING" ? a.submittedAt.localeCompare(c.submittedAt) : c.submittedAt.localeCompare(a.submittedAt)));
    const pending = b.requests.filter((r) => r.status === "PENDING");
    const pg = page(all.map((r) => ({ ...reqView(r), student: studentRef(r.studentId), hasProof: !!r.proofKey })), url, 25);
    return json(200, { ...pg, counts: { pending: pending.length, corrections: pending.filter((r) => r.kind === "CORRECTION").length, photos: pending.filter((r) => r.kind === "PHOTO").length } });
  }
  if ((m = path.match(/^\/students\/profile-requests\/([^/]+)(\/proof|\/approve|\/decline)?$/))) {
    const r = b.requests.find((x) => x.id === m![1]);
    if (!r) return notFound("that request");
    const s = u.students.find((x) => x.id === r.studentId)!;
    const e = extraOf(b, s);
    const detail = () => ({ request: reqView(r), student: studentRef(r.studentId), ...(r.kind === "PHOTO" ? { currentPhotoUrl: e.photoKey ? `/api/v1/dev/storage/${e.photoKey}` : null, newPhotoUrl: `/api/v1/dev/storage/${r.photoKey}` } : {}) });
    if (!m[2] && method === "GET") return json(200, detail());
    if (m[2] === "/proof") return json(200, { url: `/api/v1/dev/storage/${r.proofKey ?? r.photoKey}`, expiresAt: new Date(Date.now() + 300_000).toISOString() });
    if (method === "POST") {
      if (role !== "ODEL_ADMIN") return forbidden();
      if (r.status !== "PENDING") return err(409, "not_pending", `This request was already ${r.status.toLowerCase()}${r.decision ? ` by ${r.decision.by}` : ""}.`);
      const x = await body<{ note?: string | null }>(ctx.req);
      if (m[2] === "/decline") {
        const note = (x.note ?? "").trim();
        if (note.length < 5 || note.length > 500) return invalid({ note: "Write a short note (5 to 500 characters): tell the student what to do next." });
        Object.assign(r, { status: "DECLINED", statusLabel: "Declined", decision: { at: now(), by: ctx.staff.fullName, note } });
        return json(200, detail());
      }
      if (r.kind === "PHOTO") {
        const old = e.photoKey;
        e.photoKey = r.photoKey;
        change(b, s, "PHOTO", old ? "Old photo" : null, "New photo", "REQUEST", ctx.staff.fullName, r.id);
      } else {
        const v = r.requestedValue ?? "";
        const raw = r.field === "GENDER" ? (v === "Male" ? "M" : "F") : v;
        if (r.field === "SURNAME") s.surname = raw;
        if (r.field === "FIRST_NAME") s.firstName = raw;
        if (r.field === "OTHER_NAMES") s.otherNames = raw || null;
        if (r.field === "DATE_OF_BIRTH") s.dateOfBirth = raw;
        if (r.field === "GENDER") s.gender = raw;
        change(b, s, r.field ?? "", r.currentValue ?? null, v, "REQUEST", ctx.staff.fullName, r.id);
      }
      Object.assign(r, { status: "APPROVED", statusLabel: "Approved", decision: { at: now(), by: ctx.staff.fullName, note: x.note?.trim() || null } });
      return json(200, detail());
    }
  }
  return notFound();
}

function seedRequests(u: Uni, b: B3) {
  const mk = (sid: string, field: MRequest["field"], cur: string, want: string, note: string, hours: number) =>
    b.requests.push({ id: uid(), studentId: sid, kind: "CORRECTION", field, fieldLabel: FIELD_LABEL[field ?? ""], currentValue: cur, requestedValue: want, note, proof: { fileName: "birth-certificate.pdf", size: 421888, sizeLabel: "412 KB", contentType: "application/pdf", type: "PDF" }, status: "PENDING", statusLabel: "Waiting for the ODeL office", submittedAt: new Date(Date.now() - hours * 3600_000).toISOString(), decision: null, proofKey: "proof/mock-birth-certificate.pdf", photoKey: null });
  mk("st-1", "SURNAME", "Okafor", "Okafur", "My JAMB letter and birth certificate both say Okafur.", 30);
  mk("st-4", "DATE_OF_BIRTH", "2001-03-02", "2001-02-03", "The day and month were swapped at admission.", 20);
  b.requests.push({ id: uid(), studentId: "st-6", kind: "PHOTO", field: null, fieldLabel: "Photo", currentValue: null, requestedValue: null, note: null, proof: null, status: "PENDING", statusLabel: "Waiting for the ODeL office", submittedAt: new Date(Date.now() - 4 * 3600_000).toISOString(), decision: null, proofKey: null, photoKey: "photos/mock-grace.jpg" });
  void u;
}

// ---------------------------------------------------------------- for the B4 live mock (recordings land in a course week)

/** Adds a ready video to week N of the course's offering this semester (the recording of a live class). */
export function b3AddRecording(u: Uni, demo: boolean, courseId: string, title: string, weekNumber: number) {
  const b = b3For(u, demo);
  const o = offeringFor(b, courseId, SEM);
  const weeks = b.weeks.filter((w) => w.offeringId === o.id).sort((a, c) => a.number - c.number);
  const w = weeks.find((x) => x.number === weekNumber) ?? weeks[weeks.length - 1];
  if (!w) return null;
  const it = add(b, w, { kind: "VIDEO", title: `${title} · recording`, status: "READY", durationSeconds: 3720, sizeBytes: 75 * MB, uploader: "Dr Funmi Bello" });
  return { itemId: it.id, offeringId: o.id, weekNumber: w.number };
}

/** A course video's place (for attaching a hand-uploaded recording). */
export function b3ItemInfo(u: Uni, demo: boolean, itemId: string) {
  const b = b3For(u, demo);
  const i = b.items.find((x) => x.id === itemId);
  const w = i && b.weeks.find((x) => x.id === i.weekId);
  const o = w && b.offerings.find((x) => x.id === w.offeringId);
  if (!i || !w || !o) return null;
  return { itemId: i.id, offeringId: o.id, courseId: o.courseId, weekNumber: w.number, kind: i.kind, status: i.status, hidden: i.hidden, durationSeconds: i.durationSeconds, sizeBytes: i.sizeBytes };
}

/** Hide or show a course item (the recording's Hide from students). */
export function b3SetHidden(u: Uni, demo: boolean, itemId: string, hidden: boolean) {
  const i = b3For(u, demo).items.find((x) => x.id === itemId);
  if (i) i.hidden = hidden;
}
