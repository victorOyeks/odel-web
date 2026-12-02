// Training video 9 · "Exams: question bank, timetable and exam day" (Dr Funmi Bello, Mr Kayode Ojo, Mrs Bisi Ade, Adeola Okafor).
//
// Before a take: video 8 is done. Off camera, idempotent:
//   - the Lagos (Ikeja) centre gets a CBT room with computers and runs CBT, like Akure (both centres sit the CBT exam);
//   - Mr Ojo's CSC 201 question bank: three topics and 30 approved questions (as if imported from his spreadsheet);
//   - people signed in; the other five students' slip codes are read from their Exams pages when the slips are out.
// Exam day uses cbt-service's dev clock: the sitting is set for 9:00 am on the next exam morning, and for the exam-day part the
// clock is moved to 8:40 am that morning, so the screens read as a real exam morning. It is set back to real time at the end.
// During the take, off camera: Ikeja's seats are confirmed by Mrs Ade, the other five candidates sit the exam on hall computers set
// up with the console's code (the hall's own API), and both rooms are started and ended from their consoles.
// Run: ODEL_DEV_CODE=… ODEL_DEV_DEFAULT_PASSWORD=… bun tests/videos/09-exams.mjs   (DRY=1: a rehearsal). Retake: reset-exams.sh first.
//
// On camera: Dr Bello adds a question to the bank; Mr Ojo reviews and approves it and locks the bank; he sets the CBT exam (draw
// rules by topic and difficulty, a preview) and publishes it; he schedules the sitting at both centres and tells students; Mrs Ade
// seats Akure and sends the slips; Adeola's Exams page and slip; exam day at Akure (a hall computer set up with the console's code,
// Adeola signs in with her slip code, writes, submits, her receipt); the console and its report; marking progress and Dr Bello
// submitting the scores.

import * as backstage from "./backstage.mjs";
import {
  DEMO, DRY, caption, cardPage, clearCaption, clickOn, cover, finishVideo, placeFor, pointAt, scrollToMiddle, settle, showKitPage,
  startVideo, typeInto, uncover,
} from "./kit.mjs";
import { ADEOLA, ADMIN, COORDINATOR, EXAM_OFFICER, LECTURER, STUDENTS, UNIVERSITY } from "./story.mjs";

const NAME = "09 Exams - question bank, timetable and exam day";
const HEADING = "9. Exams: question bank, timetable and exam day";
const crestUrl = `${DEMO}/api/v1/public/logos/82c30238-cba1-4c3c-8896-02dbb783b0af/ede1cd0f888e.png`;
const PASSWORD = process.env.ODEL_DEV_DEFAULT_PASSWORD ?? "";
if (!PASSWORD) throw new Error("Set ODEL_DEV_DEFAULT_PASSWORD");

// ---------------------------------------------------------------- the CSC 201 question bank (Python)
const TOPICS = ["Variables and types", "Control flow", "Functions"];
/** [topic, difficulty, question, [right answer, three wrong ones]] */
const QUESTIONS = [
  ["Variables and types", "EASY", "What is the type of the value 3.0 in Python?", ["float", "int", "str", "bool"]],
  ["Variables and types", "EASY", "Which line stores the text Akure in a variable called city?", ['city = "Akure"', 'city == "Akure"', '"Akure" = city', "city := Akure"]],
  ["Variables and types", "EASY", "What does len(\"Ondo\") give?", ["4", "3", "5", "Ondo"]],
  ["Variables and types", "EASY", "Which of these values is a bool?", ["True", "\"True\"", "1.0", "None"]],
  ["Variables and types", "EASY", "What does int(\"42\") give?", ["the number 42", "the text 42", "an error", "4.2"]],
  ["Variables and types", "EASY", "What does str(7) + \"0\" give?", ["\"70\"", "7", "70", "an error"]],
  ["Variables and types", "MEDIUM", "What is the value of 2 ** 3?", ["8", "6", "9", "5"]],
  ["Variables and types", "MEDIUM", "What does 17 % 5 give?", ["2", "3", "3.4", "12"]],
  ["Variables and types", "MEDIUM", "After a = 5 and then a += 2, what is a?", ["7", "5", "2", "52"]],
  ["Variables and types", "MEDIUM", "What is the type of input() when the user types 25?", ["str", "int", "float", "bool"]],
  ["Control flow", "EASY", "Which keyword starts a choice between two paths?", ["if", "for", "def", "while"]],
  ["Control flow", "EASY", "How many times does for i in range(3): print(i) print?", ["3", "2", "4", "1"]],
  ["Control flow", "EASY", "Which values does range(1, 4) give?", ["1, 2, 3", "1, 2, 3, 4", "0, 1, 2, 3", "4, 3, 2, 1"]],
  ["Control flow", "EASY", "Which keyword skips to the next turn of a loop?", ["continue", "break", "pass", "return"]],
  ["Control flow", "EASY", "What does else on an if statement run?", ["the lines for when the test is false", "the lines for when the test is true", "the lines after the loop", "nothing"]],
  ["Control flow", "EASY", "Which test is true when x is 10?", ["x >= 10", "x > 10", "x < 10", "x != 10"]],
  ["Control flow", "MEDIUM", "What does this print: n = 0, then while n < 3: n += 1, then print(n)?", ["3", "2", "0", "4"]],
  ["Control flow", "MEDIUM", "Which operator is true only when both tests are true?", ["and", "or", "not", "=="]],
  ["Control flow", "MEDIUM", "How many lines does a for loop over [5, 6, 7] with a print inside print?", ["3", "1", "7", "18"]],
  ["Control flow", "MEDIUM", "When does a while loop stop?", ["when its test becomes false", "after ten turns", "when it reaches print", "never"]],
  ["Functions", "EASY", "Which keyword defines a function?", ["def", "func", "function", "define"]],
  ["Functions", "EASY", "What does a function give back when it has no return line?", ["None", "0", "an empty string", "an error"]],
  ["Functions", "EASY", "In def area(w, h):, what are w and h called?", ["parameters", "returns", "loops", "modules"]],
  ["Functions", "EASY", "Which line calls a function named greet?", ["greet()", "def greet", "call greet", "greet[]"]],
  ["Functions", "EASY", "Which built-in function shows text on the screen?", ["print", "show", "write", "echo"]],
  ["Functions", "EASY", "What does max(3, 9, 4) give?", ["9", "3", "4", "16"]],
  ["Functions", "MEDIUM", "If def double(x): return x * 2, what is double(double(3))?", ["12", "6", "9", "36"]],
  ["Functions", "MEDIUM", "Where can a variable made inside a function be used?", ["only inside that function", "anywhere in the program", "only in loops", "only after the function ends"]],
  ["Functions", "MEDIUM", "What does round(2.567, 1) give?", ["2.6", "2.5", "3", "2.57"]],
  ["Functions", "MEDIUM", "Which line brings in the math module?", ["import math", "include math", "using math", "math import"]],
];
const RIGHT = Object.fromEntries(QUESTIONS.map(([, , text, options]) => [text, options[0]]));
const BELLO_QUESTION = { text: "What does abs(-7) give in Python?", options: ["-7", "7", "0", "an error"], right: 1, topic: "Functions" };
RIGHT[BELLO_QUESTION.text] = BELLO_QUESTION.options[BELLO_QUESTION.right];
/** How often each student picks the right answer (the others' papers are answered off camera). */
const SKILL = { "WU/ODL/25/0102": 0.9, "WU/ODL/25/0103": 0.75, "WU/ODL/25/0104": 0.55, "WU/ODL/25/0105": 0.8, "WU/ODL/25/0106": 0.65 };
const IKEJA_ROOM = { name: "CBT Room 1", seats: 20, computers: 20 };

// ---------------------------------------------------------------- Lagos time
const lagos = (ms = Date.now()) => {
  const d = new Date(ms + 3600_000).toISOString();
  return { date: d.slice(0, 10), hhmm: d.slice(11, 16) };
};
/** The next exam morning: today in Lagos if it is before 6 am, else tomorrow. */
const examDate = (() => {
  const now = lagos();
  if (now.hhmm < "06:00") return now.date;
  return lagos(Date.now() + 24 * 3600_000).date;
})();
const lagosInstant = (date, hhmm) => new Date(`${date}T${hhmm}:00+01:00`).toISOString();

// ---------------------------------------------------------------- off camera
const structure = await backstage.must(ADMIN, "GET", "/academic/centres");
const ikeja = structure.items.find((c) => c.code === "IKJ");
const akure = structure.items.find((c) => c.code === "AKR");
const ikejaFull = await backstage.must(ADMIN, "GET", `/academic/centres/${ikeja.id}`);
if (process.env.SKIP_IKEJA) {} // (a rehearsal while the centre must stay as it is)
else if (!(ikejaFull.roomsList ?? []).some((r) => r.name === IKEJA_ROOM.name)) await backstage.must(ADMIN, "POST", `/academic/centres/${ikeja.id}/rooms`, IKEJA_ROOM);
if (!ikejaFull.runsCbt && !process.env.SKIP_IKEJA) {
  await backstage.must(ADMIN, "PUT", `/academic/centres/${ikeja.id}`, {
    name: ikejaFull.name, code: ikejaFull.code, state: ikejaFull.state, address: ikejaFull.address, phone: ikejaFull.phone, runsCbt: true,
  });
}
const banks = await backstage.must(EXAM_OFFICER, "GET", "/exam/banks");
let bank = (banks.items ?? []).find((b) => (b.course?.code ?? b.code) === "CSC 201");
const csc201 = (await backstage.must(EXAM_OFFICER, "GET", "/exam/exams")).courses.find((c) => c.code === "CSC 201");
let bankId = bank?.bankId ?? bank?.id ?? null;
if (!bankId) {
  const made = await backstage.must(EXAM_OFFICER, "POST", "/exam/banks", { courseId: csc201.id, topics: TOPICS, reviewRequired: true });
  bankId = made.id;
}
const bankNow = await backstage.must(EXAM_OFFICER, "GET", `/exam/banks/${bankId}`);
const topicId = Object.fromEntries(bankNow.topics.map((t) => [t.name, t.id]));
if (bankNow.counts.all === 0) {
  for (const [topic, difficulty, text, options] of QUESTIONS) {
    const shuffled = [...options].sort((a, b) => (a.length * 7 + a.charCodeAt(0)) % 5 - (b.length * 7 + b.charCodeAt(0)) % 5);
    await backstage.must(EXAM_OFFICER, "POST", `/exam/banks/${bankId}/questions`, {
      type: "SINGLE", text, topicId: topicId[topic], difficulty, marks: 1,
      options: shuffled.map((o) => ({ id: null, text: o, correct: o === options[0] })),
    });
  }
  await backstage.must(EXAM_OFFICER, "POST", `/exam/banks/${bankId}/questions/approve`, { all: true });
}
if ((await backstage.must(EXAM_OFFICER, "GET", "/exam/exams")).items.some((e) => e.course.code === "CSC 201")) {
  throw new Error("CSC 201 already has an exam: run tests/videos/reset-exams.sh first");
}
const candidates = STUDENTS.filter((s) => s !== ADEOLA && SKILL[s.matric]);
for (const s of candidates) await backstage.as({ matric: s.matric, password: PASSWORD });
const lecturerState = await backstage.state(LECTURER);
const officerState = await backstage.state(EXAM_OFFICER);
const coordinatorState = await backstage.state(COORDINATOR);
const adeolaState = await backstage.state({ matric: ADEOLA.matric, password: PASSWORD });
if (process.env.SEED_ONLY) {
  console.log(`seeded (exam morning ${examDate})`);
  await backstage.closeBackstage();
  process.exit(0);
}

// ---------------------------------------------------------------- off camera helpers for the exam
async function setClock(at) {
  await backstage.must(EXAM_OFFICER, "PUT", "/dev/cbt/clock", { at });
}
async function realClock() {
  await backstage.api(EXAM_OFFICER, "DELETE", "/dev/cbt/clock");
}

/** A hall call from the backstage (no session: the computer's secret and the candidate's token). */
async function hall(method, path, body, headers = {}) {
  const context = await backstage.as(ADMIN);
  const page = context.pages()[0];
  return page.evaluate(async ([m, url, payload, extra]) => {
    const response = await fetch(url, { method: m, credentials: "omit", headers: { "Content-Type": "application/json", ...extra }, body: payload == null ? undefined : JSON.stringify(payload) });
    const text = await response.text();
    let parsed = text;
    try { parsed = JSON.parse(text); } catch {}
    return { status: response.status, body: parsed };
  }, [method, `/api/v1${path}`, body, headers]);
}

/** Each candidate off camera: a hall computer set up with the console's code, sign-in with the slip code; later the answers. */
const writers = [];
async function seatOthers(sittings) {
  for (const s of candidates) {
    const person = { matric: s.matric, password: PASSWORD };
    const slip = await backstage.must(person, "GET", "/cbt/me/slip");
    const row = slip.rows.find((r) => (r.course?.code ?? r.course) === "CSC 201" || /CSC 201/.test(JSON.stringify(r.course)));
    const sitting = sittings.find((x) => x.centre.code === s.centre || x.centre.name?.startsWith(s.centre === "AKR" ? "Akure" : "Lagos"));
    const code = await backstage.must(COORDINATOR, "POST", `/cbt/console/sittings/${sitting.id}/setup-code`, {});
    const hallKey = new URL(sitting.hallLink, DEMO).searchParams.get("room");
    const computer = await hall("POST", "/cbt/hall/computers", { hallKey, setupCode: code.code, label: row.seat });
    if (computer.status >= 300) throw new Error(`hall computer for ${s.name}: ${computer.status} ${JSON.stringify(computer.body)}`);
    const secret = computer.body.computerSecret;
    const signIn = await hall("POST", "/cbt/hall/sign-in", { hallKey, matricNumber: s.matric, slipCode: row.slipCode, seat: row.seat, deviceId: `pc-${row.seat}` }, { "X-Cbt-Computer": secret });
    if (signIn.status >= 300) throw new Error(`hall sign-in for ${s.name}: ${signIn.status} ${JSON.stringify(signIn.body)}`);
    writers.push({ student: s, secret, token: signIn.body.token, serverTime: Date.parse(signIn.body.serverTime), signedAt: Date.now() });
  }
}
async function othersWrite() {
  for (const w of writers) {
    const headers = { "X-Cbt-Computer": w.secret, "X-Cbt-Token": w.token };
    const paper = await hall("GET", "/cbt/hall/paper", null, headers);
    if (paper.status >= 300) throw new Error(`paper for ${w.student.name}: ${paper.status} ${JSON.stringify(paper.body)}`);
    const questions = paper.body.paper.questions ?? paper.body.paper.sections?.flatMap((x) => x.questions) ?? [];
    let seq = 0;
    const events = [];
    // the exam's own clock (cbt-service's), as a hall computer keeps it: the server's time at sign-in plus the time since
    const at = new Date(w.serverTime + (Date.now() - w.signedAt)).toISOString();
    questions.forEach((q, i) => {
      const right = q.options.find((o) => o.text === RIGHT[q.text]);
      const lucky = ((i * 37 + w.student.matric.charCodeAt(13) * 11) % 100) / 100 < SKILL[w.student.matric];
      const choice = lucky && right ? right : q.options.find((o) => o !== right) ?? q.options[0];
      events.push({ seq: ++seq, questionId: q.questionId ?? q.id, answer: { optionIds: [choice.id] }, at });
    });
    const sync = await hall("POST", "/cbt/hall/sync", { events, lastSeq: seq, final: true, finalSeq: seq, offlineSince: null }, headers);
    if (sync.status >= 300 || !sync.body.submitted) throw new Error(`submit for ${w.student.name}: ${sync.status} ${JSON.stringify(sync.body).slice(0, 300)}`);
  }
}

// ---------------------------------------------------------------- on camera
const video = await startVideo({ name: NAME, storageState: lecturerState });
const page = video.page;
async function becomes(storageState) {
  await video.context.clearCookies();
  await video.context.addCookies(storageState.cookies);
}
async function pick(box, option) {
  await clickOn(video, box, { after: 500 });
  await clickOn(video, page.getByRole("listbox").getByRole("option", { name: option }).first(), { after: 500 });
}

try {
  await showKitPage(video, "title", cardPage({ eyebrow: "Wesley University ODeL", title: HEADING, sub: "For exam officers, lecturers, centre coordinators and students", crestUrl }));
  video.captions.push({ at: 0, text: `[Title card] Wesley University ODeL · ${HEADING}` });
  await page.waitForTimeout(4500);

  // ---------------------------------------------------------------- the lecturer adds a question
  await page.goto(`${DEMO}/staff/question-banks/${bankId}`);
  await settle(video, 1000);
  await caption(video, "Each course has a question bank for its exam. Mr Kayode Ojo, the exam officer, made the CSC 201 bank and imported 30 questions.");
  await caption(video, "Dr Bello, the lecturer, adds her own questions to it.");
  await clickOn(video, page.getByRole("button", { name: "Add question" }), { after: 900 });
  const editor = page.getByRole("dialog", { name: "Add a question" });
  await typeInto(video, editor.getByRole("textbox", { name: "Question" }), BELLO_QUESTION.text, { delay: 22 });
  for (const [i, option] of BELLO_QUESTION.options.entries()) await typeInto(video, editor.getByLabel(`Option ${"ABCD"[i]}`, { exact: true }), option, { delay: 45 });
  await clickOn(video, editor.getByLabel(`Option ${"ABCD"[BELLO_QUESTION.right]} is correct`), { after: 500 });
  await pick(editor.getByLabel("Topic", { exact: true }), BELLO_QUESTION.topic);
  await caption(video, "She marks the right answer and the topic. A second person must review it before it can be used.", { place: "top" });
  await clickOn(video, editor.getByRole("button", { name: "Add question" }), { after: 0 });
  await page.getByText(/added · awaiting review/).first().waitFor();
  await settle(video, 900);
  await clearCaption(video);

  // ---------------------------------------------------------------- the exam officer reviews and locks
  await cover(video, { icon: "📝", title: "Mr Kayode Ojo, exam officer", sub: "Faculty of Science" });
  await page.waitForTimeout(2500);
  await becomes(officerState);
  await page.goto(`${DEMO}/staff/question-banks/${bankId}`);
  await settle(video, 600);
  await uncover(video);
  await page.waitForTimeout(600);
  const awaiting = page.getByRole("link", { name: /^Awaiting review \(\d+\)$/ });
  await pointAt(video, awaiting);
  await caption(video, "Mr Ojo sees one question awaiting review.");
  await clickOn(video, awaiting, { after: 0, leaving: true });
  await page.waitForURL(/status=AWAITING_REVIEW/);
  await settle(video, 800);
  await clickOn(video, page.getByRole("link", { name: /abs\(-7\)/ }).first(), { after: 900 });
  const reviewPanel = page.getByRole("dialog", { name: /^Question \d+$/ });
  await caption(video, "He checks it. He can return it to Dr Bello with a comment, or approve it.", { place: "top" });
  await clickOn(video, reviewPanel.getByRole("button", { name: "Approve", exact: true }), { after: 0 });
  await reviewPanel.getByText(/Question \d+ approved/).waitFor();
  await settle(video, 900);
  await page.keyboard.press("Escape");
  await page.goto(`${DEMO}/staff/question-banks/${bankId}`);
  await settle(video, 800);
  const lock = page.getByRole("button", { name: "Lock for exam" });
  await pointAt(video, lock);
  await caption(video, "Before the exam he locks the bank, so no question can change.", { place: await placeFor(lock) });
  await clickOn(video, lock, { after: 800 });
  await clickOn(video, page.getByRole("dialog").getByRole("button", { name: "Lock bank" }), { after: 0 });
  await page.getByText(/CSC 201 bank locked for the exam/).first().waitFor();
  await settle(video, 900);

  // ---------------------------------------------------------------- setting the exam
  await page.goto(`${DEMO}/staff/exams`);
  await settle(video, 800);
  await clickOn(video, page.getByRole("button", { name: "Set an exam" }).first(), { after: 900 });
  const setPanel = page.getByRole("dialog", { name: "Set an exam" });
  await pick(setPanel.getByLabel("Course", { exact: true }), /CSC 201/);
  await pick(setPanel.getByLabel("How students sit it", { exact: true }), /CBT at centres/);
  await caption(video, "Now he sets the exam. CSC 201 is sat on computers at the study centres: CBT.", { place: "top" });
  await clickOn(video, setPanel.getByRole("button", { name: "Continue" }), { after: 0 });
  await page.waitForURL(/\/staff\/exams\/[0-9a-f-]{36}$/);
  await settle(video, 1000);
  const duration = page.getByLabel("Duration (minutes)");
  await typeInto(video, duration, "30", { delay: 150 });
  await duration.fill("30");
  await caption(video, "Thirty minutes. Each student gets a different paper, drawn from the bank by these rules.");
  for (const topic of TOPICS) {
    const add = page.getByRole("button", { name: new RegExp(`^${topic} \\(\\d+\\)$`) });
    for (let i = 0; i < 5 && !(await page.getByLabel(`${topic} easy`, { exact: true }).count()); i++) {
      if (await add.count()) await clickOn(video, add, { after: 900 });
    }
  }
  for (const topic of TOPICS) {
    await page.getByLabel(`${topic} easy`, { exact: true }).fill("4");
    await page.getByLabel(`${topic} medium`, { exact: true }).fill("2");
  }
  const rules = page.getByLabel(`${TOPICS[0]} easy`, { exact: true });
  await scrollToMiddle(video, rules);
  await pointAt(video, rules);
  await caption(video, "From each topic, four easy and two medium questions: 18 questions per student.", { place: await placeFor(rules) });
  await page.getByRole("status").getByText("Saved", { exact: true }).waitFor({ timeout: 20_000 });
  const enough = page.getByText(/Enough questions/).first();
  await pointAt(video, enough);
  await caption(video, "The page checks the bank has enough approved questions for every rule.", { place: await placeFor(enough) });
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "smooth" }));
  await page.waitForTimeout(700);
  const preview = page.getByRole("link", { name: /Preview/ }).first();
  await pointAt(video, preview);
  await caption(video, "Preview two papers shows two sample papers side by side, with the right answers, so he can check them.", { place: await placeFor(preview) });
  const publishExam = page.getByRole("button", { name: "Publish exam" });
  await clickOn(video, publishExam, { after: 800 });
  await clickOn(video, page.getByRole("dialog").getByRole("button", { name: "Publish", exact: true }), { after: 0 });
  await page.getByText("CSC 201 exam published. Schedule its sittings on the exam calendar.").waitFor();
  await settle(video, 900);
  await caption(video, "Published. Next he puts it on the exam timetable.");

  if (DRY && process.env.STOP === "exam") throw new Error("dry run stopped after the exam is published");

  // ---------------------------------------------------------------- the timetable
  await page.goto(`${DEMO}/staff/exam-timetable`);
  await settle(video, 800);
  await clickOn(video, page.getByRole("button", { name: "Schedule a sitting" }), { after: 900 });
  const sheet = page.getByRole("dialog", { name: "Schedule a sitting" });
  await pick(sheet.getByLabel("Exam", { exact: true }), /^CSC 201 ·/);
  await clickOn(video, sheet.getByLabel("Date", { exact: true }), { after: 200 });
  await sheet.getByLabel("Date", { exact: true }).fill(examDate);
  await clickOn(video, sheet.getByLabel("Starts (Lagos time)"), { after: 200 });
  await sheet.getByLabel("Starts (Lagos time)").fill("09:00");
  await page.waitForTimeout(1500);
  await sheet.getByRole("heading", { name: "The plan" }).waitFor();
  const plan = sheet.getByRole("heading", { name: "The plan" });
  await scrollToMiddle(video, plan);
  await pointAt(video, plan);
  await caption(video, "9:00 am at both centres. The plan counts each centre's candidates and its working computers.", { place: "top" });
  await sheet.getByText(/Every candidate has a computer/).first().waitFor({ timeout: 20_000 });
  await caption(video, "Every candidate has a computer, and nobody has two exams at once.", { place: "top" });
  await clickOn(video, sheet.getByRole("button", { name: "Save sitting" }), { after: 0 });
  await page.waitForURL(/exam-timetable\/[0-9a-f-]{36}/);
  await settle(video, 900);
  const publishSitting = page.getByRole("button", { name: "Publish and tell students" });
  await pointAt(video, publishSitting);
  await caption(video, "He publishes it. Students are told the date now; their seats follow.", { place: await placeFor(publishSitting) });
  await clickOn(video, publishSitting, { after: 0 });
  await page.getByText(/^Published · \d+ students? told/).first().waitFor();
  await settle(video, 1000);
  const slotId = page.url().match(/exam-timetable\/([0-9a-f-]{36})/)[1];
  await clearCaption(video);

  // ---------------------------------------------------------------- seats at Akure (on camera) and Ikeja (off camera)
  await cover(video, { icon: "🏫", title: "Mrs Bisi Ade gives out the seats", sub: "Coordinator, Akure and Lagos (Ikeja) study centres" });
  await becomes(coordinatorState);
  await backstage.must(COORDINATOR, "POST", `/cbt/slots/${slotId}/centres/${ikeja.id}/seat`, {});
  await backstage.must(COORDINATOR, "POST", `/cbt/slots/${slotId}/centres/${ikeja.id}/confirm`, {});
  await page.goto(`${DEMO}/staff/exam-seats/${slotId}/${akure.id}`);
  await page.getByText("Working computers").first().waitFor();
  await settle(video, 600);
  await uncover(video);
  await page.waitForTimeout(600);
  await caption(video, "Mrs Ade opens the Akure sitting: four candidates, and the CBT lab's working computers.");
  const allocate = page.getByRole("button", { name: /^Allocate seats \(\d+\)$/ });
  await clickOn(video, allocate, { after: 0 });
  await page.getByText(/seated in/).first().waitFor();
  await settle(video, 900);
  await caption(video, "Each candidate gets a computer. A broken one can be marked out of order first.");
  const confirmSeats = page.getByRole("button", { name: "Confirm seats and send slips" });
  await pointAt(video, confirmSeats);
  await caption(video, "She confirms the seats. Each student gets an exam slip by email.", { place: await placeFor(confirmSeats) });
  await clickOn(video, confirmSeats, { after: 800 });
  await clickOn(video, page.getByRole("dialog").getByRole("button", { name: "Confirm and send" }), { after: 0 });
  await page.getByText(/Seats confirmed · \d+ slips? sent/).first().waitFor();
  await settle(video, 900);
  await clearCaption(video);

  // ---------------------------------------------------------------- Adeola's slip
  await cover(video, { icon: "🎓", title: "Adeola's exam slip", sub: "On her student portal" });
  await page.waitForTimeout(2000);
  await becomes(adeolaState);
  await page.goto(`${DEMO}/exams`);
  await page.getByRole("heading", { name: "Exams", exact: true }).first().waitFor();
  await settle(video, 600);
  await uncover(video);
  await page.waitForTimeout(600);
  const row = page.locator("main li").filter({ hasText: "CSC 201" }).first();
  await pointAt(video, row);
  await caption(video, "Adeola's Exams page shows CSC 201: the date and time, her centre, room and seat.");
  const slipCode = row.getByText(/[2-9A-Z]{3}-[2-9A-Z]{3}/).first();
  await pointAt(video, slipCode);
  await caption(video, "Her slip code is her key on exam day: she signs in at the computer with it. She can download the slip to print.");
  const adeolaSlip = await backstage.must({ matric: ADEOLA.matric, password: PASSWORD }, "GET", "/cbt/me/slip");
  const adeolaRow = adeolaSlip.rows.find((r) => /CSC 201/.test(JSON.stringify(r.course)));
  await clearCaption(video);

  // ---------------------------------------------------------------- exam day
  await cover(video, { icon: "🖥️", title: "Exam day", sub: `${new Date(`${examDate}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })} · Akure Study Centre, CBT Lab 1` });
  await setClock(lagosInstant(examDate, "08:50"));
  await becomes(coordinatorState);
  const consoles = await backstage.must(COORDINATOR, "GET", "/cbt/console/sittings");
  const today = consoles.items.filter((x) => /CSC 201/.test(JSON.stringify(x.slot)));
  const akureSitting = today.find((x) => /Akure/.test(JSON.stringify(x.centre)));
  const ikejaSitting = today.find((x) => /Ikeja/.test(JSON.stringify(x.centre)));
  const sittings = [];
  for (const x of [akureSitting, ikejaSitting]) {
    const full = await backstage.must(COORDINATOR, "GET", `/cbt/console/sittings/${x.id}`);
    sittings.push({ id: x.id, centre: x.centre, hallLink: full.hallLink });
  }
  await page.goto(`${DEMO}/staff/exam-day`);
  await settle(video, 600);
  await uncover(video);
  await page.waitForTimeout(600);
  await caption(video, "On the morning, Mrs Ade opens Exam day. It lists the rooms sitting an exam today.");
  await clickOn(video, page.getByRole("link", { name: /CSC 201/ }).first(), { after: 0, leaving: true });
  await page.getByRole("heading", { name: "Hall link" }).waitFor();
  await settle(video, 900);
  await caption(video, "This is the room's console. She runs the exam from here.");
  await clickOn(video, page.getByRole("button", { name: "Set up a computer" }), { after: 900 });
  const setup = page.getByRole("dialog", { name: /^Set up a computer in / });
  const codeShown = (await setup.getByTestId("setup-code").innerText()).trim();
  await caption(video, "Each exam computer is set up once with this code. It works for ten minutes, on any number of computers.");
  await page.keyboard.press("Escape");
  await setup.waitFor({ state: "hidden" });
  await clearCaption(video);

  // the hall computer
  await cover(video, { icon: "💻", title: `At computer ${adeolaRow.seat} in the CBT lab`, sub: "The invigilator opens the hall link on every computer" });
  await page.goto(`${DEMO}${sittings[0].hallLink}&seat=${adeolaRow.seat}`);
  await page.getByRole("heading", { name: "This computer is not set up for this room" }).waitFor();
  await settle(video, 300);
  await uncover(video);
  await page.waitForTimeout(600);
  await caption(video, "A new computer asks for the setup code from the console.");
  await typeInto(video, page.getByLabel("Setup code"), codeShown, { delay: 140 });
  await clickOn(video, page.getByRole("button", { name: "Set up this computer" }), { after: 0 });
  await page.getByRole("heading", { name: "Sign in to your exam" }).waitFor();
  await settle(video, 800);
  await caption(video, "Now it is ready. Adeola sits down and signs in with her matric number and slip code.");
  await typeInto(video, page.getByLabel("Matric number"), ADEOLA.matric, { delay: 60 });
  await typeInto(video, page.getByLabel("Slip code"), adeolaRow.slipCode, { delay: 140 });
  await clickOn(video, page.getByRole("button", { name: "Sign in", exact: true }), { after: 0 });
  await page.getByRole("heading", { name: "You are signed in, Adeola" }).waitFor({ timeout: 30_000 });
  await settle(video, 900);
  await caption(video, "Her paper is downloaded to this computer, so a lost connection cannot stop her exam.");
  await seatOthers(sittings); // off camera: the other candidates sign in at their own computers
  await caption(video, "When everyone is seated, Mrs Ade presses Start the exam on her console.");
  await setClock(lagosInstant(examDate, "09:00"));
  for (const x of sittings) await backstage.must(COORDINATOR, "POST", `/cbt/console/sittings/${x.id}/start`, { confirm: true });
  await page.getByRole("heading", { name: "Question 1" }).waitFor({ timeout: 30_000 });
  await settle(video, 900);
  await caption(video, "The questions appear and the clock starts: 30 minutes.");

  const nav = page.getByRole("complementary", { name: "Questions" });
  /** The option whose text is the right answer (each label reads "A" then the option's text). */
  const rightIndex = (labels, right) => labels.findIndex((t) => t.trim().replace(/^[A-F]\s+/, "").trim() === right);
  async function answerOn(right = true) {
    const text = (await page.locator("main").innerText());
    const want = Object.keys(RIGHT).find((q) => text.includes(q));
    const labels = page.locator("fieldset label");
    const all = await labels.allInnerTexts();
    let index = rightIndex(all, RIGHT[want]);
    if (!right || index < 0) index = (Math.max(index, 0) + 1) % all.length;
    await clickOn(video, labels.nth(index), { after: 500 });
  }
  for (let i = 0; i < 4; i++) {
    await answerOn(i !== 2);
    if (i === 0) await caption(video, "She picks an answer. Each one is saved on the server straight away.");
    if (i === 1) {
      await clickOn(video, page.getByRole("button", { name: "Flag for review" }), { after: 500 });
      await caption(video, "She flags a question she wants to look at again. The panel on the right shows answered and flagged questions.", { place: "top" });
    }
    await clickOn(video, page.getByRole("button", { name: /^Next/ }), { after: 600 });
  }
  await clearCaption(video);
  await cover(video, { icon: "⏳", title: "Twenty minutes later", sub: "Adeola has answered every question" });
  await setClock(lagosInstant(examDate, "09:20"));
  for (let guard = 0; guard < 40; guard++) {
    const open = nav.getByRole("button", { name: /, not answered/ }).first();
    if (!(await open.count())) break;
    await open.click();
    await page.waitForTimeout(120);
    const text = await page.locator("main").innerText();
    const want = Object.keys(RIGHT).find((q) => text.includes(q));
    const labels = page.locator("fieldset label");
    const all = await labels.allInnerTexts();
    const index = Math.max(0, rightIndex(all, RIGHT[want]));
    await labels.nth(guard === 5 || guard === 9 ? (index + 1) % all.length : index).click();
    await page.waitForTimeout(120);
  }
  await page.getByText("All answers saved").waitFor({ timeout: 30_000 });
  await othersWrite(); // off camera: the others hand in their answers
  await page.waitForTimeout(1200);
  await uncover(video);
  await page.waitForTimeout(600);
  const submitExam = page.getByRole("button", { name: "Submit exam" });
  await pointAt(video, submitExam);
  await caption(video, "She has answered every question and checked the one she flagged. She submits.", { place: await placeFor(submitExam) });
  await clickOn(video, submitExam, { after: 900 });
  await caption(video, "The confirm says how many she answered and how many are flagged.");
  await clickOn(video, page.getByRole("alertdialog").getByRole("button", { name: "Submit exam" }), { after: 0 });
  await page.getByRole("heading", { name: "Exam submitted" }).waitFor({ timeout: 30_000 });
  await settle(video, 900);
  await caption(video, "Submitted. Her receipt code is on screen and in her email: proof that her exam is in.");
  await clearCaption(video);

  // ---------------------------------------------------------------- the console after the exam
  await cover(video, { icon: "🏫", title: "Back on Mrs Ade's console", sub: "Every candidate has submitted" });
  await backstage.must(COORDINATOR, "POST", `/cbt/console/sittings/${sittings[1].id}/end`, { confirm: true, reason: "Every candidate has submitted." });
  await page.goto(`${DEMO}/staff/exam-day/${sittings[0].id}`);
  await settle(video, 600);
  await uncover(video);
  await page.waitForTimeout(600);
  await caption(video, "The console shows every seat. All four candidates at Akure have submitted.");
  const end = page.getByRole("button", { name: "End the exam" });
  await pointAt(video, end);
  await caption(video, "She ends the exam for the room, with a short reason because time is not up.", { place: await placeFor(end) });
  await clickOn(video, end, { after: 800 });
  const endDialog = page.getByRole("dialog");
  await typeInto(video, endDialog.getByLabel("Why end before time is up?"), "Every candidate has submitted.", { delay: 35 });
  await clickOn(video, endDialog.getByRole("button", { name: "End the exam" }), { after: 0 });
  await page.getByRole("heading", { name: "Session report" }).waitFor({ timeout: 30_000 });
  await settle(video, 1000);
  await scrollToMiddle(video, page.getByRole("heading", { name: "Session report" }));
  await caption(video, "The session report: who sat, who submitted, and every answer safely on the server.", { place: "top" });
  await clearCaption(video);
  await realClock();

  // ---------------------------------------------------------------- marking progress
  await cover(video, { icon: "📝", title: "Marking", sub: "Mr Kayode Ojo follows it; Dr Bello completes it" });
  const examId = (await backstage.must(LECTURER, "GET", "/exam/exams")).items.find((e) => e.course.code === "CSC 201").id;
  for (let i = 0; i < 60; i++) { // the hall hands each submitted exam to the marking within a minute
    const marking = await backstage.must(LECTURER, "GET", `/exam/exams/${examId}/marking`);
    if (marking.scripts >= 6 && marking.objective?.status === "MARKED") break;
    await page.waitForTimeout(3000);
  }
  await becomes(officerState);
  await page.goto(`${DEMO}/staff/marking`);
  await settle(video, 1000);
  await uncover(video);
  await page.waitForTimeout(600);
  await caption(video, "Objective answers are marked by the system as each exam comes in.");
  await caption(video, "Mr Kayode Ojo's Marking page shows each exam's progress, and he can remind a lecturer.");
  await clearCaption(video);
  await cover(video, { icon: "👩🏾‍🏫", title: "Dr Funmi Bello completes the marking", sub: "Lecturer, CSC 201" });
  await page.waitForTimeout(2200);
  await becomes(lecturerState);
  await page.goto(`${DEMO}/staff/marking/${examId}`);
  await settle(video, 1000);
  await uncover(video);
  await page.waitForTimeout(600);
  await caption(video, "Dr Bello opens CSC 201: six scripts, all marked. A theory question would be marked here by hand.");
  const submitScores = page.getByRole("button", { name: /Submit scores/ }).first();
  await pointAt(video, submitScores);
  await caption(video, "She submits the scores. They go to the CSC 201 score sheet.", { place: await placeFor(submitScores) });
  await clickOn(video, submitScores, { after: 800 });
  await clickOn(video, page.getByRole("dialog").getByRole("button", { name: "Submit scores" }), { after: 0 });
  await page.waitForTimeout(2500);
  await settle(video, 800);
  await caption(video, "Marking is complete. Video 10 follows the scores to the published results.");
  await clearCaption(video);

  video.state.pointerHidden = true;
  await showKitPage(video, "end", cardPage({ eyebrow: "Wesley University ODeL", title: "Next: 10. Results: from score sheet to published", sub: `${UNIVERSITY} · ODeL`, crestUrl }));
  video.captions.push({ at: Date.now() - video.startedAt, text: "[End card] Next: 10. Results: from score sheet to published" });
  await page.waitForTimeout(4000);
} finally {
  await realClock().catch(() => {});
}

const result = await finishVideo(video, { heading: NAME });
await backstage.closeBackstage();
console.log(`\nSaved ${result.mp4} (${result.length})\nCaptions ${result.script}`);
