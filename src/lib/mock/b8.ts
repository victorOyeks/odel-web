// B8 mock (ODEL_MOCK_API=1): assessment-service (docs/api-b8-assessments.md), in memory per university.
// The demo (Wesley), 2026/2027 · 1st semester. Dr Funmi Bello lectures CSC 201 (Data Structures and Algorithms) with the
// 30 students of the B6 score sheet: Quiz 1 · Arrays closed (short answers still to mark), Assignment 1 · Linked lists past its
// due date (late work accepted for 7 days, 10% off; Tunde Ajayi's upload is 41% similar to Grace Eze's and waits on hold),
// Quiz 2 · Stacks open now (20 minutes, 2 attempts, results after submitting), Assignment 2 · Queues open, and a draft. Mr Dele
// Ojo marks the Akure group; the Abuja group has no facilitator. Dr Musa Lawal's CSC 203 has a quiz that closed before Adeola
// Okafor attempted it and an assignment whose due date passed (no late work). Prof. Kehinde Adeyemi (HOD), the director and
// management read everything and change nothing.
import type { Uni } from "./b1-data";
import { applyCoursework, classList } from "./b6";
import { body, err, invalid, json, noContent, notFound, signedOut, uid, type B1Ctx } from "./b1-util";

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const SEMESTER = { id: "sem-2627-1", label: "2026/2027 · 1st semester" };

type QType = "MCQ" | "TRUE_FALSE" | "FILL_IN" | "SHORT_ANSWER";
interface MQuestion {
  id: string;
  courseId: string;
  type: QType;
  text: string;
  options?: string[];
  answer?: string;
  acceptedAnswers?: string[];
  modelAnswer?: string;
  marks: number;
  topic?: string;
}
interface MLevel {
  id: string;
  label: string;
  marks: number;
}
interface MCriterion {
  id: string;
  title: string;
  levels: MLevel[];
}
interface MAssessment {
  id: string;
  courseId: string;
  kind: "QUIZ" | "ASSIGNMENT";
  title: string;
  instructions?: string;
  status: "DRAFT" | "PUBLISHED" | "CLOSED";
  opensAt: number;
  closesAt: number;
  weight?: number;
  quiz?: { timeLimitMinutes?: number; attemptLimit: number; showResults: "AFTER_SUBMIT" | "AFTER_CLOSE"; questionIds: string[] };
  assignment?: {
    lateRule: "ACCEPT" | "CLOSED";
    latePenaltyPercent: number;
    lateClosesAt?: number;
    maxFileMb: number;
    allowedTypes: string[];
    markingDueOn?: string;
    brief?: { fileName: string; key: string };
    rubric: MCriterion[];
  };
}
interface MAttempt {
  id: string;
  assessmentId: string;
  studentId: string;
  number: number;
  token: string;
  startedAt: number;
  endsAt: number;
  status: "IN_PROGRESS" | "SUBMITTED";
  autoSubmitted: boolean;
  answers: Record<string, string>;
  /** hand marks for short answers */
  hand: Record<string, { marks: number; feedback?: string }>;
  submittedAt?: number;
}
interface MSubmission {
  id: string;
  assessmentId: string;
  studentId: string;
  fileName: string;
  sizeBytes: number;
  key: string;
  submittedAt: number;
  version: number;
  receiptCode: string;
  late: boolean;
  chosen: Record<string, { levelId: string; comment?: string }> | null;
  feedback?: string;
  markedBy?: string;
  released: boolean;
  /** the mark as last released (a change after release needs a reason) */
  releasedMark?: number;
  similarity: number | null;
  source?: string;
  decision?: "CLEARED" | "HELD";
  decisionNote?: string;
}
interface MExtension {
  id: string;
  assessmentId: string;
  studentId: string;
  reason: string;
  askedFor?: string;
  askedAt: number;
  status: "REQUESTED" | "APPROVED" | "DECLINED";
  newDueAt?: number;
  decidedBy?: string;
  note?: string;
}
interface MCourse {
  id: string;
  code: string;
  title: string;
  lecturer: string;
  facilitators: Record<string, string | undefined>;
}
interface B8 {
  courses: MCourse[];
  students: { id: string; name: string; matric: string; centre: string }[];
  questions: MQuestion[];
  assessments: MAssessment[];
  attempts: MAttempt[];
  submissions: MSubmission[];
  extensions: MExtension[];
  extra: Map<string, { attemptLimit: number; closesAt: number }>;
  sent: Map<string, { at: number; cas: Map<string, number> }>;
  shortAnswersDone: Set<string>;
}

const g = globalThis as unknown as { __odelB8?: Map<Uni, B8> };

// ---------------------------------------------------------------- labels (Lagos time)
const fmt = (t: number, opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Lagos", ...opts }).format(new Date(t));
const day = (t: number) => fmt(t, { weekday: "short", day: "numeric", month: "short" }).replace(",", "");
const time = (t: number) => fmt(t, { hour: "numeric", minute: "2-digit", hour12: true }).toLowerCase();
const when = (t: number) => `${day(t)}, ${time(t)}`;
const iso = (t: number) => new Date(t).toISOString();
const ymd = (t: number) => new Date(t + HOUR).toISOString().slice(0, 10);
const round2 = (v: number) => Math.round(v * 100) / 100;
const isHalf = (v: number) => Number.isFinite(v) && Math.round(v * 2) === v * 2;

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** End of a Lagos day (11:59 pm). */
const endOfDay = (date: string) => Date.parse(`${date}T23:59:00+01:00`);

// ---------------------------------------------------------------- seed
function seed(u: Uni, demo: boolean): B8 {
  const now = Date.now();
  const b: B8 = {
    courses: [
      { id: "c-csc201", code: "CSC 201", title: "Data Structures and Algorithms", lecturer: "Dr Funmi Bello", facilitators: { "Akure Study Centre": "Mr Dele Ojo", "Ondo (main campus)": "Mrs Toyin Bakare", "Lagos (Ikeja) Study Centre": "Mr Chuka Eze", "Ibadan Study Centre": "Mrs Ronke Ade" } },
      { id: "c-csc203", code: "CSC 203", title: "Computer Architecture", lecturer: "Dr Musa Lawal", facilitators: { "Akure Study Centre": "Mr Dele Ojo" } },
    ],
    students: demo ? classList(u, demo) : [],
    questions: [],
    assessments: [],
    attempts: [],
    submissions: [],
    extensions: [],
    extra: new Map(),
    sent: new Map(),
    shortAnswersDone: new Set(),
  };
  if (!demo) return b;

  const q = (id: string, courseId: string, type: QType, text: string, extra: Partial<MQuestion> = {}): MQuestion => {
    const question: MQuestion = { id, courseId, type, text, marks: 1, ...extra };
    b.questions.push(question);
    return question;
  };
  // CSC 201 bank
  q("q-arr-1", "c-csc201", "MCQ", "What is the index of the first element of an array in Java?", { options: ["0", "1", "-1", "It depends on the array"], answer: "0", topic: "Arrays" });
  q("q-arr-2", "c-csc201", "TRUE_FALSE", "An array's length can change after it is created.", { answer: "false", topic: "Arrays" });
  q("q-arr-3", "c-csc201", "FILL_IN", "Reading an element at a given index takes ______ time.", { acceptedAnswers: ["constant", "O(1)"], topic: "Arrays" });
  // Numeric options on purpose: the right option is "3" (index 1), so a review that reads the answer as an option number would show "4".
  q("q-arr-4", "c-csc201", "MCQ", "int[] a = {7, 2}; what is a[0] / a[1] in Java?", { options: ["2", "3", "3.5", "4"], answer: "1", topic: "Arrays" });
  q("q-arr-5", "c-csc201", "SHORT_ANSWER", "Explain why inserting at the front of an array is slow.", { marks: 2, modelAnswer: "Every element has to move one place to the right, so it takes time in proportion to the length (O(n)).", topic: "Arrays" });
  q("q-stk-1", "c-csc201", "MCQ", "Which operation removes the top element of a stack?", { options: ["push", "pop", "peek", "enqueue"], answer: "1", topic: "Stacks" });
  q("q-stk-2", "c-csc201", "TRUE_FALSE", "A stack is last in, first out.", { answer: "true", topic: "Stacks" });
  q("q-stk-3", "c-csc201", "FILL_IN", "Adding an element to a stack is called a ______.", { acceptedAnswers: ["push"], topic: "Stacks" });
  q("q-stk-4", "c-csc201", "SHORT_ANSWER", "Explain what happens when you pop from an empty stack.", { marks: 2, modelAnswer: "There is nothing to remove: the stack underflows, so the program raises an error (or returns a signal value).", topic: "Stacks" });
  q("q-rec-1", "c-csc201", "MCQ", "Which data structure does recursion use behind the scenes?", { options: ["Queue", "Stack", "Heap", "Linked list"], answer: "1", topic: "Recursion" });
  q("q-rec-2", "c-csc201", "TRUE_FALSE", "Every recursive method needs a base case.", { answer: "true", topic: "Recursion" });
  // CSC 203 bank
  q("q-pip-1", "c-csc203", "FILL_IN", "Passing a result straight from one pipeline stage to an earlier one is called ______.", { acceptedAnswers: ["forwarding", "bypassing"], topic: "Pipelining" });
  q("q-pip-2", "c-csc203", "TRUE_FALSE", "A five-stage pipeline finishes each instruction five times faster.", { answer: "false", topic: "Pipelining" });

  const rubric = (): MCriterion[] => [
    { id: "cr-1", title: "Correct insertion", levels: [{ id: "lv-1a", label: "Full", marks: 4 }, { id: "lv-1b", label: "Partly", marks: 2 }, { id: "lv-1c", label: "Missing", marks: 0 }] },
    { id: "cr-2", title: "Correct deletion", levels: [{ id: "lv-2a", label: "Full", marks: 3 }, { id: "lv-2b", label: "Partly", marks: 1.5 }, { id: "lv-2c", label: "Missing", marks: 0 }] },
    { id: "cr-3", title: "Clear code", levels: [{ id: "lv-3a", label: "Clear", marks: 2 }, { id: "lv-3b", label: "Hard to follow", marks: 1 }, { id: "lv-3c", label: "Missing", marks: 0 }] },
    { id: "cr-4", title: "Tested with examples", levels: [{ id: "lv-4a", label: "Yes", marks: 1 }, { id: "lv-4b", label: "No", marks: 0 }] },
  ];
  const quiz1: MAssessment = {
    id: "as-q1",
    courseId: "c-csc201",
    kind: "QUIZ",
    title: "Quiz 1 · Arrays",
    instructions: "Answer every question. You have 20 minutes once you start.",
    status: "PUBLISHED",
    opensAt: now - 20 * DAY,
    closesAt: now - 6 * DAY,
    weight: 5,
    quiz: { timeLimitMinutes: 20, attemptLimit: 2, showResults: "AFTER_CLOSE", questionIds: ["q-arr-1", "q-arr-2", "q-arr-3", "q-arr-4", "q-arr-5"] },
  };
  const assignment1: MAssessment = {
    id: "as-a1",
    courseId: "c-csc201",
    kind: "ASSIGNMENT",
    title: "Assignment 1 · Linked lists",
    instructions: "Write a singly linked list with insert and delete at any position. Upload your code and a short report with two test runs.",
    status: "PUBLISHED",
    opensAt: now - 12 * DAY,
    closesAt: now - 2 * DAY,
    weight: 10,
    assignment: { lateRule: "ACCEPT", latePenaltyPercent: 10, lateClosesAt: now + 5 * DAY, maxFileMb: 10, allowedTypes: ["pdf", "docx", "txt"], markingDueOn: ymd(now + 5 * DAY), rubric: rubric() },
  };
  const quiz2: MAssessment = {
    id: "as-q2",
    courseId: "c-csc201",
    kind: "QUIZ",
    title: "Quiz 2 · Stacks",
    instructions: "Four questions. Your answers save as you go; if your connection drops, open the quiz again to carry on.",
    status: "PUBLISHED",
    opensAt: now - DAY,
    closesAt: now + 3 * DAY,
    weight: 5,
    quiz: { timeLimitMinutes: 20, attemptLimit: 2, showResults: "AFTER_SUBMIT", questionIds: ["q-stk-1", "q-stk-2", "q-stk-3", "q-stk-4"] },
  };
  const assignment2: MAssessment = {
    id: "as-a2",
    courseId: "c-csc201",
    kind: "ASSIGNMENT",
    title: "Assignment 2 · Queues",
    instructions: "Build a queue on top of two stacks and explain the cost of each operation in one page.",
    status: "PUBLISHED",
    opensAt: now - 2 * DAY,
    closesAt: now + 6 * DAY,
    weight: 10,
    assignment: { lateRule: "ACCEPT", latePenaltyPercent: 10, lateClosesAt: now + 13 * DAY, maxFileMb: 10, allowedTypes: ["pdf", "docx", "txt"], markingDueOn: ymd(now + 13 * DAY), rubric: rubric().map((c) => ({ ...c, id: `a2-${c.id}`, levels: c.levels.map((l) => ({ ...l, id: `a2-${l.id}` })) })) },
  };
  const draft: MAssessment = {
    id: "as-q3",
    courseId: "c-csc201",
    kind: "QUIZ",
    title: "Quiz 3 · Recursion",
    status: "DRAFT",
    opensAt: now + 8 * DAY,
    closesAt: now + 10 * DAY,
    quiz: { timeLimitMinutes: 15, attemptLimit: 1, showResults: "AFTER_CLOSE", questionIds: ["q-rec-1", "q-rec-2"] },
  };
  const pipelining: MAssessment = {
    id: "as-203-q1",
    courseId: "c-csc203",
    kind: "QUIZ",
    title: "Quiz 1 · Pipelining",
    status: "PUBLISHED",
    opensAt: now - 9 * DAY,
    closesAt: now - 3 * DAY,
    weight: 10,
    quiz: { timeLimitMinutes: 15, attemptLimit: 1, showResults: "AFTER_CLOSE", questionIds: ["q-pip-1", "q-pip-2"] },
  };
  const caches: MAssessment = {
    id: "as-203-a1",
    courseId: "c-csc203",
    kind: "ASSIGNMENT",
    title: "Assignment 1 · Caches",
    instructions: "Work out the hit rate for the three access patterns in the brief.",
    status: "PUBLISHED",
    opensAt: now - 10 * DAY,
    closesAt: now - DAY,
    weight: 20,
    assignment: { lateRule: "CLOSED", latePenaltyPercent: 0, maxFileMb: 10, allowedTypes: ["pdf", "docx"], markingDueOn: ymd(now + 6 * DAY), rubric: [{ id: "cr-c1", title: "Hit rates right", levels: [{ id: "lv-c1a", label: "All three", marks: 6 }, { id: "lv-c1b", label: "Some", marks: 3 }, { id: "lv-c1c", label: "None", marks: 0 }] }, { id: "cr-c2", title: "Working shown", levels: [{ id: "lv-c2a", label: "Yes", marks: 4 }, { id: "lv-c2b", label: "No", marks: 0 }] }] },
  };
  b.assessments.push(quiz1, assignment1, quiz2, assignment2, draft, pipelining, caches);

  // Quiz 1: everyone but Ese Omoregie attempted; a third of the short answers are still to mark.
  b.students.forEach((s, i) => {
    if (s.id === "rs-30") return;
    const h = hash(s.id + "q1");
    const answers: Record<string, string> = {
      "q-arr-1": h % 5 === 0 ? "1" : "0",
      "q-arr-2": h % 7 === 0 ? "true" : "false",
      "q-arr-3": h % 3 === 0 ? "linear" : "Constant",
      "q-arr-4": h % 4 === 0 ? "2" : "1",
      "q-arr-5": "Because all the other elements have to shift along by one place.",
    };
    const hand: MAttempt["hand"] = {};
    if (i % 3 !== 2) hand["q-arr-5"] = { marks: h % 2 ? 2 : 1.5 };
    b.attempts.push({ id: `at-q1-${s.id}`, assessmentId: "as-q1", studentId: s.id, number: 1, token: uid(), startedAt: quiz1.opensAt + DAY + i * HOUR, endsAt: quiz1.opensAt + DAY + i * HOUR + 20 * MIN, status: "SUBMITTED", autoSubmitted: false, answers, hand, submittedAt: quiz1.opensAt + DAY + i * HOUR + 14 * MIN });
  });
  // Quiz 2: six students have already finished.
  b.students.slice(4, 10).forEach((s, i) => {
    b.attempts.push({ id: `at-q2-${s.id}`, assessmentId: "as-q2", studentId: s.id, number: 1, token: uid(), startedAt: now - 20 * HOUR + i * HOUR, endsAt: now - 20 * HOUR + i * HOUR + 20 * MIN, status: "SUBMITTED", autoSubmitted: false, answers: { "q-stk-1": "1", "q-stk-2": i % 2 ? "true" : "false", "q-stk-3": "Push", "q-stk-4": "It underflows and throws an error." }, hand: {}, submittedAt: now - 20 * HOUR + i * HOUR + 12 * MIN });
  });

  // Assignment 1: most handed in; some late; Tunde's is 41% like Grace's (on hold); Adeola's was marked and released.
  const fullMarks = (crit: MCriterion[], pick: number[]) => Object.fromEntries(crit.map((c, k) => [c.id, { levelId: c.levels[Math.min(pick[k] ?? 0, c.levels.length - 1)].id }]));
  b.students.forEach((s, i) => {
    if (i >= 24) return; // six have not handed in
    const late = i === 20 || i === 21;
    const submittedAt = late ? assignment1.closesAt + (i - 19) * DAY : assignment1.closesAt - (i + 1) * 3 * HOUR;
    const marked = i < 14 && s.id !== "st-2";
    const isTunde = s.id === "st-2";
    const isGrace = s.id === "rs-5";
    b.submissions.push({
      id: `sb-a1-${s.id}`,
      assessmentId: "as-a1",
      studentId: s.id,
      fileName: `${s.name.split(" ")[1].toLowerCase()}-linked-list.pdf`,
      sizeBytes: 380_000 + (hash(s.id) % 900_000),
      key: `assessments/mock/${s.id}-a1.pdf`,
      submittedAt,
      version: i % 6 === 0 ? 2 : 1,
      receiptCode: `A1-${(hash(s.id) % 46656).toString(36).toUpperCase().padStart(3, "0")}${(i + 10).toString(36).toUpperCase()}Q`,
      late,
      chosen: marked ? fullMarks(assignment1.assignment!.rubric, s.id === "st-1" ? [0, 0, 1, 0] : [hash(s.id) % 2, hash(s.id + "d") % 3, 0, hash(s.id) % 2]) : null,
      feedback: marked ? (s.id === "st-1" ? "Good work. The tail is not updated when you delete the last node; check that case." : "Clear and well tested.") : undefined,
      markedBy: marked ? (s.centre === "Akure Study Centre" ? "Mr Dele Ojo" : "Dr Funmi Bello") : undefined,
      released: marked && i < 6,
      releasedMark: undefined,
      similarity: isTunde ? 41 : isGrace ? 38 : hash(s.id) % 12,
      source: isTunde ? sourceLabel(b, "rs-5") : isGrace ? sourceLabel(b, "st-2") : undefined,
    });
  });
  for (const sub of b.submissions) if (sub.released) sub.releasedMark = markOf(b, sub)?.finalMark;

  b.extensions.push(
    { id: "ex-1", assessmentId: "as-a1", studentId: "rs-26", reason: "I was admitted at the General Hospital, Akure from Sat 6 to Tue 9. My discharge note is with my coordinator.", askedFor: ymd(now + 2 * DAY), askedAt: now - 3 * DAY, status: "REQUESTED" },
    { id: "ex-2", assessmentId: "as-a1", studentId: "rs-20", reason: "Flooding cut power at home for four days.", askedFor: ymd(now + DAY), askedAt: now - 5 * DAY, status: "APPROVED", newDueAt: endOfDay(ymd(now + DAY)), decidedBy: "Dr Funmi Bello", note: "Approved. Hand it in by then." },
  );
  return b;
}

function sourceLabel(b: B8, studentId: string) {
  const s = b.students.find((x) => x.id === studentId);
  return s ? `${s.name} · ${s.centre.replace(" Study Centre", "")} · this assignment` : "Another student · this assignment";
}

function b8For(u: Uni, demo: boolean): B8 {
  if (!g.__odelB8) g.__odelB8 = new Map();
  let b = g.__odelB8.get(u);
  if (!b) {
    b = seed(u, demo);
    g.__odelB8.set(u, b);
  }
  return b;
}

// ---------------------------------------------------------------- working things out
const course = (b: B8, id: string) => b.courses.find((c) => c.id === id);
const student = (b: B8, id: string) => b.students.find((s) => s.id === id);
const questionsOf = (b: B8, a: MAssessment) => (a.quiz?.questionIds ?? []).map((id) => b.questions.find((q) => q.id === id)).filter((q): q is MQuestion => !!q);
const rubricTotal = (a: MAssessment) => round2((a.assignment?.rubric ?? []).reduce((sum, c) => sum + Math.max(0, ...c.levels.map((l) => l.marks)), 0));
const totalMarks = (b: B8, a: MAssessment) => (a.kind === "QUIZ" ? round2(questionsOf(b, a).reduce((sum, q) => sum + q.marks, 0)) : rubricTotal(a));

function stateOf(a: MAssessment): "DRAFT" | "SCHEDULED" | "OPEN" | "CLOSED" {
  if (a.status === "DRAFT") return "DRAFT";
  if (a.status === "CLOSED") return "CLOSED";
  if (Date.now() < a.opensAt) return "SCHEDULED";
  if (Date.now() >= a.closesAt) return "CLOSED";
  return "OPEN";
}
function stateLabel(a: MAssessment): string {
  const state = stateOf(a);
  if (state === "DRAFT") return "Draft";
  if (state === "SCHEDULED") return `Opens ${when(a.opensAt)}`;
  if (state === "CLOSED") return `Closed ${day(Math.min(a.closesAt, Date.now()))}`;
  return a.kind === "QUIZ" ? `Open · closes ${when(a.closesAt)}` : `Open · due ${when(a.closesAt)}`;
}

function sameText(a: string, z: string) {
  return a.toLowerCase().replace(/\s+/g, "") === z.toLowerCase().replace(/\s+/g, "");
}
/** Auto-marks one answer; null for a short answer (by hand). */
function autoRight(q: MQuestion, answer: string | undefined): boolean | null {
  if (q.type === "SHORT_ANSWER") return null;
  if (answer == null || answer === "") return false;
  if (q.type === "FILL_IN") return (q.acceptedAnswers ?? []).some((x) => sameText(x, answer));
  return answer === q.answer;
}
/** The right answer in words, as the API sends it: the option's text, True / False, or the first accepted answer. */
function rightAnswerText(q: MQuestion): string | undefined {
  if (q.type === "MCQ") return q.options?.[Number(q.answer)];
  if (q.type === "TRUE_FALSE") return q.answer === "true" ? "True" : "False";
  return (q.acceptedAnswers ?? [])[0];
}
function attemptScore(b: B8, at: MAttempt) {
  const a = b.assessments.find((x) => x.id === at.assessmentId)!;
  let score = 0;
  let toMark = 0;
  for (const q of questionsOf(b, a)) {
    const right = autoRight(q, at.answers[q.id]);
    if (right === null) {
      const hand = at.hand[q.id];
      if (hand) score += hand.marks;
      else if (at.answers[q.id]) toMark++;
    } else if (right) score += q.marks;
  }
  return { score: round2(score), toMark };
}

/** Submits attempts whose time has run out (what the API's next call or its job does). */
function sweep(b: B8): number {
  let n = 0;
  for (const at of b.attempts) {
    if (at.status === "IN_PROGRESS" && Date.now() >= at.endsAt) {
      at.status = "SUBMITTED";
      at.autoSubmitted = true;
      at.submittedAt = at.endsAt;
      n++;
    }
  }
  return n;
}

function markOf(b: B8, s: MSubmission) {
  const a = b.assessments.find((x) => x.id === s.assessmentId)!;
  if (!s.chosen) return null;
  let mark = 0;
  for (const c of a.assignment!.rubric) {
    const level = c.levels.find((l) => l.id === s.chosen![c.id]?.levelId);
    if (level) mark += level.marks;
  }
  const penalty = s.late ? round2((rubricTotal(a) * (a.assignment!.latePenaltyPercent ?? 0)) / 100) : 0;
  return { mark: round2(mark), penalty, finalMark: round2(Math.max(0, mark - penalty)) };
}
const flagged = (s: MSubmission) => (s.similarity ?? 0) >= 30;
const onHold = (s: MSubmission) => flagged(s) && s.decision !== "CLEARED";
const originalityStatus = (s: MSubmission) => (Date.now() - s.submittedAt < 5000 ? "PENDING" : s.fileName.endsWith(".jpg") || s.fileName.endsWith(".png") ? "NO_TEXT" : "DONE");

function extensionFor(b: B8, assessmentId: string, studentId: string) {
  const list = b.extensions.filter((e) => e.assessmentId === assessmentId && e.studentId === studentId);
  return list[list.length - 1];
}
/** Her due time: the assignment's, or her approved extension's. */
function dueFor(b: B8, a: MAssessment, studentId: string) {
  const ext = extensionFor(b, a.id, studentId);
  return ext?.status === "APPROVED" && ext.newDueAt ? Math.max(ext.newDueAt, a.closesAt) : a.closesAt;
}
/** "ON_TIME", "LATE" or the reason she cannot hand in now. */
function canSubmit(b: B8, a: MAssessment, studentId: string): { ok: true; late: boolean } | { ok: false; reason: string } {
  if (a.status !== "PUBLISHED" || Date.now() < a.opensAt) return { ok: false, reason: a.status === "CLOSED" ? "The lecturer closed this assignment early." : `It opens ${when(a.opensAt)}.` };
  const due = dueFor(b, a, studentId);
  if (Date.now() < due) return { ok: true, late: false };
  const mine = b.submissions.find((s) => s.assessmentId === a.id && s.studentId === studentId);
  if (mine) return { ok: false, reason: `The due time has passed (${when(due)}), so your work can no longer be replaced.` };
  if (a.assignment!.lateRule === "ACCEPT" && Date.now() < (a.assignment!.lateClosesAt ?? due + 7 * DAY)) return { ok: true, late: true };
  return { ok: false, reason: `This assignment closed on ${when(due)}. You can ask ${course(b, a.courseId)?.lecturer ?? "your lecturer"} for more time until ${day(a.closesAt + 7 * DAY)}.` };
}

function attemptLimitFor(b: B8, a: MAssessment, studentId: string) {
  const extra = b.extra.get(`${a.id}:${studentId}`);
  return { attemptLimit: extra?.attemptLimit ?? a.quiz!.attemptLimit, closesAt: extra?.closesAt ?? a.closesAt };
}
const resultsShown = (a: MAssessment) => a.quiz?.showResults === "AFTER_SUBMIT" || Date.now() >= a.closesAt;

// ---------------------------------------------------------------- who is calling
type Access = { role: "LECTURER" | "FACILITATOR" | "VIEWER"; centres: string[] | null };
function accessTo(ctx: B1Ctx, c: MCourse): Access | Response {
  const role = ctx.staff?.role;
  const name = ctx.staff?.fullName ?? "";
  if (!ctx.staff) return ctx.studentId ? err(403, "forbidden", "This page is for staff.") : signedOut();
  if (role === "LECTURER") {
    if (c.lecturer === name) return { role: "LECTURER", centres: null };
    return err(403, "not_your_course", `You do not teach ${c.code} this session. Ask the ODeL office to name you on Staffing.`);
  }
  if (role === "FACILITATOR") {
    const mine = Object.entries(c.facilitators).filter(([, who]) => who === name).map(([centre]) => centre);
    // the mock's other facilitator personas facilitate CSC 201 at Akure
    const centres = mine.length ? mine : c.id === "c-csc201" ? ["Akure Study Centre"] : [];
    if (!centres.length) return err(403, "not_your_course", `You do not facilitate ${c.code} this session.`);
    return { role: "FACILITATOR", centres };
  }
  if (role === "HOD" || role === "ODEL_DIRECTOR" || role === "ODEL_ADMIN" || role === "MANAGEMENT") return { role: "VIEWER", centres: null };
  return err(403, "forbidden", "Your role cannot see assessments.");
}
const readOnly = () => err(403, "read_only", "You can view assessments but not change them.");
const lecturerOnly = (c: MCourse) => err(403, "lecturer_only", `Only the lecturer of ${c.code} can do this.`);
function mustLecture(access: Access, c: MCourse): Response | null {
  if (access.role === "LECTURER") return null;
  return access.role === "FACILITATOR" ? lecturerOnly(c) : readOnly();
}
function mustMark(access: Access, s: { centre: string; name: string }): Response | null {
  if (access.role === "LECTURER") return null;
  if (access.role === "VIEWER") return readOnly();
  if (access.centres?.includes(s.centre)) return null;
  return err(403, "not_your_group", `${s.name} is in the ${s.centre.replace(" Study Centre", "")} group. Only its facilitator or the lecturer marks it.`);
}
const inScope = (access: Access, centre: string) => !access.centres || access.centres.includes(centre);

// ---------------------------------------------------------------- views
const studentRef = (b: B8, id: string) => {
  const s = student(b, id);
  return s ? { id: s.id, matricNumber: s.matric, fullName: s.name, centreName: s.centre } : { id, matricNumber: "", fullName: "Unknown student" };
};

function questionView(b: B8, q: MQuestion, position?: number) {
  const usedIn = b.assessments.filter((a) => a.quiz?.questionIds.includes(q.id)).map((a) => a.title.split(" · ")[0]);
  return {
    id: q.id,
    type: q.type,
    text: q.text,
    ...(q.options ? { options: q.options } : {}),
    ...(q.answer != null ? { answer: q.answer } : {}),
    ...(q.acceptedAnswers ? { acceptedAnswers: q.acceptedAnswers } : {}),
    ...(q.modelAnswer ? { modelAnswer: q.modelAnswer } : {}),
    marks: q.marks,
    ...(q.topic ? { topic: q.topic } : {}),
    usedIn,
    ...(position != null ? { position } : {}),
  };
}

function progressOf(b: B8, a: MAssessment): string {
  const classSize = b.students.length;
  if (a.status === "DRAFT") {
    if (a.kind === "QUIZ") return `${a.quiz!.questionIds.length} questions ready`;
    return a.assignment!.rubric.length ? "Brief and rubric ready" : "Add a rubric";
  }
  if (a.kind === "QUIZ") {
    const attempts = b.attempts.filter((x) => x.assessmentId === a.id && x.status === "SUBMITTED");
    const people = new Set(attempts.map((x) => x.studentId)).size;
    const toMark = attempts.reduce((sum, x) => sum + attemptScore(b, x).toMark, 0);
    const handTotal = attempts.reduce((sum, x) => sum + questionsOf(b, a).filter((q) => q.type === "SHORT_ANSWER" && x.answers[q.id]).length, 0);
    if (toMark) return `${handTotal - toMark} of ${handTotal} short answers marked`;
    return `${people} of ${classSize} attempted`;
  }
  const subs = b.submissions.filter((s) => s.assessmentId === a.id);
  const marked = subs.filter((s) => s.chosen).length;
  const held = subs.filter(onHold).length;
  const asked = b.extensions.filter((e) => e.assessmentId === a.id && e.status === "REQUESTED").length;
  return `${subs.length} submitted · ${marked} marked${held ? ` · ${held} on hold` : ""}${asked ? ` · ${asked} asked for more time` : ""}`;
}

function itemView(b: B8, a: MAssessment) {
  return {
    id: a.id,
    kind: a.kind,
    title: a.title,
    state: stateOf(a),
    stateLabel: stateLabel(a),
    opensAt: iso(a.opensAt),
    closesAt: iso(a.closesAt),
    closesAtLabel: when(a.closesAt),
    ...(a.weight != null ? { weight: a.weight } : {}),
    totalMarks: totalMarks(b, a),
    progress: progressOf(b, a),
  };
}

function courseView(b: B8, c: MCourse, access: Access) {
  const items = b.assessments.filter((a) => a.courseId === c.id).sort((x, z) => z.closesAt - x.closesAt);
  const weightsTotal = round2(items.filter((a) => a.status !== "DRAFT").reduce((sum, a) => sum + (a.weight ?? 0), 0));
  const held = b.submissions.filter((s) => onHold(s) && items.some((a) => a.id === s.assessmentId)).length;
  return { course: { id: c.id, code: c.code, title: c.title }, semester: SEMESTER, myRole: access.role, caTotal: 30, weightsTotal, weightsOk: weightsTotal === 30, onHold: held, items: items.map((a) => itemView(b, a)) };
}

function groupsOf(b: B8, a: MAssessment) {
  const c = course(b, a.courseId)!;
  const centres = [...new Set(b.students.map((s) => s.centre))].sort();
  return centres.map((centre) => {
    const who = c.facilitators[centre];
    return { centreId: `ce-${hash(centre) % 100000}`, centreName: centre, ...(who ? { facilitator: { id: `p-${hash(who) % 100000}`, name: who } } : {}), students: b.students.filter((s) => s.centre === centre).length };
  });
}
const centreById = (b: B8, id: string | null) => (id ? [...new Set(b.students.map((s) => s.centre))].find((centre) => `ce-${hash(centre) % 100000}` === id) ?? null : null);

function assessmentView(b: B8, a: MAssessment, access: Access) {
  const c = course(b, a.courseId)!;
  const lecturer = access.role === "LECTURER";
  return {
    id: a.id,
    kind: a.kind,
    course: { id: c.id, code: c.code, title: c.title },
    semester: SEMESTER,
    title: a.title,
    ...(a.instructions ? { instructions: a.instructions } : {}),
    status: a.status,
    state: stateOf(a),
    stateLabel: stateLabel(a),
    opensAt: iso(a.opensAt),
    opensAtLabel: when(a.opensAt),
    closesAt: iso(a.closesAt),
    closesAtLabel: when(a.closesAt),
    ...(a.weight != null ? { weight: a.weight } : {}),
    totalMarks: totalMarks(b, a),
    ...(a.quiz
      ? { quiz: { ...(a.quiz.timeLimitMinutes ? { timeLimitMinutes: a.quiz.timeLimitMinutes } : {}), attemptLimit: a.quiz.attemptLimit, showResults: a.quiz.showResults, questions: questionsOf(b, a).map((q, i) => questionView(b, q, i + 1)) } }
      : {}),
    ...(a.assignment
      ? {
          assignment: {
            lateRule: a.assignment.lateRule,
            latePenaltyPercent: a.assignment.latePenaltyPercent,
            ...(a.assignment.lateClosesAt ? { lateClosesAt: iso(a.assignment.lateClosesAt) } : {}),
            maxFileMb: a.assignment.maxFileMb,
            allowedTypes: a.assignment.allowedTypes,
            ...(a.assignment.markingDueOn ? { markingDueOn: a.assignment.markingDueOn } : {}),
            ...(a.assignment.brief ? { brief: { fileName: a.assignment.brief.fileName, url: `/api/v1/dev/storage/${a.assignment.brief.key}?sig=mock` } } : {}),
            rubric: a.assignment.rubric.map((r) => ({ id: r.id, title: r.title, maxMarks: Math.max(0, ...r.levels.map((l) => l.marks)), levels: r.levels })),
            rubricTotal: rubricTotal(a),
            groups: groupsOf(b, a),
            groupsWithoutFacilitator: groupsOf(b, a).filter((x) => !x.facilitator).map((x) => x.centreName.replace(" Study Centre", "")),
          },
        }
      : {}),
    can: {
      edit: lecturer && a.status !== "CLOSED",
      publish: lecturer && a.status === "DRAFT",
      close: lecturer && a.status === "PUBLISHED" && stateOf(a) !== "CLOSED",
      delete: lecturer && a.status === "DRAFT",
      mark: access.role === "LECTURER" || access.role === "FACILITATOR",
      release: lecturer && a.kind === "ASSIGNMENT" && a.status !== "DRAFT",
    },
  };
}

function submissionRow(b: B8, a: MAssessment, studentId: string) {
  const s = b.submissions.find((x) => x.assessmentId === a.id && x.studentId === studentId);
  const ext = extensionFor(b, a.id, studentId);
  const extensionTo = ext?.status === "APPROVED" && ext.newDueAt ? { extensionTo: iso(ext.newDueAt) } : {};
  if (!s) return { student: studentRef(b, studentId), submittedAtLabel: "Not submitted", late: false, ...extensionTo, status: "NOT_SUBMITTED", statusLabel: ext?.status === "REQUESTED" ? "Not submitted · asked for more time" : "Not submitted", flagged: false, onHold: false };
  const m = markOf(b, s);
  const status = s.released ? "RELEASED" : m ? "MARKED" : "SUBMITTED";
  const statusLabel = onHold(s) ? "On hold · lecturer review" : status === "RELEASED" ? "Released" : status === "MARKED" ? "Marked" : "Not marked";
  return {
    id: s.id,
    student: studentRef(b, studentId),
    submittedAt: iso(s.submittedAt),
    submittedAtLabel: when(s.submittedAt),
    late: s.late,
    ...extensionTo,
    status,
    statusLabel,
    ...(m ? { mark: m.mark, finalMark: m.finalMark } : {}),
    ...(originalityStatus(s) === "DONE" && s.similarity != null ? { similarityPercent: s.similarity } : {}),
    flagged: flagged(s),
    onHold: onHold(s),
  };
}

function submissionDetail(b: B8, s: MSubmission) {
  const a = b.assessments.find((x) => x.id === s.assessmentId)!;
  const m = markOf(b, s);
  const status = s.released ? "RELEASED" : m ? "MARKED" : "SUBMITTED";
  const ostatus = originalityStatus(s);
  return {
    id: s.id,
    assessment: { id: a.id, title: a.title, totalMarks: rubricTotal(a), latePenaltyPercent: a.assignment!.latePenaltyPercent },
    student: studentRef(b, s.studentId),
    submittedAt: iso(s.submittedAt),
    submittedAtLabel: when(s.submittedAt),
    late: s.late,
    version: s.version,
    receiptCode: s.receiptCode,
    file: { fileName: s.fileName, sizeBytes: s.sizeBytes, url: `/api/v1/dev/storage/${s.key}?sig=mock` },
    status,
    rubric: a.assignment!.rubric.map((c) => ({ id: c.id, title: c.title, maxMarks: Math.max(0, ...c.levels.map((l) => l.marks)), levels: c.levels, ...(s.chosen?.[c.id] ? { chosenLevelId: s.chosen[c.id].levelId, ...(s.chosen[c.id].comment ? { comment: s.chosen[c.id].comment } : {}) } : {}) })),
    ...(s.feedback ? { feedback: s.feedback } : {}),
    ...(m ? { mark: m.mark, penalty: m.penalty, finalMark: m.finalMark } : {}),
    ...(s.markedBy ? { markedBy: s.markedBy } : {}),
    originality: { status: ostatus, ...(ostatus === "DONE" && s.similarity != null ? { similarityPercent: s.similarity } : {}), flagged: ostatus === "DONE" && flagged(s), ...(s.decision ? { decision: s.decision } : {}) },
  };
}

function originalityReport(b: B8, s: MSubmission) {
  const status = originalityStatus(s);
  if (status !== "DONE") return { status, flagged: false };
  const sources = s.source ? [{ label: s.source, percent: (s.similarity ?? 0) - 3, sessionName: "2026/2027" }] : s.similarity ? [{ label: "Bola Ogunleye · 2025/2026 · Assignment 1", percent: s.similarity, sessionName: "2025/2026" }] : [];
  const passages = s.source ? [{ text: "…the tail pointer is not moved when the last node is deleted, so the next insert at the end is lost…", source: sources[0].label }, { text: "…walk the list with two pointers, previous and current, until current holds the value to delete…", source: sources[0].label }] : [];
  return { status, similarityPercent: s.similarity ?? 0, flagged: flagged(s), checkedAt: iso(s.submittedAt + 5000), sources, passages, ...(s.decision ? { decision: s.decision } : {}), ...(s.decisionNote ? { decisionNote: s.decisionNote } : {}) };
}

function extensionView(b: B8, e: MExtension) {
  return {
    id: e.id,
    student: studentRef(b, e.studentId),
    reason: e.reason,
    ...(e.askedFor ? { askedFor: e.askedFor } : {}),
    askedAt: iso(e.askedAt),
    status: e.status,
    ...(e.newDueAt ? { newDueAt: iso(e.newDueAt), newDueAtLabel: when(e.newDueAt) } : {}),
    ...(e.decidedBy ? { decidedBy: e.decidedBy } : {}),
    ...(e.note ? { note: e.note } : {}),
  };
}

// ---------------------------------------------------------------- gradebook
function gradebookRows(b: B8, c: MCourse) {
  const columns = b.assessments.filter((a) => a.courseId === c.id && a.status !== "DRAFT" && a.weight != null);
  return b.students.map((s) => {
    const cells = columns.map((a) => {
      const total = totalMarks(b, a);
      let mark: number | undefined;
      let tag: string | undefined;
      const closed = stateOf(a) === "CLOSED";
      if (a.kind === "QUIZ") {
        const done = b.attempts.filter((x) => x.assessmentId === a.id && x.studentId === s.id && x.status === "SUBMITTED");
        if (!done.length) tag = closed ? "Not attempted" : undefined;
        else {
          const best = done.map((x) => attemptScore(b, x)).sort((x, z) => z.score - x.score)[0];
          mark = best.score;
          if (best.toMark) tag = "Not marked yet";
        }
      } else {
        const sub = b.submissions.find((x) => x.assessmentId === a.id && x.studentId === s.id);
        const ext = extensionFor(b, a.id, s.id);
        if (!sub) tag = ext?.status === "APPROVED" ? "More time" : closed ? "Not submitted" : undefined;
        else if (onHold(sub)) tag = "On hold";
        else {
          const m = markOf(b, sub);
          if (m) {
            mark = m.finalMark;
            if (sub.late) tag = "Late";
          } else tag = "Not marked yet";
        }
      }
      const counts = mark != null && tag !== "Not marked yet" ? round2((mark / (total || 1)) * (a.weight ?? 0)) : 0;
      return { assessmentId: a.id, ...(mark != null ? { mark } : {}), counts, ...(tag ? { tag } : {}) };
    });
    const ca = round2(cells.reduce((sum, x) => sum + x.counts, 0));
    const sentCa = b.sent.get(c.id)?.cas.get(s.id);
    return { student: studentRef(b, s.id), cells, ca, ...(sentCa != null ? { sentCa } : {}), changedSinceSending: sentCa != null && sentCa !== ca };
  });
}

// ---------------------------------------------------------------- student views
function myStatus(b: B8, a: MAssessment, sid: string): { myStatus: string; myStatusLabel: string; score?: string } {
  const total = totalMarks(b, a);
  if (a.kind === "QUIZ") {
    const mine = b.attempts.filter((x) => x.assessmentId === a.id && x.studentId === sid);
    if (mine.some((x) => x.status === "IN_PROGRESS")) return { myStatus: "IN_PROGRESS", myStatusLabel: "In progress · resume" };
    const done = mine.filter((x) => x.status === "SUBMITTED");
    if (done.length) {
      const best = done.map((x) => attemptScore(b, x)).sort((x, z) => z.score - x.score)[0];
      if (resultsShown(a) && !best.toMark) return { myStatus: "MARKED", myStatusLabel: "Marked", score: `${best.score} of ${total}` };
      return { myStatus: "SUBMITTED", myStatusLabel: best.toMark ? "Submitted · short answers being marked" : "Submitted" };
    }
    const limits = attemptLimitFor(b, a, sid);
    if (Date.now() >= limits.closesAt || a.status === "CLOSED") return { myStatus: "CLOSED_MISSED", myStatusLabel: "Closed · not attempted" };
    return { myStatus: "NOT_STARTED", myStatusLabel: Date.now() < a.opensAt ? `Opens ${day(a.opensAt)}` : "Not started" };
  }
  const sub = b.submissions.find((x) => x.assessmentId === a.id && x.studentId === sid);
  if (sub) {
    if (sub.released) {
      const m = markOf(b, sub);
      return { myStatus: "MARKED", myStatusLabel: "Marked", score: m ? `${m.finalMark} of ${total}` : undefined };
    }
    return sub.late ? { myStatus: "LATE", myStatusLabel: `Submitted late · being marked` } : { myStatus: "SUBMITTED", myStatusLabel: "Submitted · being marked" };
  }
  const can = canSubmit(b, a, sid);
  if (!can.ok && Date.now() >= a.opensAt) return { myStatus: "CLOSED_MISSED", myStatusLabel: "Closed · not submitted" };
  if (can.ok && can.late) return { myStatus: "NOT_STARTED", myStatusLabel: "Late · still accepted" };
  return { myStatus: "NOT_STARTED", myStatusLabel: Date.now() < a.opensAt ? `Opens ${day(a.opensAt)}` : "Not submitted" };
}

function myDetail(b: B8, a: MAssessment, sid: string) {
  const c = course(b, a.courseId)!;
  const base = { id: a.id, kind: a.kind, course: { id: c.id, code: c.code, title: c.title }, title: a.title, ...(a.instructions ? { instructions: a.instructions } : {}), state: stateOf(a), opensAt: iso(a.opensAt), closesAt: iso(a.closesAt), closesAtLabel: when(a.closesAt), totalMarks: totalMarks(b, a) };
  if (a.kind === "QUIZ") {
    const limits = attemptLimitFor(b, a, sid);
    const mine = b.attempts.filter((x) => x.assessmentId === a.id && x.studentId === sid).sort((x, z) => x.number - z.number);
    const active = mine.find((x) => x.status === "IN_PROGRESS");
    const used = mine.length;
    let reason: string | undefined;
    if (Date.now() < a.opensAt) reason = `This quiz opens ${when(a.opensAt)}.`;
    else if (Date.now() >= limits.closesAt || a.status === "CLOSED") reason = used ? `This quiz closed on ${when(limits.closesAt)}.` : `This quiz closed on ${when(limits.closesAt)} before you attempted it. You can ask ${c.lecturer} to reopen it.`;
    else if (!active && used >= limits.attemptLimit) reason = limits.attemptLimit === 2 ? "You have used both attempts." : `You have used all ${limits.attemptLimit} attempts.`;
    return {
      ...base,
      quiz: {
        ...(a.quiz!.timeLimitMinutes ? { timeLimitMinutes: a.quiz!.timeLimitMinutes } : {}),
        attemptLimit: limits.attemptLimit,
        attemptsUsed: used,
        ...(active ? { activeAttemptId: active.id } : {}),
        canStart: !reason || !!active,
        ...(reason && !active ? { cannotStartReason: reason } : {}),
        attempts: mine.filter((x) => x.status === "SUBMITTED").map((x) => {
          const sc = attemptScore(b, x);
          return { id: x.id, number: x.number, ...(resultsShown(a) ? { score: sc.score } : {}), submittedAt: iso(x.submittedAt ?? x.endsAt), toMark: sc.toMark };
        }),
      },
    };
  }
  const due = dueFor(b, a, sid);
  const sub = b.submissions.find((x) => x.assessmentId === a.id && x.studentId === sid);
  const ext = extensionFor(b, a.id, sid);
  const can = canSubmit(b, a, sid);
  const m = sub ? markOf(b, sub) : null;
  return {
    ...base,
    assignment: {
      dueAt: iso(due),
      dueAtLabel: when(due),
      lateRule: a.assignment!.lateRule,
      latePenaltyPercent: a.assignment!.latePenaltyPercent,
      ...(a.assignment!.lateClosesAt ? { lateClosesAt: iso(a.assignment!.lateClosesAt) } : {}),
      maxFileMb: a.assignment!.maxFileMb,
      allowedTypes: a.assignment!.allowedTypes,
      ...(a.assignment!.brief ? { brief: { fileName: a.assignment!.brief.fileName, url: `/api/v1/dev/storage/${a.assignment!.brief.key}?sig=mock` } } : {}),
      rubric: a.assignment!.rubric.map((r) => ({ title: r.title, maxMarks: Math.max(0, ...r.levels.map((l) => l.marks)) })),
      ...(sub
        ? {
            submission: {
              id: sub.id,
              fileName: sub.fileName,
              sizeBytes: sub.sizeBytes,
              submittedAt: iso(sub.submittedAt),
              submittedAtLabel: when(sub.submittedAt),
              late: sub.late,
              version: sub.version,
              receiptCode: sub.receiptCode,
              // as the API: MARKED only once released (the student never sees an unreleased mark)
              status: sub.released ? "MARKED" : "SUBMITTED",
              ...(sub.released && m ? { mark: m.mark, penalty: m.penalty, finalMark: m.finalMark } : {}),
              ...(sub.released && sub.feedback ? { feedback: sub.feedback } : {}),
              ...(sub.released
                ? {
                    criteria: a.assignment!.rubric.map((c2) => {
                      const level = c2.levels.find((l) => l.id === sub.chosen?.[c2.id]?.levelId);
                      return { title: c2.title, maxMarks: Math.max(0, ...c2.levels.map((l) => l.marks)), ...(level ? { level: level.label, marks: level.marks } : {}), ...(sub.chosen?.[c2.id]?.comment ? { comment: sub.chosen[c2.id].comment } : {}) };
                    }),
                  }
                : {}),
            },
          }
        : {}),
      ...(ext ? { extension: { status: ext.status, ...(ext.askedFor ? { askedFor: ext.askedFor } : {}), ...(ext.newDueAt ? { newDueAt: iso(ext.newDueAt), newDueAtLabel: when(ext.newDueAt) } : {}), ...(ext.note ? { note: ext.note } : {}) } } : {}),
      canSubmit: can.ok,
      ...(!can.ok ? { cannotSubmitReason: can.reason } : {}),
    },
  };
}

function playerView(b: B8, a: MAssessment, at: MAttempt, resumed: boolean) {
  return {
    attemptId: at.id,
    number: at.number,
    token: at.token,
    endsAt: iso(at.endsAt),
    secondsLeft: Math.max(0, Math.round((at.endsAt - Date.now()) / 1000)),
    resumed,
    questions: questionsOf(b, a).map((q, i) => ({ id: q.id, position: i + 1, type: q.type, text: q.text, ...(q.options ? { options: q.options } : {}), marks: q.marks })),
    answers: at.answers,
  };
}

function resultView(b: B8, a: MAssessment, at: MAttempt) {
  const sc = attemptScore(b, at);
  const shown = at.status === "SUBMITTED" && resultsShown(a);
  return {
    attemptId: at.id,
    number: at.number,
    status: at.status,
    autoSubmitted: at.autoSubmitted,
    ...(at.status === "IN_PROGRESS" ? { secondsLeft: Math.max(0, Math.round((at.endsAt - Date.now()) / 1000)) } : {}),
    ...(shown ? { score: sc.score } : {}),
    totalMarks: totalMarks(b, a),
    toMark: sc.toMark,
    resultsShown: shown,
    ...(!shown && at.status === "SUBMITTED" ? { resultsFrom: when(a.closesAt) } : {}),
    ...(shown
      ? {
          questions: questionsOf(b, a).map((q, i) => {
            const right = autoRight(q, at.answers[q.id]);
            const hand = at.hand[q.id];
            return {
              id: q.id,
              position: i + 1,
              type: q.type,
              text: q.text,
              ...(q.options ? { options: q.options } : {}),
              marks: q.marks,
              ...(at.answers[q.id] != null ? { yourAnswer: at.answers[q.id] } : {}),
              ...(right !== null ? { right, rightAnswer: rightAnswerText(q), awarded: right ? q.marks : 0 } : hand ? { awarded: hand.marks, ...(hand.feedback ? { feedback: hand.feedback } : {}) } : {}),
            };
          }),
        }
      : {}),
  };
}

// ---------------------------------------------------------------- settings in
type AssessmentBody = {
  title?: string;
  instructions?: string;
  opensAt?: string;
  closesAt?: string;
  timeLimitMinutes?: number | null;
  attemptLimit?: number;
  showResults?: "AFTER_SUBMIT" | "AFTER_CLOSE";
  lateRule?: "ACCEPT" | "CLOSED";
  latePenaltyPercent?: number;
  lateClosesAt?: string;
  maxFileMb?: number;
  allowedTypes?: string[];
  markingDueOn?: string;
  rubric?: { title?: string; levels?: { label?: string; marks?: number }[] }[];
};
function checkSettings(kind: "QUIZ" | "ASSIGNMENT", x: AssessmentBody): Record<string, string> {
  const fields: Record<string, string> = {};
  const title = (x.title ?? "").trim();
  if (!title || title.length > 200) fields.title = "Give it a title (up to 200 characters).";
  if (!x.opensAt || Number.isNaN(Date.parse(x.opensAt))) fields.opensAt = "Choose when it opens.";
  if (!x.closesAt || Number.isNaN(Date.parse(x.closesAt))) fields.closesAt = "Choose when it closes (an assignment's due date).";
  else if (x.opensAt && Date.parse(x.closesAt) <= Date.parse(x.opensAt)) fields.closesAt = "It must close (or be due) after it opens.";
  if (kind === "QUIZ") {
    if (x.timeLimitMinutes != null && (x.timeLimitMinutes < 1 || x.timeLimitMinutes > 600)) fields.timeLimitMinutes = "A time limit is 1 to 600 minutes, or none.";
    if (x.attemptLimit != null && (x.attemptLimit < 1 || x.attemptLimit > 10)) fields.attemptLimit = "Allow 1 to 10 attempts.";
  } else {
    if (x.maxFileMb != null && (x.maxFileMb < 1 || x.maxFileMb > 50)) fields.maxFileMb = "The size limit is 1 to 50 MB.";
    if (x.allowedTypes && (!x.allowedTypes.length || x.allowedTypes.some((t) => !["pdf", "docx", "txt", "jpg", "png"].includes(t)))) fields.allowedTypes = "Choose at least one file type: PDF, DOCX, TXT, JPG or PNG.";
    if (x.latePenaltyPercent != null && (x.latePenaltyPercent < 0 || x.latePenaltyPercent > 100)) fields.latePenaltyPercent = "The late penalty is 0 to 100%.";
    for (const [i, c] of (x.rubric ?? []).entries()) {
      if (!(c.title ?? "").trim()) fields[`rubric[${i}].title`] = `Name line ${i + 1} of the rubric.`;
      if (!c.levels?.length) fields[`rubric[${i}].levels`] = `Give line ${i + 1} at least one level.`;
    }
  }
  return fields;
}
function applySettings(a: MAssessment, x: AssessmentBody, everything: boolean) {
  a.title = (x.title ?? a.title).trim();
  if (x.instructions !== undefined) a.instructions = x.instructions?.trim() || undefined;
  if (everything && x.opensAt) a.opensAt = Date.parse(x.opensAt);
  if (x.closesAt) a.closesAt = Date.parse(x.closesAt);
  if (a.quiz && everything) {
    a.quiz.timeLimitMinutes = x.timeLimitMinutes ?? undefined;
    if (x.attemptLimit) a.quiz.attemptLimit = x.attemptLimit;
    if (x.showResults) a.quiz.showResults = x.showResults;
  }
  if (a.assignment) {
    if (x.lateRule) a.assignment.lateRule = x.lateRule;
    if (x.latePenaltyPercent != null) a.assignment.latePenaltyPercent = x.latePenaltyPercent;
    a.assignment.lateClosesAt = x.lateClosesAt ? Date.parse(x.lateClosesAt) : a.assignment.lateRule === "ACCEPT" ? a.closesAt + 7 * DAY : undefined;
    a.assignment.markingDueOn = x.markingDueOn || ymd(a.closesAt + 7 * DAY);
    if (everything) {
      if (x.maxFileMb) a.assignment.maxFileMb = x.maxFileMb;
      if (x.allowedTypes) a.assignment.allowedTypes = x.allowedTypes;
      if (x.rubric) a.assignment.rubric = x.rubric.map((c) => ({ id: uid(), title: (c.title ?? "").trim(), levels: (c.levels ?? []).map((l) => ({ id: uid(), label: (l.label ?? "").trim() || "Level", marks: Number(l.marks) || 0 })) }));
    }
  }
}

function checkQuestion(x: Partial<MQuestion>): Record<string, string> {
  const fields: Record<string, string> = {};
  if (!x.type || !["MCQ", "TRUE_FALSE", "FILL_IN", "SHORT_ANSWER"].includes(x.type)) fields.type = "Choose the kind of question.";
  if (!(x.text ?? "").trim()) fields.text = "Write the question.";
  if (x.type === "MCQ") {
    const options = (x.options ?? []).filter((o) => o.trim());
    if (options.length < 2 || options.length > 6) fields.options = "Give 2 to 6 options.";
    else if (x.answer == null || !(Number(x.answer) >= 0 && Number(x.answer) < options.length)) fields.answer = "Mark the right option.";
  }
  if (x.type === "TRUE_FALSE" && x.answer !== "true" && x.answer !== "false") fields.answer = "Choose True or False as the right answer.";
  if (x.type === "FILL_IN" && !(x.acceptedAnswers ?? []).some((v) => v.trim())) fields.acceptedAnswers = "Give at least one accepted answer.";
  if (x.marks != null && (!isHalf(Number(x.marks)) || Number(x.marks) < 0.5 || Number(x.marks) > 20)) fields.marks = "Marks are 0.5 to 20, in halves.";
  return fields;
}

// ---------------------------------------------------------------- routes
export async function b8Route(ctx: B1Ctx, opts: { demo: boolean }): Promise<Response | null> {
  const { path, method, url } = ctx;
  if (!path.startsWith("/assessments") && !path.startsWith("/dev/assessments/")) return null;
  const b = b8For(ctx.uni, opts.demo);
  const sp = url.searchParams;
  let m: RegExpMatchArray | null;
  sweep(b);

  // ---- dev
  if (path === "/dev/assessments/mock/reset" && method === "POST") {
    g.__odelB8?.delete(ctx.uni);
    b8For(ctx.uni, opts.demo);
    return json(200, { reset: true });
  }
  if (path === "/dev/assessments/mock/sign-in-student" && method === "POST") {
    // mock only (specs): signs a student in without an emailed code, so specs do not use up her 5 codes an hour
    const x = await body<{ matric?: string }>(ctx.req);
    const who = ctx.uni.students.find((st) => st.matricNumber === x.matric);
    if (!who) return notFound("that student");
    if (who.status !== "ACTIVE") {
      who.status = "ACTIVE";
      who.activatedAt = iso(Date.now());
      who.consent = { version: "2026-11", at: iso(Date.now()) };
      who.password = who.password ?? "Password1";
    }
    return json(200, ctx.signInStudent(who.id, false));
  }
  if ((m = path.match(/^\/dev\/assessments\/attempts\/([^/]+)\/shift$/)) && method === "POST") {
    const at = b.attempts.find((x) => x.id === m![1]);
    if (!at) return notFound("that attempt");
    const x = await body<{ minutes?: number }>(ctx.req);
    at.startedAt += (x.minutes ?? 0) * MIN;
    at.endsAt += (x.minutes ?? 0) * MIN;
    return json(200, { attemptId: at.id, endsAt: iso(at.endsAt) });
  }
  if ((m = path.match(/^\/dev\/assessments\/([^/]+)\/shift$/)) && method === "POST") {
    const a = b.assessments.find((x) => x.id === m![1]);
    if (!a) return notFound("that assessment");
    const x = await body<{ minutes?: number }>(ctx.req);
    const d = (x.minutes ?? 0) * MIN;
    a.opensAt += d;
    a.closesAt += d;
    if (a.assignment?.lateClosesAt) a.assignment.lateClosesAt += d;
    return json(200, { id: a.id, opensAt: iso(a.opensAt), closesAt: iso(a.closesAt) });
  }
  if (path === "/dev/assessments/jobs/run" && method === "POST") {
    const checked = b.attempts.filter((x) => x.status === "IN_PROGRESS").length;
    return json(200, { autoSubmitted: sweep(b), checked });
  }

  // ---- student (/assessments/me/**)
  if (path === "/assessments/me" || path.startsWith("/assessments/me/")) {
    if (!ctx.studentId) return ctx.staff ? err(403, "forbidden", "This page is for students.") : signedOut();
    const sid = ctx.studentId;
    const registered = !!student(b, sid);
    const mineVisible = () => b.assessments.filter((a) => a.status !== "DRAFT" && registered);
    const notRegistered = (a: MAssessment) => err(403, "not_registered", `You are not registered for ${course(b, a.courseId)?.code ?? "this course"} this semester.`);

    if (path === "/assessments/me" && method === "GET") {
      const all = mineVisible()
        .map((a) => {
          const c = course(b, a.courseId)!;
          return { id: a.id, kind: a.kind, course: { id: c.id, code: c.code, title: c.title }, title: a.title, state: stateOf(a), closesAt: iso(a.closesAt), closesAtLabel: when(a.kind === "ASSIGNMENT" ? dueFor(b, a, sid) : a.closesAt), ...myStatus(b, a, sid), sort: a.kind === "ASSIGNMENT" ? dueFor(b, a, sid) : a.closesAt };
        })
        .sort((x, z) => x.sort - z.sort)
        .map((x) => {
          const { sort, ...rest } = x;
          void sort;
          return rest;
        });
      const todo = all.filter((x) => x.myStatus === "NOT_STARTED" || x.myStatus === "IN_PROGRESS");
      const filter = sp.get("filter") ?? "ALL";
      const items = filter === "TODO" ? todo : filter === "DONE" ? all.filter((x) => !todo.includes(x)) : all;
      return json(200, { items, counts: { all: all.length, todo: todo.length, done: all.length - todo.length } });
    }
    if (path === "/assessments/me/coursework" && method === "GET") {
      const courseId = sp.get("courseId");
      const items = b.courses
        .filter((c) => registered && (!courseId || c.id === courseId))
        .map((c) => {
          const rows = gradebookRows(b, c);
          const row = rows.find((r) => r.student.id === sid)!;
          const columns = b.assessments.filter((a) => a.courseId === c.id && a.status !== "DRAFT" && a.weight != null);
          const lines = columns.map((a, i) => {
            const cell = row.cells[i];
            // students see a mark only once it is released (assignments) or the quiz's results are shown
            const sub = b.submissions.find((x) => x.assessmentId === a.id && x.studentId === sid);
            const visible = a.kind === "QUIZ" ? resultsShown(a) : !!sub?.released;
            return { title: a.title, weight: a.weight, ...(visible && cell.mark != null ? { mark: cell.mark, counts: cell.counts } : {}), totalMarks: totalMarks(b, a), ...(cell.tag ? { tag: cell.tag } : !visible && cell.mark != null ? { tag: "Not marked yet" } : {}) };
          });
          const ca = round2(lines.reduce((sum, x) => sum + (x.counts ?? 0), 0));
          return { course: { id: c.id, code: c.code, title: c.title }, caTotal: 30, ca, complete: lines.every((x) => x.mark != null || x.tag === "Not submitted" || x.tag === "Not attempted"), lines, sentToResults: !!b.sent.get(c.id)?.cas.has(sid) };
        });
      return json(200, { items });
    }
    if ((m = path.match(/^\/assessments\/me\/attempts\/([^/]+)(\/.*)?$/))) {
      const at = b.attempts.find((x) => x.id === m![1] && x.studentId === sid);
      if (!at) return notFound("that attempt");
      const a = b.assessments.find((x) => x.id === at.assessmentId)!;
      const rest = m[2] ?? "";
      if (!rest && method === "GET") return json(200, resultView(b, a, at));
      const answer = rest.match(/^\/answers\/([^/]+)$/);
      if (answer && method === "PUT") {
        const x = await body<{ token?: string; answer?: string | null }>(ctx.req);
        if (at.status === "SUBMITTED") return err(409, "time_up", "Time is up. Your saved answers were submitted.");
        if (x.token !== at.token) return err(409, "attempt_moved", "This quiz is open in another tab or device. Carry on there, or press Resume here.");
        if (!questionsOf(b, a).some((q) => q.id === answer[1])) return notFound("that question");
        if (x.answer == null || x.answer === "") delete at.answers[answer[1]];
        else at.answers[answer[1]] = String(x.answer);
        return json(200, { savedAt: iso(Date.now()), secondsLeft: Math.max(0, Math.round((at.endsAt - Date.now()) / 1000)) });
      }
      if (rest === "/submit" && method === "POST") {
        const x = await body<{ token?: string }>(ctx.req);
        if (at.status === "SUBMITTED") return json(200, resultView(b, a, at));
        if (x.token !== at.token) return err(409, "attempt_moved", "This quiz is open in another tab or device. Carry on there, or press Resume here.");
        at.status = "SUBMITTED";
        at.submittedAt = Date.now();
        return json(200, resultView(b, a, at));
      }
      return null;
    }
    if ((m = path.match(/^\/assessments\/me\/([^/]+)(\/.*)?$/))) {
      const a = b.assessments.find((x) => x.id === m![1] && x.status !== "DRAFT");
      if (!a) return notFound("that assessment");
      if (!registered) return notRegistered(a);
      const rest = m[2] ?? "";
      if (!rest && method === "GET") return json(200, myDetail(b, a, sid));
      if (rest === "/attempts" && method === "POST") {
        if (a.kind !== "QUIZ") return notFound("that quiz");
        const mine = b.attempts.filter((x) => x.assessmentId === a.id && x.studentId === sid);
        const active = mine.find((x) => x.status === "IN_PROGRESS");
        if (active) {
          // one active attempt: opening it here moves it here; the old tab's next save is refused
          active.token = uid();
          return json(200, playerView(b, a, active, true));
        }
        const limits = attemptLimitFor(b, a, sid);
        if (Date.now() < a.opensAt || Date.now() >= limits.closesAt || a.status === "CLOSED") return err(409, "closed", Date.now() < a.opensAt ? `This quiz opens ${when(a.opensAt)}.` : `This quiz closed on ${when(limits.closesAt)}.`);
        if (mine.length >= limits.attemptLimit) return err(409, "no_attempts_left", limits.attemptLimit === 2 ? "You have used both attempts." : `You have used all ${limits.attemptLimit} attempts.`);
        const start = Date.now();
        const ends = Math.min(a.quiz!.timeLimitMinutes ? start + a.quiz!.timeLimitMinutes * MIN : limits.closesAt, limits.closesAt);
        const at: MAttempt = { id: uid(), assessmentId: a.id, studentId: sid, number: mine.length + 1, token: uid(), startedAt: start, endsAt: ends, status: "IN_PROGRESS", autoSubmitted: false, answers: {}, hand: {} };
        b.attempts.push(at);
        return json(201, playerView(b, a, at, false));
      }
      if (rest === "/upload-link" && method === "POST") {
        if (a.kind !== "ASSIGNMENT") return notFound("that assignment");
        const x = await body<{ fileName?: string; size?: number }>(ctx.req);
        const can = canSubmit(b, a, sid);
        if (!can.ok) return err(409, "closed", can.reason);
        const ext = (x.fileName ?? "").split(".").pop()?.toLowerCase() ?? "";
        const types = a.assignment!.allowedTypes;
        if (!types.includes(ext)) return err(400, "wrong_type", `Upload a ${types.map((t) => t.toUpperCase()).join(", ").replace(/, ([^,]*)$/, " or $1")} file.`);
        const mb = (x.size ?? 0) / 1024 / 1024;
        if (mb > a.assignment!.maxFileMb) return err(400, "file_too_large", `Your file is ${Math.ceil(mb)} MB; the limit is ${a.assignment!.maxFileMb} MB. Save it smaller (for example as PDF) and try again.`);
        const key = `assessments/${a.id}/${sid}/${uid()}.${ext}`;
        return json(200, { key, url: `/api/v1/dev/storage/${key}?expires=${Date.now() + 600_000}&sig=mock`, method: "PUT", headers: { "Content-Type": ext === "pdf" ? "application/pdf" : ext === "txt" ? "text/plain" : "application/octet-stream" }, expiresAt: iso(Date.now() + 600_000) });
      }
      if (rest === "/submission" && method === "POST") {
        const x = await body<{ key?: string; fileName?: string }>(ctx.req);
        const can = canSubmit(b, a, sid);
        if (!can.ok) return err(409, "closed", can.reason);
        if (!x.key || !x.key.startsWith(`assessments/${a.id}/${sid}/`)) return err(400, "invalid", "Upload your file again.");
        const stored = ctx.uploads.get(x.key);
        let sub = b.submissions.find((s) => s.assessmentId === a.id && s.studentId === sid);
        const fileName = (x.fileName ?? "work").replace(/^.*[/\\]/, "");
        const code = `${a.title.startsWith("Assignment 2") ? "A2" : "A1"}-${uid().slice(0, 5).toUpperCase()}`;
        if (sub) {
          sub.version += 1;
          sub.fileName = fileName;
          sub.key = x.key;
          sub.sizeBytes = stored?.body.byteLength ?? 0;
          sub.submittedAt = Date.now();
          sub.late = can.late;
          sub.receiptCode = code;
          sub.chosen = null;
        } else {
          sub = { id: uid(), assessmentId: a.id, studentId: sid, fileName, key: x.key, sizeBytes: stored?.body.byteLength ?? 0, submittedAt: Date.now(), version: 1, receiptCode: code, late: can.late, chosen: null, released: false, similarity: hash(fileName) % 9 };
          b.submissions.push(sub);
        }
        return json(201, { receiptCode: sub.receiptCode, submittedAt: iso(sub.submittedAt), submittedAtLabel: when(sub.submittedAt), late: sub.late, version: sub.version, fileName: sub.fileName, sizeBytes: sub.sizeBytes });
      }
      if (rest === "/extension-request" && method === "POST") {
        const x = await body<{ reason?: string; askedFor?: string }>(ctx.req);
        const fields: Record<string, string> = {};
        if (!(x.reason ?? "").trim()) fields.reason = "Say why you need more time.";
        if (!x.askedFor || !/^\d{4}-\d{2}-\d{2}$/.test(x.askedFor)) fields.askedFor = "Choose the date you are asking for.";
        else if (endOfDay(x.askedFor) <= Date.now()) fields.askedFor = "Choose a date after today.";
        if (Object.keys(fields).length) return invalid(fields);
        if (Date.now() > a.closesAt + 7 * DAY) return err(409, "too_late", `You could ask for more time until ${day(a.closesAt + 7 * DAY)}. Contact ${course(b, a.courseId)?.lecturer} directly.`);
        if (b.extensions.some((e) => e.assessmentId === a.id && e.studentId === sid && e.status === "REQUESTED")) return err(409, "already_asked", "You have already asked. Wait for the answer; we will email you.");
        const e: MExtension = { id: uid(), assessmentId: a.id, studentId: sid, reason: x.reason!.trim(), askedFor: x.askedFor, askedAt: Date.now(), status: "REQUESTED" };
        b.extensions.push(e);
        return json(201, { status: e.status, askedFor: e.askedFor });
      }
      return null;
    }
    return null;
  }

  // ---- staff
  if (!ctx.staff) return ctx.studentId ? err(403, "forbidden", "This page is for staff.") : signedOut();

  if (path === "/assessments/courses" && method === "GET") {
    const items = [];
    for (const c of b.courses) {
      const access = accessTo(ctx, c);
      if (access instanceof Response) continue;
      const list = b.assessments.filter((a) => a.courseId === c.id);
      const subs = b.submissions.filter((s) => list.some((a) => a.id === s.assessmentId) && inScope(access, student(b, s.studentId)?.centre ?? ""));
      items.push({ id: c.id, code: c.code, title: c.title, myRole: access.role, assessments: list.length, toMark: subs.filter((s) => !s.chosen).length, onHold: subs.filter(onHold).length });
    }
    return json(200, { semester: SEMESTER, items });
  }

  if (path === "/assessments/marking" && method === "GET") {
    const items = [];
    for (const c of b.courses) {
      const access = accessTo(ctx, c);
      if (access instanceof Response || access.role === "VIEWER") continue;
      for (const a of b.assessments.filter((x) => x.courseId === c.id && x.kind === "ASSIGNMENT" && x.status !== "DRAFT")) {
        for (const g2 of groupsOf(b, a)) {
          if (!inScope(access, g2.centreName)) continue;
          const subs = b.submissions.filter((s) => s.assessmentId === a.id && student(b, s.studentId)?.centre === g2.centreName);
          const marked = subs.filter((s) => s.chosen).length;
          items.push({ assessmentId: a.id, title: a.title, courseCode: c.code, courseTitle: c.title, centreId: g2.centreId, centreName: g2.centreName, submitted: subs.length, marked, toMark: subs.length - marked, onHold: subs.filter(onHold).length, late: subs.filter((s) => s.late).length, ...(a.assignment!.markingDueOn ? { markingDueOn: a.assignment!.markingDueOn } : {}), status: subs.length - marked > 0 ? "TO_MARK" : "DONE" });
        }
      }
    }
    return json(200, { items });
  }

  if ((m = path.match(/^\/assessments\/courses\/([^/]+)(\/.*)?$/))) {
    const c = course(b, m[1]);
    if (!c) return notFound("that course");
    const access = accessTo(ctx, c);
    if (access instanceof Response) return access;
    const rest = m[2] ?? "";
    if (!rest && method === "GET") return json(200, courseView(b, c, access));
    if (rest === "/questions" && method === "GET") {
      const q = (sp.get("q") ?? "").toLowerCase();
      const type = sp.get("type");
      const topic = sp.get("topic");
      const all = b.questions.filter((x) => x.courseId === c.id && (!q || x.text.toLowerCase().includes(q)) && (!type || x.type === type) && (!topic || x.topic === topic));
      const page = Math.max(0, Number(sp.get("page")) || 0);
      const size = Math.min(100, Number(sp.get("size")) || 25);
      return json(200, { items: all.slice(page * size, page * size + size).map((x) => questionView(b, x)), page, size, total: all.length });
    }
    if (rest === "/questions" && method === "POST") {
      const denied = mustLecture(access, c);
      if (denied) return denied;
      const x = await body<Partial<MQuestion>>(ctx.req);
      const fields = checkQuestion(x);
      if (Object.keys(fields).length) return invalid(fields);
      const question: MQuestion = { id: uid(), courseId: c.id, type: x.type!, text: x.text!.trim(), marks: Number(x.marks ?? 1), ...(x.type === "MCQ" ? { options: (x.options ?? []).filter((o) => o.trim()), answer: x.answer } : {}), ...(x.type === "TRUE_FALSE" ? { answer: x.answer } : {}), ...(x.type === "FILL_IN" ? { acceptedAnswers: (x.acceptedAnswers ?? []).filter((v) => v.trim()) } : {}), ...(x.modelAnswer ? { modelAnswer: x.modelAnswer } : {}), ...(x.topic ? { topic: x.topic } : {}) };
      b.questions.push(question);
      return json(201, questionView(b, question));
    }
    if ((rest === "/quizzes" || rest === "/assignments") && method === "POST") {
      const denied = mustLecture(access, c);
      if (denied) return denied;
      const kind = rest === "/quizzes" ? "QUIZ" : "ASSIGNMENT";
      const x = await body<AssessmentBody>(ctx.req);
      const fields = checkSettings(kind, x);
      if (Object.keys(fields).length) return invalid(fields);
      const a: MAssessment = {
        id: uid(),
        courseId: c.id,
        kind,
        title: "",
        status: "DRAFT",
        opensAt: 0,
        closesAt: 0,
        ...(kind === "QUIZ" ? { quiz: { attemptLimit: 1, showResults: "AFTER_SUBMIT", questionIds: [] } } : { assignment: { lateRule: "ACCEPT", latePenaltyPercent: 10, maxFileMb: 20, allowedTypes: ["pdf", "docx", "txt"], rubric: [] } }),
      };
      applySettings(a, x, true);
      b.assessments.push(a);
      return json(201, assessmentView(b, a, access));
    }
    if (rest === "/weights" && method === "PUT") {
      const denied = mustLecture(access, c);
      if (denied) return denied;
      const x = await body<{ items?: { assessmentId: string; weight: number }[] }>(ctx.req);
      const fields: Record<string, string> = {};
      for (const item of x.items ?? []) {
        if (!isHalf(Number(item.weight)) || Number(item.weight) < 0 || Number(item.weight) > 30) fields[item.assessmentId] = "A weight is 0 to 30, in halves.";
      }
      if (Object.keys(fields).length) return invalid(fields);
      const published = b.assessments.filter((a) => a.courseId === c.id && a.status !== "DRAFT");
      const next = new Map(published.map((a) => [a.id, a.weight ?? 0]));
      for (const item of x.items ?? []) if (next.has(item.assessmentId)) next.set(item.assessmentId, Number(item.weight));
      const total = round2([...next.values()].reduce((sum, v) => sum + v, 0));
      if (total !== 30) {
        const over = (x.items ?? []).filter((item) => Number(item.weight) !== (published.find((a) => a.id === item.assessmentId)?.weight ?? 0));
        const blame = over.length ? over : x.items ?? [];
        const diff = round2(Math.abs(total - 30));
        return err(400, "weights_do_not_add_up", total > 30 ? `The weights add up to ${total}, but coursework is out of 30. Lower one of them by ${diff}.` : `The weights add up to ${total}, but coursework is out of 30. Raise one of them by ${diff}.`, { fields: Object.fromEntries(blame.map((item) => [item.assessmentId, total > 30 ? "This pushes the total over 30." : "The total is under 30."])) });
      }
      for (const a of published) a.weight = next.get(a.id);
      return json(200, courseView(b, c, access));
    }
    if (rest === "/gradebook" && method === "GET") {
      const q = (sp.get("q") ?? "").toLowerCase();
      const centre = centreById(b, sp.get("centreId"));
      const rows = gradebookRows(b, c).filter((r) => (!q || r.student.fullName.toLowerCase().includes(q) || r.student.matricNumber.toLowerCase().includes(q)) && (!centre || r.student.centreName === centre) && inScope(access, r.student.centreName ?? ""));
      const page = Math.max(0, Number(sp.get("page")) || 0);
      const size = Math.min(100, Number(sp.get("size")) || 25);
      const view = courseView(b, c, access);
      const sent = b.sent.get(c.id);
      const columns = b.assessments.filter((a) => a.courseId === c.id && a.status !== "DRAFT" && a.weight != null).map((a) => ({ assessmentId: a.id, title: a.title, weight: a.weight, totalMarks: totalMarks(b, a) }));
      const allRows = gradebookRows(b, c);
      return json(200, { course: view.course, caTotal: 30, weightsOk: view.weightsOk, columns, items: rows.slice(page * size, page * size + size), page, size, total: rows.length, ...(sent ? { sent: { at: iso(sent.at), atLabel: when(sent.at), count: sent.cas.size } } : {}), changesSinceSending: allRows.filter((r) => r.changedSinceSending).length });
    }
    if (rest === "/gradebook.xlsx" && method === "GET") {
      const rows = gradebookRows(b, c);
      const text = ["matric,name,centre,ca", ...rows.map((r) => `${r.student.matricNumber},${r.student.fullName},${r.student.centreName},${r.ca}`)].join("\n");
      return new Response(text, { status: 200, headers: { "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "content-disposition": `attachment; filename="${c.code.replace(" ", "").toLowerCase()}-gradebook.xlsx"` } });
    }
    if (rest === "/gradebook/send" && method === "POST") {
      const denied = mustLecture(access, c);
      if (denied) return denied;
      const view = courseView(b, c, access);
      if (!view.weightsOk) return err(409, "weights_do_not_add_up", `The weights add up to ${view.weightsTotal}, but coursework is out of 30. Fix the weighting first.`);
      const rows = gradebookRows(b, c);
      const applied = applyCoursework(ctx.uni, opts.demo, c.code, rows.map((r) => ({ studentId: r.student.id, score: Math.min(30, Math.round(r.ca * 2) / 2) })));
      if (!applied.ok) return err(409, "sheet_locked", `The ${c.code} score sheet is already submitted. Ask for a change on the score sheet.`);
      b.sent.set(c.id, { at: Date.now(), cas: new Map(rows.map((r) => [r.student.id, r.ca])) });
      return json(200, { applied: applied.applied, skipped: applied.skipped, sentAt: iso(Date.now()) });
    }
    if (rest === "/on-hold" && method === "GET") {
      const list = b.submissions.filter((s) => onHold(s) && b.assessments.some((a) => a.id === s.assessmentId && a.courseId === c.id));
      return json(200, { items: list.map((s) => ({ submissionId: s.id, assessmentTitle: b.assessments.find((a) => a.id === s.assessmentId)!.title, student: studentRef(b, s.studentId), centreName: student(b, s.studentId)?.centre, similarityPercent: s.similarity, ...(s.source ? { topSource: s.source } : {}), status: s.decision === "HELD" ? "Held" : "To review" })) });
    }
    return null;
  }

  if ((m = path.match(/^\/assessments\/questions\/([^/]+)$/))) {
    const question = b.questions.find((x) => x.id === m![1]);
    if (!question) return notFound("that question");
    const c = course(b, question.courseId)!;
    const access = accessTo(ctx, c);
    if (access instanceof Response) return access;
    const denied = mustLecture(access, c);
    if (denied) return denied;
    if (method === "DELETE") {
      b.questions = b.questions.filter((x) => x !== question);
      for (const a of b.assessments) if (a.status === "DRAFT" && a.quiz) a.quiz.questionIds = a.quiz.questionIds.filter((id) => id !== question.id);
      return noContent();
    }
    if (method === "PUT") {
      const x = await body<Partial<MQuestion>>(ctx.req);
      const fields = checkQuestion(x);
      if (Object.keys(fields).length) return invalid(fields);
      const started = b.assessments.find((a) => a.quiz?.questionIds.includes(question.id) && b.attempts.some((at) => at.assessmentId === a.id));
      const onlyKey = x.text?.trim() === question.text && x.type === question.type && JSON.stringify((x.options ?? []).filter((o) => o.trim())) === JSON.stringify(question.options ?? []) && Number(x.marks ?? 1) === question.marks;
      if (started && !onlyKey) return err(409, "in_use", `${started.title.split(" · ")[0]} has started: students have answered this question. Close the quiz or add a new question instead.`);
      question.type = x.type!;
      question.text = x.text!.trim();
      question.marks = Number(x.marks ?? 1);
      question.options = x.type === "MCQ" ? (x.options ?? []).filter((o) => o.trim()) : undefined;
      question.answer = x.type === "MCQ" || x.type === "TRUE_FALSE" ? x.answer : undefined;
      question.acceptedAnswers = x.type === "FILL_IN" ? (x.acceptedAnswers ?? []).filter((v) => v.trim()) : undefined;
      question.modelAnswer = x.modelAnswer || undefined;
      question.topic = x.topic || undefined;
      return json(200, questionView(b, question));
    }
    return null;
  }

  if ((m = path.match(/^\/assessments\/submissions\/([^/]+)(\/.*)?$/))) {
    const s = b.submissions.find((x) => x.id === m![1]);
    if (!s) return notFound("that submission");
    const a = b.assessments.find((x) => x.id === s.assessmentId)!;
    const c = course(b, a.courseId)!;
    const access = accessTo(ctx, c);
    if (access instanceof Response) return access;
    const who = student(b, s.studentId)!;
    if (!inScope(access, who.centre)) return err(403, "not_your_group", `${who.name} is in the ${who.centre.replace(" Study Centre", "")} group. Only its facilitator or the lecturer marks it.`);
    const rest = m[2] ?? "";
    if (!rest && method === "GET") return json(200, submissionDetail(b, s));
    if (rest === "/mark" && method === "PUT") {
      const denied = mustMark(access, { centre: who.centre, name: who.name });
      if (denied) return denied;
      const x = await body<{ criteria?: { criterionId: string; levelId: string; comment?: string }[]; feedback?: string; reason?: string }>(ctx.req);
      const chosen: NonNullable<MSubmission["chosen"]> = {};
      for (const crit of a.assignment!.rubric) {
        const pick = (x.criteria ?? []).find((y) => y.criterionId === crit.id);
        if (!pick || !crit.levels.some((l) => l.id === pick.levelId)) return err(400, "invalid", "Choose a level for every line of the rubric.", { fields: { [crit.id]: "Choose a level." } });
        chosen[crit.id] = { levelId: pick.levelId, ...(pick.comment ? { comment: pick.comment } : {}) };
      }
      if (s.released && !(x.reason ?? "").trim()) return err(400, "reason_needed", "This mark was already released. Give a reason for the change; the student is told.");
      s.chosen = chosen;
      s.feedback = x.feedback?.trim() || undefined;
      s.markedBy = ctx.staff.fullName;
      if (s.released) s.releasedMark = markOf(b, s)?.finalMark;
      return json(200, submissionDetail(b, s));
    }
    if (rest === "/originality" && method === "GET") return json(200, originalityReport(b, s));
    if (rest === "/originality" && method === "PUT") {
      const denied = mustLecture(access, c);
      if (denied) return denied;
      const x = await body<{ decision?: "CLEAR" | "HOLD"; note?: string }>(ctx.req);
      if (x.decision !== "CLEAR" && x.decision !== "HOLD") return invalid({ decision: "Choose clear or keep on hold." });
      s.decision = x.decision === "CLEAR" ? "CLEARED" : "HELD";
      s.decisionNote = x.note?.trim() || undefined;
      return json(200, originalityReport(b, s));
    }
    return null;
  }

  if ((m = path.match(/^\/assessments\/attempts\/([^/]+)\/answers\/([^/]+)\/mark$/)) && method === "PUT") {
    const at = b.attempts.find((x) => x.id === m![1]);
    if (!at) return notFound("that attempt");
    const a = b.assessments.find((x) => x.id === at.assessmentId)!;
    const c = course(b, a.courseId)!;
    const access = accessTo(ctx, c);
    if (access instanceof Response) return access;
    const who = student(b, at.studentId)!;
    const denied = mustMark(access, { centre: who.centre, name: who.name });
    if (denied) return denied;
    const q = questionsOf(b, a).find((x) => x.id === m![2]);
    if (!q || q.type !== "SHORT_ANSWER") return notFound("that short answer");
    const x = await body<{ marks?: number; feedback?: string }>(ctx.req);
    const v = Number(x.marks);
    if (x.marks == null || !isHalf(v) || v < 0 || v > q.marks) return invalid({ marks: `Give 0 to ${q.marks} marks, in halves.` });
    at.hand[q.id] = { marks: v, ...(x.feedback?.trim() ? { feedback: x.feedback.trim() } : {}) };
    return json(200, { attemptId: at.id, questionId: q.id, position: questionsOf(b, a).indexOf(q) + 1, question: q.text, ...(q.modelAnswer ? { modelAnswer: q.modelAnswer } : {}), marks: q.marks, student: studentRef(b, at.studentId), ...(at.answers[q.id] ? { answer: at.answers[q.id] } : {}), awarded: v, ...(at.hand[q.id].feedback ? { feedback: at.hand[q.id].feedback } : {}) });
  }

  if ((m = path.match(/^\/assessments\/extensions\/([^/]+)$/)) && method === "PUT") {
    const e = b.extensions.find((x) => x.id === m![1]);
    if (!e) return notFound("that request");
    const a = b.assessments.find((x) => x.id === e.assessmentId)!;
    const c = course(b, a.courseId)!;
    const access = accessTo(ctx, c);
    if (access instanceof Response) return access;
    const denied = mustLecture(access, c);
    if (denied) return denied;
    const x = await body<{ decision?: string; newDueAt?: string; note?: string }>(ctx.req);
    const latest = Date.parse(`${ymd(Date.now() + 7 * DAY)}T23:59:59+01:00`);
    if (x.decision === "DECLINE") {
      e.status = "DECLINED";
    } else if (x.decision === "APPROVE" || x.decision === "APPROVE_OTHER_DATE") {
      const t = x.decision === "APPROVE" ? (e.askedFor ? endOfDay(e.askedFor) : NaN) : Date.parse(x.newDueAt ?? "");
      if (Number.isNaN(t)) return invalid({ newDueAt: x.decision === "APPROVE" ? "No date was asked for: approve another date instead." : "Choose the new due date." });
      if (t > latest) return err(400, "too_late", `Choose a date up to ${day(latest)}.`, { fields: { newDueAt: `Choose a date up to ${day(latest)}.` } });
      e.status = "APPROVED";
      e.newDueAt = t;
    } else return invalid({ decision: "Approve, approve another date or decline." });
    e.decidedBy = ctx.staff.fullName;
    e.note = x.note?.trim() || undefined;
    return json(200, extensionView(b, e));
  }

  if ((m = path.match(/^\/assessments\/([^/]+)(\/.*)?$/))) {
    const a = b.assessments.find((x) => x.id === m![1]);
    if (!a) return notFound("that assessment");
    const c = course(b, a.courseId)!;
    const access = accessTo(ctx, c);
    if (access instanceof Response) return access;
    const rest = m[2] ?? "";
    const view = () => json(200, assessmentView(b, a, access));
    const started = b.attempts.some((x) => x.assessmentId === a.id);

    if (!rest && method === "GET") return view();
    if (!rest && method === "PUT") {
      const denied = mustLecture(access, c);
      if (denied) return denied;
      const x = await body<AssessmentBody>(ctx.req);
      const fields = checkSettings(a.kind, { ...x, opensAt: x.opensAt ?? iso(a.opensAt) });
      if (Object.keys(fields).length) return invalid(fields);
      if (a.quiz && started && ((x.timeLimitMinutes ?? undefined) !== a.quiz.timeLimitMinutes || (x.attemptLimit ?? a.quiz.attemptLimit) !== a.quiz.attemptLimit)) return err(409, "started", "Students have started this quiz, so its time limit and attempts are fixed. You can still change the title, instructions and closing time.");
      applySettings(a, x, a.status === "DRAFT");
      return view();
    }
    if (!rest && method === "DELETE") {
      const denied = mustLecture(access, c);
      if (denied) return denied;
      if (a.status !== "DRAFT") return err(409, "not_draft", "Only a draft can be deleted. Close it early instead.");
      b.assessments = b.assessments.filter((x) => x !== a);
      return noContent();
    }
    if (rest === "/questions" && method === "PUT") {
      const denied = mustLecture(access, c);
      if (denied) return denied;
      if (a.kind !== "QUIZ" || a.status !== "DRAFT") return err(409, "started", "The questions of a published quiz are fixed.");
      const x = await body<{ questionIds?: string[] }>(ctx.req);
      const ids = (x.questionIds ?? []).filter((id, i, all) => all.indexOf(id) === i);
      if (ids.some((id) => !b.questions.some((q) => q.id === id && q.courseId === c.id))) return err(400, "invalid", `Choose questions from the ${c.code} bank.`);
      a.quiz!.questionIds = ids;
      return view();
    }
    if (rest === "/brief/upload-link" && method === "POST") {
      const denied = mustLecture(access, c);
      if (denied) return denied;
      const x = await body<{ fileName?: string; size?: number }>(ctx.req);
      if (!(x.fileName ?? "").toLowerCase().endsWith(".pdf")) return err(400, "wrong_type", "Upload the brief as a PDF.");
      if ((x.size ?? 0) > 20 * 1024 * 1024) return err(400, "file_too_large", "The brief is larger than 20 MB. Save it smaller and try again.");
      const key = `assessments/${a.id}/brief/${uid()}.pdf`;
      return json(200, { key, url: `/api/v1/dev/storage/${key}?sig=mock`, method: "PUT", headers: { "Content-Type": "application/pdf" }, expiresAt: iso(Date.now() + 600_000) });
    }
    if (rest === "/brief" && method === "PUT") {
      const denied = mustLecture(access, c);
      if (denied) return denied;
      const x = await body<{ key?: string; fileName?: string }>(ctx.req);
      if (!x.key) return err(400, "invalid", "Upload the brief again.");
      a.assignment!.brief = { key: x.key, fileName: x.fileName ?? "brief.pdf" };
      return view();
    }
    if (rest === "/publish" && method === "POST") {
      const denied = mustLecture(access, c);
      if (denied) return denied;
      if (a.status !== "DRAFT") return err(409, "not_draft", "It is already published.");
      const problems: string[] = [];
      if (a.kind === "QUIZ") {
        const qs = questionsOf(b, a);
        if (!qs.length) problems.push("Add at least one question");
        qs.forEach((q, i) => {
          if ((q.type === "MCQ" || q.type === "TRUE_FALSE") && q.answer == null) problems.push(`Question ${i + 1} has no right answer marked`);
          if (q.type === "FILL_IN" && !(q.acceptedAnswers ?? []).length) problems.push(`Question ${i + 1} has no accepted answer`);
        });
      } else if (rubricTotal(a) <= 0) problems.push("Add a rubric whose levels give marks above 0");
      if (a.closesAt <= a.opensAt) problems.push("It must close after it opens");
      if (a.closesAt <= Date.now()) problems.push(`The closing date (${when(a.closesAt)}) has passed: choose a later one`);
      if (problems.length) return err(409, "cannot_publish", `Fix these first: ${problems[0]}`, { problems });
      a.status = "PUBLISHED";
      return view();
    }
    if (rest === "/close" && method === "POST") {
      const denied = mustLecture(access, c);
      if (denied) return denied;
      a.status = "CLOSED";
      a.closesAt = Math.min(a.closesAt, Date.now());
      return view();
    }
    if (rest === "/duplicate" && method === "POST") {
      const denied = mustLecture(access, c);
      if (denied) return denied;
      const copy: MAssessment = JSON.parse(JSON.stringify(a));
      copy.id = uid();
      copy.title = `${a.title} (copy)`;
      copy.status = "DRAFT";
      copy.weight = undefined;
      b.assessments.push(copy);
      return json(201, assessmentView(b, copy, access));
    }
    if (rest === "/attempts" && method === "GET") {
      const q = (sp.get("q") ?? "").toLowerCase();
      const centre = centreById(b, sp.get("centreId"));
      const status = sp.get("status");
      const all = b.students
        .filter((s) => inScope(access, s.centre))
        .map((s) => {
          const mine = b.attempts.filter((x) => x.assessmentId === a.id && x.studentId === s.id);
          const done = mine.filter((x) => x.status === "SUBMITTED").map((x) => attemptScore(b, x));
          const toMark = done.some((x) => x.toMark);
          const st = mine.some((x) => x.status === "IN_PROGRESS") ? "IN_PROGRESS" : !mine.length ? "NOT_ATTEMPTED" : toMark ? "TO_MARK" : "SUBMITTED";
          const label = { IN_PROGRESS: "In progress", NOT_ATTEMPTED: "Not attempted", TO_MARK: "Short answers to mark", SUBMITTED: "Submitted" }[st];
          const best = done.length ? Math.max(...done.map((x) => x.score)) : undefined;
          return { student: studentRef(b, s.id), attemptsUsed: mine.length, attemptLimit: attemptLimitFor(b, a, s.id).attemptLimit, ...(best != null ? { bestScore: best } : {}), status: st, statusLabel: label };
        });
      const summary = { attempted: all.filter((x) => x.attemptsUsed > 0).length, notAttempted: all.filter((x) => x.attemptsUsed === 0).length, toMark: all.filter((x) => x.status === "TO_MARK").length };
      const rows = all.filter((x) => (!q || x.student.fullName.toLowerCase().includes(q) || x.student.matricNumber.toLowerCase().includes(q)) && (!centre || x.student.centreName === centre) && (!status || x.status === status));
      const page = Math.max(0, Number(sp.get("page")) || 0);
      const size = Math.min(100, Number(sp.get("size")) || 25);
      return json(200, { items: rows.slice(page * size, page * size + size), page, size, total: rows.length, summary });
    }
    if (rest === "/questions/stats" && method === "GET") {
      const done = b.attempts.filter((x) => x.assessmentId === a.id && x.status === "SUBMITTED");
      const items = questionsOf(b, a).map((q, i) => {
        const answered = done.filter((x) => x.answers[q.id] != null);
        if (q.type === "SHORT_ANSWER") return { position: i + 1, questionId: q.id, text: q.text, type: q.type, answered: answered.length };
        const right = answered.filter((x) => autoRight(q, x.answers[q.id])).length;
        const wrong = new Map<string, number>();
        for (const x of answered) if (!autoRight(q, x.answers[q.id])) wrong.set(x.answers[q.id], (wrong.get(x.answers[q.id]) ?? 0) + 1);
        const top = [...wrong.entries()].sort((p, z) => z[1] - p[1])[0]?.[0];
        const label = top == null ? undefined : q.type === "MCQ" ? `Option ${String.fromCharCode(65 + Number(top))}` : q.type === "TRUE_FALSE" ? (top === "true" ? "True" : "False") : `"${top}"`;
        return { position: i + 1, questionId: q.id, text: q.text, type: q.type, percentRight: answered.length ? Math.round((right / answered.length) * 100) : 0, ...(label ? { mostChosenWrong: label } : {}), answered: answered.length };
      });
      return json(200, { items });
    }
    if (rest === "/extra-attempts" && method === "POST") {
      const denied = mustLecture(access, c);
      if (denied) return denied;
      const x = await body<{ studentId?: string; reason?: string; closesAt?: string }>(ctx.req);
      const fields: Record<string, string> = {};
      if (!x.studentId || !student(b, x.studentId)) fields.studentId = "Choose the student.";
      if (!(x.reason ?? "").trim()) fields.reason = "Give a reason; the student sees it.";
      if (!x.closesAt || Number.isNaN(Date.parse(x.closesAt)) || Date.parse(x.closesAt) <= Date.now()) fields.closesAt = "Choose a closing time after now.";
      if (Object.keys(fields).length) return invalid(fields);
      const limit = attemptLimitFor(b, a, x.studentId!).attemptLimit;
      const used = b.attempts.filter((y) => y.assessmentId === a.id && y.studentId === x.studentId).length;
      const next = { attemptLimit: Math.max(limit, used) + 1, closesAt: Date.parse(x.closesAt!) };
      b.extra.set(`${a.id}:${x.studentId}`, next);
      return json(201, { studentId: x.studentId, attemptLimit: next.attemptLimit, closesAt: iso(next.closesAt) });
    }
    if (rest === "/short-answers" && method === "GET") {
      const questionId = sp.get("questionId");
      const marked = sp.get("marked");
      const all: Record<string, unknown>[] = [];
      let markedCount = 0;
      let toMarkCount = 0;
      for (const at of b.attempts.filter((x) => x.assessmentId === a.id && x.status === "SUBMITTED")) {
        const who = student(b, at.studentId);
        if (!who || !inScope(access, who.centre)) continue;
        questionsOf(b, a).forEach((q, i) => {
          if (q.type !== "SHORT_ANSWER" || !at.answers[q.id]) return;
          if (questionId && q.id !== questionId) return;
          const hand = at.hand[q.id];
          if (hand) markedCount++;
          else toMarkCount++;
          if (marked === "false" && hand) return;
          if (marked === "true" && !hand) return;
          all.push({ attemptId: at.id, questionId: q.id, position: i + 1, question: q.text, ...(q.modelAnswer ? { modelAnswer: q.modelAnswer } : {}), marks: q.marks, student: studentRef(b, at.studentId), answer: at.answers[q.id], ...(hand ? { awarded: hand.marks, ...(hand.feedback ? { feedback: hand.feedback } : {}) } : {}) });
        });
      }
      const page = Math.max(0, Number(sp.get("page")) || 0);
      const size = Math.min(100, Number(sp.get("size")) || 25);
      return json(200, { items: all.slice(page * size, page * size + size), page, size, total: all.length, marked: markedCount, toMark: toMarkCount });
    }
    if (rest === "/short-answers/complete" && method === "POST") {
      if (access.role === "VIEWER") return readOnly();
      const done = b.attempts.filter((x) => x.assessmentId === a.id && x.status === "SUBMITTED");
      const left = done.reduce((sum, x) => sum + attemptScore(b, x).toMark, 0);
      if (left) return err(409, "still_to_mark", `${left} short answer${left === 1 ? " is" : "s are"} still to mark.`);
      b.shortAnswersDone.add(a.id);
      const marked = done.reduce((sum, x) => sum + questionsOf(b, a).filter((q) => q.type === "SHORT_ANSWER" && x.answers[q.id]).length, 0);
      return json(200, { marked, toldStudents: new Set(done.map((x) => x.studentId)).size });
    }
    if (rest === "/groups" && method === "GET") {
      if (access.role === "FACILITATOR") return lecturerOnly(c);
      const items = groupsOf(b, a).map((g2) => {
        const subs = b.submissions.filter((s) => s.assessmentId === a.id && student(b, s.studentId)?.centre === g2.centreName);
        const marks = subs.map((s) => markOf(b, s)?.finalMark).filter((v): v is number => v != null);
        const markedCount = marks.length;
        const behind = subs.length - markedCount > 0 && !!a.assignment?.markingDueOn && a.assignment.markingDueOn < ymd(Date.now() + 2 * DAY);
        return { centreId: g2.centreId, centreName: g2.centreName, ...(g2.facilitator ? { facilitator: g2.facilitator.name } : {}), students: g2.students, submitted: subs.length, marked: markedCount, onHold: subs.filter(onHold).length, late: subs.filter((s) => s.late).length, ...(marks.length ? { averageMark: round2(marks.reduce((p, v) => p + v, 0) / marks.length) } : {}), ...(a.assignment?.markingDueOn ? { markingDueOn: a.assignment.markingDueOn } : {}), behind: behind || (!g2.facilitator && subs.length - markedCount > 0) };
      });
      return json(200, { items });
    }
    if (rest === "/submissions" && method === "GET") {
      if (a.kind !== "ASSIGNMENT") return notFound("that assignment");
      const filter = sp.get("filter") ?? "ALL";
      const q = (sp.get("q") ?? "").toLowerCase();
      const centre = centreById(b, sp.get("centreId"));
      const scoped = b.students.filter((s) => inScope(access, s.centre) && (!centre || s.centre === centre)).map((s) => submissionRow(b, a, s.id));
      const counts = {
        submitted: scoped.filter((r) => r.status !== "NOT_SUBMITTED").length,
        notMarked: scoped.filter((r) => r.status === "SUBMITTED").length,
        marked: scoped.filter((r) => r.status === "MARKED").length,
        late: scoped.filter((r) => r.late).length,
        flagged: scoped.filter((r) => r.flagged).length,
        released: scoped.filter((r) => r.status === "RELEASED").length,
        notSubmitted: scoped.filter((r) => r.status === "NOT_SUBMITTED").length,
      };
      const rows = scoped.filter((r) => {
        if (q && !r.student.fullName.toLowerCase().includes(q) && !r.student.matricNumber.toLowerCase().includes(q)) return false;
        if (filter === "NOT_MARKED") return r.status === "SUBMITTED";
        if (filter === "MARKED") return r.status === "MARKED";
        if (filter === "LATE") return r.late;
        if (filter === "FLAGGED") return r.flagged;
        if (filter === "RELEASED") return r.status === "RELEASED";
        if (filter === "NOT_SUBMITTED") return r.status === "NOT_SUBMITTED";
        return true;
      });
      const page = Math.max(0, Number(sp.get("page")) || 0);
      const size = Math.min(100, Number(sp.get("size")) || 25);
      return json(200, { items: rows.slice(page * size, page * size + size), page, size, total: rows.length, counts });
    }
    if (rest === "/release" && method === "POST") {
      const denied = mustLecture(access, c);
      if (denied) return denied;
      const x = await body<{ confirm?: boolean }>(ctx.req);
      const subs = b.submissions.filter((s) => s.assessmentId === a.id);
      const ready = subs.filter((s) => s.chosen && !onHold(s) && (!s.released || s.releasedMark !== markOf(b, s)?.finalMark));
      const held = subs.filter((s) => s.chosen && onHold(s)).length;
      const notMarked = subs.filter((s) => !s.chosen).length;
      if (!x.confirm) return json(200, { willRelease: ready.length, onHold: held, notMarked });
      for (const s of ready) {
        s.released = true;
        s.releasedMark = markOf(b, s)?.finalMark;
      }
      return json(200, { released: ready.length, onHold: held });
    }
    if (rest === "/extensions" && method === "GET") {
      const list = b.extensions.filter((e) => e.assessmentId === a.id && inScope(access, student(b, e.studentId)?.centre ?? ""));
      return json(200, { items: list.sort((x, z) => z.askedAt - x.askedAt).map((e) => extensionView(b, e)) });
    }
    if (rest === "/extensions" && method === "POST") {
      const denied = mustLecture(access, c);
      if (denied) return denied;
      const x = await body<{ studentId?: string; newDueAt?: string; reason?: string }>(ctx.req);
      const fields: Record<string, string> = {};
      if (!x.studentId || !student(b, x.studentId)) fields.studentId = "Choose the student.";
      if (!(x.reason ?? "").trim()) fields.reason = "Give a reason.";
      const t = Date.parse(x.newDueAt ?? "");
      const latest = Date.parse(`${ymd(Date.now() + 7 * DAY)}T23:59:59+01:00`);
      if (Number.isNaN(t)) fields.newDueAt = "Choose the new due date.";
      else if (t > latest) fields.newDueAt = `Choose a date up to ${day(latest)}.`;
      if (Object.keys(fields).length) return invalid(fields);
      const e: MExtension = { id: uid(), assessmentId: a.id, studentId: x.studentId!, reason: x.reason!.trim(), askedAt: Date.now(), status: "APPROVED", newDueAt: t, decidedBy: ctx.staff.fullName };
      b.extensions.push(e);
      return json(201, extensionView(b, e));
    }
    return null;
  }
  return null;
}
