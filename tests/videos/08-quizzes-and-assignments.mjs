// Training video 8 · "Quizzes and assignments" (Dr Funmi Bello, Adeola Okafor on her phone, Mr Dele Ojo).
//
// Before a take: videos 1–7 are done (six students registered for CSC 201, Mr Dele Ojo facilitates CSC 201 at both centres).
// Off camera, idempotent: three questions in the CSC 201 question bank (the lecturer added them earlier); people signed in.
// During the take, off camera: once the quiz and the assignment are published, the other five students take the quiz (API)
// and hand in their work (their own portal, headless), and Mr Dele Ojo marks their work (API), while the camera follows Adeola.
// Run: ODEL_DEV_CODE=… ODEL_DEV_DEFAULT_PASSWORD=… bun tests/videos/08-quizzes-and-assignments.mjs   (DRY=1: a rehearsal)
// Retake: tests/videos/reset-assessments.sh first.
//
// On camera: a quiz built in the builder (a multiple-choice and a true-or-false question typed, three more from the bank),
// its time limit and attempts, publish; an assignment with a two-line rubric and who marks each centre, publish; Adeola on
// her phone takes the quiz (the timer, answers saved as she goes, her score) and hands in her work; Mr Dele Ojo marks it with the
// rubric; Dr Bello releases the marks, sets the weighting, looks at the gradebook and sends the coursework to the score sheet.

import * as backstage from "./backstage.mjs";
import {
  DEMO, DRY, caption, cardPage, clearCaption, clickOn, cover, finishVideo, phonePage, placeFor, pointAt, scrollToMiddle, settle,
  showKitPage, startVideo, typeInto, uncover,
} from "./kit.mjs";
import { ADEOLA, FACILITATOR, LECTURER, STUDENTS, UNIVERSITY } from "./story.mjs";

const NAME = "08 Quizzes and assignments";
const HEADING = "8. Quizzes and assignments";
const crestUrl = `${DEMO}/api/v1/public/logos/82c30238-cba1-4c3c-8896-02dbb783b0af/ede1cd0f888e.png`;
const PASSWORD = process.env.ODEL_DEV_DEFAULT_PASSWORD ?? "";
if (!PASSWORD) throw new Error("Set ODEL_DEV_DEFAULT_PASSWORD");

const QUIZ = "Quiz 1 · Variables and loops";
const ASSIGNMENT = "Assignment 1 · A grade calculator";
const BANK = [
  { type: "MCQ", text: "Which operator gives the remainder of a division in Python?", options: ["/", "%", "//", "**"], answer: "1", marks: 2, topic: "Operators" },
  { type: "FILL_IN", text: "The ______ statement leaves a loop at once.", acceptedAnswers: ["break"], marks: 2, topic: "Loops" },
  { type: "TRUE_FALSE", text: "In Python, the lines inside a loop are shown by their indentation.", answer: "true", marks: 1, topic: "Loops" },
];
const TYPED_MCQ = { text: "Which of these is a valid variable name in Python?", options: ["2total", "total_score", "total-score", "total score"], right: 1 };
const TYPED_TF = { text: "A while loop always runs its body at least once.", right: "False" };

/** What each student answers: [valid name, while loop, remainder, the fill-in, indentation]. */
const ANSWERS = {
  [ADEOLA.matric]: ["total_score", "False", "//", "break", "True"],
  "WU/ODL/25/0102": ["total_score", "False", "%", "break", "True"],
  "WU/ODL/25/0103": ["total_score", "True", "%", "break", "True"],
  "WU/ODL/25/0104": ["total-score", "False", "%", "continue", "True"],
  "WU/ODL/25/0105": ["total_score", "False", "%", "break", "False"],
  "WU/ODL/25/0106": ["2total", "True", "/", "stop", "True"],
};
/** How Mr Dele Ojo marks each student's work: the level (0 full, 1 partly) per rubric line, and his feedback. */
const MARKS = {
  [ADEOLA.matric]: [[0, 1], "The grades are right for every score. Say which scores you tested, for example 39, 40 and 70."],
  "WU/ODL/25/0102": [[0, 0], "Correct, and your tests cover every grade boundary. Well done."],
  "WU/ODL/25/0103": [[1, 0], "A score of 45 gives D but should give D only from 45; check the boundary. Good testing note."],
  "WU/ODL/25/0104": [[1, 1], "The program stops on a score above 100. Check the input first, then test it."],
  "WU/ODL/25/0105": [[0, 1], "Right grades. Your note should say how you tested the program, not only what it does."],
  "WU/ODL/25/0106": [[0, 0], "Clear program and clear testing. Well done."],
};

/** A small one-page PDF with the given lines (the student's work). */
function pdf(lines) {
  const text = lines.map((l, i) => `BT /F1 11 Tf 56 ${780 - i * 17} Td (${l.replace(/[()\\]/g, "")}) Tj ET`).join("\n");
  const objects = ["<< /Type /Catalog /Pages 2 0 R >>", "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${text.length} >>\nstream\n${text}\nendstream`, "<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>"];
  let out = "%PDF-1.4\n";
  const offsets = [];
  objects.forEach((o, i) => { offsets.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = out.length;
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}`;
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out);
}

/** Each student's own program and note (different enough that none is held for originality). */
function workOf(student) {
  const head = [`CSC 201 Assignment 1 - A grade calculator`, `${student.name} (${student.matric})`, ""];
  const programs = {
    "WU/ODL/25/0101": ["score = int(input('Score out of 100: '))", "if score >= 70: grade = 'A'", "elif score >= 60: grade = 'B'", "elif score >= 50: grade = 'C'",
      "elif score >= 45: grade = 'D'", "elif score >= 40: grade = 'E'", "else: grade = 'F'", "print('Grade:', grade)", "", "I ran it for 75, 62, 55 and 30 and the grades were right."],
    "WU/ODL/25/0102": ["def grade_for(mark):", "    bands = [(70, 'A'), (60, 'B'), (50, 'C'), (45, 'D'), (40, 'E')]", "    for lowest, letter in bands:",
      "        if mark >= lowest:", "            return letter", "    return 'F'", "", "Tests: 100 A, 70 A, 69 B, 60 B, 59 C, 50 C, 49 D, 45 D, 44 E, 40 E, 39 F, 0 F."],
    "WU/ODL/25/0103": ["mark = float(input())", "letters = 'FEDCBA'", "cut = [0, 40, 46, 50, 60, 70]", "g = 0", "while g < 5 and mark >= cut[g + 1]:", "    g += 1",
      "print(letters[g])", "", "My table of cut-off marks is read from the bottom up until the mark is too small."],
    "WU/ODL/25/0104": ["x = int(input('mark? '))", "result = 'F'", "if x > 39: result = 'E'", "if x > 44: result = 'D'", "if x > 49: result = 'C'", "if x > 59: result = 'B'",
      "if x > 69: result = 'A'", "print(result)", "", "Each test moves the result up a grade."],
    "WU/ODL/25/0105": ["import sys", "value = int(sys.argv[1])", "if not 0 <= value <= 100: sys.exit('A score is between 0 and 100')",
      "grade = 'A' if value >= 70 else 'B' if value >= 60 else 'C' if value >= 50 else 'D' if value >= 45 else 'E' if value >= 40 else 'F'", "print(grade)", "",
      "The program checks the score first and then picks the grade in one line."],
    "WU/ODL/25/0106": ["SCALE = {'A': 70, 'B': 60, 'C': 50, 'D': 45, 'E': 40}", "def calculate(points):", "    for letter, start in SCALE.items():",
      "        if points >= start: return letter", "    return 'F'", "for trial in (85, 64, 52, 47, 41, 12):", "    print(trial, calculate(trial))", "",
      "Testing: the loop at the end prints a grade for one score in every band, and each one matched the scale."],
  };
  return pdf([...head, ...programs[student.matric]]);
}

// ---------------------------------------------------------------- off camera
const assessmentCourses = await backstage.must(LECTURER, "GET", "/assessments/courses");
const course = assessmentCourses.items.find((c) => c.code === "CSC 201");
const existing = await backstage.must(LECTURER, "GET", `/assessments/courses/${course.id}`);
if ((existing.items ?? []).some((x) => x.title === QUIZ || x.title === ASSIGNMENT)) throw new Error("The quiz or the assignment is already there: run tests/videos/reset-assessments.sh first");
const bank = await backstage.must(LECTURER, "GET", `/assessments/courses/${course.id}/questions?size=50`);
for (const q of BANK) {
  if (bank.items.some((x) => x.text === q.text)) continue;
  await backstage.must(LECTURER, "POST", `/assessments/courses/${course.id}/questions`, q);
}
const others = STUDENTS.filter((s) => ANSWERS[s.matric] && s !== ADEOLA);
for (const s of others) await backstage.as({ matric: s.matric, password: PASSWORD });
const lecturerState = await backstage.state(LECTURER);
const adeolaState = await backstage.state({ matric: ADEOLA.matric, password: PASSWORD });
const facilitatorState = await backstage.state(FACILITATOR);
if (process.env.SEED_ONLY) {
  console.log("seeded");
  await backstage.closeBackstage();
  process.exit(0);
}

/** Lagos time (UTC+1) as a datetime-local value, `minutes` from now. */
const lagosLocal = (minutes) => new Date(Date.now() + 3600_000 + minutes * 60_000).toISOString().slice(0, 16);

/** The other students take the quiz and hand in their work, off camera; then Mr Dele Ojo marks them. */
async function othersDoTheirWork(quizId, assignmentId) {
  for (const s of others) {
    const person = { matric: s.matric, password: PASSWORD };
    const attempt = await backstage.must(person, "POST", `/assessments/me/${quizId}/attempts`);
    const want = ANSWERS[s.matric];
    for (const q of attempt.questions) {
      let answer;
      if (/valid variable name/.test(q.text)) answer = String(q.options.indexOf(want[0]));
      else if (/while loop/.test(q.text)) answer = want[1].toLowerCase();
      else if (/remainder/.test(q.text)) answer = String(q.options.indexOf(want[2]));
      else if (/leaves a loop/.test(q.text)) answer = want[3];
      else answer = want[4].toLowerCase();
      await backstage.must(person, "PUT", `/assessments/me/attempts/${attempt.attemptId}/answers/${q.id}`, { token: attempt.token, answer });
    }
    await backstage.must(person, "POST", `/assessments/me/attempts/${attempt.attemptId}/submit`, { token: attempt.token });
    const context = await backstage.as(person);
    const page = await context.newPage();
    await page.goto(`${DEMO}/assessments/${assignmentId}`);
    await page.getByLabel("Choose a file").or(page.locator('input[type="file"]')).first().setInputFiles({ name: `${s.surname} - grade calculator.pdf`, mimeType: "application/pdf", buffer: workOf(s) });
    await page.getByRole("button", { name: "Submit my work" }).click();
    await page.getByText(/^Submitted · receipt /).first().waitFor({ timeout: 60_000 });
    await page.close();
  }
  await markOthers(assignmentId);
}

async function markOthers(assignmentId) {
  const subs = await backstage.must(FACILITATOR, "GET", `/assessments/${assignmentId}/submissions?filter=ALL&size=50`);
  for (const row of subs.items) {
    if (row.student.matricNumber === ADEOLA.matric || row.status !== "SUBMITTED") continue;
    const full = await backstage.must(FACILITATOR, "GET", `/assessments/submissions/${row.id}`);
    const [levels, feedback] = MARKS[row.student.matricNumber];
    await backstage.must(FACILITATOR, "PUT", `/assessments/submissions/${row.id}/mark`, {
      criteria: full.rubric.map((c, i) => ({ criterionId: c.id, levelId: c.levels[levels[i]].id })), feedback,
    });
  }
}

// ---------------------------------------------------------------- on camera
const video = await startVideo({ name: NAME, storageState: lecturerState });
const page = video.page;
const phone = page.frameLocator('iframe[title="Phone screen"]');

async function becomes(storageState) {
  await video.context.clearCookies();
  await video.context.addCookies(storageState.cookies);
}
async function onPhone(path) {
  await showKitPage(video, `phone-${Date.now()}`, phonePage({ src: path }));
  // pointing at something inside the phone must not scroll the page that holds the phone
  await page.evaluate(() => window.addEventListener("scroll", () => window.scrollTo(0, 0)));
  await phone.locator("main").first().waitFor();
  await page.waitForTimeout(1500);
}

await showKitPage(video, "title", cardPage({ eyebrow: "Wesley University ODeL", title: HEADING, sub: "For lecturers, facilitators and students", crestUrl }));
video.captions.push({ at: 0, text: `[Title card] Wesley University ODeL · ${HEADING}` });
await page.waitForTimeout(4500);

// ---------------------------------------------------------------- the quiz
await page.goto(`${DEMO}/staff/assessments`);
await settle(video, 1000);
await caption(video, "Dr Funmi Bello opens Assessments. Each course she teaches has its quizzes and assignments here.");
const courseCard = page.getByRole("link", { name: /CSC 201/ }).first();
await clickOn(video, courseCard, { after: 0, leaving: true });
await page.getByRole("heading", { name: "CSC 201 · Assessments" }).waitFor();
await settle(video, 900);
await caption(video, "Coursework is worth 30 of the 100 marks for CSC 201. She sets a short quiz first.");
await clickOn(video, page.getByRole("button", { name: "New assessment" }).first(), { after: 900 });
const panel = page.getByRole("dialog", { name: /New assessment/ });
await caption(video, "A quiz is answered online with a timer. An assignment is a file the student uploads.");
await typeInto(video, panel.getByLabel("Title"), QUIZ, { delay: 45 });
await panel.getByLabel("Opens").fill(lagosLocal(-2));
await pointAt(video, panel.getByLabel("Closes"));
await panel.getByLabel("Closes").fill(lagosLocal(5 * 24 * 60));
await caption(video, "It opens now and closes in five days.", { place: "top" });
await clickOn(video, panel.getByRole("button", { name: "Create draft" }), { after: 0 });
await page.getByRole("heading", { name: QUIZ, level: 1 }).waitFor();
await settle(video, 1000);

const timeLimit = page.getByLabel("Time limit (minutes)");
await scrollToMiddle(video, timeLimit);
await typeInto(video, timeLimit, "15", { delay: 120 });
await timeLimit.fill("15");
const attempts = page.getByLabel("Attempts allowed");
await clickOn(video, attempts, { after: 200 });
await attempts.fill("1");
await caption(video, "Students get 15 minutes and one attempt. They see their score as soon as they submit.", { place: await placeFor(attempts) });
await clickOn(video, page.getByRole("button", { name: "Save draft" }), { after: 0 });
await page.getByText("Draft saved").first().waitFor();
await settle(video, 600);

// a question typed by hand
const newQuestion = page.getByRole("button", { name: "New question" });
await scrollToMiddle(video, newQuestion);
await clickOn(video, newQuestion, { after: 900 });
const sheet = page.getByRole("dialog", { name: "New question" });
const kind = sheet.getByRole("combobox", { name: "Kind of question" });
await clickOn(video, kind, { after: 600 });
await caption(video, "She writes a question. There are four kinds: multiple choice, true or false, fill in the blank, and short answer, which she marks by hand.");
await clickOn(video, page.getByRole("option", { name: "Multiple choice" }), { after: 600 });
await typeInto(video, sheet.getByRole("textbox", { name: "Question" }), TYPED_MCQ.text, { delay: 40 });
for (const [i, option] of TYPED_MCQ.options.entries()) {
  await typeInto(video, sheet.getByLabel(`Option ${String.fromCharCode(65 + i)}`, { exact: true }), option, { delay: 55 });
}
const right = sheet.getByLabel("Option B is right");
await pointAt(video, right);
await caption(video, "She ticks the right option, B.");
await clickOn(video, right, { after: 500 });
const marks = sheet.getByLabel("Marks", { exact: true });
await clickOn(video, marks, { after: 200 });
await marks.fill("2");
await clickOn(video, sheet.getByRole("button", { name: "Add question" }), { after: 0 });
await sheet.waitFor({ state: "hidden" });
await settle(video, 700);

await clickOn(video, newQuestion, { after: 900 });
await caption(video, "Then a true or false question.");
await clickOn(video, sheet.getByRole("combobox", { name: "Kind of question" }), { after: 600 });
await clickOn(video, page.getByRole("option", { name: "True or false" }), { after: 600 });
await typeInto(video, sheet.getByRole("textbox", { name: "Question" }), TYPED_TF.text, { delay: 40 });
await clickOn(video, sheet.getByText(TYPED_TF.right, { exact: true }), { after: 500 });
await clickOn(video, sheet.getByRole("button", { name: "Add question" }), { after: 0 });
await sheet.waitFor({ state: "hidden" });
await settle(video, 700);

// from the bank
const fromBank = page.getByRole("button", { name: "Add from question bank" });
await pointAt(video, fromBank);
await caption(video, "Questions she wrote before are kept in the course's question bank, so she can reuse them.", { place: await placeFor(fromBank) });
await clickOn(video, fromBank, { after: 900 });
const picker = page.getByRole("dialog", { name: "Add from the CSC 201 bank" });
await picker.getByRole("checkbox").first().waitFor();
for (const q of BANK) await clickOn(video, picker.getByText(q.text).first(), { after: 300 });
await clickOn(video, picker.getByRole("button", { name: /^Add 3 questions/ }), { after: 0 });
await page.getByRole("heading", { name: /^Questions \(5\)/ }).waitFor();
await settle(video, 800);
const questions = page.getByRole("heading", { name: /^Questions \(5\)/ });
await pointAt(video, questions);
await caption(video, "Five questions, 8 marks. Every answer except a short answer is marked at once.");

const publish = page.getByRole("button", { name: "Publish", exact: true });
await pointAt(video, publish);
await caption(video, "She publishes the quiz.");
await clickOn(video, publish, { after: 900 });
const publishDialog = page.getByRole("dialog", { name: `Publish ${QUIZ}?` });
await caption(video, "The confirm sums it up. Students registered for CSC 201 are told by email and in the app.");
await clickOn(video, publishDialog.getByRole("button", { name: "Publish" }), { after: 0 });
await page.getByText(/^Published · opens/).first().waitFor();
await settle(video, 1000);
await clearCaption(video);

// ---------------------------------------------------------------- the assignment
await page.goto(`${DEMO}/staff/assessments/courses/${course.id}`);
await settle(video, 800);
await caption(video, "Next, an assignment: students write a small program and upload it.");
await clickOn(video, page.getByRole("button", { name: "New assessment" }).first(), { after: 900 });
await clickOn(video, panel.getByText("Assignment", { exact: true }), { after: 500 });
await typeInto(video, panel.getByLabel("Title"), ASSIGNMENT, { delay: 45 });
await panel.getByLabel("Opens").fill(lagosLocal(-2));
await pointAt(video, panel.getByLabel("Due"));
await panel.getByLabel("Due").fill(lagosLocal(7 * 24 * 60));
await caption(video, "It is due in a week.", { place: "top" });
await clickOn(video, panel.getByRole("button", { name: "Create draft" }), { after: 0 });
await page.getByRole("heading", { name: ASSIGNMENT, level: 1 }).waitFor();
await settle(video, 900);
await typeInto(video, page.getByLabel("Brief"), "Write a Python program that reads a score out of 100 and prints the grade, A to F, on the university's scale. Upload it as a PDF with a short note on how you tested it.", { delay: 18 });

const addLine = page.getByRole("button", { name: "Add criterion" });
await scrollToMiddle(video, addLine);
await pointAt(video, addLine);
await caption(video, "The rubric says how the work is marked. Each line has levels, each level its marks.", { place: await placeFor(addLine) });
await clickOn(video, addLine, { after: 500 });
await typeInto(video, page.getByRole("textbox", { name: "Line 1" }), "The program gives the right grade", { delay: 40 });
const line1 = page.locator("fieldset div.rounded-md").filter({ has: page.getByRole("textbox", { name: "Line 1" }) });
await line1.getByLabel("Marks").nth(0).fill("6");
await line1.getByLabel("Marks").nth(1).fill("3");
await clickOn(video, addLine, { after: 500 });
await typeInto(video, page.getByRole("textbox", { name: "Line 2" }), "Tested and explained", { delay: 40 });
const line2 = page.locator("fieldset div.rounded-md").filter({ has: page.getByRole("textbox", { name: "Line 2" }) });
await line2.getByLabel("Marks").nth(0).fill("4");
await line2.getByLabel("Marks").nth(1).fill("2");
const total = page.getByText(/Rubric adds up to/);
await scrollToMiddle(video, total);
await pointAt(video, total);
await caption(video, "Full marks are 6 for a correct program and 4 for testing it: 10 in all.", { place: await placeFor(total) });
const save = page.getByRole("button", { name: "Save draft" });
await clickOn(video, save, { after: 0 });
await page.getByText("Draft saved").first().waitFor();
await settle(video, 600);
const whoMarks = page.getByRole("heading", { name: "Who marks each group" });
await scrollToMiddle(video, whoMarks);
await pointAt(video, whoMarks);
await caption(video, "Students are marked by their centre's facilitator. For CSC 201 that is Mr Dele Ojo at both centres.", { place: await placeFor(whoMarks) });
await page.evaluate(() => window.scrollTo({ top: 0, behavior: "smooth" }));
await page.waitForTimeout(700);
await clickOn(video, publish, { after: 900 });
await clickOn(video, page.getByRole("dialog", { name: `Publish ${ASSIGNMENT}?` }).getByRole("button", { name: "Publish" }), { after: 0 });
await page.getByText(/^Published · opens/).first().waitFor();
await settle(video, 900);
await caption(video, "Published. Students are told, and Mr Dele Ojo is told he will mark it.");
await clearCaption(video);

if (DRY && process.env.STOP === "staff") {
  console.log("dry run stopped after the lecturer's part");
  await finishVideo(video, { heading: NAME });
  await backstage.closeBackstage();
  process.exit(0);
}
const published = await backstage.must(LECTURER, "GET", `/assessments/courses/${course.id}`);
const quizId = published.items.find((x) => x.title === QUIZ).id;
const assignmentId = published.items.find((x) => x.title === ASSIGNMENT).id;
const backgroundWork = othersDoTheirWork(quizId, assignmentId); // off camera, while Adeola works on camera

// ---------------------------------------------------------------- Adeola on her phone
await cover(video, { icon: "📱", title: "Adeola takes the quiz on her phone", sub: "Students can use a phone, a tablet or a computer" });
await page.waitForTimeout(2500);
await becomes(adeolaState);
await onPhone("/assessments");
await uncover(video);
await page.waitForTimeout(600);
await caption(video, "Adeola's Assessments list what is due and when.", { place: "side" });
await clickOn(video, phone.getByRole("link", { name: new RegExp(QUIZ) }).first(), { after: 0 });
await phone.getByRole("link", { name: /^Start attempt/ }).waitFor();
await page.waitForTimeout(900);
await caption(video, "The page says how long she has and how many tries. She starts.", { place: "side" });
await clickOn(video, phone.getByRole("link", { name: /^Start attempt/ }), { after: 0 });
await phone.getByRole("timer").waitFor();
await page.waitForTimeout(900);
await pointAt(video, phone.getByRole("timer"));
await caption(video, "The timer counts down. Each answer is saved as soon as she gives it.", { place: "side" });
const saved = phone.getByRole("status").filter({ hasText: /Saved$/ });
for (let i = 0; i < 5; i++) {
  const text = (await phone.locator("#question-text").textContent()) ?? "";
  const want = ANSWERS[ADEOLA.matric];
  if (/valid variable name/.test(text)) await clickOn(video, phone.getByText(want[0], { exact: true }), { after: 400 });
  else if (/while loop/.test(text)) await clickOn(video, phone.getByText(want[1], { exact: true }), { after: 400 });
  else if (/remainder/.test(text)) await clickOn(video, phone.getByText(want[2], { exact: true }), { after: 400 });
  else if (/leaves a loop/.test(text)) {
    await typeInto(video, phone.getByRole("textbox", { name: "Your answer" }), want[3], { delay: 140 });
    await phone.getByRole("textbox", { name: "Your answer" }).blur();
  } else await clickOn(video, phone.getByText(want[4], { exact: true }), { after: 400 });
  await saved.first().waitFor();
  if (i === 0) {
    await pointAt(video, saved.first());
    await caption(video, "Saved. If her connection drops, she carries on where she stopped.", { place: "side" });
  }
  if (i < 4) await clickOn(video, phone.getByRole("button", { name: "Next question" }), { after: 600 });
}
const submitQuiz = phone.getByRole("button", { name: "Submit quiz" }).first();
await pointAt(video, submitQuiz);
await caption(video, "She has answered all five. She submits.", { place: "side" });
await clickOn(video, submitQuiz, { after: 800 });
await clickOn(video, phone.getByRole("dialog", { name: "Submit your answers?" }).getByRole("button", { name: "Submit" }), { after: 0 });
await phone.getByText("Your answers were submitted").first().waitFor();
await page.waitForTimeout(1200);
await caption(video, "Her score shows at once: 6 of 8. She can see which answer was wrong.", { place: "side" });
await phone.locator("main").evaluate((m) => m.ownerDocument.scrollingElement.scrollTo({ top: 600, behavior: "smooth" }));
await page.waitForTimeout(2000);

await onPhone(`/assessments/${assignmentId}`);
await caption(video, "Then the assignment. The brief and how it is marked are at the top.", { place: "side" });
const choose = phone.getByText("Choose a file").first();
await scrollToMiddle(video, choose);
await pointAt(video, choose);
await caption(video, "She chooses her PDF from her phone and submits it.", { place: "side" });
await phone.locator('input[type="file"]').setInputFiles({ name: "Adeola Okafor - grade calculator.pdf", mimeType: "application/pdf", buffer: workOf(ADEOLA) });
await page.waitForTimeout(900);
await clickOn(video, phone.getByRole("button", { name: "Submit my work" }), { after: 0 });
await phone.getByText(/^Submitted · receipt /).first().waitFor({ timeout: 60_000 });
await page.waitForTimeout(800);
await pointAt(video, phone.getByText(/^Submitted · receipt /).first());
await caption(video, "Submitted. The receipt number is emailed to her too: her proof that she handed it in.", { place: "side" });
await clearCaption(video);

// ---------------------------------------------------------------- Mr Dele Ojo marks
await cover(video, { icon: "✍️", title: "Mr Dele Ojo, facilitator, marks the work", sub: "Akure and Lagos (Ikeja) study centres" });
await backgroundWork;
await becomes(facilitatorState);
await page.goto(`${DEMO}/staff/assessments/marking`);
await settle(video, 600);
await uncover(video);
await page.waitForTimeout(600);
await caption(video, "Mr Dele Ojo's Marking page lists the work waiting for him, by course and centre.");
const continueMarking = page.getByRole("link", { name: "Continue marking" }).first();
await clickOn(video, continueMarking, { after: 0, leaving: true });
await page.locator("table").first().waitFor();
await settle(video, 900);
await caption(video, "Each student's work, with when it came in. He opens Adeola's.");
await clickOn(video, page.locator("table").getByRole("link", { name: ADEOLA.name }), { after: 0, leaving: true });
await page.getByRole("heading", { name: "Rubric" }).waitFor();
await settle(video, 1000);
await caption(video, "Her file opens beside the rubric. He reads it, then picks a level on each line.", { place: "top" });
const [levels, feedback] = MARKS[ADEOLA.matric];
const lines = await page.locator("fieldset").filter({ has: page.getByRole("radio") }).all();
for (const [i, fieldset] of lines.entries()) await clickOn(video, fieldset.getByRole("radio").nth(levels[i]), { after: 500 });
await typeInto(video, page.getByLabel("Overall feedback"), feedback, { delay: 22 });
const saveMark = page.getByRole("button", { name: "Save mark" });
await pointAt(video, saveMark);
await caption(video, "8 of 10. Adeola sees the mark and his feedback only when the lecturer releases the marks.", { place: await placeFor(saveMark) });
await clickOn(video, saveMark, { after: 0 });
await page.getByText(/^Marked · /).first().waitFor();
await settle(video, 900);
await clearCaption(video);

// ---------------------------------------------------------------- the lecturer releases, weights and sends
const held = await backstage.must(LECTURER, "GET", `/assessments/courses/${course.id}/on-hold`);
if (held.items.length) throw new Error(`on hold for originality: ${held.items.map((x) => x.student?.fullName ?? x.student).join(", ")}`);
await cover(video, { icon: "📊", title: "Back to Dr Bello", sub: "Releasing the marks and sending the coursework on" });
await page.waitForTimeout(2500);
await becomes(lecturerState);
await page.goto(`${DEMO}/staff/assessments/${assignmentId}/submissions`);
await settle(video, 600);
await uncover(video);
await page.waitForTimeout(600);
await caption(video, "Every piece of work is marked. Work that looks copied would be held here for her to check first.");
const release = page.getByRole("button", { name: "Release marks" });
await pointAt(video, release);
await caption(video, "She releases the marks.");
await clickOn(video, release, { after: 900 });
const releaseDialog = page.getByRole("dialog", { name: /^Release \d+ marks?\?/ });
await caption(video, "The preview says who will be told. She confirms.");
await clickOn(video, releaseDialog.getByRole("button", { name: "Release and tell students" }), { after: 0 });
await page.getByText(/^Marks released/).first().waitFor();
await settle(video, 900);

await page.goto(`${DEMO}/staff/assessments/courses/${course.id}/weights`);
await settle(video, 900);
await caption(video, "Weighting: how much of the 30 coursework marks each one is worth.");
await typeInto(video, page.getByLabel(`Counts for: ${QUIZ}`), "10", { delay: 160 });
await page.getByLabel(`Counts for: ${QUIZ}`).fill("10");
await typeInto(video, page.getByLabel(`Counts for: ${ASSIGNMENT}`), "20", { delay: 160 });
await page.getByLabel(`Counts for: ${ASSIGNMENT}`).fill("20");
await caption(video, "The quiz counts 10 and the assignment 20. The total must come to 30.");
await clickOn(video, page.getByRole("button", { name: "Save weighting" }), { after: 0 });
await page.getByText(/^Weighting saved/).first().waitFor();
await settle(video, 800);

await page.goto(`${DEMO}/staff/assessments/courses/${course.id}/gradebook`);
await page.getByRole("heading", { name: "CSC 201 · Gradebook" }).waitFor();
await settle(video, 1000);
await caption(video, "The gradebook adds it up: each student's coursework out of 30.");
const send = page.getByRole("button", { name: "Send to the score sheet" });
await pointAt(video, send);
await caption(video, "She sends the coursework to the CSC 201 score sheet, so nobody types it again.", { place: await placeFor(send) });
await clickOn(video, send, { after: 900 });
await clickOn(video, page.getByRole("dialog", { name: /Send coursework/ }).getByRole("button", { name: "Send" }), { after: 0 });
await page.getByText(/^Sent to the CSC 201 score sheet/).first().waitFor();
await settle(video, 1000);
await caption(video, "Sent. The score sheet now shows this coursework, marked From assessments. Video 10 picks it up from there.");
await clearCaption(video);

// ---------------------------------------------------------------- Adeola sees her mark
await cover(video, { icon: "📱", title: "Adeola sees her mark", sub: "On her phone" });
await page.waitForTimeout(2000);
await becomes(adeolaState);
await onPhone(`/assessments/${assignmentId}`);
await uncover(video);
const yourMark = phone.getByRole("heading", { name: "Your mark" });
await scrollToMiddle(video, yourMark);
await pointAt(video, yourMark);
await caption(video, "Adeola has an email and a bell message. Her mark and Mr Dele Ojo's feedback are on the assignment.", { place: "side" });
await page.waitForTimeout(1500);
await onPhone("/assessments/coursework");
await caption(video, "My coursework shows what each piece counts towards her CSC 201 result.", { place: "side" });
await page.waitForTimeout(1500);
await clearCaption(video);

video.state.pointerHidden = true;
await showKitPage(video, "end", cardPage({ eyebrow: "Wesley University ODeL", title: "Next: 9. Exams: question bank, timetable and exam day", sub: `${UNIVERSITY} · ODeL`, crestUrl }));
video.captions.push({ at: Date.now() - video.startedAt, text: "[End card] Next: 9. Exams: question bank, timetable and exam day" });
await page.waitForTimeout(4000);

const result = await finishVideo(video, { heading: NAME });
await backstage.closeBackstage();
console.log(`\nSaved ${result.mp4} (${result.length})\nCaptions ${result.script}`);
