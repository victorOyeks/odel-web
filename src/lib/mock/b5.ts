// B5 mock (ODEL_MOCK_API=1): exam-service (docs/api-b5-exam.md) and cbt-service (docs/api-b5-cbt.md), in memory per university.
// The demo (Wesley): the CSC 201 bank (four topics, three theory questions, a few awaiting review, one returned), the CSC 201 CBT
// exam published from the locked bank, CSC 203 in draft, GST 201 on paper; CSC 201 sits today at Akure (Room 1, 30 seated,
// Adeola Okafor at A-14 with slip code K7Q-2MX), Lagos (Ikeja) and Ondo; CSC 103 next week needs seats at Akure; six CSC 201
// scripts wait for theory marking. The hall follows the sync rules exactly (sequence numbers, replays, gaps, final).
import type { Uni } from "./b1-data";
import { pdf } from "./b2";
import { body, csvResponse, err, forbidden, invalid, json, noContent, notFound, parseCsv, readUpload, signedOut, uid, uploadTicket, type B1Ctx } from "./b1-util";

const SEM = "sem-2627-1";
const SEM_LABEL = "2026/2027 · 1st semester";
const MIN = 60_000;
const DAY = 86_400_000;
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DIFFS = ["EASY", "MEDIUM", "HARD"] as const;
type Diff = (typeof DIFFS)[number];
type QType = "SINGLE" | "MULTIPLE" | "TRUE_FALSE" | "THEORY";

// ---------------------------------------------------------------- Lagos labels and the mock clock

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
const when = (a: number, b: number) => `${day(a)} · ${time(a)} – ${time(b)}`;
const lagosAt = (date: string, hm: string) => Date.parse(`${date}T${hm}:00+01:00`);
const iso = (t: number) => new Date(t).toISOString();
const ago = (ms: number) => (ms < MIN ? `${Math.max(1, Math.round(ms / 1000))} s ago` : `${Math.round(ms / MIN)} min ago`);
const durLabel = (m: number) => (m % 60 === 0 ? `${m / 60} hour${m === 60 ? "" : "s"}` : m > 60 ? `${Math.floor(m / 60)} hr ${m % 60} min` : `${m} min`);

/** Deterministic random numbers from a string (papers and samples). */
function rng(seed: string) {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 3432918353);
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function shuffled<T>(xs: T[], r: () => number): T[] {
  const a = xs.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
const LETTERS = "ABCDEF";
const CODE_CHARS = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";

// ---------------------------------------------------------------- state

interface MQ {
  id: string;
  bankId: string;
  number: number;
  version: number;
  type: QType;
  text: string;
  options: { id: string; text: string; correct: boolean }[];
  topicId: string;
  difficulty: Diff;
  marks: number;
  markingGuide: { point: string; marks: number }[] | null;
  guideNote: string | null;
  status: "AWAITING_REVIEW" | "RETURNED" | "APPROVED" | "RETIRED";
  reviewComment: string | null;
  reviewedBy: string | null;
  author: { id: string; fullName: string };
  createdAt: number;
  updatedAt: number;
  usedInExams: number;
}
interface MBank {
  id: string;
  courseId: string;
  status: "OPEN" | "LOCKED";
  version: number;
  reviewRequired: boolean;
  topics: { id: string; name: string }[];
  lock: { at: number; by: string; until: string | null } | null;
  lastChange: { by: string; at: number } | null;
}
interface MExam {
  id: string;
  courseId: string;
  mode: "CBT" | "PAPER";
  status: "DRAFT" | "PUBLISHED" | "MARKING" | "MARKED";
  title: string;
  durationMinutes: number;
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
  instructions: string | null;
  rules: { topicId: string; type: QType | null; easy: number; medium: number; hard: number }[];
  theoryIds: string[];
  answerCount: number;
  totalMarks: number;
  printAt: number | null;
  scoresDueOn: string | null;
  paper: { fileName: string; size: number; at: number; by: string } | null;
  paperVersion: number;
  publishedAt: number | null;
  publishedBy: string | null;
  setBy: string;
  candidates: number;
  lecturer: string;
  remindedAt: number;
}
interface MScript {
  id: string;
  examId: string;
  candidate: string;
  studentName: string;
  matric: string;
  answers: Record<string, string>;
  marks: Record<string, { marks: number; points: number[] | null; comment: string | null; by: string; at: number }>;
  objective: number;
}
interface MImport {
  id: string;
  bankId: string;
  fileName: string;
  status: "CHECKED" | "ADDED";
  rows: { row: number; status: "READY" | "NEEDS_FIXING" | "SKIPPED" | "ADDED"; type: string; topic: string; difficulty: string; marks: number | null; text: string; options: string[]; answer: string; markingGuide: string | null; problems: string[] }[];
  added: number;
  at: number;
  by: string;
}
interface MBatch {
  id: string;
  examId: string;
  source: "FILE" | "TYPED";
  fileName: string | null;
  status: "CHECKED" | "CONFIRMED";
  rows: { row: number; matricNumber: string; score: number | null; absent: boolean; status: "READY" | "NEEDS_FIXING" | "SKIPPED"; problems: string[] }[];
  missing: Map<string, { decision: "ABSENT" | "INCOMPLETE" | "SCORE" | null; score: number | null }>;
}
interface MSlot {
  id: string;
  examId: string;
  kind: "REGULAR" | "SPECIAL" | "MAKEUP";
  parentSlotId: string | null;
  status: "DRAFT" | "PUBLISHED" | "CANCELLED";
  startsAt: number;
  centreIds: string[];
  confirmed: Set<string>;
  publishedAt: number | null;
  publishedBy: string | null;
}
interface MSitting {
  id: string;
  slotId: string;
  centreId: string;
  roomId: string;
  hallKey: string;
  status: "SCHEDULED" | "RUNNING" | "PAUSED" | "ENDED";
  startedAt: number | null;
  pausedAt: number | null;
  pausedMs: number;
  pauseReason: string | null;
  endedAt: number | null;
  invigilators: string[];
}
interface MCand {
  id: string;
  slotId: string;
  centreId: string;
  studentId: string;
  fullName: string;
  matric: string;
  eligibility: "ELIGIBLE" | "NOT_PAID" | "NOT_REGISTERED";
  sittingId: string | null;
  seat: string | null;
  slipCode: string | null;
  state: string;
  extraMinutes: number;
  absenceReason: string | null;
  makeupSlotId: string | null;
  movedPausedAt: number | null;
}
interface MAttempt {
  id: string;
  candId: string;
  token: string;
  revoked: Set<string>;
  receipt: string;
  paper: ReturnType<typeof drawPaper> | null;
  events: Map<number, { questionId: string; answer: unknown; flag?: boolean; at: string; rejected: string | null; receivedAt?: number }>;
  /** {@code from}: kept from a removed computer (its id, its seq there, when it was removed); the normal sync clears it. */
  answers: Map<string, { seq: number; answer: unknown; at: string; from?: RemovedFrom }>;
  /** Computers removed while she wrote on them (owner decision of 30 Nov 2026), by the token each still holds. */
  removals?: { token: string; computerId: string; removedAt: number; seqAtRemoval: number }[];
  /** What became of each change a removed computer sent after its removal, by "computerId:seq" (logged once). */
  removedLog?: Map<string, string>;
  /** "Flag for review" per question, the newest flag event wins (never an answer, never marked). */
  flags?: Map<string, { seq: number; flagged: boolean }>;
  received: number[];
  clientLastSeq: number;
  finalSeq: number | null;
  submittedAt: number | null;
  lastContact: number;
  credited: number;
  syncedLate: boolean;
  computerId?: string | null;
}
interface MIncident {
  id: string;
  sittingId: string;
  kind: string;
  seat: string | null;
  candidate: string | null;
  note: string | null;
  at: number;
  by: string;
}
/** A hall computer set up for a room (docs/api-b5-cbt.md §5 "Hall computers"): the browser keeps the secret, the mock keeps it as is. */
interface RemovedFrom {
  computerId: string;
  seq: number;
  removedAt: number;
}
interface MComputer {
  id: string;
  roomId: string;
  secret: string;
  label: string | null;
  enrolledAt: number;
  expiresAt: number;
  lastSeen: number | null;
  removedAt: number | null;
}
interface MSetupCode {
  code: string;
  roomId: string;
  expiresAt: number;
  uses: number;
}
interface B5 {
  computers?: MComputer[];
  setupCodes?: MSetupCode[];
  setupTries?: Map<string, number[]>;
  banks: MBank[];
  qs: MQ[];
  imports: Map<string, MImport>;
  exams: MExam[];
  scripts: MScript[];
  batches: Map<string, MBatch>;
  slots: MSlot[];
  sittings: MSitting[];
  cands: MCand[];
  attempts: MAttempt[];
  incidents: MIncident[];
  outOfOrder: Map<string, string[]>;
  offset: number;
  tries: Map<string, number[]>;
}

const g = globalThis as unknown as { __odelB5?: Map<Uni, B5> };
const now = (b: B5) => Date.now() + b.offset;

const NAMES = [
  "Adeola Okafor", "Tunde Ajayi", "Grace Eze", "Blessing Okoro", "Kemi Adebayo", "Ifeanyi Obi", "Aisha Bello", "Chidi Nwosu", "Musa Ibrahim", "Tolu Akinwale",
  "Ngozi Umeh", "Yusuf Garba", "Funke Olatunji", "Emeka Nnaji", "Zainab Lawal", "Segun Afolabi", "Amaka Obi", "Bola Ogunleye", "Hauwa Sani", "Chinedu Eze",
  "Ruth Bassey", "Kunle Adeniyi", "Hadiza Musa", "Ibrahim Danladi", "Femi Oladipo", "Uche Okonkwo", "Rukayat Bello", "Gbenga Ojo", "Ese Omoregie", "Dayo Fashola",
  "Nkechi Agu", "Tayo Bamidele", "Halima Bello", "Chidinma Okeke",
];
const slipFor = (seed: string) => {
  const r = rng(`slip:${seed}`);
  return Array.from({ length: 6 }, () => CODE_CHARS[Math.floor(r() * CODE_CHARS.length)]).join("");
};
const showCode = (c: string) => `${c.slice(0, 3)}-${c.slice(3)}`;
const normCode = (c: string) => c.toUpperCase().replace(/[^0-9A-Z]/g, "");

// ---------------------------------------------------------------- seed

function seed(u: Uni, demo: boolean): B5 {
  const b: B5 = { banks: [], qs: [], imports: new Map(), exams: [], scripts: [], batches: new Map(), slots: [], sittings: [], cands: [], attempts: [], incidents: [], outOfOrder: new Map(), offset: 0, tries: new Map() };
  if (!demo) return b;
  const course = (code: string) => u.courses.find((c) => c.code === code);
  const csc201 = course("CSC 201");
  if (!csc201) return b;
  const t0 = Date.now() - 20 * DAY;
  const bank: MBank = {
    id: "bank-csc201",
    courseId: csc201.id,
    status: "LOCKED",
    version: 2,
    reviewRequired: true,
    topics: ["Arrays", "Linked lists", "Stacks and queues", "Trees"].map((name, i) => ({ id: `tp-${i + 1}`, name })),
    lock: { at: Date.now() - 2 * DAY, by: "Kayode Ojo", until: ymd(Date.now() + 10 * DAY) },
    lastChange: { by: "Dr Funmi Bello", at: Date.now() - 3 * DAY },
  };
  b.banks.push(bank);
  const stems: Record<string, string[]> = {
    "tp-1": ["What is the index of the first element of an array in most languages?", "Accessing the k-th element of an array takes how long?", "Which operation is slow on an unsorted array?", "An array of 10 integers at 4 bytes each takes how much memory?"],
    "tp-2": ["Which statement about a singly linked list is true?", "Time complexity of inserting at the head of a linked list?", "What does the last node of a singly linked list point to?", "Which list lets you move backwards one node in constant time?"],
    "tp-3": ["A stack is best described as…", "Trace the queue after: enqueue 4, enqueue 7, dequeue. What is at the front?", "Which structure checks balanced brackets best?", "What does pop return on a stack holding 3, 8, 5 (5 on top)?"],
    "tp-4": ["Which traversal visits the root first?", "The height of a balanced binary tree with n nodes grows like…", "In a binary search tree, where is the smallest key?", "How many children can a node of a binary tree have at most?"],
  };
  let n = 100;
  const add = (q: Partial<MQ> & { topicId: string; difficulty: Diff; text: string }) => {
    n += 1;
    const type = q.type ?? "SINGLE";
    const options = type === "THEORY" ? [] : type === "TRUE_FALSE" ? [{ id: "o1", text: "True", correct: true }, { id: "o2", text: "False", correct: false }] : ["The first choice", "The second choice", "The third choice", "The fourth choice"].map((t, i) => ({ id: `o${i + 1}`, text: t, correct: type === "MULTIPLE" ? i < 2 : i === 1 }));
    b.qs.push({
      id: `q-${n}`,
      bankId: bank.id,
      number: n,
      version: 1,
      type,
      options,
      marks: type === "THEORY" ? 15 : 1,
      markingGuide: null,
      guideNote: null,
      status: "APPROVED",
      reviewComment: null,
      reviewedBy: "Kayode Ojo",
      author: { id: "p-bello", fullName: "Dr Funmi Bello" },
      createdAt: t0 + n * MIN,
      updatedAt: t0 + n * MIN,
      usedInExams: 0,
      ...q,
    } as MQ);
  };
  for (const tp of bank.topics) {
    const counts: Record<Diff, number> = { EASY: 7, MEDIUM: 7, HARD: 4 };
    for (const d of DIFFS)
      for (let i = 0; i < counts[d]; i++) {
        const st = stems[tp.id][i % 4];
        const tf = i === 5;
        add({ topicId: tp.id, difficulty: d, text: tf ? `True or false: ${tp.name.toLowerCase()} can be stored in an array (${d.toLowerCase()}).` : i < 4 && d === "EASY" ? st : `${st} (${d.toLowerCase()} · ${i + 1})`, type: tf ? "TRUE_FALSE" : "SINGLE" });
      }
  }
  // Theory, Section B
  add({ topicId: "tp-2", difficulty: "MEDIUM", type: "THEORY", text: "Explain how you would reverse a singly linked list in place. Give the steps and the time and space it needs.", markingGuide: [{ point: "Three pointers: previous, current, next", marks: 5 }, { point: "Correct loop that relinks each node", marks: 6 }, { point: "O(n) time, O(1) space", marks: 4 }] });
  add({ topicId: "tp-3", difficulty: "MEDIUM", type: "THEORY", text: "Show how a stack checks that the brackets in “{[()]}(” are balanced. Trace each step.", markingGuide: [{ point: "Push opening brackets", marks: 3 }, { point: "Check top matches on closing", marks: 4 }, { point: "Empty stack at the end", marks: 3 }, { point: "Worked example", marks: 2 }, { point: "Complexity stated correctly (time and space)", marks: 3 }] });
  add({ topicId: "tp-4", difficulty: "MEDIUM", type: "THEORY", text: "Insert 50, 30, 70, 20, 40 and 60 into an empty binary search tree. Draw the tree and explain each step.", markingGuide: [{ point: "Correct final tree", marks: 8 }, { point: "Each insertion explained", marks: 7 }] });
  add({ topicId: "tp-3", difficulty: "EASY", text: "Which end of a queue does enqueue add to?", status: "AWAITING_REVIEW", reviewedBy: null });
  add({ topicId: "tp-4", difficulty: "HARD", type: "MULTIPLE", text: "Which of these are self-balancing search trees? Choose two.", status: "AWAITING_REVIEW", reviewedBy: null });
  add({ topicId: "tp-3", difficulty: "EASY", text: "A stack is best described as a… (second wording)", status: "RETURNED", reviewComment: "Option C is also true; reword it.", reviewedBy: "Kayode Ojo" });
  const theory = b.qs.filter((q) => q.type === "THEORY").map((q) => q.id);

  const ex = (e: Partial<MExam> & { id: string; courseId: string; mode: "CBT" | "PAPER" }): MExam => ({
    status: "DRAFT",
    title: "First-semester exam",
    durationMinutes: e.mode === "CBT" ? 90 : 120,
    shuffleQuestions: true,
    shuffleOptions: true,
    instructions: e.mode === "CBT" ? "Answer all of Section A and two of Section B." : null,
    rules: [],
    theoryIds: [],
    answerCount: 0,
    totalMarks: 70,
    printAt: null,
    scoresDueOn: null,
    paper: null,
    paperVersion: 0,
    publishedAt: null,
    publishedBy: null,
    setBy: "Kayode Ojo",
    candidates: 34,
    lecturer: "Dr Funmi Bello",
    remindedAt: 0,
    ...e,
  });
  b.exams.push(
    ex({ id: "ex-csc201", courseId: csc201.id, mode: "CBT", status: "MARKING", rules: bank.topics.map((t) => ({ topicId: t.id, type: null, easy: 4, medium: 4, hard: 2 })), theoryIds: theory, answerCount: 2, paperVersion: 1, publishedAt: Date.now() - DAY, publishedBy: "Kayode Ojo", scoresDueOn: ymd(Date.now() + 9 * DAY) }),
  );
  const c203 = course("CSC 203");
  if (c203) {
    b.banks.push({ id: "bank-csc203", courseId: c203.id, status: "OPEN", version: 0, reviewRequired: true, topics: [{ id: "tp-c1", name: "Number systems" }, { id: "tp-c2", name: "The processor" }], lock: null, lastChange: { by: "Dr Musa Lawal", at: Date.now() - 4 * DAY } });
    b.exams.push(ex({ id: "ex-csc203", courseId: c203.id, mode: "CBT", candidates: 21, lecturer: "Dr Musa Lawal" }));
  }
  const gst = course("GST 201");
  if (gst) b.exams.push(ex({ id: "ex-gst201", courseId: gst.id, mode: "PAPER", status: "PUBLISHED", paper: { fileName: "GST201-paper.pdf", size: 348_211, at: Date.now() - 2 * DAY, by: "Kayode Ojo" }, printAt: Date.now() - DAY, paperVersion: 1, publishedAt: Date.now() - 2 * DAY, publishedBy: "Kayode Ojo", scoresDueOn: ymd(Date.now() + 6 * DAY), lecturer: "Dr Grace Ige", candidates: 12 }));
  const c103 = course("CSC 103") ?? course("IFT 101");
  if (c103) b.exams.push(ex({ id: "ex-c103", courseId: c103.id, mode: "CBT", status: "PUBLISHED", paperVersion: 1, publishedAt: Date.now() - DAY, publishedBy: "Kayode Ojo", lecturer: "Dr Tayo Akande", candidates: 12 }));

  // Six CSC 201 scripts waiting for theory marking
  const answersText = [
    "I keep three pointers: prev starts as null, curr at the head. In a loop I save next = curr.next, point curr.next to prev, then move prev and curr one step. When curr is null, prev is the new head. Each node is visited once so it is O(n) time and O(1) extra space.",
    "Read each bracket. An opening bracket is pushed. For a closing bracket I check the top of the stack is the matching opening one and pop it. For {[()]}( the last ( stays on the stack, so the string is not balanced. Time O(n), space O(n).",
    "50 is the root. 30 < 50 goes left, 70 goes right, 20 is left of 30, 40 is right of 30 and 60 is left of 70.",
  ];
  ["C-4471", "C-4472", "C-4475", "C-4480", "C-4483", "C-4490"].forEach((code, i) => {
    const ans: Record<string, string> = {};
    theory.forEach((q, j) => {
      if ((i + j) % 3 !== 2) ans[q] = answersText[j];
    });
    b.scripts.push({ id: `sub-${i + 1}`, examId: "ex-csc201", candidate: code, studentName: NAMES[i + 1], matric: `WU/ODL/24/0${170 + i}`, answers: ans, marks: {}, objective: 22 + ((i * 7) % 17) });
  });

  // ---- the timetable: CSC 201 today at Akure, Lagos and Ondo; CSC 103 next week needs seats at Akure
  const startToday = Math.floor((Date.now() - 15 * MIN) / (5 * MIN)) * 5 * MIN;
  b.slots.push({ id: "slot-csc201", examId: "ex-csc201", kind: "REGULAR", parentSlotId: null, status: "PUBLISHED", startsAt: startToday, centreIds: ["ce-akr", "ce-lag", "ce-ond"], confirmed: new Set(["ce-akr", "ce-lag", "ce-ond"]), publishedAt: Date.now() - 5 * DAY, publishedBy: "Kayode Ojo" });
  const nextWeek = lagosAt(ymd(Date.now() + 7 * DAY), "09:00");
  if (c103) b.slots.push({ id: "slot-c103", examId: "ex-c103", kind: "REGULAR", parentSlotId: null, status: "PUBLISHED", startsAt: nextWeek, centreIds: ["ce-akr"], confirmed: new Set(), publishedAt: Date.now() - DAY, publishedBy: "Kayode Ojo" });
  const roomOf = (centreId: string) => u.rooms.filter((r) => r.centreId === centreId && r.computers > 0).sort((a, z) => a.name.localeCompare(z.name))[0];
  const sitting = (slotId: string, centreId: string, key: string): MSitting => {
    const s: MSitting = { id: `st-${key}`, slotId, centreId, roomId: roomOf(centreId)?.id ?? "", hallKey: `hk-${key}`, status: "SCHEDULED", startedAt: null, pausedAt: null, pausedMs: 0, pauseReason: null, endedAt: null, invigilators: centreId === "ce-akr" ? ["p-inv-1"] : [] };
    b.sittings.push(s);
    return s;
  };
  const akr = sitting("slot-csc201", "ce-akr", "akr-csc201");
  const lag = sitting("slot-csc201", "ce-lag", "lag-csc201");
  const ond = sitting("slot-csc201", "ce-ond", "ond-csc201");
  b.outOfOrder.set(roomOf("ce-akr")?.id ?? "", ["A-27"]);
  // eighteen of Akure Room 1's computers were set up last week (their secrets are on those computers, not here)
  b.computers = Array.from({ length: 18 }, (_, i) => ({ id: `pc-akr-${i + 1}`, roomId: akr.roomId, secret: `demo-${uid()}`, label: `A-${String(i + 1).padStart(2, "0")}`, enrolledAt: Date.now() - 6 * DAY + i * 40_000, expiresAt: Date.now() + 24 * DAY + i * 40_000, lastSeen: Date.now() - DAY, removedAt: null }));
  const cand = (slotId: string, centreId: string, i: number, sit: MSitting | null, seat: string | null, extra: Partial<MCand> = {}): MCand => {
    const stu = u.students[i];
    const fullName = extra.fullName ?? (stu ? `${stu.firstName} ${stu.surname}` : NAMES[i % NAMES.length]);
    const matric = extra.matric ?? stu?.matricNumber ?? `WU/ODL/24/${String(300 + i).padStart(4, "0")}`;
    const c: MCand = { id: `cd-${slotId}-${i}`, slotId, centreId, studentId: stu?.id ?? `stu-x-${i}`, fullName, matric, eligibility: "ELIGIBLE", sittingId: sit?.id ?? null, seat, slipCode: seat ? slipFor(`${slotId}:${matric}`) : null, state: seat ? "SEATED" : "SEAT_TO_FOLLOW", extraMinutes: 0, absenceReason: null, makeupSlotId: null, movedPausedAt: null, ...extra };
    b.cands.push(c);
    return c;
  };
  // Akure: Adeola at A-14 (K7Q-2MX), 29 more
  cand("slot-csc201", "ce-akr", 0, akr, "A-14", { slipCode: "K7Q2MX" });
  let k = 1;
  for (let i = 1; k < 30; i++) {
    const seatNo = k < 14 ? k : k + 1;
    if (seatNo === 27) {
      k++;
      continue;
    }
    cand("slot-csc201", "ce-akr", 100 + i, akr, `A-${String(seatNo).padStart(2, "0")}`, { fullName: NAMES[i % NAMES.length], matric: `WU/ODL/24/${String(160 + i).padStart(4, "0")}`, studentId: `stu-a-${i}` });
    k++;
  }
  cand("slot-csc201", "ce-akr", 200, null, null, { fullName: "Yusuf Garba", matric: "WU/ODL/24/0299", studentId: "stu-a-np", eligibility: "NOT_PAID", state: "NOT_ELIGIBLE" });
  cand("slot-csc201", "ce-ond", 2, ond, "A-01");
  cand("slot-csc201", "ce-lag", 3, lag, "A-01");
  for (let i = 0; i < 12; i++) cand("slot-csc201", "ce-lag", 400 + i, lag, `A-${String(i + 2).padStart(2, "0")}`, { fullName: NAMES[(i + 9) % NAMES.length], matric: `WU/ODL/24/${String(500 + i).padStart(4, "0")}`, studentId: `stu-l-${i}` });
  if (c103) {
    for (let i = 0; i < 12; i++) cand("slot-c103", "ce-akr", 600 + i, null, null, { fullName: NAMES[(i + 4) % NAMES.length], matric: `WU/ODL/25/${String(100 + i).padStart(4, "0")}`, studentId: i === 0 ? (u.students[0]?.id ?? "stu-0") : `stu-c-${i}`, eligibility: i > 9 ? "NOT_PAID" : "ELIGIBLE", state: i > 9 ? "NOT_ELIGIBLE" : "SEAT_TO_FOLLOW" });
  }
  return b;
}

export function b5For(u: Uni, demo: boolean): B5 {
  g.__odelB5 ??= new Map();
  let b = g.__odelB5.get(u);
  if (!b) {
    b = seed(u, demo);
    g.__odelB5.set(u, b);
  }
  return b;
}

// ---------------------------------------------------------------- views: exam-service

const courseRef = (u: Uni, id: string) => {
  const c = u.courses.find((x) => x.id === id);
  return { id, code: c?.code ?? "—", title: c?.title ?? "" };
};
const approvedOf = (b: B5, bankId: string, topicId?: string, type?: QType | null) => {
  const qs = b.qs.filter((q) => q.bankId === bankId && q.status === "APPROVED" && q.type !== "THEORY" && (!topicId || q.topicId === topicId) && (!type || q.type === type));
  return { easy: qs.filter((q) => q.difficulty === "EASY").length, medium: qs.filter((q) => q.difficulty === "MEDIUM").length, hard: qs.filter((q) => q.difficulty === "HARD").length };
};
const typeLabel = (q: MQ) => (q.type === "THEORY" ? `Theory · ${q.marks}` : "Objective");
const STATUS_LABEL: Record<MQ["status"], string> = { AWAITING_REVIEW: "Awaiting review", RETURNED: "Returned", APPROVED: "Approved", RETIRED: "Retired" };

function bankView(ctx: B1Ctx, b: B5, bank: MBank, message?: string) {
  const qs = b.qs.filter((q) => q.bankId === bank.id);
  const live = qs.filter((q) => q.status !== "RETIRED");
  const manage = canManage(ctx);
  const c = courseRef(ctx.uni, bank.courseId);
  const awaiting = qs.filter((q) => q.status === "AWAITING_REVIEW").length;
  return {
    id: bank.id,
    course: c,
    status: bank.status,
    version: bank.version,
    reviewRequired: bank.reviewRequired,
    topics: bank.topics.map((t, i) => ({ id: t.id, name: t.name, position: i + 1, approved: approvedOf(b, bank.id, t.id), total: live.filter((q) => q.topicId === t.id).length })),
    counts: { all: live.length, approved: qs.filter((q) => q.status === "APPROVED").length, awaitingReview: awaiting, returned: qs.filter((q) => q.status === "RETURNED").length, retired: qs.filter((q) => q.status === "RETIRED").length, theory: live.filter((q) => q.type === "THEORY").length },
    lock: bank.lock ? { lockedAt: iso(bank.lock.at), lockedBy: bank.lock.by, until: bank.lock.until, label: `Locked for exam by ${bank.lock.by} · ${day(bank.lock.at).slice(4)}` } : null,
    subtitle: `${live.length} questions · ${bank.topics.length} topics${awaiting ? ` · ${awaiting} awaiting review` : ""}`,
    can: { add: bank.status === "OPEN", review: manage && bank.status === "OPEN", lock: manage, settings: manage && bank.status === "OPEN" },
    ...(message ? { message } : {}),
  };
}
const canManage = (ctx: B1Ctx) => ctx.staff?.role === "EXAM_OFFICER" || ctx.staff?.role === "ODEL_ADMIN";

function questionView(ctx: B1Ctx, b: B5, q: MQ, message?: string) {
  const bank = b.banks.find((x) => x.id === q.bankId)!;
  const open = bank.status === "OPEN";
  return {
    id: q.id,
    bankId: q.bankId,
    number: q.number,
    version: q.version,
    type: q.type,
    text: q.text,
    options: q.options,
    topic: { id: q.topicId, name: bank.topics.find((t) => t.id === q.topicId)?.name ?? "—" },
    difficulty: q.difficulty,
    marks: q.marks,
    markingGuide: q.markingGuide,
    guideNote: q.guideNote,
    status: q.status,
    reviewComment: q.reviewComment,
    reviewedBy: q.reviewedBy,
    reviewedAt: null,
    author: q.author,
    createdAt: iso(q.createdAt),
    updatedAt: iso(q.updatedAt),
    usedInExams: q.usedInExams,
    stats: null,
    can: { edit: open && (canManage(ctx) || q.author.fullName === ctx.staff?.fullName), review: open && canManage(ctx) && q.status === "AWAITING_REVIEW", retire: open },
    ...(message ? { message } : {}),
  };
}

function checkQuestion(bank: MBank, x: Record<string, unknown>): Record<string, string> {
  const f: Record<string, string> = {};
  const type = String(x.type ?? "");
  const text = String(x.text ?? "").trim();
  if (text.length < 3) f.text = "Write the question (at least 3 characters).";
  if (!["SINGLE", "MULTIPLE", "TRUE_FALSE", "THEORY"].includes(type)) f.type = "Choose the question type.";
  if (!bank.topics.some((t) => t.id === x.topicId)) f.topicId = "Choose a topic from the bank's settings.";
  if (!DIFFS.includes(x.difficulty as Diff)) f.difficulty = "Choose easy, medium or hard.";
  const marks = Number(x.marks);
  const opts = (Array.isArray(x.options) ? x.options : []) as { text?: string; correct?: boolean }[];
  const right = opts.filter((o) => o.correct).length;
  if (type === "THEORY") {
    if (!(marks >= 1 && marks <= 100)) f.marks = "Give the question 1 to 100 marks.";
    const guide = (Array.isArray(x.markingGuide) ? x.markingGuide : []) as { marks?: number }[];
    const sum = guide.reduce((a, p) => a + Number(p.marks ?? 0), 0);
    if (guide.length && sum !== marks) f.markingGuide = `The marking guide adds up to ${sum} but the question carries ${marks}.`;
  } else {
    if (!(marks >= 1 && marks <= 10)) f.marks = "Objective questions carry 1 to 10 marks.";
    if (type === "SINGLE") {
      if (opts.length < 2 || opts.length > 6) f.options = "Give 2 to 6 options.";
      else if (right !== 1) f.options = "Mark the correct answer.";
    }
    if (type === "MULTIPLE") {
      if (opts.length < 3 || opts.length > 6) f.options = "Give 3 to 6 options.";
      else if (right < 2) f.options = "Mark at least two correct answers, or make it a single-answer question.";
    }
    if (type === "TRUE_FALSE" && !opts.length && typeof x.answer !== "boolean") f.options = "Choose True or False.";
    if (type !== "TRUE_FALSE" && opts.some((o) => !String(o.text ?? "").trim())) f.options = "Fill in every option, or remove the empty one.";
    if (new Set(opts.map((o) => String(o.text ?? "").trim().toLowerCase())).size !== opts.length && !f.options) f.options = "Two options say the same thing. Make each one different.";
  }
  return f;
}

/** The candidate's (or a sample's) paper: per rule, the wanted counts by difficulty, drawn deterministically; Section B the same for all. */
function drawPaper(b: B5, e: MExam, seedKey: string, staff: boolean) {
  const r = rng(`${e.id}:${seedKey}`);
  const picked: MQ[] = [];
  for (const rule of e.rules)
    for (const d of DIFFS) {
      const want = rule[d.toLowerCase() as "easy"];
      const pool = b.qs.filter((q) => q.bankId === bankOf(b, e)?.id && q.status === "APPROVED" && q.type !== "THEORY" && q.topicId === rule.topicId && q.difficulty === d && (!rule.type || q.type === rule.type));
      picked.push(...shuffled(pool, r).slice(0, want));
    }
  const objective = e.shuffleQuestions ? shuffled(picked, r) : picked;
  const theory = e.theoryIds.map((id) => b.qs.find((q) => q.id === id)).filter((q): q is MQ => !!q);
  const qs = [...objective, ...theory].map((q, i) => {
    const opts = q.type === "THEORY" ? [] : e.shuffleOptions && q.type !== "TRUE_FALSE" ? shuffled(q.options, r) : q.options;
    return {
      questionId: q.id,
      number: i + 1,
      section: q.type === "THEORY" ? "B" : "A",
      type: q.type,
      marks: q.marks,
      text: q.text,
      options: opts.map((o, j) => ({ id: o.id, label: LETTERS[j], text: o.text, ...(staff ? { correct: o.correct, bankLabel: LETTERS[q.options.findIndex((x) => x.id === o.id)] } : {}) })),
      choose: q.type === "THEORY" ? null : q.type === "MULTIPLE" ? q.options.filter((o) => o.correct).length : 1,
      ...(staff ? { topic: b.banks.flatMap((x) => x.topics).find((t) => t.id === q.topicId)?.name, difficulty: q.difficulty, markingGuide: q.markingGuide } : {}),
    };
  });
  const objMarks = objective.reduce((a, q) => a + q.marks, 0);
  return {
    sections: [
      { key: "A", title: `Section A · ${objective.length} objective questions`, answerAll: true },
      ...(theory.length ? [{ key: "B", title: `Section B · theory: answer ${e.answerCount} of ${theory.length}`, answerCount: e.answerCount }] : []),
    ],
    questions: qs,
    totalMarks: objMarks + (theory[0]?.marks ?? 0) * e.answerCount,
    durationMinutes: e.durationMinutes,
  };
}
const bankOf = (b: B5, e: MExam) => b.banks.find((x) => x.courseId === e.courseId);

function examView(ctx: B1Ctx, b: B5, e: MExam, message?: string) {
  const bank = bankOf(b, e);
  const topics = bank?.topics ?? [];
  const problems: { code: string; topicId?: string; topic?: string; difficulty?: Diff; wanted?: number; available?: number; message: string }[] = [];
  const rules = e.rules.map((rule) => {
    const inBank = bank ? approvedOf(b, bank.id, rule.topicId, rule.type) : { easy: 0, medium: 0, hard: 0 };
    const tname = topics.find((t) => t.id === rule.topicId)?.name ?? "—";
    const short: Record<string, number> = {};
    for (const d of DIFFS) {
      const k = d.toLowerCase() as "easy";
      if (rule[k] > inBank[k]) {
        short[k] = inBank[k];
        problems.push({ code: "too_few", topicId: rule.topicId, topic: tname, difficulty: d, wanted: rule[k], available: inBank[k], message: `The bank has only ${inBank[k]} ${k} ${tname} questions; lower the count or add questions.` });
      }
    }
    return { topicId: rule.topicId, topic: tname, type: rule.type, easy: rule.easy, medium: rule.medium, hard: rule.hard, inBank, short, marks: rule.easy + rule.medium + rule.hard };
  });
  const objective = rules.reduce((a, x) => a + x.marks, 0);
  const th = e.theoryIds.map((id) => b.qs.find((q) => q.id === id)).filter((q): q is MQ => !!q);
  const thMarks = (th[0]?.marks ?? 0) * Math.min(e.answerCount, th.length);
  if (e.mode === "CBT" && objective === 0) problems.push({ code: "no_questions", message: "Section A has no questions yet. Add a rule with at least one question." });
  const total = e.mode === "CBT" ? objective + thMarks : e.totalMarks;
  const draft = e.status === "DRAFT";
  return {
    id: e.id,
    course: courseRef(ctx.uni, e.courseId),
    semester: { id: SEM, label: SEM_LABEL },
    mode: e.mode,
    status: e.status,
    title: e.title,
    subtitle: `${e.title} · 2026/2027 · ${e.candidates} candidates`,
    candidates: e.candidates,
    durationMinutes: e.durationMinutes,
    shuffleQuestions: e.shuffleQuestions,
    shuffleOptions: e.shuffleOptions,
    instructions: e.instructions,
    bank: bank ? { id: bank.id, status: bank.status, version: bank.version, label: bank.status === "LOCKED" ? "Locked for exam" : "Open" } : null,
    rules,
    otherTopics: topics.filter((t) => !e.rules.some((x) => x.topicId === t.id)).map((t) => ({ topicId: t.id, topic: t.name, approved: bank ? Object.values(approvedOf(b, bank.id, t.id)).reduce((a, v) => a + v, 0) : 0 })),
    theory: { questions: th.map((q, i) => ({ id: q.id, number: objective + i + 1, text: q.text, topic: topics.find((t) => t.id === q.topicId)?.name ?? "", marks: q.marks })), answerCount: e.answerCount, label: th.length ? `${th.length} shown, answer ${e.answerCount} (${th[0].marks} marks each)` : "No theory questions" },
    totals: { objective, objectiveMarks: objective, theoryShown: th.length, theoryAnswered: Math.min(e.answerCount, th.length), theoryMarks: thMarks, totalMarks: total, label: e.mode === "CBT" ? `${objective} per student${th.length ? ` + ${e.answerCount} of ${th.length} theory` : ""} · ${total} marks` : `Paper · ${e.totalMarks} marks` },
    check: { ok: problems.length === 0, problems },
    paper: e.paper ? { fileName: e.paper.fileName, size: e.paper.size, uploadedAt: iso(e.paper.at), uploadedBy: e.paper.by, printAt: e.printAt ? iso(e.printAt) : null, printLabel: e.printAt ? at(e.printAt) : null } : null,
    totalMarks: total,
    scoresDueOn: e.scoresDueOn,
    paperVersion: e.paperVersion,
    publishedAt: e.publishedAt ? iso(e.publishedAt) : null,
    publishedBy: e.publishedBy,
    setBy: e.setBy,
    papersDrawn: b.attempts.filter((a) => b.cands.find((c) => c.id === a.candId && b.slots.find((s) => s.id === c.slotId)?.examId === e.id)).length,
    submissions: b.scripts.filter((s) => s.examId === e.id).length,
    can: { edit: draft && canManage(ctx), publish: draft && canManage(ctx), unpublish: e.status === "PUBLISHED" && canManage(ctx), mark: e.status === "MARKING", uploadScores: e.mode === "PAPER" && e.status !== "DRAFT" && e.status !== "MARKED" },
    ...(message ? { message } : {}),
  };
}

function markingView(ctx: B1Ctx, b: B5, e: MExam) {
  const scripts = b.scripts.filter((s) => s.examId === e.id);
  const th = e.theoryIds.map((id) => b.qs.find((q) => q.id === id)).filter((q): q is MQ => !!q);
  const ev = examView(ctx, b, e);
  const questions = th.map((q, i) => {
    const answered = scripts.filter((s) => s.answers[q.id]);
    const marked = answered.filter((s) => s.marks[q.id]);
    const avg = marked.length ? Math.round((marked.reduce((a, s) => a + s.marks[q.id].marks, 0) / marked.length) * 10) / 10 : null;
    const title = q.text.split(/[.?]/)[0].slice(0, 48);
    const number = ev.totals.objective + i + 1;
    return { questionId: q.id, number, title, marks: q.marks, answered: answered.length, marked: marked.length, average: avg, label: `Q${number} · ${title} (${q.marks})` };
  });
  const total = questions.reduce((a, q) => a + q.answered, 0);
  const marked = questions.reduce((a, q) => a + q.marked, 0);
  return {
    exam: ev,
    scripts: scripts.length,
    registered: scripts.length + 1,
    absent: 1,
    objective: { status: "MARKED", average: scripts.length ? Math.round((scripts.reduce((a, s) => a + s.objective, 0) / scripts.length) * 10) / 10 : null, max: ev.totals.objectiveMarks },
    theory: { marked, total, perScript: e.answerCount, questions },
    due: e.scoresDueOn,
    dueLabel: e.scoresDueOn ? day(Date.parse(`${e.scoresDueOn}T12:00:00Z`)) : null,
    canComplete: e.status === "MARKING" && marked === total,
    namesShown: e.status === "MARKED",
  };
}

function scriptView(b: B5, e: MExam, q: MQ, s: MScript, number: number) {
  const list = b.scripts.filter((x) => x.examId === e.id && x.answers[q.id]);
  const pos = list.findIndex((x) => x.id === s.id) + 1;
  const m = s.marks[q.id];
  return {
    submissionId: s.id,
    candidate: s.candidate,
    position: pos,
    of: list.length,
    label: `Q${number} · script ${pos} of ${list.length}`,
    question: { id: q.id, number, text: q.text, marks: q.marks, markingGuide: q.markingGuide },
    answer: s.answers[q.id],
    wordCount: s.answers[q.id].split(/\s+/).filter(Boolean).length,
    mark: m ? { marks: m.marks, points: m.points, comment: m.comment, markedBy: m.by, markedAt: iso(m.at) } : null,
  };
}

// ---------------------------------------------------------------- views: cbt-service

const centreRef = (u: Uni, id: string) => {
  const c = u.centres.find((x) => x.id === id);
  return { id, name: c?.name ?? "—", code: c?.code ?? "" };
};
function cbtRooms(u: Uni, b: B5, centreId: string) {
  return u.rooms
    .filter((r) => r.centreId === centreId)
    .sort((a, z) => a.name.localeCompare(z.name))
    .map((r, i) => {
      const ooo = b.outOfOrder.get(r.id) ?? [];
      const count = r.computers || r.seats;
      return { id: r.id, name: r.name, letter: LETTERS[i] ?? "Z", seats: r.seats, computers: r.computers, outOfOrder: ooo, workingSeats: Math.max(0, count - ooo.length) };
    });
}
const runsCbt = (u: Uni, centreId: string) => {
  const c = u.centres.find((x) => x.id === centreId);
  return c?.runsCbt ?? u.rooms.some((r) => r.centreId === centreId && r.computers > 0);
};
const examOfSlot = (b: B5, s: MSlot) => b.exams.find((e) => e.id === s.examId)!;
const endsAtOf = (b: B5, s: MSlot) => s.startsAt + examOfSlot(b, s).durationMinutes * MIN;

function slotView(ctx: B1Ctx, b: B5, s: MSlot, withCentres = true, message?: string) {
  const e = examOfSlot(b, s);
  const cs = b.cands.filter((c) => c.slotId === s.id && c.state !== "MOVED");
  const end = endsAtOf(b, s);
  return {
    id: s.id,
    exam: { id: e.id, title: e.title, mode: e.mode },
    course: courseRef(ctx.uni, e.courseId),
    semesterId: SEM,
    kind: s.kind,
    parentSlotId: s.parentSlotId,
    status: s.status,
    startsAt: iso(s.startsAt),
    endsAt: iso(end),
    durationMinutes: e.durationMinutes,
    date: ymd(s.startsAt),
    startTime: hhmm(s.startsAt),
    label: when(s.startsAt, end),
    lateUntilLabel: time(s.startsAt + 30 * MIN),
    candidates: cs.length,
    seated: cs.filter((c) => c.seat).length,
    notEligible: cs.filter((c) => c.eligibility !== "ELIGIBLE").length,
    absent: cs.filter((c) => c.state === "ABSENT").length,
    submitted: cs.filter((c) => c.state === "SUBMITTED").length,
    ...(withCentres
      ? {
          centres: s.centreIds.map((cid) => {
            const mine = cs.filter((c) => c.centreId === cid);
            return { centre: centreRef(ctx.uni, cid), candidates: mine.length, seated: mine.filter((c) => c.seat).length, seatsConfirmed: s.confirmed.has(cid), sittings: b.sittings.filter((x) => x.slotId === s.id && x.centreId === cid).map((x) => ({ id: x.id, room: ctx.uni.rooms.find((r) => r.id === x.roomId)?.name ?? "", status: x.status })) };
          }),
        }
      : {}),
    publishedAt: s.publishedAt ? iso(s.publishedAt) : null,
    publishedByName: s.publishedBy,
    clash: false,
    ...(message ? { message } : {}),
  };
}

function candView(ctx: B1Ctx, b: B5, c: MCand) {
  const st = b.sittings.find((x) => x.id === c.sittingId);
  return {
    id: c.id,
    student: { id: c.studentId, matricNumber: c.matric, fullName: c.fullName },
    centre: centreRef(ctx.uni, c.centreId),
    sittingId: c.sittingId,
    room: st ? (ctx.uni.rooms.find((r) => r.id === st.roomId)?.name ?? null) : null,
    seat: c.seat,
    eligibility: c.eligibility,
    eligibilityLabel: c.eligibility === "NOT_PAID" ? "Fee not paid" : c.eligibility === "NOT_REGISTERED" ? "Not registered" : null,
    state: liveState(b, c),
    slipIssued: !!c.slipCode && b.slots.find((s) => s.id === c.slotId)?.confirmed.has(c.centreId) === true,
    extraMinutes: c.extraMinutes,
    absenceReason: c.absenceReason,
    makeupSlotId: c.makeupSlotId,
  };
}

const attemptOf = (b: B5, c: MCand) => b.attempts.find((a) => a.candId === c.id);

/** The candidate's clock (server time rules): room start + duration + room pauses + her extra time + credited pauses. */
function clockOf(b: B5, c: MCand) {
  const st = b.sittings.find((x) => x.id === c.sittingId);
  const slot = b.slots.find((s) => s.id === c.slotId)!;
  const e = examOfSlot(b, slot);
  const a = attemptOf(b, c);
  const t = now(b);
  if (!st || !st.startedAt) return { status: "WAITING" as const, startedAt: null, endsAt: null, endsAtLabel: null, remainingSeconds: e.durationMinutes * 60, extraMinutes: c.extraMinutes, pausedReason: null, warning: null };
  const pausedNow = st.status === "PAUSED" && st.pausedAt ? t - st.pausedAt : 0;
  const ends = st.startedAt + e.durationMinutes * MIN + st.pausedMs + pausedNow + c.extraMinutes * MIN + (a?.credited ?? 0) * 1000;
  const endHard = st.endedAt ?? Infinity;
  const remaining = Math.max(0, Math.round((Math.min(ends, endHard) - t) / 1000));
  const status = remaining <= 0 || st.status === "ENDED" ? "ENDED" : st.status === "PAUSED" ? "PAUSED" : "RUNNING";
  return {
    status,
    startedAt: iso(st.startedAt),
    endsAt: iso(Math.min(ends, endHard)),
    endsAtLabel: time(Math.min(ends, endHard)),
    remainingSeconds: remaining,
    extraMinutes: c.extraMinutes,
    pausedReason: status === "PAUSED" ? `${st.pauseReason ?? "Paused"} · the clock is paused for the whole room` : null,
    warning: status === "RUNNING" && remaining <= 300 ? ("FIVE_MINUTES" as const) : null,
  };
}

function liveState(b: B5, c: MCand): string {
  if (["NOT_ELIGIBLE", "ABSENT", "MOVED", "SEAT_TO_FOLLOW"].includes(c.state)) return c.state;
  const a = attemptOf(b, c);
  if (!a) return c.seat ? "SEATED" : "SEAT_TO_FOLLOW";
  if (a.submittedAt) return "SUBMITTED";
  const st = b.sittings.find((x) => x.id === c.sittingId);
  if (st?.status === "ENDED" || clockOf(b, c).status === "ENDED") return "AWAITING_SYNC";
  if (!st?.startedAt) return "SIGNED_IN";
  if (st.status === "PAUSED") return "PAUSED";
  return now(b) - a.lastContact > 60_000 ? "OFFLINE" : "WRITING";
}

function consoleView(ctx: B1Ctx, b: B5, st: MSitting, message?: string) {
  const slot = b.slots.find((s) => s.id === st.slotId)!;
  const cs = b.cands.filter((c) => c.sittingId === st.id && c.state !== "MOVED");
  const room = cbtRooms(ctx.uni, b, st.centreId).find((r) => r.id === st.roomId);
  const t = now(b);
  const seats = cs
    .filter((c) => c.seat)
    .sort((a, z) => (a.seat ?? "").localeCompare(z.seat ?? ""))
    .map((c) => {
      const a = attemptOf(b, c);
      const ck = clockOf(b, c);
      return { seat: c.seat!, candidateId: c.id, fullName: c.fullName, matricNumber: c.matric, state: liveState(b, c), answered: a?.answers.size ?? 0, questions: a?.paper?.questions.length ?? 42, lastSeenLabel: a ? ago(t - a.lastContact) : null, remainingSeconds: ck.status === "WAITING" ? null : ck.remainingSeconds, extraMinutes: c.extraMinutes, note: c.movedPausedAt ? "Moved · sign in at the new seat" : null };
    });
  const states = seats.map((s) => s.state);
  const cnt = (...xs: string[]) => states.filter((s) => xs.includes(s)).length;
  const used = new Set(seats.map((s) => s.seat));
  const total = room ? room.computers || room.seats : 0;
  const allSeats = Array.from({ length: total }, (_, i) => `${room?.letter ?? "A"}-${String(i + 1).padStart(2, "0")}`);
  const notHere = cnt("SEATED");
  const c0 = cs[0];
  return {
    id: st.id,
    slot: slotView(ctx, b, slot, false),
    centre: centreRef(ctx.uni, st.centreId),
    room: room?.name ?? "",
    status: st.status,
    hallLink: `/exam-hall?room=${st.hallKey}`,
    computers: { count: liveComputers(b, st.roomId, t).length, label: countLabel(liveComputers(b, st.roomId, t).length) },
    invigilators: st.invigilators.map((id) => ({ id, fullName: invigilatorName(ctx, id) })),
    clock: c0 ? { ...clockOf(b, { ...c0, extraMinutes: 0 }), extraMinutes: 0 } : null,
    lateUntilLabel: time((st.startedAt ?? slot.startsAt) + 30 * MIN),
    tiles: { expected: seats.length, signedIn: seats.length - notHere - cnt("ABSENT"), writing: cnt("WRITING"), offline: cnt("OFFLINE"), paused: cnt("PAUSED"), submitted: cnt("SUBMITTED"), absent: cnt("ABSENT"), notStarted: notHere, awaitingSync: cnt("AWAITING_SYNC") },
    seats,
    freeSeats: allSeats.filter((x) => !used.has(x) && !(room?.outOfOrder ?? []).includes(x)),
    outOfOrder: room?.outOfOrder ?? [],
    incidents: b.incidents.filter((i) => i.sittingId === st.id).sort((a, z) => z.at - a.at).map(incidentView),
    canEdit: ctx.staff?.role === "INVIGILATOR" || ctx.staff?.role === "CENTRE_COORDINATOR" || ctx.staff?.role === "ODEL_ADMIN",
    startWarning: notHere && st.status === "SCHEDULED" ? `${notHere} not here. They can sign in until ${time(Math.max(t, slot.startsAt) + 30 * MIN)}.` : null,
    ...(message ? { message } : {}),
  };
}
const KIND_LABEL: Record<string, string> = { POWER_CUT: "Power cut", COMPUTER_FAULT: "Computer fault", LATE_ARRIVAL: "Late arrival", MALPRACTICE: "Malpractice", ILLNESS: "Illness", OTHER: "Other", MOVED: "Moved", EXTRA_TIME: "Extra time", PAUSED: "Room paused", RESUMED: "Room resumed" };
const incidentView = (i: MIncident) => ({ id: i.id, kind: i.kind, label: KIND_LABEL[i.kind] ?? i.kind, seat: i.seat, candidate: i.candidate, note: i.note, at: iso(i.at), atLabel: time(i.at), byName: i.by });
const INVIGILATORS: Record<string, string> = { "p-inv-1": "Mr Segun Adeyemi", "p-inv-2": "Mrs Toyin Bakare", "p-ade": "Mrs Bisi Ade" };
const invigilatorName = (ctx: B1Ctx, id: string) => INVIGILATORS[id] ?? ctx.uni.people.find((p) => p.id === id)?.fullName ?? "Invigilator";

function reportView(ctx: B1Ctx, b: B5, st: MSitting) {
  const cs = b.cands.filter((c) => c.sittingId === st.id && c.state !== "MOVED");
  const views = cs.map((c) => ({ c, s: liveState(b, c), a: attemptOf(b, c) }));
  const waiting = views.filter((v) => v.s === "AWAITING_SYNC");
  // questions answered, not saved changes (as cbt-service counts them)
  const answers = views.reduce((n, v) => n + (v.a ? v.a.answers.size : 0), 0);
  const rc = views.reduce((n, v) => {
    const x = removedCounts(v.a);
    return { arrived: n.arrived + x.arrived, kept: n.kept + x.kept, laterAnswer: n.laterAnswer + x.laterAnswer, afterRemoval: n.afterRemoval + x.afterRemoval, otherRefused: n.otherRefused + x.otherRefused };
  }, removedCounts(null));
  return {
    sitting: { id: st.id, centre: centreRef(ctx.uni, st.centreId).name, room: ctx.uni.rooms.find((r) => r.id === st.roomId)?.name ?? "", status: st.status },
    expected: cs.length,
    sat: views.filter((v) => v.a).length,
    submitted: views.filter((v) => v.s === "SUBMITTED").length,
    absent: views.filter((v) => v.s === "ABSENT").map((v) => ({ candidate: candView(ctx, b, v.c), reason: v.c.absenceReason })),
    awaitingSync: waiting.map((v) => ({ seat: v.c.seat ?? "", fullName: v.c.fullName, lastSeenLabel: v.a ? ago(now(b) - v.a.lastContact) : "never" })),
    answersOnServer: answers,
    incidents: b.incidents.filter((i) => i.sittingId === st.id).map(incidentView),
    extraTime: cs.filter((c) => c.extraMinutes).map((c) => ({ seat: c.seat, fullName: c.fullName, minutes: c.extraMinutes })),
    moves: b.incidents.filter((i) => i.sittingId === st.id && i.kind === "MOVED").map(incidentView),
    removedComputers: { ...rc, message: removedMessage(rc) },
    synced: waiting.length === 0,
    message: waiting.length ? `Answers are waiting from ${waiting.length} seat${waiting.length === 1 ? "" : "s"}. They arrive when those computers are back online.` : "Every answer is on the server.",
  };
}

// ---------------------------------------------------------------- the route

export async function b5Route(ctx: B1Ctx, opts: { demo: boolean }): Promise<Response | null> {
  const { path, method, url, uni: u } = ctx;
  if (!path.startsWith("/exam/") && !path.startsWith("/cbt/") && !path.startsWith("/dev/cbt/") && !path.startsWith("/dev/exam/")) return null;
  const b = b5For(u, opts.demo);
  if (path.startsWith("/cbt/hall/")) return hall(ctx, b);
  if (path.startsWith("/dev/cbt/")) return dev(ctx, b);
  if (path.startsWith("/cbt/me/")) return me(ctx, b);
  if (!ctx.staff) return signedOut();
  const role = ctx.staff.role ?? "";
  const readOnly = role === "ODEL_DIRECTOR" || role === "MANAGEMENT";
  if (method !== "GET" && readOnly) return err(403, "read_only", "You can view this but not change it.");
  let m: RegExpMatchArray | null;

  // ======== exam-service
  if (path.startsWith("/exam/")) {
    if (!["EXAM_OFFICER", "ODEL_ADMIN", "LECTURER", "ODEL_DIRECTOR", "MANAGEMENT"].includes(role)) return forbidden();
    if (path === "/exam/banks" && method === "GET") {
      const items = u.courses
        .filter((c) => c.semester === 1 && c.level <= 300)
        .slice(0, 8)
        .map((c) => {
          const bank = b.banks.find((x) => x.courseId === c.id);
          const qs = bank ? b.qs.filter((q) => q.bankId === bank.id && q.status !== "RETIRED") : [];
          return {
            course: { id: c.id, code: c.code, title: c.title },
            bankId: bank?.id ?? null,
            status: bank?.status ?? "NONE",
            questions: qs.length,
            topics: bank?.topics.length ?? 0,
            approved: bank ? approvedOf(b, bank.id) : { easy: 0, medium: 0, hard: 0 },
            awaitingReview: qs.filter((q) => q.status === "AWAITING_REVIEW").length,
            returned: qs.filter((q) => q.status === "RETURNED").length,
            lastChange: bank?.lastChange ? { by: bank.lastChange.by, at: iso(bank.lastChange.at), label: `${bank.lastChange.by} · ${day(bank.lastChange.at).slice(4)}` } : null,
            lockedUntil: bank?.lock?.until ?? null,
            statusLabel: !bank ? "No bank yet" : bank.status === "LOCKED" ? "Locked for exam" : "Open",
            canManage: canManage(ctx),
            canAdd: true,
          };
        });
      return json(200, { items, empty: items.length ? null : "No courses yet. Ask the ODeL office to name you as exam officer on Staffing." });
    }
    if (path === "/exam/banks" && method === "POST") {
      if (!canManage(ctx)) return err(403, "read_only", "Only the exam officer or the ODeL admin creates a question bank.");
      const x = await body<{ courseId?: string; topics?: string[]; reviewRequired?: boolean }>(ctx.req);
      const c = u.courses.find((y) => y.id === x.courseId);
      if (!c) return invalid({ courseId: "Choose a course." });
      if (b.banks.some((y) => y.courseId === c.id)) return err(409, "bank_exists", `${c.code} already has a question bank. Open it from Question banks.`);
      const topics = (x.topics ?? []).map((t) => t.trim()).filter(Boolean);
      if (!topics.length || topics.length > 40 || topics.some((t) => t.length > 60) || new Set(topics.map((t) => t.toLowerCase())).size !== topics.length) return invalid({ topics: "Give 1 to 40 topics, each up to 60 characters and each different." });
      const bank: MBank = { id: uid(), courseId: c.id, status: "OPEN", version: 0, reviewRequired: x.reviewRequired !== false, topics: topics.map((name) => ({ id: uid(), name })), lock: null, lastChange: { by: ctx.staff.fullName, at: Date.now() } };
      b.banks.push(bank);
      return json(201, bankView(ctx, b, bank, `${c.code} question bank created`));
    }
    if (path === "/exam/banks/template.csv") {
      return csvResponse("question-template.csv", [
        ["type", "topic", "difficulty", "marks", "question", "option_a", "option_b", "option_c", "option_d", "option_e", "option_f", "answer", "marking_guide"],
        ["single", "Linked lists", "easy", "1", "Which statement about a singly linked list is true?", "Each node points to the previous node", "Each node points to the next node", "It has a fixed size", "It is stored in one block", "", "", "B", ""],
        ["theory", "Stacks and queues", "medium", "15", "Show how a stack checks that brackets are balanced.", "", "", "", "", "", "", "", "Push opening brackets (5); Check the top matches (5); Empty at the end (5)"],
      ]);
    }
    if ((m = path.match(/^\/exam\/banks\/([^/]+)(\/.*)?$/))) {
      const bank = b.banks.find((x) => x.id === m![1]);
      if (!bank) return notFound("that question bank");
      const rest = m[2] ?? "";
      const code = courseRef(u, bank.courseId).code;
      const locked = () => err(409, "bank_locked", `The ${code} bank is locked for the exam. Ask the exam officer to unlock it.`);
      if (!rest && method === "GET") return json(200, bankView(ctx, b, bank));
      if (rest === "/settings" && method === "PUT") {
        if (!canManage(ctx)) return err(403, "read_only", "You can view this but not change it.");
        if (bank.status === "LOCKED") return locked();
        const x = await body<{ topics?: { id: string | null; name: string }[]; reviewRequired?: boolean }>(ctx.req);
        const topics = (x.topics ?? []).filter((t) => t.name?.trim());
        if (!topics.length) return invalid({ topics: "Keep at least one topic." });
        for (const old of bank.topics)
          if (!topics.some((t) => t.id === old.id)) {
            const used = b.qs.filter((q) => q.bankId === bank.id && q.topicId === old.id && q.status !== "RETIRED").length;
            if (used) return err(409, "topic_in_use", `${old.name} has ${used} questions. Move them to another topic first.`);
          }
        bank.topics = topics.map((t) => ({ id: t.id ?? uid(), name: t.name.trim() }));
        if (typeof x.reviewRequired === "boolean") bank.reviewRequired = x.reviewRequired;
        return json(200, bankView(ctx, b, bank, "Bank settings saved"));
      }
      if (rest === "/lock" && method === "POST") {
        if (!canManage(ctx)) return err(403, "read_only", "Only the exam officer or the ODeL admin locks a bank.");
        const x = await body<{ until?: string | null }>(ctx.req);
        bank.status = "LOCKED";
        bank.version += 1;
        bank.lock = { at: Date.now(), by: ctx.staff.fullName, until: x.until ?? null };
        return json(200, bankView(ctx, b, bank, `${code} bank locked for the exam`));
      }
      if (rest === "/unlock" && method === "POST") {
        if (!canManage(ctx)) return err(403, "read_only", "Only the exam officer or the ODeL admin unlocks a bank.");
        const x = await body<{ reason?: string }>(ctx.req);
        if ((x.reason ?? "").trim().length < 5) return invalid({ reason: "Say why the bank is unlocked (at least 5 characters)." });
        bank.status = "OPEN";
        bank.lock = null;
        return json(200, bankView(ctx, b, bank, `${code} bank unlocked`));
      }
      if (rest === "/questions" && method === "GET") {
        const sp = url.searchParams;
        const status = sp.get("status") ?? "ALL";
        const q = (sp.get("q") ?? "").toLowerCase();
        const all = b.qs.filter((x) => x.bankId === bank.id);
        const items = all
          .filter((x) => (status === "ALL" ? x.status !== "RETIRED" : x.status === status))
          .filter((x) => !sp.get("topicId") || x.topicId === sp.get("topicId"))
          .filter((x) => !sp.get("type") || (sp.get("type") === "OBJECTIVE" ? x.type !== "THEORY" : x.type === sp.get("type")))
          .filter((x) => !sp.get("difficulty") || x.difficulty === sp.get("difficulty"))
          .filter((x) => sp.get("mine") !== "true" || x.author.fullName === ctx.staff!.fullName)
          .filter((x) => !q || x.text.toLowerCase().includes(q) || String(x.number) === q.replace(/^q/, ""))
          .sort((a, z) => z.number - a.number);
        const pg = Math.max(0, Number(sp.get("page") ?? 0));
        const size = Math.min(200, Number(sp.get("size") ?? 50) || 50);
        return json(200, {
          items: items.slice(pg * size, pg * size + size).map((x) => ({ id: x.id, number: x.number, text: x.text, type: x.type, typeLabel: typeLabel(x), topic: { id: x.topicId, name: bank.topics.find((t) => t.id === x.topicId)?.name ?? "—" }, difficulty: x.difficulty, marks: x.marks, status: x.status, statusLabel: STATUS_LABEL[x.status], usedInExams: x.usedInExams, author: x.author.fullName, updatedAt: iso(x.updatedAt) })),
          page: pg,
          size,
          total: items.length,
          counts: { all: all.filter((x) => x.status !== "RETIRED").length, awaitingReview: all.filter((x) => x.status === "AWAITING_REVIEW").length, returned: all.filter((x) => x.status === "RETURNED").length, approved: all.filter((x) => x.status === "APPROVED").length, retired: all.filter((x) => x.status === "RETIRED").length },
        });
      }
      if (rest === "/questions" && method === "POST") {
        if (bank.status === "LOCKED") return locked();
        const x = await body(ctx.req);
        const f = checkQuestion(bank, x);
        if (Object.keys(f).length) return invalid(f);
        const number = Math.max(100, ...b.qs.filter((q) => q.bankId === bank.id).map((q) => q.number)) + 1;
        const q = fromInput({ id: uid(), bankId: bank.id, number, version: 1, author: { id: ctx.staff.id, fullName: ctx.staff.fullName }, createdAt: Date.now(), usedInExams: 0 } as MQ, x, bank.reviewRequired);
        b.qs.push(q);
        bank.lastChange = { by: ctx.staff.fullName, at: Date.now() };
        return json(201, questionView(ctx, b, q, `Question ${number} added · ${q.status === "APPROVED" ? "approved" : "awaiting review"}`));
      }
      if (rest === "/questions/approve" && method === "POST") {
        if (!canManage(ctx)) return err(403, "read_only", "Only the exam officer or the ODeL admin approves questions.");
        if (bank.status === "LOCKED") return locked();
        const x = await body<{ ids?: string[]; all?: boolean }>(ctx.req);
        const list = b.qs.filter((q) => q.bankId === bank.id && q.status === "AWAITING_REVIEW" && (x.all || x.ids?.includes(q.id)));
        list.forEach((q) => {
          q.status = "APPROVED";
          q.reviewedBy = ctx.staff!.fullName;
        });
        return json(200, { approved: list.length, message: `${list.length} question${list.length === 1 ? "" : "s"} approved` });
      }
      if (rest === "/imports/upload-link" && method === "POST") {
        const x = await body<{ fileName?: string }>(ctx.req);
        if (/\.xls$/i.test(x.fileName ?? "")) return invalid({ fileName: "Save the file as .xlsx or CSV and upload that." });
        const t = uploadTicket(x.fileName ?? "questions.csv", "text/csv");
        return json(200, { key: t.key, url: t.uploadUrl, uploadUrl: t.uploadUrl, method: "PUT", headers: t.headers, expiresAt: t.expiresAt });
      }
      if (rest === "/imports" && method === "POST") {
        if (bank.status === "LOCKED") return locked();
        const x = await body<{ key?: string; fileName?: string }>(ctx.req);
        const text = readUpload(ctx, x.key ?? "");
        if (text === null) return invalid({ file: "We could not read the file. Upload it again." });
        const rows = parseCsv(text);
        const head = rows.shift()?.map((h) => h.trim().toLowerCase()) ?? [];
        const col = (r: string[], name: string) => (r[head.indexOf(name)] ?? "").trim();
        const imp: MImport = {
          id: uid(),
          bankId: bank.id,
          fileName: x.fileName ?? "questions.csv",
          status: "CHECKED",
          added: 0,
          at: Date.now(),
          by: ctx.staff.fullName,
          rows: rows.map((r, i) => ({ row: i + 2, status: "READY", type: col(r, "type"), topic: col(r, "topic"), difficulty: col(r, "difficulty"), marks: col(r, "marks") ? Number(col(r, "marks")) : null, text: col(r, "question"), options: ["a", "b", "c", "d", "e", "f"].map((l) => col(r, `option_${l}`)).filter(Boolean), answer: col(r, "answer"), markingGuide: col(r, "marking_guide") || null, problems: [] })),
        };
        imp.rows.forEach((row, i) => checkImportRow(b, bank, imp, row, i));
        b.imports.set(imp.id, imp);
        return json(201, importView(imp, url));
      }
      if ((m = rest.match(/^\/imports\/([^/]+)(\/.*)?$/))) {
        const imp = b.imports.get(m[1]);
        if (!imp || imp.bankId !== bank.id) return notFound("that import");
        const sub = m[2] ?? "";
        if (!sub && method === "GET") return json(200, importView(imp, url));
        let r: RegExpMatchArray | null;
        if ((r = sub.match(/^\/rows\/(\d+)(\/skip)?$/))) {
          const row = imp.rows.find((x) => x.row === Number(r![1]));
          if (!row) return notFound("that row");
          if (r[2]) row.status = "SKIPPED";
          else {
            const x = await body<Record<string, unknown>>(ctx.req);
            Object.assign(row, { type: String(x.type ?? row.type), topic: String(x.topic ?? row.topic), difficulty: String(x.difficulty ?? row.difficulty), marks: x.marks === null || x.marks === "" || x.marks === undefined ? null : Number(x.marks), text: String(x.text ?? row.text), options: Array.isArray(x.options) ? (x.options as string[]).filter(Boolean) : row.options, answer: String(x.answer ?? row.answer), markingGuide: (x.markingGuide as string) || null });
            checkImportRow(b, bank, imp, row, imp.rows.indexOf(row));
          }
          return json(200, importView(imp, url));
        }
        if (sub === "/confirm" && method === "POST") {
          if (imp.status === "ADDED") return err(409, "already_added", "These questions were already added.");
          let number = Math.max(100, ...b.qs.filter((q) => q.bankId === bank.id).map((q) => q.number));
          for (const row of imp.rows.filter((x) => x.status === "READY")) {
            const t = normType(row.type)!;
            const letters = row.answer.toUpperCase().split(/[;,\s]+/).filter(Boolean);
            number += 1;
            b.qs.push({
              id: uid(),
              bankId: bank.id,
              number,
              version: 1,
              type: t,
              text: row.text,
              options: t === "THEORY" ? [] : t === "TRUE_FALSE" ? [{ id: "o1", text: "True", correct: /^t/i.test(row.answer) }, { id: "o2", text: "False", correct: /^f/i.test(row.answer) }] : row.options.map((o, i) => ({ id: `o${i + 1}`, text: o, correct: letters.includes(LETTERS[i]) })),
              topicId: bank.topics.find((x) => x.name.toLowerCase() === row.topic.toLowerCase())!.id,
              difficulty: row.difficulty.toUpperCase() as Diff,
              marks: row.marks ?? 1,
              markingGuide: row.markingGuide ? row.markingGuide.split(";").map((p) => ({ point: p.replace(/\(\d+\)/, "").trim(), marks: Number(p.match(/\((\d+)\)/)?.[1] ?? 0) })) : null,
              guideNote: null,
              status: bank.reviewRequired ? "AWAITING_REVIEW" : "APPROVED",
              reviewComment: null,
              reviewedBy: null,
              author: { id: ctx.staff.id, fullName: ctx.staff.fullName },
              createdAt: Date.now(),
              updatedAt: Date.now(),
              usedInExams: 0,
            });
            row.status = "ADDED";
            imp.added += 1;
          }
          imp.status = "ADDED";
          const v = importView(imp, url);
          return json(200, { ...v, message: `${imp.added} questions added · ${bank.reviewRequired ? "awaiting review" : "approved"}` });
        }
      }
      if ((m = rest.match(/^\/questions\/([^/]+)(\/approve|\/return)?$/))) {
        const q = b.qs.find((x) => x.id === m![1] && x.bankId === bank.id);
        if (!q) return notFound("that question");
        if (!m[2] && method === "GET") return json(200, questionView(ctx, b, q));
        if (method !== "GET" && bank.status === "LOCKED") return locked();
        const nextUp = () => {
          const n = b.qs.filter((x) => x.bankId === bank.id && x.status === "AWAITING_REVIEW").sort((a, z) => a.number - z.number)[0];
          return n ? { id: n.id, number: n.number } : null;
        };
        if (m[2] === "/approve") {
          if (!canManage(ctx)) return err(403, "read_only", "Only the exam officer or the ODeL admin approves questions.");
          q.status = "APPROVED";
          q.reviewedBy = ctx.staff.fullName;
          q.reviewComment = null;
          return json(200, { question: questionView(ctx, b, q, `Question ${q.number} approved`), next: nextUp() });
        }
        if (m[2] === "/return") {
          if (!canManage(ctx)) return err(403, "read_only", "Only the exam officer or the ODeL admin returns questions.");
          const x = await body<{ comment?: string }>(ctx.req);
          if ((x.comment ?? "").trim().length < 5) return invalid({ comment: "Tell the author what to change (at least 5 characters)." });
          q.status = "RETURNED";
          q.reviewComment = x.comment!.trim();
          q.reviewedBy = ctx.staff.fullName;
          return json(200, { question: questionView(ctx, b, q, `Question ${q.number} returned to ${q.author.fullName}`), next: nextUp() });
        }
        if (method === "PUT") {
          const x = await body(ctx.req);
          const f = checkQuestion(bank, x);
          if (Object.keys(f).length) return invalid(f);
          fromInput(q, x, bank.reviewRequired);
          q.version += 1;
          return json(200, questionView(ctx, b, q, `Question ${q.number} saved · ${q.status === "APPROVED" ? "approved" : "awaiting review"}`));
        }
        if (method === "DELETE") {
          if (q.usedInExams) q.status = "RETIRED";
          else b.qs.splice(b.qs.indexOf(q), 1);
          return noContent();
        }
      }
      return null;
    }

    // ---- exams
    if (path === "/exam/exams" && method === "GET") {
      return json(200, {
        semester: { id: SEM, label: SEM_LABEL },
        items: b.exams
          .filter((e) => role !== "LECTURER" || e.lecturer === ctx.staff!.fullName || e.lecturer === "Dr Grace Ige")
          .map((e) => {
            const v = examView(ctx, b, e);
            return {
              id: e.id,
              course: v.course,
              mode: e.mode,
              modeLabel: e.mode === "CBT" ? "CBT at centres" : "Paper at centres",
              questionsLabel: e.mode === "PAPER" ? `Paper · ${e.totalMarks} marks` : v.totals.objective ? `${v.totals.objective}${v.totals.theoryShown ? ` + ${v.totals.theoryShown} theory` : ""}` : "—",
              durationMinutes: e.durationMinutes,
              durationLabel: durLabel(e.durationMinutes),
              candidates: e.candidates,
              setBy: e.setBy,
              lecturer: e.lecturer,
              status: e.status,
              statusLabel: { DRAFT: "Draft", PUBLISHED: "Published", MARKING: "Marking", MARKED: "Marked" }[e.status],
              scoresDueOn: e.scoresDueOn,
              scoresDueLabel: e.scoresDueOn ? day(Date.parse(`${e.scoresDueOn}T12:00:00Z`)) : null,
              marking: { label: e.status === "MARKING" ? "Theory to mark" : e.mode === "PAPER" && e.status === "PUBLISHED" ? "Scores not in" : e.status === "MARKED" ? "Marked" : null },
              action: e.status === "DRAFT" ? "SET_UP" : e.status === "MARKING" ? "MARK_THEORY" : e.mode === "PAPER" && e.status === "PUBLISHED" ? "UPLOAD_SCORES" : "VIEW",
            };
          }),
        courses: u.courses.filter((c) => c.semester === 1 && c.level <= 300 && !b.exams.some((e) => e.courseId === c.id)).slice(0, 10).map((c) => ({ id: c.id, code: c.code, title: c.title, hasExam: false, hasBank: b.banks.some((x) => x.courseId === c.id) })),
      });
    }
    if (path === "/exam/exams" && method === "POST") {
      if (!canManage(ctx)) return err(403, "read_only", "Only the exam officer or the ODeL admin sets an exam.");
      const x = await body<{ courseId?: string; mode?: "CBT" | "PAPER" }>(ctx.req);
      const c = u.courses.find((y) => y.id === x.courseId);
      if (!c) return invalid({ courseId: "Choose a course." });
      if (b.exams.some((e) => e.courseId === c.id)) return err(409, "exam_exists", `${c.code} already has an exam this semester. Open it from Exams.`);
      if (x.mode !== "PAPER" && !b.banks.some((y) => y.courseId === c.id)) return err(409, "no_bank", `${c.code} has no question bank yet. Create it in Question banks first.`);
      const e: MExam = { id: uid(), courseId: c.id, mode: x.mode === "PAPER" ? "PAPER" : "CBT", status: "DRAFT", title: "First-semester exam", durationMinutes: x.mode === "PAPER" ? 120 : 90, shuffleQuestions: true, shuffleOptions: true, instructions: null, rules: [], theoryIds: [], answerCount: 0, totalMarks: 70, printAt: null, scoresDueOn: null, paper: null, paperVersion: 0, publishedAt: null, publishedBy: null, setBy: ctx.staff.fullName, candidates: 24, lecturer: "Dr Funmi Bello", remindedAt: 0 };
      b.exams.push(e);
      return json(201, examView(ctx, b, e, `${c.code} exam created`));
    }
    if (path === "/exam/marking" && method === "GET") {
      const items = b.exams
        .filter((e) => e.status !== "DRAFT")
        .map((e) => {
          const mv = markingView(ctx, b, e);
          return {
            examId: e.id,
            course: courseRef(u, e.courseId),
            mode: e.mode,
            modeLabel: e.mode === "CBT" ? "CBT" : "Paper",
            scripts: e.mode === "CBT" ? mv.scripts : 0,
            objectiveLabel: e.mode === "CBT" ? `${mv.scripts} marked` : null,
            theoryLabel: e.mode === "CBT" && mv.theory.total ? `${mv.theory.marked} of ${mv.theory.total} answers` : null,
            theoryMarked: mv.theory.marked,
            theoryTotal: mv.theory.total,
            paperLabel: e.mode === "PAPER" ? (e.status === "MARKED" ? "Scores in" : `Upload due ${e.scoresDueOn ? day(Date.parse(`${e.scoresDueOn}T12:00:00Z`)).slice(4) : "soon"}`) : null,
            status: e.status,
            statusLabel: e.status === "MARKED" ? "Done" : e.mode === "PAPER" ? `Upload due ${e.scoresDueOn ? day(Date.parse(`${e.scoresDueOn}T12:00:00Z`)).slice(4) : ""}` : e.status === "MARKING" ? "After marking" : "Not sat yet",
            lecturer: e.lecturer,
            canRemind: canManage(ctx) && e.status !== "MARKED",
          };
        });
      const th = items.reduce((a, i) => [a[0] + i.theoryMarked, a[1] + i.theoryTotal], [0, 0]);
      const paper = items.filter((i) => i.mode === "PAPER");
      return json(200, {
        semester: { id: SEM, label: SEM_LABEL },
        cards: { examsSat: items.filter((i) => i.scripts).length, examsScheduled: items.length, objectiveMarkedPercent: 100, objectiveScripts: items.reduce((a, i) => a + i.scripts, 0), theoryMarkedPercent: th[1] ? Math.round((th[0] * 100) / th[1]) : 0, theoryMarked: th[0], theoryTotal: th[1], paperIn: paper.filter((p) => p.status === "MARKED").length, paperTotal: paper.length, paperLecturersToUpload: paper.filter((p) => p.status !== "MARKED").length },
        items,
      });
    }
    if ((m = path.match(/^\/exam\/exams\/([^/]+)(\/.*)?$/))) {
      const e = b.exams.find((x) => x.id === m![1]);
      if (!e) return notFound("that exam");
      const rest = m[2] ?? "";
      const code = courseRef(u, e.courseId).code;
      if (!rest && method === "GET") return json(200, examView(ctx, b, e));
      if (!rest && method === "PUT") {
        if (e.status !== "DRAFT") return err(409, "published", "Unpublish the exam first.");
        const x = await body<Partial<{ title: string; durationMinutes: number; shuffleQuestions: boolean; shuffleOptions: boolean; instructions: string; rules: MExam["rules"]; theory: { questionIds: string[]; answerCount: number }; totalMarks: number; printAt: string | null; scoresDueOn: string | null }>>(ctx.req);
        const f: Record<string, string> = {};
        if (x.durationMinutes !== undefined && !(x.durationMinutes >= 10 && x.durationMinutes <= 360)) f.durationMinutes = "The exam lasts 10 minutes to 6 hours.";
        if (x.rules) {
          const keys = x.rules.map((r) => `${r.topicId}:${r.type ?? ""}`);
          if (new Set(keys).size !== keys.length) f.rules = "A topic can appear once per question type.";
          if (x.rules.some((r) => [r.easy, r.medium, r.hard].some((v) => !(Number.isInteger(v) && v >= 0 && v <= 200)))) f.rules = "Counts are whole numbers from 0 to 200.";
          if (x.rules.reduce((a, r) => a + r.easy + r.medium + r.hard, 0) > 200) f.rules = "At most 200 objective questions per student.";
        }
        if (x.theory && x.theory.questionIds.length && !(x.theory.answerCount >= 1 && x.theory.answerCount <= x.theory.questionIds.length)) f.theory = `Students answer 1 to ${x.theory.questionIds.length} of the theory questions.`;
        if (e.mode === "PAPER" && x.totalMarks !== undefined && !(x.totalMarks >= 1 && x.totalMarks <= 100)) f.totalMarks = "The paper is out of 1 to 100 marks.";
        if (Object.keys(f).length) return invalid(f);
        if (x.title !== undefined) e.title = x.title;
        if (x.durationMinutes !== undefined) e.durationMinutes = x.durationMinutes;
        if (x.shuffleQuestions !== undefined) e.shuffleQuestions = x.shuffleQuestions;
        if (x.shuffleOptions !== undefined) e.shuffleOptions = x.shuffleOptions;
        if (x.instructions !== undefined) e.instructions = x.instructions;
        if (x.rules) e.rules = x.rules.map((r) => ({ topicId: r.topicId, type: r.type ?? null, easy: r.easy, medium: r.medium, hard: r.hard }));
        if (x.theory) {
          e.theoryIds = x.theory.questionIds;
          e.answerCount = x.theory.questionIds.length ? x.theory.answerCount : 0;
        }
        if (x.totalMarks !== undefined) e.totalMarks = x.totalMarks;
        if (x.printAt !== undefined) e.printAt = x.printAt ? Date.parse(x.printAt) : null;
        if (x.scoresDueOn !== undefined) e.scoresDueOn = x.scoresDueOn;
        return json(200, examView(ctx, b, e, "Saved"));
      }
      if (!rest && method === "DELETE") {
        if (e.status !== "DRAFT") return err(409, "published", "Unpublish the exam first.");
        b.exams.splice(b.exams.indexOf(e), 1);
        return noContent();
      }
      if (rest === "/preview" && method === "GET") {
        const sample = Math.max(1, Number(url.searchParams.get("sample") ?? 1) || 1);
        const p = drawPaper(b, e, `sample-${sample}`, true);
        return json(200, { examId: e.id, sample, of: e.candidates, studentLabel: `Sample paper ${sample} of ${e.candidates}`, version: e.paperVersion || 1, checksum: `sha256-${sample}`, durationMinutes: e.durationMinutes, totalMarks: p.totalMarks, sections: p.sections, questions: p.questions });
      }
      if (rest === "/publish" && method === "POST") {
        const v = examView(ctx, b, e);
        if (e.mode === "CBT") {
          if (!v.totals.objective) return err(409, "no_questions", "Section A has no questions yet. Add a rule with at least one question.");
          if (!v.check.ok) return err(409, "too_few_questions", v.check.problems[0]?.message ?? "The bank has too few questions for these rules.", { problems: v.check.problems });
          if (bankOf(b, e)?.status !== "LOCKED") return err(409, "bank_not_locked", `Lock the ${code} bank first, so its questions cannot change before the exam.`);
        } else if (!e.paper || !e.printAt) return err(409, "paper_missing", "Upload the question paper and set when centres may print it.");
        e.status = "PUBLISHED";
        e.paperVersion += 1;
        e.publishedAt = Date.now();
        e.publishedBy = ctx.staff.fullName;
        return json(200, examView(ctx, b, e, `${code} exam published. Schedule its sittings on the exam calendar.`));
      }
      if (rest === "/unpublish" && method === "POST") {
        if (b.attempts.some((a) => b.cands.find((c) => c.id === a.candId && examOfSlot(b, b.slots.find((s) => s.id === c.slotId)!).id === e.id)) || b.scripts.some((s) => s.examId === e.id)) return err(409, "in_use", "Candidates already have this paper. It cannot change now.");
        e.status = "DRAFT";
        return json(200, examView(ctx, b, e, `${code} exam back in draft`));
      }
      if (rest === "/question-paper/upload-link" && method === "POST") {
        const x = await body<{ fileName?: string }>(ctx.req);
        if (!/\.pdf$/i.test(x.fileName ?? "")) return invalid({ fileName: "Upload the question paper as a PDF." });
        const t = uploadTicket(x.fileName!, "application/pdf");
        return json(200, { key: t.key, url: t.uploadUrl, uploadUrl: t.uploadUrl, method: "PUT", headers: { "Content-Type": "application/pdf" }, expiresAt: t.expiresAt });
      }
      if (rest === "/question-paper" && method === "PUT") {
        const x = await body<{ key?: string; fileName?: string }>(ctx.req);
        const f = ctx.uploads.get(x.key ?? "");
        e.paper = { fileName: x.fileName ?? "paper.pdf", size: f?.body.byteLength ?? 0, at: Date.now(), by: ctx.staff.fullName };
        return json(200, examView(ctx, b, e, "Question paper uploaded"));
      }
      if (rest === "/question-paper" && method === "GET") return e.paper ? json(200, { url: `/api/v1/exam/exams/${e.id}/question-paper.pdf`, fileName: e.paper.fileName, expiresAt: iso(Date.now() + 600_000) }) : notFound("the question paper");
      if (rest === "/question-paper.pdf") return pdf(e.paper?.fileName ?? "paper.pdf", [`${code} · ${e.title}`, "Answer all questions.", "1. Explain what makes a business idea worth starting."]);
      if (rest === "/marking" && method === "GET") return json(200, markingView(ctx, b, e));
      if ((m = rest.match(/^\/marking\/questions\/([^/]+)\/(next|scripts\/([^/]+))$/))) {
        const q = b.qs.find((x) => x.id === m![1]);
        if (!q || !e.theoryIds.includes(q.id)) return notFound("that question");
        const number = examView(ctx, b, e).totals.objective + e.theoryIds.indexOf(q.id) + 1;
        const list = b.scripts.filter((s) => s.examId === e.id && s.answers[q.id]);
        if (m[2] === "next") {
          const after = url.searchParams.get("after");
          const i = after ? list.findIndex((s) => s.id === after) : -1;
          const order = [...list.slice(i + 1), ...list.slice(0, i + 1)];
          const next = order.find((s) => !s.marks[q.id]);
          return json(200, { script: next ? scriptView(b, e, q, next, number) : null, message: next ? null : `Every answer to Q${number} is marked.` });
        }
        const s = list.find((x) => x.id === m![3]);
        if (!s) return notFound("that script");
        if (method === "GET") return json(200, scriptView(b, e, q, s, number));
        if (method === "PUT") {
          if (e.status === "MARKED") return err(409, "marking_complete", "Marking is complete; marks can no longer change.");
          const x = await body<{ marks?: number; points?: number[] | null; comment?: string | null }>(ctx.req);
          const mk = Number(x.marks);
          if (!(mk >= 0 && mk <= q.marks && Math.round(mk * 2) === mk * 2)) return invalid({ marks: `Give 0 to ${q.marks} marks (halves allowed).` });
          if (x.points && q.markingGuide) {
            if (x.points.some((p, i) => p < 0 || p > (q.markingGuide![i]?.marks ?? 0))) return invalid({ points: "Each point gets 0 up to its own marks." });
            if (x.points.reduce((a, p) => a + p, 0) !== mk) return invalid({ points: "The points add up to a different total. Check them." });
          }
          if ((x.comment ?? "").length > 1000) return invalid({ comment: "Keep the comment under 1,000 characters." });
          s.marks[q.id] = { marks: mk, points: x.points ?? null, comment: x.comment ?? null, by: ctx.staff.fullName, at: Date.now() };
          const order = [...list.slice(list.indexOf(s) + 1), ...list.slice(0, list.indexOf(s))];
          const next = order.find((y) => !y.marks[q.id]);
          return json(200, { script: scriptView(b, e, q, s, number), next: next ? scriptView(b, e, q, next, number) : null });
        }
      }
      if (rest === "/marking/complete" && method === "POST") {
        if (e.mode === "PAPER") {
          if (![...b.batches.values()].some((x) => x.examId === e.id && x.status === "CONFIRMED")) return err(409, "no_scores", "Upload and confirm the scores first.");
        } else {
          const mv = markingView(ctx, b, e);
          const left = mv.theory.questions.find((q) => q.marked < q.answered);
          if (left) return err(409, "theory_unmarked", `${left.answered - left.marked} answers to Q${left.number} are not marked yet.`);
        }
        e.status = "MARKED";
        return json(200, examView(ctx, b, e, `${code} marking complete. The exam officer has been told.`));
      }
      if (rest === "/remind" && method === "POST") {
        if (Date.now() - e.remindedAt < 3600_000) return err(429, "too_soon", `${e.lecturer} was reminded less than an hour ago. Try again later.`);
        e.remindedAt = Date.now();
        return json(200, { message: `${e.lecturer} reminded` });
      }
      if (rest === "/results" || rest === "/results.csv") {
        const items = b.scripts
          .filter((s) => s.examId === e.id)
          .map((s) => {
            const th = Object.values(s.marks).map((x) => x.marks).sort((a, z) => z - a).slice(0, e.answerCount).reduce((a, v) => a + v, 0);
            const waiting = e.theoryIds.some((q) => s.answers[q] && !s.marks[q]);
            return { studentId: s.id, matricNumber: s.matric, fullName: s.studentName, centre: "Akure", status: waiting ? "AWAITING_THEORY" : "SCORED", objective: s.objective, theory: waiting ? null : th, score: waiting ? null : s.objective + th, maxScore: 70, source: "CBT", final: e.status === "MARKED" };
          });
        if (rest === "/results.csv") return csvResponse(`${code.replace(/\s/g, "")}-results.csv`, [["matric_number", "full_name", "centre", "status", "objective", "theory", "score", "max_score"], ...items.map((i) => [i.matricNumber, i.fullName, i.centre, i.status, i.objective, i.theory, i.score, i.maxScore])]);
        return json(200, { items, counts: { all: items.length } });
      }
      // ---- paper scores
      const regs = paperClass(u, e);
      if (rest === "/score-sheet.csv") return csvResponse(`${code.replace(/\s/g, "")}-score-sheet.csv`, [["matric_number", "full_name", "centre", "score"], ...regs.map((s) => [s.matric, s.fullName, s.centre, ""])]);
      if (rest === "/scores/upload-link" && method === "POST") {
        const x = await body<{ fileName?: string }>(ctx.req);
        const t = uploadTicket(x.fileName ?? "scores.csv", "text/csv");
        return json(200, { key: t.key, url: t.uploadUrl, uploadUrl: t.uploadUrl, method: "PUT", headers: t.headers, expiresAt: t.expiresAt });
      }
      if (rest === "/scores/check" && method === "POST") {
        const x = await body<{ key?: string; fileName?: string; rows?: { matricNumber: string; score: number | null; absent?: boolean }[] }>(ctx.req);
        let rows: MBatch["rows"];
        if (x.key) {
          const text = readUpload(ctx, x.key);
          if (text === null) return invalid({ file: "We could not read the file. Upload it again." });
          const all = parseCsv(text);
          const head = all.shift()?.map((h) => h.trim().toLowerCase()) ?? [];
          const mi = head.findIndex((h) => h.includes("matric"));
          const si = head.findIndex((h) => h.includes("score"));
          if (mi < 0 || si < 0) return invalid({ file: "The sheet needs a matric_number column and a score column. Download the sheet and fill it in." });
          rows = all.map((r, i) => {
            const raw = (r[si] ?? "").trim();
            return { row: i + 2, matricNumber: (r[mi] ?? "").trim(), score: raw === "" || /^abs/i.test(raw) ? null : Number(raw), absent: /^abs/i.test(raw), status: "READY", problems: [] };
          });
        } else rows = (x.rows ?? []).map((r, i) => ({ row: i + 1, matricNumber: r.matricNumber, score: r.score, absent: !!r.absent, status: "READY", problems: [] }));
        const batch: MBatch = { id: uid(), examId: e.id, source: x.key ? "FILE" : "TYPED", fileName: x.fileName ?? null, status: "CHECKED", rows, missing: new Map() };
        checkScores(batch, regs, e.totalMarks, code);
        b.batches.set(batch.id, batch);
        return json(201, batchView(batch, regs, e.totalMarks, url));
      }
      if ((m = rest.match(/^\/scores\/batches\/([^/]+)(\/.*)?$/))) {
        const batch = b.batches.get(m[1]);
        if (!batch || batch.examId !== e.id) return notFound("that score check");
        const sub = m[2] ?? "";
        let r: RegExpMatchArray | null;
        if (!sub && method === "GET") return json(200, batchView(batch, regs, e.totalMarks, url));
        if ((r = sub.match(/^\/rows\/(\d+)(\/skip)?$/))) {
          const row = batch.rows.find((x) => x.row === Number(r![1]));
          if (!row) return notFound("that row");
          if (r[2]) row.status = "SKIPPED";
          else {
            const x = await body<{ matricNumber?: string; score?: number | null; absent?: boolean }>(ctx.req);
            row.matricNumber = x.matricNumber ?? row.matricNumber;
            row.score = x.score === undefined ? row.score : x.score;
            row.absent = !!x.absent;
            row.status = "READY";
          }
          checkScores(batch, regs, e.totalMarks, code);
          return json(200, batchView(batch, regs, e.totalMarks, url));
        }
        if ((r = sub.match(/^\/missing\/([^/]+)$/)) && method === "PUT") {
          const x = await body<{ decision?: "ABSENT" | "INCOMPLETE" | "SCORE"; score?: number | null }>(ctx.req);
          if (x.decision === "SCORE" && !(Number(x.score) >= 0 && Number(x.score) <= e.totalMarks)) return invalid({ score: `Give a score from 0 to ${e.totalMarks}.` });
          batch.missing.set(r[1], { decision: x.decision ?? null, score: x.decision === "SCORE" ? Number(x.score) : null });
          return json(200, batchView(batch, regs, e.totalMarks, url));
        }
        if (sub === "/confirm" && method === "POST") {
          const v = batchView(batch, regs, e.totalMarks, url);
          const undecided = v.missing.filter((s) => !s.decision).length;
          if (undecided) return err(409, "missing_undecided", `Choose absent, incomplete or a score for ${undecided} student${undecided === 1 ? "" : "s"}.`);
          batch.status = "CONFIRMED";
          if (e.status === "PUBLISHED") e.status = "MARKING";
          const ready = batch.rows.filter((x) => x.status === "READY");
          const added = ready.filter((x) => !x.absent).length + v.missing.filter((s) => s.decision === "SCORE").length;
          const absent = ready.filter((x) => x.absent).length + v.missing.filter((s) => s.decision === "ABSENT").length;
          const incomplete = v.missing.filter((s) => s.decision === "INCOMPLETE").length;
          return json(200, { added, absent, incomplete, skipped: batch.rows.filter((x) => x.status !== "READY").length, registered: regs.length, message: `${added} scores added · ${absent} absent · ${incomplete} incomplete` });
        }
      }
    }
    return null;
  }

  // ======== cbt-service (staff)
  const coordinatorish = role === "CENTRE_COORDINATOR" || role === "INVIGILATOR";
  const myCentres = coordinatorish ? ["ce-akr"] : u.centres.map((c) => c.id);
  const notMine = (cid: string) => err(403, "not_your_centre", `This sitting is at ${centreRef(u, cid).name}. You can only run sittings at your own centre.`);
  if (path === "/cbt/centres" && method === "GET") {
    return json(200, { items: u.centres.filter((c) => myCentres.includes(c.id)).map((c) => ({ id: c.id, name: c.name, code: c.code, runsCbt: runsCbt(u, c.id), rooms: cbtRooms(u, b, c.id), workingSeats: cbtRooms(u, b, c.id).reduce((a, r) => a + r.workingSeats, 0), students: u.students.filter((s) => s.centreCode === c.code).length + 30 })) });
  }
  if ((m = path.match(/^\/cbt\/rooms\/([^/]+)\/out-of-order$/)) && method === "PUT") {
    const room = cbtRooms(u, b, u.rooms.find((r) => r.id === m![1])?.centreId ?? "").find((r) => r.id === m![1]);
    if (!room) return notFound("that room");
    const x = await body<{ seats?: string[] }>(ctx.req);
    const max = room.computers || room.seats;
    for (const s of x.seats ?? []) {
      const mm = s.toUpperCase().match(/^([A-Z])-(\d{1,3})$/);
      if (!mm || mm[1] !== room.letter || Number(mm[2]) < 1 || Number(mm[2]) > max) return invalid({ seats: `${s} is not a seat in ${room.name} (${room.letter}-01 to ${room.letter}-${String(max).padStart(2, "0")}).` });
      const taken = b.cands.find((c) => c.seat === s.toUpperCase() && b.sittings.find((st) => st.id === c.sittingId && st.roomId === room.id && st.status !== "ENDED"));
      if (taken) return err(409, "seat_in_use", `${s.toUpperCase()} is given to ${taken.fullName} for ${courseRef(u, examOfSlot(b, b.slots.find((sl) => sl.id === taken.slotId)!).courseId).code}. Move them first.`);
    }
    b.outOfOrder.set(room.id, (x.seats ?? []).map((s) => s.toUpperCase()));
    return json(200, cbtRooms(u, b, u.rooms.find((r) => r.id === room.id)!.centreId).find((r) => r.id === room.id));
  }
  if (path === "/cbt/exams" && method === "GET") {
    return json(200, { items: b.exams.filter((e) => e.status !== "DRAFT").map((e) => ({ id: e.id, course: courseRef(u, e.courseId), semesterId: SEM, mode: e.mode, durationMinutes: e.durationMinutes, title: e.title, status: e.status, slots: b.slots.filter((s) => s.examId === e.id).map((s) => ({ id: s.id, label: at(s.startsAt), kind: s.kind, status: s.status })), candidates: e.candidates })) });
  }
  if ((path === "/cbt/slots/check" || path === "/cbt/slots") && method === "POST") {
    if (!(role === "EXAM_OFFICER" || role === "ODEL_ADMIN")) return forbidden();
    const x = await body<{ examId?: string; date?: string; startTime?: string; centreIds?: string[] | null; kind?: string; overflow?: { date: string; startTime: string } | null; clashSlot?: { date: string; startTime: string } | null; candidateIds?: string[] }>(ctx.req);
    const e = b.exams.find((y) => y.id === x.examId);
    const f: Record<string, string> = {};
    if (!e) f.examId = "Choose a published exam.";
    if (!/^\d{4}-\d{2}-\d{2}$/.test(x.date ?? "")) f.date = "Choose the date.";
    if (!/^\d{2}:\d{2}$/.test(x.startTime ?? "")) f.startTime = "Choose the start time.";
    if (Object.keys(f).length) return invalid(f);
    const start = lagosAt(x.date!, x.startTime!);
    if (start < now(b)) return invalid({ date: "That time has passed. Choose a later date or time." });
    const plan = planFor(ctx, b, e!, start, x.centreIds ?? null, x.kind === "MAKEUP" ? (x.candidateIds ?? []).length : null);
    if (path === "/cbt/slots/check") return json(200, plan);
    const short = plan.centres.some((c) => c.shortBy > 0);
    if (short && !x.overflow) return err(409, "over_capacity", plan.problems[0], { plan });
    if (plan.clashCount && !x.clashSlot) return err(409, "clash", `${plan.clashCount} students have another exam at this time. Move them to a special slot.`, { plan, ...plan });
    const slot: MSlot = { id: uid(), examId: e!.id, kind: (x.kind as MSlot["kind"]) ?? "REGULAR", parentSlotId: null, status: "DRAFT", startsAt: start, centreIds: plan.centres.map((c) => c.centre.id), confirmed: new Set(), publishedAt: null, publishedBy: null };
    b.slots.push(slot);
    const created = [slot];
    let special = 0;
    if (x.kind === "MAKEUP") {
      for (const cid of x.candidateIds ?? []) {
        const old = b.cands.find((c) => c.id === cid);
        if (!old) continue;
        old.makeupSlotId = slot.id;
        if (!slot.centreIds.includes(old.centreId)) slot.centreIds.push(old.centreId);
        b.cands.push({ ...old, id: uid(), slotId: slot.id, sittingId: null, seat: null, slipCode: null, state: "SEAT_TO_FOLLOW", extraMinutes: 0, absenceReason: null, makeupSlotId: null, movedPausedAt: null });
      }
    } else {
      for (const pc of plan.centres) {
        const n = Math.min(pc.candidates, pc.workingSeats);
        for (let i = 0; i < pc.candidates; i++) {
          const over = i >= n;
          b.cands.push({ id: uid(), slotId: slot.id, centreId: pc.centre.id, studentId: `stu-${slot.id}-${i}`, fullName: NAMES[(i + 3) % NAMES.length], matric: `WU/ODL/24/${String(700 + i).padStart(4, "0")}`, eligibility: i % 15 === 14 ? "NOT_PAID" : "ELIGIBLE", sittingId: null, seat: null, slipCode: null, state: i % 15 === 14 ? "NOT_ELIGIBLE" : "SEAT_TO_FOLLOW", extraMinutes: 0, absenceReason: null, makeupSlotId: null, movedPausedAt: null });
          if (over) special++;
        }
      }
      if (x.overflow && special) {
        const sp: MSlot = { ...slot, id: uid(), kind: "SPECIAL", parentSlotId: slot.id, startsAt: lagosAt(x.overflow.date, x.overflow.startTime), confirmed: new Set() };
        b.slots.push(sp);
        created.push(sp);
      }
    }
    const code = courseRef(u, e!.courseId).code;
    return json(201, { slot: slotView(ctx, b, slot), created: created.map((s) => slotView(ctx, b, s, false)), message: `${code} timetabled at ${slot.centreIds.length} centre${slot.centreIds.length === 1 ? "" : "s"} · ${plan.candidates} candidates${special ? ` · ${special} in a special slot` : ""}` });
  }
  if (path === "/cbt/slots" && method === "GET") {
    const examId = url.searchParams.get("examId");
    return json(200, { items: b.slots.filter((s) => !examId || s.examId === examId).sort((a, z) => a.startsAt - z.startsAt).map((s) => slotView(ctx, b, s, false)) });
  }
  if ((m = path.match(/^\/cbt\/slots\/([^/]+)(\/.*)?$/))) {
    const s = b.slots.find((x) => x.id === m![1]);
    if (!s) return notFound("that sitting");
    const rest = m[2] ?? "";
    const started = () => b.sittings.some((st) => st.slotId === s.id && st.startedAt);
    if (!rest && method === "GET") return json(200, slotView(ctx, b, s));
    if (!rest && method === "PATCH") {
      if (started()) return err(409, "started", "This sitting has started. It cannot move now.");
      const x = await body<{ date?: string; startTime?: string }>(ctx.req);
      if (!x.date || !x.startTime) return invalid({ date: "Choose the new date and time." });
      s.startsAt = lagosAt(x.date, x.startTime);
      const n = b.cands.filter((c) => c.slotId === s.id).length;
      return json(200, slotView(ctx, b, s, true, s.status === "PUBLISHED" ? `Moved · ${n} students told` : "Moved"));
    }
    if (!rest && method === "DELETE") {
      if (started()) return err(409, "started", "This sitting has started. It cannot be cancelled now.");
      s.status = "CANCELLED";
      return noContent();
    }
    if (rest === "/publish" && method === "POST") {
      s.status = "PUBLISHED";
      s.publishedAt = Date.now();
      s.publishedBy = ctx.staff.fullName;
      const cs = b.cands.filter((c) => c.slotId === s.id);
      const np = cs.filter((c) => c.eligibility === "NOT_PAID").length;
      return json(200, slotView(ctx, b, s, true, `Published · ${cs.length - np} students told · ${np} not eligible told to pay`));
    }
    if ((m = rest.match(/^\/centres\/([^/]+)(\/seat|\/confirm)?$/))) {
      const cid = m[1];
      if (!myCentres.includes(cid)) return notMine(cid);
      if (!s.centreIds.includes(cid)) return notFound("that centre in this sitting");
      if (m[2] === "/seat" && method === "POST") {
        const x = await body<{ roomIds?: string[] | null }>(ctx.req);
        const rooms = cbtRooms(u, b, cid).filter((r) => (examOfSlot(b, s).mode === "PAPER" ? r.seats : r.computers) > 0 && (!x.roomIds || x.roomIds.includes(r.id)));
        const waiting = b.cands.filter((c) => c.slotId === s.id && c.centreId === cid && !c.seat && c.eligibility === "ELIGIBLE" && c.state !== "MOVED").sort((a, z) => a.matric.localeCompare(z.matric));
        let seated = 0;
        for (const room of rooms) {
          let st = b.sittings.find((y) => y.slotId === s.id && y.roomId === room.id);
          const max = room.computers || room.seats;
          for (let i = 1; i <= max && waiting.length; i++) {
            const label = `${room.letter}-${String(i).padStart(2, "0")}`;
            if (room.outOfOrder.includes(label)) continue;
            if (st && b.cands.some((c) => c.sittingId === st!.id && c.seat === label)) continue;
            if (!st) {
              st = { id: uid(), slotId: s.id, centreId: cid, roomId: room.id, hallKey: `hk-${uid().slice(0, 8)}`, status: "SCHEDULED", startedAt: null, pausedAt: null, pausedMs: 0, pauseReason: null, endedAt: null, invigilators: [] };
              b.sittings.push(st);
            }
            const c = waiting.shift()!;
            c.sittingId = st.id;
            c.seat = label;
            c.state = "SEATED";
            c.slipCode = slipFor(`${s.id}:${c.matric}`);
            seated++;
          }
        }
        const v = seatingView(ctx, b, s, cid);
        const ne = v.notEligible.length;
        return json(200, { ...v, message: `${seated} seated in ${rooms.map((r) => r.name).join(", ") || "no room"}${ne ? ` · ${ne} not eligible` : ""}` });
      }
      if (m[2] === "/confirm" && method === "POST") {
        const v = seatingView(ctx, b, s, cid);
        s.confirmed.add(cid);
        const n = b.cands.filter((c) => c.slotId === s.id && c.centreId === cid && c.seat).length;
        return json(200, { ...v, seatsConfirmed: true, slipsIssued: n, message: `Seats confirmed · ${n} slips sent` });
      }
      if (!m[2] && method === "GET") return json(200, seatingView(ctx, b, s, cid));
    }
    return null;
  }
  if (path === "/cbt/centre/slots" && method === "GET") {
    const cid = url.searchParams.get("centreId") || myCentres[0];
    if (!myCentres.includes(cid)) return notMine(cid);
    return json(200, {
      items: b.slots
        .filter((s) => s.status === "PUBLISHED" && s.centreIds.includes(cid))
        .sort((a, z) => a.startsAt - z.startsAt)
        .map((s) => {
          const cs = b.cands.filter((c) => c.slotId === s.id && c.centreId === cid && c.state !== "MOVED");
          const sts = b.sittings.filter((x) => x.slotId === s.id && x.centreId === cid);
          const state = sts.some((x) => x.status === "ENDED") && sts.every((x) => x.status === "ENDED") ? "ENDED" : sts.some((x) => x.startedAt) ? "RUNNING" : s.confirmed.has(cid) ? "SEATS_GIVEN" : "NEEDS_SEATS";
          return { slot: slotView(ctx, b, s, false), centre: centreRef(u, cid), candidates: cs.length, seated: cs.filter((c) => c.seat).length, notEligible: cs.filter((c) => c.eligibility !== "ELIGIBLE").length, state, label: { NEEDS_SEATS: "Needs allocating", SEATS_GIVEN: "Seats given", RUNNING: "On now", ENDED: "Ended" }[state] };
        }),
    });
  }
  if ((m = path.match(/^\/cbt\/sittings\/([^/]+)\/(seats|invigilators|attendance-sheet\.pdf|attendance)$/))) {
    const st = b.sittings.find((x) => x.id === m![1]);
    if (!st) return notFound("that sitting");
    if (!myCentres.includes(st.centreId)) return notMine(st.centreId);
    const roomName = u.rooms.find((r) => r.id === st.roomId)?.name ?? "";
    if (m[2] === "seats") {
      const room = cbtRooms(u, b, st.centreId).find((r) => r.id === st.roomId)!;
      const items = Array.from({ length: room.computers || room.seats }, (_, i) => {
        const label = `${room.letter}-${String(i + 1).padStart(2, "0")}`;
        const c = b.cands.find((x) => x.sittingId === st.id && x.seat === label && x.state !== "MOVED");
        return { seat: label, candidate: c ? candView(ctx, b, c) : null, outOfOrder: room.outOfOrder.includes(label) };
      });
      return json(200, { sitting: { id: st.id, room: roomName, status: st.status }, items });
    }
    if (m[2] === "invigilators" && method === "PUT") {
      const x = await body<{ userIds?: string[] }>(ctx.req);
      const bad = (x.userIds ?? []).find((id) => !INVIGILATORS[id]);
      if (bad) return invalid({ userIds: `${invigilatorName(ctx, bad)} is not an invigilator at ${centreRef(u, st.centreId).name}. Give them the role on People & roles first.` });
      st.invigilators = x.userIds ?? [];
      return json(200, { id: st.id, invigilators: st.invigilators.map((id) => ({ id, fullName: invigilatorName(ctx, id) })) });
    }
    if (m[2] === "attendance-sheet.pdf") {
      const cs = b.cands.filter((c) => c.sittingId === st.id && c.seat).sort((a, z) => a.seat!.localeCompare(z.seat!));
      const slot = b.slots.find((s) => s.id === st.slotId)!;
      return pdf("attendance-sheet.pdf", [`Attendance sheet · ${courseRef(u, examOfSlot(b, slot).courseId).code} · ${at(slot.startsAt)}`, `${centreRef(u, st.centreId).name} · ${roomName}`, ...cs.map((c) => `${c.seat}   ${c.matric}   ${c.fullName}   ____________`), "Invigilator 1: ____________   Invigilator 2: ____________"]);
    }
    if (m[2] === "attendance" && method === "PUT") {
      const x = await body<{ present?: string[] }>(ctx.req);
      b.cands.filter((c) => c.sittingId === st.id).forEach((c) => (c.state = x.present?.includes(c.id) ? "SUBMITTED" : "ABSENT"));
      st.status = "ENDED";
      st.endedAt = now(b);
      return json(200, { id: st.id, status: st.status });
    }
  }
  if ((m = path.match(/^\/cbt\/centres\/([^/]+)\/invigilators$/)) && method === "GET") {
    return json(200, { items: Object.entries(INVIGILATORS).map(([id, fullName]) => ({ id, fullName, email: `${fullName.split(" ").slice(-1)[0].toLowerCase()}@wesleyuni.edu.ng` })) });
  }
  if ((m = path.match(/^\/cbt\/candidates\/([^/]+)\/(seat|absence|rebook)$/))) {
    const c = b.cands.find((x) => x.id === m![1]);
    if (!c) return notFound("that candidate");
    if (m[2] === "seat" && method === "PUT") {
      const x = await body<{ sittingId?: string; seat?: string }>(ctx.req);
      const st = b.sittings.find((y) => y.id === x.sittingId);
      if (!st) return invalid({ sittingId: "Choose the room." });
      const seat = (x.seat ?? "").toUpperCase();
      if (c.eligibility !== "ELIGIBLE") return err(409, "not_eligible", `${c.fullName} is not eligible (${c.eligibility === "NOT_PAID" ? "fee not paid" : "not registered"}). They cannot be seated.`);
      if ((b.outOfOrder.get(st.roomId) ?? []).includes(seat)) return err(409, "seat_out_of_order", `${seat} is out of order. Choose another seat.`);
      const other = b.cands.find((y) => y.sittingId === st.id && y.seat === seat && y.id !== c.id && y.state !== "MOVED");
      if (other) return err(409, "seat_taken", `${seat} is taken by ${other.fullName}. Choose a free seat.`);
      c.sittingId = st.id;
      c.seat = seat;
      c.state = "SEATED";
      c.slipCode ??= slipFor(`${c.slotId}:${c.matric}`);
      return json(200, candView(ctx, b, c));
    }
    if (m[2] === "absence" && method === "PUT") {
      const x = await body<{ reason?: string; note?: string }>(ctx.req);
      c.state = "ABSENT";
      c.absenceReason = x.reason ?? "NO_SHOW";
      return json(200, candView(ctx, b, c));
    }
    if (m[2] === "rebook" && method === "POST") {
      if (attemptOf(b, c)) return err(409, "signed_in", `${c.fullName} has already signed in. The booking cannot move now.`);
      const x = await body<{ slotId?: string; centreId?: string }>(ctx.req);
      const target = b.slots.find((s) => s.id === x.slotId);
      if (!target) return invalid({ slotId: "Choose the sitting to book them into." });
      c.state = "MOVED";
      b.cands.push({ ...c, id: uid(), slotId: target.id, centreId: x.centreId ?? c.centreId, sittingId: null, seat: null, slipCode: null, state: "SEAT_TO_FOLLOW", absenceReason: null });
      if (!target.centreIds.includes(x.centreId ?? c.centreId)) target.centreIds.push(x.centreId ?? c.centreId);
      return json(200, { ...candView(ctx, b, c), message: `${c.fullName} booked into ${at(target.startsAt)} · told by email` });
    }
  }
  if (path === "/cbt/absentees" && method === "GET") {
    const examId = url.searchParams.get("examId");
    return json(200, { items: b.cands.filter((c) => c.state === "ABSENT" && (!examId || b.slots.find((s) => s.id === c.slotId)?.examId === examId)).map((c) => ({ candidate: candView(ctx, b, c), slot: slotView(ctx, b, b.slots.find((s) => s.id === c.slotId)!, false), reason: c.absenceReason, makeup: c.makeupSlotId ? slotView(ctx, b, b.slots.find((s) => s.id === c.makeupSlotId)!, false) : null })) });
  }

  // ---- console
  if (path === "/cbt/console/sittings" && method === "GET") {
    const date = url.searchParams.get("date") || ymd(now(b));
    return json(200, {
      items: b.sittings
        .filter((st) => myCentres.includes(st.centreId) && ymd(b.slots.find((s) => s.id === st.slotId)!.startsAt) === date)
        .map((st) => {
          const cs = b.cands.filter((c) => c.sittingId === st.id && c.state !== "MOVED");
          return { id: st.id, slot: slotView(ctx, b, b.slots.find((s) => s.id === st.slotId)!, false), centre: centreRef(u, st.centreId), room: u.rooms.find((r) => r.id === st.roomId)?.name ?? "", status: st.status, expected: cs.length, signedIn: cs.filter((c) => attemptOf(b, c)).length };
        }),
    });
  }
  if (path === "/cbt/exam-day" && method === "GET") {
    if (!["EXAM_OFFICER", "ODEL_ADMIN", "ODEL_DIRECTOR", "MANAGEMENT"].includes(role)) return forbidden();
    const today = ymd(now(b));
    const sts = b.sittings.filter((st) => ymd(b.slots.find((s) => s.id === st.slotId)!.startsAt) === today);
    const items = sts.map((st) => {
      const v = consoleView(ctx, b, st);
      const last = Math.max(0, ...b.attempts.filter((a) => b.cands.find((c) => c.id === a.candId)?.sittingId === st.id).map((a) => a.lastContact));
      return { sittingId: st.id, centre: v.centre, room: v.room, expected: v.tiles.expected, signedIn: v.tiles.signedIn, writing: v.tiles.writing, offline: v.tiles.offline, submitted: v.tiles.submitted, lastSyncLabel: last ? time(last) : null, incidents: v.incidents.length, status: st.status === "SCHEDULED" ? "NOT_STARTED" : st.status === "ENDED" && v.tiles.awaitingSync ? "NOT_SYNCED" : st.status };
    });
    return json(200, { tiles: { centresRunning: `${items.filter((i) => i.status === "RUNNING" || i.status === "PAUSED").length} of ${items.length}`, writing: items.reduce((a, i) => a + i.writing, 0), offline: items.reduce((a, i) => a + i.offline, 0), incidents: items.reduce((a, i) => a + i.incidents, 0) }, items });
  }
  if ((m = path.match(/^\/cbt\/console\/sittings\/([^/]+)(\/.*)?$/))) {
    const st = b.sittings.find((x) => x.id === m![1]);
    if (!st) return notFound("that sitting");
    const officer = role === "EXAM_OFFICER" || role === "ODEL_DIRECTOR" || role === "MANAGEMENT";
    if (!officer && !myCentres.includes(st.centreId)) return notMine(st.centreId);
    const rest = m[2] ?? "";
    if (method !== "GET" && officer) return err(403, "read_only", "You can watch this room but only its invigilators and coordinator run it.");
    const t = now(b);
    const slot = b.slots.find((s) => s.id === st.slotId)!;
    const log = (kind: string, note: string | null, seat: string | null = null, candidate: string | null = null) => b.incidents.push({ id: uid(), sittingId: st.id, kind, seat, candidate, note, at: t, by: ctx.staff!.fullName });
    if (!rest && method === "GET") return json(200, consoleView(ctx, b, st));
    // hall computers of the sitting's room (docs/api-b5-cbt.md §6)
    const canRun = role === "INVIGILATOR" || role === "CENTRE_COORDINATOR" || role === "ODEL_ADMIN";
    const computerList = (message?: string) => {
      const all = (b.computers ?? []).filter((c) => c.roomId === st.roomId && !c.removedAt).sort((x, y) => (x.label === null ? 1 : 0) - (y.label === null ? 1 : 0) || (x.label ?? "").localeCompare(y.label ?? "") || x.enrolledAt - y.enrolledAt);
      const n = all.filter((c) => t < c.expiresAt).length;
      return {
        room: { id: st.roomId, name: u.rooms.find((r) => r.id === st.roomId)?.name ?? "" },
        centre: centreRef(u, st.centreId).name,
        count: n,
        label: countLabel(n),
        items: all.map((c) => {
          const at0 = b.attempts.find((x) => x.computerId === c.id && !x.submittedAt);
          const who = at0 ? b.cands.find((y) => y.id === at0.candId) : undefined;
          return { ...computerView(c, t), candidate: who ? { id: who.id, fullName: who.fullName, seat: who.seat ?? "" } : null };
        }),
        setupCodeMinutes: SETUP_MIN,
        computerDays: COMPUTER_DAYS,
        canEdit: canRun,
        ...(message ? { message } : {}),
      };
    };
    if (rest === "/computers" && method === "GET") return json(200, computerList());
    if (rest === "/setup-code" && method === "POST") {
      if (!canRun) return err(403, "read_only", "You can view this but not change it. Ask the exams unit or the centre coordinator.");
      const x = newSetupCode(b, st.roomId, t);
      const roomName = u.rooms.find((r) => r.id === st.roomId)?.name ?? "";
      return json(201, { code: x.code, display: showSetup(x.code), expiresAt: iso(x.expiresAt), expiresLabel: time(x.expiresAt), validMinutes: SETUP_MIN, serverTime: iso(t), room: roomName, hallLink: `/exam-hall?room=${st.hallKey}`, message: `Open the hall link on each computer in ${roomName} and type this code. It works on any number of computers until ${time(x.expiresAt)}.` });
    }
    const cm = rest.match(/^\/computers\/([^/]+)\/remove$/);
    if (cm && method === "POST") {
      if (!canRun) return err(403, "read_only", "You can view this but not change it. Ask the exams unit or the centre coordinator.");
      const pc = (b.computers ?? []).find((c) => c.id === cm[1] && c.roomId === st.roomId);
      if (!pc) return notFound("that computer");
      const what = pc.label ? `Computer ${pc.label}` : "The computer";
      if (pc.removedAt) return json(200, computerList(`${what} was already removed.`));
      const x = await body<{ reason?: string }>(ctx.req);
      pc.removedAt = t;
      const moved: string[] = [];
      for (const at0 of b.attempts.filter((y) => y.computerId === pc.id && !y.submittedAt)) {
        stopOnRemoved(at0, pc, t);
        const who = b.cands.find((y) => y.id === at0.candId);
        if (who) {
          if (st.startedAt && !who.movedPausedAt) who.movedPausedAt = t;
          moved.push(who.fullName);
          log("COMPUTER_FAULT", `${what} removed from the room${x.reason ? ` · ${x.reason}` : ""} · the clock is paused until ${who.fullName.split(" ")[0]} signs in on another computer`, who.seat, who.fullName);
        }
      }
      return json(200, computerList(`${what} removed.${moved.length ? ` ${moved.join(", ")} ${moved.length === 1 ? "was" : "were"} writing there: the clock is paused until ${moved.length === 1 ? `${moved[0].split(" ")[0]} signs` : "they sign"} in on another set-up computer. Changes saved on it before now are still accepted when it sends them; anything typed on it after now is refused.` : " It can no longer be used for exams in this room."}`));
    }
    if (rest === "/start" && method === "POST") {
      if (st.status !== "SCHEDULED") return err(409, "started", "This room has already started.");
      if (t < slot.startsAt - 30 * MIN) return err(409, "too_early", `You can start from ${time(slot.startsAt - 30 * MIN)}.`);
      const x = await body<{ confirm?: boolean }>(ctx.req);
      const v = consoleView(ctx, b, st);
      if (v.startWarning && !x.confirm) return err(409, "confirm_start", v.startWarning, { startWarning: v.startWarning });
      st.status = "RUNNING";
      st.startedAt = t;
      return json(200, consoleView(ctx, b, st, "Started · every clock is running"));
    }
    if (rest === "/pause" && method === "POST") {
      const x = await body<{ reason?: string }>(ctx.req);
      if (st.status !== "RUNNING") return err(409, "not_running", "The room is not running.");
      st.status = "PAUSED";
      st.pausedAt = t;
      st.pauseReason = x.reason?.trim() || "Paused by the invigilator";
      log("PAUSED", st.pauseReason);
      return json(200, consoleView(ctx, b, st, "Room paused · every clock has stopped"));
    }
    if (rest === "/resume" && method === "POST") {
      if (st.status !== "PAUSED") return err(409, "not_paused", "The room is not paused.");
      st.pausedMs += t - (st.pausedAt ?? t);
      st.pausedAt = null;
      st.status = "RUNNING";
      log("RESUMED", null);
      return json(200, consoleView(ctx, b, st, "Room resumed · clocks running again"));
    }
    if (rest === "/extra-time" && method === "POST") {
      const x = await body<{ minutes?: number; reason?: string }>(ctx.req);
      if (!(Number(x.minutes) >= 1 && Number(x.minutes) <= 120)) return invalid({ minutes: "Add 1 to 120 minutes." });
      const cs = b.cands.filter((c) => c.sittingId === st.id && !["ABSENT", "SUBMITTED", "MOVED"].includes(liveState(b, c)));
      cs.forEach((c) => (c.extraMinutes += Number(x.minutes)));
      log("EXTRA_TIME", `${x.minutes} minutes for the room · ${x.reason ?? ""}`.trim());
      return json(200, consoleView(ctx, b, st, `${x.minutes} minutes added · ${cs.length} candidates told`));
    }
    if (rest === "/incidents" && method === "POST") {
      const x = await body<{ kind?: string; seat?: string; candidateId?: string; note?: string; pauseRoom?: boolean }>(ctx.req);
      if (!x.kind || !KIND_LABEL[x.kind]) return invalid({ kind: "Choose what happened." });
      const c = b.cands.find((y) => y.id === x.candidateId);
      log(x.kind, x.note?.trim() || null, x.seat ?? c?.seat ?? null, c?.fullName ?? null);
      if (x.pauseRoom && st.status === "RUNNING") {
        st.status = "PAUSED";
        st.pausedAt = t;
        st.pauseReason = KIND_LABEL[x.kind];
      }
      return json(201, incidentView(b.incidents[b.incidents.length - 1]));
    }
    if (rest === "/end" && method === "POST") {
      const x = await body<{ confirm?: boolean; reason?: string }>(ctx.req);
      const v = consoleView(ctx, b, st);
      const writing = v.tiles.writing + v.tiles.offline + v.tiles.paused;
      const timeUp = v.clock?.status === "ENDED";
      if (!x.confirm) return err(409, "confirm_end", `${writing} still writing; their answers are submitted as they are.`);
      if (!timeUp && !(x.reason ?? "").trim()) return invalid({ reason: "Say why the room ends before time is up." });
      st.status = "ENDED";
      st.endedAt = t;
      b.cands.filter((c) => c.sittingId === st.id && liveState(b, c) === "SEATED").forEach((c) => {
        c.state = "ABSENT";
        c.absenceReason = "NO_SHOW";
      });
      for (const c of b.cands.filter((y) => y.sittingId === st.id)) {
        const a = attemptOf(b, c);
        if (a && !a.submittedAt && t - a.lastContact <= 60_000 && a.clientLastSeq <= ackedThrough(a)) a.submittedAt = t;
      }
      return json(200, reportView(ctx, b, st));
    }
    if (rest === "/report" && method === "GET") return json(200, reportView(ctx, b, st));
    if (rest === "/report.csv") {
      const cs = b.cands.filter((c) => c.sittingId === st.id && c.state !== "MOVED");
      return csvResponse("session-report.csv", [["seat", "matric_number", "name", "state", "answered", "signed_in", "submitted", "receipt", "extra_minutes", "notes"], ...cs.map((c) => { const a = attemptOf(b, c); return [c.seat, c.matric, c.fullName, liveState(b, c), a?.answers.size ?? 0, a ? "yes" : "no", a?.submittedAt ? time(a.submittedAt) : "", a?.receipt ?? "", c.extraMinutes, [c.absenceReason ?? "", removedNote(removedCounts(a))].filter(Boolean).join(" · ")]; })]);
    }
    if (rest === "/report.pdf") {
      const r = reportView(ctx, b, st);
      return pdf("session-report.pdf", [`Session report · ${courseRef(u, examOfSlot(b, slot).courseId).code} · ${centreRef(u, st.centreId).name}`, `${r.sat} of ${r.expected} sat · ${r.submitted} submitted · ${r.absent.length} absent`, r.message, `Removed computers: ${r.removedComputers.message}`, ...r.incidents.map((i) => `${i.atLabel} ${i.label} ${i.seat ?? ""} ${i.note ?? ""}`)]);
    }
  }
  if ((m = path.match(/^\/cbt\/console\/candidates\/([^/]+)\/(extra-time|move|end)$/)) && method === "POST") {
    const c = b.cands.find((x) => x.id === m![1]);
    if (!c) return notFound("that candidate");
    const st = b.sittings.find((x) => x.id === c.sittingId)!;
    if (!myCentres.includes(st.centreId) || role === "EXAM_OFFICER") return role === "EXAM_OFFICER" ? err(403, "read_only", "You can watch this room but only its invigilators and coordinator run it.") : notMine(st.centreId);
    const x = await body<{ minutes?: number; reason?: string; seat?: string; note?: string }>(ctx.req);
    const log = (kind: string, note: string | null, seat: string | null) => b.incidents.push({ id: uid(), sittingId: st.id, kind, seat, candidate: c.fullName, note, at: now(b), by: ctx.staff!.fullName });
    if (m[2] === "extra-time") {
      if (!(Number(x.minutes) >= 1 && Number(x.minutes) <= 120)) return invalid({ minutes: "Add 1 to 120 minutes." });
      c.extraMinutes += Number(x.minutes);
      log("EXTRA_TIME", `${x.minutes} minutes · ${x.reason ?? ""}`.trim(), c.seat);
      return json(200, { ...consoleView(ctx, b, st).seats.find((s) => s.candidateId === c.id), message: `${x.minutes} minutes added for ${c.fullName}` });
    }
    if (m[2] === "move") {
      const seat = (x.seat ?? "").toUpperCase();
      const v = consoleView(ctx, b, st);
      if (!v.freeSeats.includes(seat)) return err(409, "seat_taken", `${seat || "That seat"} is not free. Choose a free, working seat.`);
      const from = c.seat;
      c.seat = seat;
      c.movedPausedAt = now(b);
      const a = attemptOf(b, c);
      if (a) {
        a.revoked.add(a.token);
        a.token = "";
      }
      log("MOVED", `${from} → ${seat}${x.note ? ` · ${x.note}` : ""}`, from);
      return json(200, { ...consoleView(ctx, b, st).seats.find((s) => s.candidateId === c.id), message: `${c.fullName} moved to ${seat}. Her clock is paused until she signs in there.` });
    }
    const a = attemptOf(b, c);
    if (a && !a.submittedAt) a.submittedAt = now(b);
    log("OTHER", `Exam ended by the invigilator · ${x.reason ?? ""}`.trim(), c.seat);
    return json(200, { ...consoleView(ctx, b, st).seats.find((s) => s.candidateId === c.id), message: `${c.fullName}'s exam submitted as it is` });
  }
  return null;
}

function normType(t: string): QType | null {
  const s = t.trim().toLowerCase();
  if (["single", "mcq"].includes(s)) return "SINGLE";
  if (["multiple", "several"].includes(s)) return "MULTIPLE";
  if (["true/false", "tf", "true_false"].includes(s)) return "TRUE_FALSE";
  if (["theory", "essay"].includes(s)) return "THEORY";
  return null;
}
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "");

function checkImportRow(b: B5, bank: MBank, imp: MImport, row: MImport["rows"][number], index: number) {
  if (row.status === "SKIPPED" || row.status === "ADDED") return;
  const p: string[] = [];
  const t = normType(row.type);
  if (!row.text) p.push("No question text");
  if (!t) p.push(`Unknown type “${row.type}” (use single, multiple, true/false or theory)`);
  if (!bank.topics.some((x) => x.name.toLowerCase() === row.topic.toLowerCase())) {
    const close = bank.topics.find((x) => x.name.toLowerCase().startsWith(row.topic.toLowerCase().slice(0, 3)));
    p.push(`Topic “${row.topic}” is not in this bank${close ? ` (did you mean “${close.name}”?)` : ""}`);
  }
  if (!DIFFS.includes(row.difficulty.toUpperCase() as Diff)) p.push(`Unknown difficulty “${row.difficulty}” (use easy, medium or hard)`);
  const letters = row.answer.toUpperCase().split(/[;,\s]+/).filter(Boolean);
  if (t === "THEORY") {
    if (!row.marks) p.push("Theory question has no marks");
    if (row.options.length) p.push("A theory question has no options");
  } else if (t) {
    if (t === "TRUE_FALSE" ? !/^(true|false)$/i.test(row.answer) : !letters.length) p.push("No correct answer selected");
    if (t !== "TRUE_FALSE" && letters.some((l) => LETTERS.indexOf(l) < 0 || LETTERS.indexOf(l) >= row.options.length)) p.push("The answer letter has no option");
    if (t === "SINGLE" && row.options.length < 2) p.push("A single-answer question needs at least 2 options");
    if (t === "MULTIPLE" && row.options.length < 3) p.push("A several-answers question needs at least 3 options");
    if (t === "SINGLE" && letters.length > 1) p.push("A single-answer question has two answers");
    if (row.marks !== null && !(row.marks >= 1 && row.marks <= 10)) p.push("Objective questions carry 1 to 10 marks");
  }
  const same = b.qs.find((q) => q.bankId === bank.id && norm(q.text) === norm(row.text));
  if (row.text && same) p.push(`Same as question ${same.number} already in the bank`);
  const twin = imp.rows.slice(0, index).find((r) => r.text && norm(r.text) === norm(row.text) && r.status !== "SKIPPED");
  if (row.text && twin) p.push(`Same as row ${twin.row}`);
  row.problems = p;
  row.status = p.length ? "NEEDS_FIXING" : "READY";
}
function importView(imp: MImport, url: URL) {
  const f = url.searchParams.get("status");
  const c = (s: string) => imp.rows.filter((r) => r.status === s).length;
  return {
    id: imp.id,
    fileName: imp.fileName,
    status: imp.status,
    rowsInFile: imp.rows.length,
    ready: c("READY"),
    needFixing: c("NEEDS_FIXING"),
    skipped: c("SKIPPED"),
    added: imp.added,
    rows: imp.rows.filter((r) => !f || r.status === f).map((r) => ({ ...r, type: r.type, text: r.text })),
    checkedAt: iso(imp.at),
    checkedBy: imp.by,
    message: `${c("READY")} ready to add · ${c("NEEDS_FIXING")} need fixing`,
  };
}
function fromInput(q: MQ, x: Record<string, unknown>, review: boolean): MQ {
  const type = x.type as QType;
  q.type = type;
  q.text = String(x.text).trim();
  q.topicId = String(x.topicId);
  q.difficulty = x.difficulty as Diff;
  q.marks = Number(x.marks);
  const opts = (Array.isArray(x.options) ? x.options : []) as { id?: string | null; text?: string; correct?: boolean }[];
  let next = Math.max(0, ...q.options?.map((o) => Number(o.id.slice(1))) ?? [0]);
  q.options = type === "THEORY" ? [] : type === "TRUE_FALSE" ? [{ id: "o1", text: "True", correct: opts.length ? !!opts[0]?.correct : x.answer === true }, { id: "o2", text: "False", correct: opts.length ? !!opts[1]?.correct : x.answer === false }] : opts.map((o) => ({ id: o.id ?? `o${++next}`, text: String(o.text ?? "").trim(), correct: !!o.correct }));
  q.markingGuide = type === "THEORY" && Array.isArray(x.markingGuide) && x.markingGuide.length ? (x.markingGuide as { point: string; marks: number }[]) : null;
  q.guideNote = (x.guideNote as string) || null;
  q.status = review ? "AWAITING_REVIEW" : "APPROVED";
  q.reviewComment = null;
  q.updatedAt = Date.now();
  return q;
}

/** The class list of a paper exam (registered students): the mock's students plus stand-ins. */
function paperClass(u: Uni, e: MExam) {
  const centre = (code: string) => u.centres.find((c) => c.code === code)?.shortName ?? code;
  const real = u.students.slice(0, 6).map((s) => ({ studentId: s.id, matric: s.matricNumber, fullName: `${s.firstName} ${s.surname}`, centre: centre(s.centreCode) }));
  const extra = Array.from({ length: Math.max(0, e.candidates - real.length) }, (_, i) => ({ studentId: `ps-${i}`, matric: `WU/ODL/24/${String(800 + i).padStart(4, "0")}`, fullName: NAMES[(i + 12) % NAMES.length], centre: ["Akure", "Ondo", "Lagos (Ikeja)"][i % 3] }));
  return [...real, ...extra];
}
const normMatric = (m: string) => m.toUpperCase().replace(/\s+/g, "");
function checkScores(batch: MBatch, regs: ReturnType<typeof paperClass>, max: number, code: string) {
  const seen = new Map<string, number>();
  for (const r of batch.rows) {
    if (r.status === "SKIPPED") continue;
    const p: string[] = [];
    const k = normMatric(r.matricNumber);
    if (!/^WU\/ODL\/\d{2}\/\d{4}$/.test(k)) p.push("No student with this matric number");
    else if (!regs.some((s) => normMatric(s.matric) === k)) p.push(`Not registered for ${code} this semester`);
    if (!r.absent) {
      if (r.score === null || Number.isNaN(r.score)) p.push("No score and not marked absent");
      else if (r.score < 0) p.push("Score is below 0");
      else if (r.score > max) p.push(`Score is above ${max}`);
    }
    if (seen.has(k)) p.push(`Appears twice (rows ${seen.get(k)} and ${r.row})`);
    else seen.set(k, r.row);
    r.problems = p;
    r.status = p.length ? "NEEDS_FIXING" : "READY";
  }
}
function batchView(batch: MBatch, regs: ReturnType<typeof paperClass>, max: number, url: URL) {
  const f = url.searchParams.get("status");
  const inSheet = new Set(batch.rows.filter((r) => r.status === "READY").map((r) => normMatric(r.matricNumber)));
  const missing = regs.filter((s) => !inSheet.has(normMatric(s.matric))).map((s) => ({ studentId: s.studentId, matricNumber: s.matric, fullName: s.fullName, centre: s.centre, decision: batch.missing.get(s.studentId)?.decision ?? null, score: batch.missing.get(s.studentId)?.score ?? null, attendance: null }));
  const c = (s: string) => batch.rows.filter((r) => r.status === s).length;
  const byMatric = new Map(regs.map((s) => [normMatric(s.matric), s]));
  return {
    id: batch.id,
    source: batch.source,
    fileName: batch.fileName,
    status: batch.status,
    maxScore: max,
    rowsInFile: batch.rows.length,
    ready: c("READY"),
    needFixing: c("NEEDS_FIXING"),
    skipped: c("SKIPPED"),
    missingCount: missing.length,
    rows: batch.rows.filter((r) => !f || r.status === f).map((r) => ({ ...r, fullName: byMatric.get(normMatric(r.matricNumber))?.fullName ?? null, centre: byMatric.get(normMatric(r.matricNumber))?.centre ?? null })),
    missing,
    message: `${c("READY")} ready · ${c("NEEDS_FIXING")} need fixing · ${missing.length} registered student${missing.length === 1 ? " has" : "s have"} no score`,
  };
}

function planFor(ctx: B1Ctx, b: B5, e: MExam, start: number, centreIds: string[] | null, makeupCount: number | null) {
  const u = ctx.uni;
  const end = start + e.durationMinutes * MIN;
  const want = centreIds ?? ["ce-akr", "ce-lag", "ce-ond", "ce-ibd"];
  const centres: ReturnType<typeof planCentre>[] = [];
  const without: { centre: { id: string; name: string }; students: number; message: string }[] = [];
  const counts: Record<string, number> = { "ce-akr": 34, "ce-lag": 28, "ce-ond": 40, "ce-ibd": 12, "ce-abj": 6 };
  function planCentre(cid: string, n: number) {
    const rooms = cbtRooms(u, b, cid)
      .filter((r) => (e.mode === "PAPER" ? r.seats : r.computers) > 0)
      .map((r) => {
        const busy = b.slots.find((s) => s.status !== "CANCELLED" && s.examId !== e.id && b.sittings.some((st) => st.slotId === s.id && st.roomId === r.id) && s.startsAt < end && endsAtOf(b, s) > start);
        return { id: r.id, name: r.name, workingSeats: e.mode === "PAPER" ? r.seats : r.workingSeats, busyWith: busy ? `${courseRef(u, busy.examId === "" ? "" : examOfSlot(b, busy).courseId).code} · ${time(busy.startsAt)} – ${time(endsAtOf(b, busy))}` : null };
      });
    const seats = rooms.filter((r) => !r.busyWith).reduce((a, r) => a + r.workingSeats, 0);
    const shortBy = Math.max(0, n - seats);
    const later = end + 30 * MIN;
    return { centre: centreRef(u, cid), candidates: n, workingSeats: seats, shortBy, rooms, suggestion: shortBy ? { date: ymd(later), startTime: hhmm(later), label: at(later), workingSeats: seats } : null };
  }
  for (const cid of want) {
    const n = makeupCount ?? counts[cid] ?? 10;
    if (e.mode === "CBT" && !runsCbt(u, cid)) without.push({ centre: centreRef(u, cid), students: n, message: `${n} students at ${centreRef(u, cid).name}: their centre does not run CBT. Send them to a centre that does.` });
    else centres.push(planCentre(cid, n));
  }
  // a clash: CSC 201 students also sitting the CSC 103 slot at the same time
  const other = b.slots.find((s) => s.status !== "CANCELLED" && s.examId !== e.id && s.startsAt < end && endsAtOf(b, s) > start);
  const clashes = other && makeupCount === null ? b.cands.filter((c) => c.slotId === other.id).slice(0, 3).map((c) => ({ student: { id: c.studentId, matricNumber: c.matric, fullName: c.fullName }, centre: centreRef(u, c.centreId).name, with: { slotId: other.id, course: courseRef(u, examOfSlot(b, other).courseId).code, label: at(other.startsAt) } })) : [];
  const total = centres.reduce((a, c) => a + c.candidates, 0) + without.reduce((a, w) => a + w.students, 0);
  const problems = [...centres.filter((c) => c.shortBy).map((c) => `${c.shortBy} more students than working ${e.mode === "PAPER" ? "seats" : "computers"} at ${c.centre.name}`), ...(clashes.length ? [`${clashes.length} students have another exam at this time`] : []), ...without.map((w) => w.message)];
  return { exam: { id: e.id, course: courseRef(u, e.courseId), mode: e.mode, durationMinutes: e.durationMinutes }, startsAt: iso(start), endsAt: iso(end), label: when(start, end), candidates: total, eligible: total - Math.floor(total / 15), notPaid: Math.floor(total / 15), centres, withoutCbtCentre: without, clashes, clashCount: clashes.length, problems, ok: problems.length === 0 };
}

function seatingView(ctx: B1Ctx, b: B5, s: MSlot, cid: string) {
  const u = ctx.uni;
  const cs = b.cands.filter((c) => c.slotId === s.id && c.centreId === cid && c.state !== "MOVED");
  const rooms = cbtRooms(u, b, cid).filter((r) => (examOfSlot(b, s).mode === "PAPER" ? r.seats : r.computers) > 0);
  const eligible = cs.filter((c) => c.eligibility === "ELIGIBLE");
  const seats = rooms.reduce((a, r) => a + r.workingSeats, 0);
  const shortBy = Math.max(0, eligible.length - seats);
  return {
    slot: slotView(ctx, b, s, false),
    centre: centreRef(u, cid),
    candidates: cs.length,
    eligible: eligible.length,
    notEligible: cs.filter((c) => c.eligibility !== "ELIGIBLE").map((c) => candView(ctx, b, c)),
    rooms: rooms.map((r) => {
      const st = b.sittings.find((x) => x.slotId === s.id && x.roomId === r.id);
      return { room: { id: r.id, name: r.name, letter: r.letter, outOfOrder: r.outOfOrder }, sitting: st ? { id: st.id } : null, workingSeats: r.workingSeats, seated: st ? cs.filter((c) => c.sittingId === st.id && c.seat).length : 0, invigilators: st ? st.invigilators.map((id) => ({ id, fullName: invigilatorName(ctx, id) })) : [] };
    }),
    unseated: eligible.filter((c) => !c.seat).map((c) => candView(ctx, b, c)),
    seatsConfirmed: s.confirmed.has(cid),
    shortBy,
    message: shortBy ? `${shortBy} more candidates than working computers. Ask the exams unit for a second slot.` : null,
  };
}

// ---------------------------------------------------------------- student

async function me(ctx: B1Ctx, b: B5): Promise<Response | null> {
  const sid = ctx.studentId;
  if (!sid) return signedOut();
  const stu = ctx.uni.students.find((s) => s.id === sid);
  const mine = b.cands.filter((c) => c.studentId === sid || (stu && c.matric === stu.matricNumber));
  const rows = mine
    .map((c) => ({ c, s: b.slots.find((x) => x.id === c.slotId)! }))
    .filter((r) => r.s && r.s.status === "PUBLISHED")
    .sort((a, z) => a.s.startsAt - z.s.startsAt);
  const notPaid = mine.some((c) => c.eligibility === "NOT_PAID");
  if (ctx.path === "/cbt/me/timetable") {
    const nextIdx = rows.findIndex((r) => endsAtOf(b, r.s) > now(b) && r.c.state !== "MOVED");
    return json(200, {
      semester: { id: SEM, label: SEM_LABEL },
      eligible: !notPaid,
      notice: notPaid ? `Pay your ${SEM_LABEL} fee to get your exam slip and a seat.` : null,
      items: rows.map((r, i) => {
        const e = examOfSlot(b, r.s);
        const confirmed = r.s.confirmed.has(r.c.centreId);
        const st = b.sittings.find((x) => x.id === r.c.sittingId);
        const a = attemptOf(b, r.c);
        const state = liveState(b, r.c);
        const makeup = r.c.makeupSlotId ? b.slots.find((x) => x.id === r.c.makeupSlotId) : null;
        return {
          slotId: r.s.id,
          candidateId: r.c.id,
          course: { code: courseRef(ctx.uni, e.courseId).code, title: courseRef(ctx.uni, e.courseId).title },
          mode: e.mode,
          kind: r.s.kind,
          date: ymd(r.s.startsAt),
          label: when(r.s.startsAt, endsAtOf(b, r.s)),
          centre: centreRef(ctx.uni, r.c.centreId).name,
          room: confirmed && st ? (ctx.uni.rooms.find((x) => x.id === st.roomId)?.name ?? null) : null,
          seat: confirmed ? r.c.seat : null,
          seatLabel: confirmed && r.c.seat ? `Seat ${r.c.seat}` : "Seat to follow",
          state: r.c.eligibility !== "ELIGIBLE" ? "NOT_ELIGIBLE" : state === "SUBMITTED" ? "SUBMITTED" : state === "ABSENT" ? "ABSENT" : state === "MOVED" ? "MOVED" : confirmed && r.c.seat ? "SEATED" : "SEAT_TO_FOLLOW",
          receiptCode: a?.submittedAt ? a.receipt : null,
          submittedLabel: a?.submittedAt ? `Submitted ${day(a.submittedAt).slice(0, 3)} ${time(a.submittedAt)}` : null,
          makeup: makeup ? { label: at(makeup.startsAt) } : null,
          next: i === nextIdx,
        };
      }),
      slip: { available: !notPaid && rows.length > 0, reason: notPaid ? `Pay your ${SEM_LABEL} fee first. Your slip and seat follow within a day.` : rows.length ? null : "No exams are on your timetable yet." },
    });
  }
  if (ctx.path === "/cbt/me/slip" || ctx.path === "/cbt/me/slip.pdf") {
    if (notPaid && !rows.some((r) => r.c.eligibility === "ELIGIBLE")) return err(409, "not_eligible", `Pay your ${SEM_LABEL} fee first. Your slip and seat follow within a day.`);
    const slipRows = rows
      .filter((r) => r.c.state !== "MOVED")
      .map((r) => {
        const e = examOfSlot(b, r.s);
        const confirmed = r.s.confirmed.has(r.c.centreId);
        const st = b.sittings.find((x) => x.id === r.c.sittingId);
        return { course: { code: courseRef(ctx.uni, e.courseId).code, title: courseRef(ctx.uni, e.courseId).title }, mode: e.mode, label: when(r.s.startsAt, endsAtOf(b, r.s)), centre: centreRef(ctx.uni, r.c.centreId).name, room: confirmed && st ? (ctx.uni.rooms.find((x) => x.id === st.roomId)?.name ?? null) : null, seat: confirmed ? r.c.seat : null, slipCode: confirmed && e.mode === "CBT" && r.c.slipCode && r.c.eligibility === "ELIGIBLE" ? showCode(r.c.slipCode) : null };
      });
    const name = stu ? `${stu.firstName} ${stu.surname}` : "Student";
    const notes = ["Bring this slip and your ID card. Arrive 30 minutes early.", "Sign in at your seat with your matric number and the slip code. Keep the code private.", "Seat to follow? Your coordinator gives seats a few days before the exam; we email you."];
    if (ctx.path === "/cbt/me/slip.pdf") return pdf("exam-slip.pdf", [`Exam slip · ${name} · ${stu?.matricNumber ?? ""}`, SEM_LABEL, ...slipRows.map((r) => `${r.course.code} · ${r.label} · ${r.centre} ${r.room ?? ""} ${r.seat ?? "Seat to follow"} ${r.slipCode ?? ""}`), ...notes]);
    return json(200, { student: { fullName: name, matricNumber: stu?.matricNumber ?? "" }, semesterLabel: SEM_LABEL, rows: slipRows, notes });
  }
  return null;
}

// ---------------------------------------------------------------- the exam hall (no session)

const ackedThrough = (a: MAttempt) => {
  let n = 0;
  while (a.events.has(n + 1)) n++;
  return n;
};

/** The gaps above the unbroken run up to {@code upTo}, as the real service gives them: ranges "6-7" or "9", at most 50. */
function gapRanges(a: MAttempt, through: number, upTo: number): string[] {
  const missing: string[] = [];
  for (let s = through + 1; s <= upTo && missing.length < 50; s++) {
    if (a.events.has(s)) continue;
    let e = s;
    while (e + 1 <= upTo && !a.events.has(e + 1)) e++;
    missing.push(s === e ? String(s) : `${s}-${e}`);
    s = e;
  }
  return missing;
}

/** Sign-in's copy of her answers (docs/api-b5-cbt.md §5): highest stored seq, the run, gaps as ranges, the next seq, answers, flags. */
function resumeOf(a: MAttempt) {
  const through = ackedThrough(a);
  const lastSeq = Math.max(0, ...a.events.keys());
  const missing = gapRanges(a, through, lastSeq);
  const answers = [...a.answers].map(([questionId, v]) => ({ questionId, answer: v.answer, seq: v.seq, answeredAt: v.at })).sort((x, y) => x.seq - y.seq);
  const flagged = [...(a.flags ?? new Map<string, { seq: number; flagged: boolean }>())].filter(([, v]) => v.flagged).map(([questionId, v]) => ({ questionId, seq: v.seq })).sort((x, y) => x.seq - y.seq);
  return { lastSeq, ackedThrough: through, nextSeq: lastSeq + 1, missing, answers, flagged };
}

const SETUP_MIN = 10;
const COMPUTER_DAYS = 30;
const setupChars = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
const showSetup = (c: string) => `${c.slice(0, 3)} ${c.slice(3)}`;
function newSetupCode(b: B5, roomId: string, t: number): MSetupCode {
  b.setupCodes ??= [];
  const code = Array.from({ length: 6 }, () => setupChars[Math.floor(Math.random() * setupChars.length)]).join("");
  const x = { code, roomId, expiresAt: t + SETUP_MIN * 60_000, uses: 0 };
  b.setupCodes.push(x);
  return x;
}
const roomNames = (u: Uni, b: B5, roomId: string) => {
  const st = b.sittings.find((x) => x.roomId === roomId);
  return { centre: st ? centreRef(u, st.centreId).name : "", room: u.rooms.find((r) => r.id === roomId)?.name ?? "" };
};
function computerView(c: MComputer, t: number) {
  return { id: c.id, label: c.label, enrolledAt: iso(c.enrolledAt), enrolledLabel: at(c.enrolledAt), expiresAt: iso(c.expiresAt), expiresLabel: day(c.expiresAt), expired: t >= c.expiresAt, expiringSoon: t < c.expiresAt && c.expiresAt - t < 3 * DAY, lastSeenAt: c.lastSeen ? iso(c.lastSeen) : null, lastSeenLabel: c.lastSeen ? ago(t - c.lastSeen) : "Not used yet" };
}
const liveComputers = (b: B5, roomId: string, t: number) => (b.computers ?? []).filter((c) => c.roomId === roomId && !c.removedAt && t < c.expiresAt);
const countLabel = (n: number) => (n === 0 ? "No computers set up yet" : n === 1 ? "1 computer set up" : `${n} computers set up`);
/** The set-up computer behind X-Cbt-Computer for this room, or the 403 the real service gives (checked before anything else). */
function computerFor(ctx: B1Ctx, b: B5, roomId: string, t: number, checkExpiry: boolean): MComputer | Response {
  const secret = ctx.req.headers.get("x-cbt-computer") ?? "";
  const c = secret ? (b.computers ?? []).find((x) => x.secret === secret) : undefined;
  const room = roomNames(ctx.uni, b, roomId);
  if (!c) return err(403, "computer_not_set_up", "This computer is not set up for this room. Ask the invigilator to set it up.", { room });
  if (c.removedAt) return err(403, "computer_removed", "The invigilator removed this computer from the room. Ask the invigilator which computer to use: your saved answers carry on there.", { room });
  if (c.roomId !== roomId) return err(403, "computer_other_room", "This computer is set up for another exam room. Ask the invigilator to set it up for this room, or open the other room's hall link.", { room });
  if (checkExpiry && t >= c.expiresAt) return err(403, "computer_expired", `This computer's set-up ran out on ${day(c.expiresAt)}. Ask the invigilator for a setup code to set it up again (it takes a minute).`, { room });
  c.lastSeen = t;
  return c;
}

/** Removing a computer stops the attempt written on it; the token it holds still sends what it saved before now (docs/api-b5-cbt.md §5). */
function stopOnRemoved(a: MAttempt, pc: MComputer, t: number) {
  a.revoked.add(`removed:${a.token}`);
  a.revoked.add(a.token);
  (a.removals ??= []).push({ token: a.token, computerId: pc.id, removedAt: t, seqAtRemoval: Math.max(0, ...a.events.keys()) });
  a.token = uid();
}

/** Which change is later (RemovedComputerRules.wins in cbt-service): a change stored after the removal (seq above it) wins. */
function removedWins(cur: { seq: number; from?: RemovedFrom } | undefined, r: { computerId: string; removedAt: number; seqAtRemoval: number }, seq: number) {
  if (!cur) return true;
  if (cur.from) {
    if (cur.from.computerId !== r.computerId && cur.from.removedAt !== r.removedAt) return r.removedAt > cur.from.removedAt;
    return seq > cur.from.seq;
  }
  if (cur.seq > r.seqAtRemoval) return false;
  return seq > cur.seq;
}

/** A removed computer's sync: changes made before its removal kept, later ones refused (changes_after_removal); still a 401. */
async function removedSync(ctx: B1Ctx, b: B5, a: MAttempt, r: NonNullable<MAttempt["removals"]>[number], t: number): Promise<Response> {
  const c = b.cands.find((y) => y.id === a.candId)!;
  const where = b.sittings.find((y) => y.id === c.sittingId);
  const room = where ? roomNames(ctx.uni, b, where.roomId) : {};
  const secret = ctx.req.headers.get("x-cbt-computer") ?? "";
  const pc = secret ? (b.computers ?? []).find((x) => x.secret === secret) : undefined;
  const msg = "The invigilator removed this computer from the room. Ask the invigilator which computer to use and sign in there: your saved answers carry on.";
  if (!pc) return err(403, "computer_not_set_up", "This computer is not set up for this room. Ask the invigilator to set it up.", { room });
  if (where && pc.roomId !== where.roomId) return err(403, "computer_other_room", "This computer is set up for another exam room. Ask the invigilator to set it up for this room, or open the other room's hall link.", { room });
  if (pc.id !== r.computerId) return err(401, "computer_removed", msg);
  const x = await body<{ events?: { seq: number; questionId: string; answer?: unknown; flag?: boolean | null; at?: string | null }[] }>(ctx.req);
  const onPaper = new Set((a.paper?.questions ?? []).map((q) => q.questionId));
  const log = (a.removedLog ??= new Map());
  const acked: number[] = [];
  const rejected: { seq: number; reason: string }[] = [];
  let kept = 0;
  let after = 0;
  const seen = new Set<number>();
  for (const ev of [...(x.events ?? [])].sort((p, q) => p.seq - q.seq)) {
    if (!Number.isInteger(ev.seq) || ev.seq < 1) {
      rejected.push({ seq: ev.seq, reason: "bad_seq" });
      continue;
    }
    if (seen.has(ev.seq)) continue;
    seen.add(ev.seq);
    const key = `${pc.id}:${ev.seq}`;
    const before = log.get(key);
    if (before) {
      if (before === "KEPT" || before === "LATER_ANSWER") acked.push(ev.seq);
      else rejected.push({ seq: ev.seq, reason: before });
      continue;
    }
    const e0 = a.events.get(ev.seq);
    if (e0 && e0.receivedAt !== undefined && e0.receivedAt <= r.removedAt) {
      acked.push(ev.seq); // reached the server before the removal: a replay
      continue;
    }
    const at = ev.at ? Date.parse(ev.at) : NaN;
    let why: string | null = null;
    if (a.submittedAt) why = "submitted";
    else if (!Number.isFinite(at) || at > r.removedAt) why = "changes_after_removal";
    else if (!onPaper.has(ev.questionId)) why = "not_on_paper";
    if (why) {
      log.set(key, why);
      rejected.push({ seq: ev.seq, reason: why });
      if (why === "changes_after_removal") after++;
      continue;
    }
    const isFlag = typeof ev.flag === "boolean";
    const counted = iso(Math.min(at, r.removedAt));
    let won: boolean;
    if (isFlag) {
      a.flags ??= new Map();
      const f = a.flags.get(ev.questionId) as ({ seq: number; flagged: boolean; from?: RemovedFrom } | undefined);
      won = removedWins(f, r, ev.seq);
      if (won) a.flags.set(ev.questionId, { seq: r.seqAtRemoval, flagged: !!ev.flag, from: { computerId: pc.id, seq: ev.seq, removedAt: r.removedAt } } as { seq: number; flagged: boolean });
    } else {
      won = removedWins(a.answers.get(ev.questionId), r, ev.seq);
      if (won) {
        if (ev.answer == null) a.answers.delete(ev.questionId);
        else a.answers.set(ev.questionId, { seq: r.seqAtRemoval, answer: ev.answer, at: counted, from: { computerId: pc.id, seq: ev.seq, removedAt: r.removedAt } });
      }
    }
    log.set(key, won ? "KEPT" : "LATER_ANSWER");
    kept++;
    acked.push(ev.seq);
  }
  return err(401, "computer_removed", msg, { room, removedAt: iso(r.removedAt), removedLabel: time(r.removedAt), acked, rejected, kept, afterRemoval: after, submitted: !!a.submittedAt, serverTime: iso(t) });
}

/** How the changes from removed computers ended, per attempt (the session report). */
function removedCounts(a: MAttempt | null | undefined) {
  const out = { arrived: 0, kept: 0, laterAnswer: 0, afterRemoval: 0, otherRefused: 0 };
  for (const o of a?.removedLog?.values() ?? []) {
    out.arrived++;
    if (o === "KEPT" || o === "LATER_ANSWER") out.kept++;
    if (o === "LATER_ANSWER") out.laterAnswer++;
    else if (o === "changes_after_removal") out.afterRemoval++;
    else if (o !== "KEPT") out.otherRefused++;
  }
  return out;
}
const changes = (n: number) => (n === 1 ? "1 change" : `${n} changes`);
function removedMessage(c: ReturnType<typeof removedCounts>) {
  if (!c.arrived) return "No changes came from a removed computer.";
  let m = `${changes(c.arrived)} ${c.arrived === 1 ? "was" : "were"} sent from a removed computer after it was removed: ${c.kept} accepted (made before the removal)`;
  if (c.laterAnswer) m += `, ${c.laterAnswer} of them already changed again later (on the new computer), so the later answer stands`;
  m += `; ${c.afterRemoval} refused because ${c.afterRemoval === 1 ? "it was" : "they were"} made after the removal`;
  if (c.otherRefused) m += `; ${c.otherRefused} refused for another reason (for example after the exam was handed in)`;
  return `${m}.`;
}
function removedNote(c: ReturnType<typeof removedCounts>) {
  if (!c.arrived) return "";
  return `From a removed computer: ${changes(c.kept)} accepted${c.laterAnswer ? ` (${c.laterAnswer} replaced by a later answer)` : ""}, ${c.afterRemoval} refused (made after removal)${c.otherRefused ? `, ${c.otherRefused} refused (other)` : ""}`;
}

async function hall(ctx: B1Ctx, b: B5): Promise<Response> {
  const { path, method, url } = ctx;
  const u = ctx.uni;
  const t = now(b);
  const st0 = (key: string) => b.sittings.find((x) => x.hallKey === key);
  let m: RegExpMatchArray | null;
  if (path === "/cbt/hall/computers" && method === "POST") {
    const x = await body<{ hallKey?: string; setupCode?: string; label?: string | null }>(ctx.req);
    const st = st0(x.hallKey ?? "");
    if (!st) return err(404, "not_set_up", "This computer is not set up for an exam room. Ask the invigilator.");
    if (!x.setupCode?.trim()) return invalid({ setupCode: "Type the 6-character setup code on the invigilator's screen." }, "Type the setup code.");
    const raw = (x.label ?? "").trim().toUpperCase();
    const seatM = raw.match(/^([A-Z]{1,2})\s*-?\s*(\d{1,3})$/);
    const label = !raw ? null : seatM ? `${seatM[1]}-${seatM[2].padStart(2, "0")}` : raw;
    if (label && (label.length > 20 || !/^[A-Z0-9 .\-/]+$/.test(label))) return invalid({ label: "Type the seat on this computer, for example A-14 (letters and numbers, at most 20)." }, "Check the seat.");
    b.setupTries ??= new Map();
    const tries = (b.setupTries.get(st.roomId) ?? []).filter((v) => t - v < 10 * MIN);
    if (tries.length >= 10) return err(429, "too_many_tries", "Too many wrong setup codes for this room. Wait 10 minutes, then type a new code from the invigilator's screen.");
    const typed = normCode(x.setupCode);
    const matched = (b.setupCodes ?? []).filter((c) => c.roomId === st.roomId && c.code === typed);
    const ok = matched.find((c) => t < c.expiresAt);
    if (!ok) {
      b.setupTries.set(st.roomId, [...tries, t]);
      if (matched.length) return err(401, "setup_code_expired", `That setup code has run out (a code works for ${SETUP_MIN} minutes). Ask the invigilator for a new code.`);
      return err(401, "wrong_setup_code", "That setup code is not right. Check it on the invigilator's screen and type it again.");
    }
    ok.uses++;
    b.computers ??= [];
    const old = ctx.req.headers.get("x-cbt-computer");
    let c = old ? b.computers.find((y) => y.secret === old && !y.removedAt && y.roomId === st.roomId) : undefined;
    const renewed = !!c;
    if (!c) {
      c = { id: uid(), roomId: st.roomId, secret: "", label, enrolledAt: t, expiresAt: t, lastSeen: t, removedAt: null };
      b.computers.push(c);
    }
    c.secret = `${uid()}${uid()}`.replace(/-/g, "");
    if (label) c.label = label;
    c.enrolledAt = t;
    c.expiresAt = t + COMPUTER_DAYS * DAY;
    c.lastSeen = t;
    const names = roomNames(u, b, st.roomId);
    return json(201, { computerSecret: c.secret, computer: computerView(c, t), centre: names.centre, room: names.room, renewed, message: `This computer is set up for ${names.centre} · ${names.room}${c.label ? ` (${c.label})` : ""} until ${day(c.expiresAt)}. It keeps working when the internet drops.` });
  }
  if ((m = path.match(/^\/cbt\/hall\/rooms\/([^/]+)$/)) && method === "GET") {
    const st = st0(m[1]);
    if (!st) return err(404, "not_found", "This computer is not set up for an exam room. Ask the invigilator.");
    const pc = computerFor(ctx, b, st.roomId, t, true);
    if (pc instanceof Response) return pc;
    const slot = b.slots.find((s) => s.id === st.slotId)!;
    const code = courseRef(u, examOfSlot(b, slot).courseId);
    return json(200, {
      centre: centreRef(u, st.centreId).name,
      room: u.rooms.find((r) => r.id === st.roomId)?.name ?? "",
      serverTime: iso(t),
      computer: computerView(pc, t),
      sitting: { id: st.id, course: `${code.code} · ${code.title}`, label: when(slot.startsAt, endsAtOf(b, slot)), status: st.status, startsAt: iso(slot.startsAt), lateUntil: st.startedAt ? iso(st.startedAt + 30 * MIN) : null },
      next: null,
      message: st.status === "ENDED" ? `${code.code} has ended in this room.` : `${code.code} starts at ${time(slot.startsAt)}. Sign-in opens at ${time(slot.startsAt - 60 * MIN)}.`,
    });
  }
  if (path === "/cbt/hall/sign-in" && method === "POST") {
    const x = await body<{ hallKey?: string; matricNumber?: string; slipCode?: string; seat?: string; deviceId?: string }>(ctx.req);
    const st = st0(x.hallKey ?? "");
    if (!st) return err(404, "not_found", "This computer is not set up for an exam room. Ask the invigilator.");
    const pc = computerFor(ctx, b, st.roomId, t, true);
    if (pc instanceof Response) return pc;
    const matric = normMatric(x.matricNumber ?? "");
    const tries = (b.tries.get(matric) ?? []).filter((v) => t - v < 15 * MIN);
    if (tries.length >= 5) return err(429, "too_many_tries", "Too many tries. Ask the invigilator to help you sign in.");
    const slotHere = b.slots.find((s) => s.id === st.slotId)!;
    const mine = b.cands.filter((c) => normMatric(c.matric) === matric && c.state !== "MOVED" && c.slipCode === normCode(x.slipCode ?? ""));
    const c = mine.find((y) => y.slotId === slotHere.id) ?? mine[0];
    if (!c) {
      b.tries.set(matric, [...tries, t]);
      return err(401, "wrong_details", "That matric number and slip code do not match. Check your slip, or ask the invigilator.");
    }
    const slot = b.slots.find((s) => s.id === c.slotId)!;
    const e = examOfSlot(b, slot);
    const code = courseRef(u, e.courseId).code;
    if (c.eligibility !== "ELIGIBLE") return err(403, "not_eligible", c.eligibility === "NOT_PAID" ? `You cannot sit this exam: your ${SEM_LABEL} fee is not paid.` : `You cannot sit this exam: you are not registered for ${code}.`);
    const cst = b.sittings.find((y) => y.id === c.sittingId);
    if (c.centreId !== st.centreId) return err(409, "wrong_centre", `You are booked at ${centreRef(u, c.centreId).name} · ${u.rooms.find((r) => r.id === cst?.roomId)?.name ?? ""} for ${code}, ${at(slot.startsAt)}. Ask the invigilator: only the exams unit can move you.`, { booked: { centre: centreRef(u, c.centreId).name, label: at(slot.startsAt) } });
    if (slot.id !== slotHere.id || t < slot.startsAt - 60 * MIN) return err(409, "wrong_slot", `Your ${code} exam is ${at(slot.startsAt)}. Sign-in opens at ${time(slot.startsAt - 60 * MIN)}.`);
    if (cst && cst.id !== st.id) return err(409, "wrong_room", `Your seat is ${c.seat} in ${u.rooms.find((r) => r.id === cst.roomId)?.name}. Please go to ${u.rooms.find((r) => r.id === cst.roomId)?.name}.`);
    let a = attemptOf(b, c);
    if (a?.submittedAt) return err(409, "already_submitted", `You have already submitted ${code}. Your receipt is ${a.receipt}.`);
    if (st.status === "ENDED") return err(409, "session_ended", "This exam has ended.");
    if (!a && st.startedAt && t > st.startedAt + 30 * MIN) return err(409, "sign_in_closed", `Sign-in closed at ${time(st.startedAt + 30 * MIN)}. Please see the invigilator.`);
    let credited = 0;
    const resumed = !!a;
    if (!a) {
      a = { id: uid(), candId: c.id, token: uid(), revoked: new Set(), receipt: `CBT-${slipFor(`r:${c.id}`).slice(0, 4)}-${String(1000 + Math.floor(rng(c.id)() * 9000))}`, paper: null, events: new Map(), answers: new Map(), flags: new Map(), received: [], clientLastSeq: 0, finalSeq: null, submittedAt: null, lastContact: t, credited: 0, syncedLate: false };
      b.attempts.push(a);
    } else {
      if (a.token) a.revoked.add(a.token);
      a.token = uid();
      if (st.startedAt && st.status === "RUNNING") {
        const gap = Math.max(0, Math.round((t - Math.max(a.lastContact, c.movedPausedAt ?? 0)) / 1000) - 60);
        credited = Math.min(gap, 30 * 60 - a.credited);
        if (c.movedPausedAt) credited = Math.round((t - c.movedPausedAt) / 1000);
        a.credited += Math.max(0, credited);
      }
      c.movedPausedAt = null;
      a.lastContact = t;
    }
    c.state = "SIGNED_IN";
    a.computerId = pc.id;
    return json(200, {
      token: a.token,
      attemptId: a.id,
      candidate: { fullName: c.fullName, matricNumber: c.matric, seat: c.seat, photoUrl: null },
      exam: { course: `${code} · ${courseRef(u, e.courseId).title}`, durationMinutes: e.durationMinutes, label: when(slot.startsAt, endsAtOf(b, slot)) },
      receiptCode: a.receipt,
      resumed,
      pausedSecondsCredited: Math.max(0, credited),
      seatNote: (x.seat || pc.label) && (x.seat || pc.label)!.toUpperCase() !== c.seat ? `Your seat is ${c.seat}. Please move to it.` : null,
      clock: clockOf(b, c),
      serverTime: iso(t),
      ...resumeOf(a),
    });
  }
  const tok = ctx.req.headers.get("x-cbt-token") ?? "";
  const a = b.attempts.find((y) => y.token === tok && tok);
  if (!a) {
    if (tok && path === "/cbt/hall/sync" && method === "POST") {
      for (const y of b.attempts) {
        const r = y.removals?.find((z) => z.token === tok);
        if (r) return removedSync(ctx, b, y, r, t);
      }
    }
    if (b.attempts.some((y) => y.revoked.has(`removed:${tok}`))) return err(401, "computer_removed", "The invigilator removed this computer from the room. Ask the invigilator which computer to use and sign in there: your saved answers carry on.");
    if (b.attempts.some((y) => y.revoked.has(tok))) return err(401, "token_revoked", "You signed in on another computer. Continue there, or sign in again here.");
    return err(401, "signed_out", "Sign in again with your matric number and slip code.");
  }
  const c = b.cands.find((y) => y.id === a.candId)!;
  const slot = b.slots.find((s) => s.id === c.slotId)!;
  const e = examOfSlot(b, slot);
  const where = b.sittings.find((y) => y.id === c.sittingId);
  if (where && path !== "/cbt/hall/receipt") {
    const pc = computerFor(ctx, b, where.roomId, t, false);
    if (pc instanceof Response) return pc;
  }
  if (path === "/cbt/hall/paper" && method === "GET") {
    if (url.searchParams.get("fail") === "1") return err(503, "paper_unavailable", "The exam paper could not be fetched. Ask the invigilator; try again in a minute.");
    a.paper ??= drawPaper(b, e, c.studentId, false);
    return json(200, { attemptId: a.id, paperId: `paper-${a.id}`, version: e.paperVersion || 1, checksum: `sha256-${a.id.slice(0, 8)}`, paper: a.paper, receiptCode: a.receipt, clock: clockOf(b, c), serverTime: iso(t) });
  }
  if (path === "/cbt/hall/receipt" && method === "GET") {
    return json(200, { receiptCode: a.receipt, submitted: !!a.submittedAt, submittedAt: a.submittedAt ? iso(a.submittedAt) : null, submittedLabel: a.submittedAt ? `${day(a.submittedAt)} · ${time(a.submittedAt)}` : null, answered: a.answers.size, questions: a.paper?.questions.length ?? 0, emailed: !!a.submittedAt, syncedLate: a.syncedLate, state: liveState(b, c) });
  }
  if (path === "/cbt/hall/sync" && method === "POST") {
    const x = await body<{ events?: { seq: number; questionId: string; answer?: unknown; flag?: boolean | null; at: string }[]; lastSeq?: number | null; final?: boolean; finalSeq?: number | null }>(ctx.req);
    a.lastContact = t;
    if (typeof x.lastSeq === "number" && x.lastSeq > a.clientLastSeq) a.clientLastSeq = x.lastSeq;
    const ck = clockOf(b, c);
    if (x.final && a.finalSeq === null && !a.submittedAt) {
      a.finalSeq = Math.max(0, x.finalSeq ?? x.lastSeq ?? ackedThrough(a));
      if (a.finalSeq > a.clientLastSeq) a.clientLastSeq = a.finalSeq;
    }
    const onPaper = new Set((a.paper?.questions ?? []).map((q) => q.questionId));
    const hardEnd = ck.endsAt ? Date.parse(ck.endsAt) + 60_000 : Infinity;
    const acked: number[] = [];
    const rejected: { seq: number; reason: string }[] = [];
    for (const ev of x.events ?? []) {
      a.received.push(ev.seq);
      if (!Number.isInteger(ev.seq) || ev.seq < 1) {
        rejected.push({ seq: ev.seq, reason: "bad_seq" });
        continue;
      }
      if (a.events.has(ev.seq)) {
        const prev = a.events.get(ev.seq)!;
        if (prev.rejected) rejected.push({ seq: ev.seq, reason: prev.rejected });
        else acked.push(ev.seq);
        continue;
      }
      const isFlag = typeof ev.flag === "boolean" ? ev.flag : undefined;
      let why: string | null = null;
      if (!onPaper.has(ev.questionId)) why = "not_on_paper";
      else if (ck.status === "WAITING") why = "not_started";
      else if (a.submittedAt || (a.finalSeq !== null && ev.seq > a.finalSeq)) why = "submitted";
      else if (Date.parse(ev.at) > hardEnd) why = "after_time";
      else if (isFlag === undefined && typeof (ev.answer as { text?: string } | null)?.text === "string" && (ev.answer as { text: string }).text.length > 20_000) why = "answer_too_long";
      a.events.set(ev.seq, { questionId: ev.questionId, answer: isFlag === undefined ? (ev.answer ?? null) : null, flag: isFlag, at: ev.at, rejected: why, receivedAt: t });
      if (why) {
        rejected.push({ seq: ev.seq, reason: why });
        continue;
      }
      if (isFlag !== undefined) {
        // a flag event: never an answer (docs/api-b5-cbt.md §5)
        a.flags ??= new Map();
        const f = a.flags.get(ev.questionId);
        if (!f || f.seq < ev.seq) a.flags.set(ev.questionId, { seq: ev.seq, flagged: isFlag });
        acked.push(ev.seq);
        continue;
      }
      const cur = a.answers.get(ev.questionId);
      if (!cur || cur.seq < ev.seq) {
        if (ev.answer == null) a.answers.delete(ev.questionId);
        else a.answers.set(ev.questionId, { seq: ev.seq, answer: ev.answer, at: ev.at });
      }
      acked.push(ev.seq);
    }
    const through = ackedThrough(a);
    const missing = gapRanges(a, through, Math.max(a.clientLastSeq, a.finalSeq ?? 0));
    if (a.finalSeq !== null && !a.submittedAt && through >= a.finalSeq) {
      a.submittedAt = t;
      a.syncedLate = ck.status === "ENDED" && t > hardEnd;
      c.state = "SUBMITTED";
    }
    if (!a.submittedAt && !["OFFLINE", "PAUSED"].includes(c.state)) c.state = ck.status === "RUNNING" ? "WRITING" : c.state;
    return json(200, { acked, ackedThrough: through, missing, rejected, serverTime: iso(t), clock: clockOf(b, c), state: liveState(b, c), submitted: !!a.submittedAt, receiptCode: a.receipt, message: a.submittedAt ? "Submitted" : null });
  }
  return err(404, "not_found", "Nothing here.");
}

// ---------------------------------------------------------------- dev (mock only; the real service has /dev/cbt/clock and jobs)

async function dev(ctx: B1Ctx, b: B5): Promise<Response | null> {
  const { path, method, url } = ctx;
  if (path === "/dev/cbt/clock") {
    if (method === "DELETE") b.offset = 0;
    if (method === "PUT") {
      const x = await body<{ advanceMinutes?: number; at?: string }>(ctx.req);
      if (x.at) b.offset = Date.parse(x.at) - Date.now();
      else b.offset += Number(x.advanceMinutes ?? 0) * MIN;
    }
    return json(200, { now: iso(now(b)), offsetMinutes: b.offset / MIN });
  }
  if (path === "/dev/cbt/mock/hall-ready" && method === "POST") {
    // the Akure CSC 201 room: started now, every attempt cleared (the hall spec)
    const st = b.sittings.find((x) => x.hallKey === "hk-akr-csc201");
    if (!st) return notFound("the demo room");
    b.offset = 0;
    const slot = b.slots.find((s) => s.id === st.slotId)!;
    slot.startsAt = Math.floor((Date.now() - 5 * MIN) / MIN) * MIN;
    Object.assign(st, { status: "RUNNING", startedAt: Date.now(), pausedAt: null, pausedMs: 0, endedAt: null });
    const ids = new Set(b.cands.filter((c) => c.sittingId === st.id).map((c) => c.id));
    b.attempts = b.attempts.filter((a) => !ids.has(a.candId));
    b.cands.filter((c) => ids.has(c.id) && c.eligibility === "ELIGIBLE").forEach((c) => {
      c.state = "SEATED";
      c.extraMinutes = 0;
    });
    b.tries.clear();
    b.setupTries?.clear();
    return json(200, { hallKey: st.hallKey, matricNumber: "WU/ODL/24/0153", slipCode: "K7Q-2MX", setupCode: newSetupCode(b, st.roomId, now(b)).code });
  }
  let dm: RegExpMatchArray | null;
  if ((dm = path.match(/^\/dev\/cbt\/rooms\/([^/]+)\/setup-code$/)) && method === "POST") {
    const st = b.sittings.find((x) => x.hallKey === dm![1]);
    if (!st) return err(404, "not_set_up", "No room has that hall key.");
    const x = newSetupCode(b, st.roomId, now(b));
    return json(200, { code: x.code, display: showSetup(x.code), expiresAt: iso(x.expiresAt) });
  }
  if (path === "/dev/cbt/mock/remove-computer" && method === "POST") {
    // the invigilator's "Remove" for the computer a candidate is writing on (the hall spec; the console needs a staff session)
    const x = await body<{ matric?: string }>(ctx.req);
    const c = b.cands.find((y) => normMatric(y.matric) === normMatric(x.matric ?? "") && attemptOf(b, y));
    const a = c ? attemptOf(b, c) : null;
    const pc = a ? (b.computers ?? []).find((y) => y.id === a.computerId) : undefined;
    if (!a || !pc) return notFound("a computer that candidate is writing on");
    const t = now(b);
    pc.removedAt = t;
    if (!a.submittedAt) stopOnRemoved(a, pc, t);
    return json(200, { computerId: pc.id, removedAt: iso(t) });
  }
  if (path === "/dev/cbt/mock/attempt" && method === "GET") {
    const matric = normMatric(url.searchParams.get("matric") ?? "");
    const c = b.cands.find((x) => normMatric(x.matric) === matric && attemptOf(b, x));
    const a = c ? attemptOf(b, c) : null;
    if (!a) return notFound("an attempt for that matric number");
    const counts = new Map<number, number>();
    a.received.forEach((s) => counts.set(s, (counts.get(s) ?? 0) + 1));
    return json(200, { attemptId: a.id, received: a.received, stored: [...a.events.keys()].sort((x, y) => x - y), ackedThrough: ackedThrough(a), duplicates: [...counts.values()].filter((v) => v > 1).length, answers: Object.fromEntries([...a.answers].map(([k, v]) => [k, v.answer])), flagged: [...(a.flags ?? new Map<string, { seq: number; flagged: boolean }>())].filter(([, v]) => v.flagged).map(([k]) => k), finalSeq: a.finalSeq, submitted: !!a.submittedAt, syncedLate: a.syncedLate, removed: removedCounts(a) });
  }
  return null;
}
