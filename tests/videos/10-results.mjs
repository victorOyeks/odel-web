// Training video 10 · "Results: from score sheet to published" (Dr Funmi Bello, Prof. Kehinde Adeyemi, Prof. Aisha Lawal,
// Prof. Olumide Akinwale, Mr Femi Adewale, Adeola Okafor).
//
// Before a take: videos 8 and 9 are done (CSC 201's coursework came from Assessments, its exam from the CBT marking). Off camera,
// idempotent:
//   - the students' earlier results (2025/2026, 100 level) are imported, as the Registry does once, so each CGPA has a history;
//   - Dr Chinedu Okeke heads the Department of Mathematics (the HOD step for STA 201);
//   - the semester's other score sheets (CSC 203, CSC 205, GST 201, MTH 201, STA 201) are typed by their lecturers, submitted and
//     approved by the HOD, the faculty board and the director, so they wait for Senate with CSC 201;
//   - people signed in.
// Run: ODEL_DEV_CODE=… ODEL_DEV_DEFAULT_PASSWORD=… bun tests/videos/10-results.mjs   (DRY=1: a rehearsal)
//
// On camera: Dr Bello's CSC 201 sheet (coursework from assessments, exam from the CBT marking), preview and submit; the HOD returns it
// asking her to confirm one student's coursework; she answers and resubmits; the HOD approves the department; the dean; the director;
// the Registry records Senate's approval with the minute number; the director publishes; Adeola's results (GPA, CGPA), her statement
// and its check on the public verify page.

import * as backstage from "./backstage.mjs";
import {
  DEMO, DRY, caption, cardPage, clearCaption, clickOn, cover, finishVideo, placeFor, pointAt, scrollToMiddle, settle, showKitPage,
  startVideo, typeInto, uncover,
} from "./kit.mjs";
import {
  ADEOLA, ADMIN, DEAN, DIRECTOR, GST_LECTURER, HOD, LECTURER, MATHS_LECTURER, REGISTRY, STUDENTS, UNIVERSITY,
} from "./story.mjs";

const NAME = "10 Results - from score sheet to published";
const HEADING = "10. Results: from score sheet to published";
const crestUrl = `${DEMO}/api/v1/public/logos/82c30238-cba1-4c3c-8896-02dbb783b0af/ede1cd0f888e.png`;
const PASSWORD = process.env.ODEL_DEV_DEFAULT_PASSWORD ?? "";
if (!PASSWORD) throw new Error("Set ODEL_DEV_DEFAULT_PASSWORD");
const TOBILOBA = STUDENTS.find((s) => s.first === "Tobiloba");

// ---------------------------------------------------------------- earlier results (2025/2026, 100 level)
const EARLIER = {
  1: [["CSC 101", "Introduction to Computing", 3], ["MTH 101", "Elementary Mathematics I", 3], ["GST 101", "Use of English I", 2], ["PHY 101", "General Physics I", 3], ["CHM 101", "General Chemistry I", 3]],
  2: [["CSC 102", "Introduction to Problem Solving", 3], ["MTH 102", "Elementary Mathematics II", 3], ["GST 102", "Use of English II", 2], ["PHY 102", "General Physics II", 3], ["STA 102", "Introductory Statistics", 3]],
};
const ACC_EARLIER = {
  1: [["ACC 101", "Introduction to Accounting I", 3], ["ECO 101", "Principles of Economics I", 3], ["GST 101", "Use of English I", 2], ["BUS 101", "Introduction to Business", 3], ["MTH 101", "Elementary Mathematics I", 3]],
  2: [["ACC 102", "Introduction to Accounting II", 3], ["ECO 102", "Principles of Economics II", 3], ["GST 102", "Use of English II", 2], ["BUS 102", "Business Communication", 3], ["STA 102", "Introductory Statistics", 3]],
};
const grade = (total) => (total >= 70 ? ["A", 5] : total >= 60 ? ["B", 4] : total >= 50 ? ["C", 3] : total >= 45 ? ["D", 2] : total >= 40 ? ["E", 1] : ["F", 0]);
/** A steady, different level for each student (their 100-level totals scatter around it). */
const LEVEL = { "0101": 66, "0102": 71, "0103": 61, "0104": 50, "0105": 64, "0106": 56, "0107": 58, "0108": 62 };
function earlierRows(student) {
  const n = student.matric.slice(-4);
  const plan = student.programme === "BSC-ACC" ? ACC_EARLIER : EARLIER;
  const rows = [];
  for (const semester of [1, 2]) {
    plan[semester].forEach(([courseCode, courseTitle, units], i) => {
      const total = Math.max(35, Math.min(88, LEVEL[n] + ((i * 7 + semester * 5 + Number(n)) % 17) - 8));
      const [g, point] = grade(total);
      rows.push({ matricNumber: student.matric, session: "2025/2026", semester, courseCode, courseTitle, units, grade: g, point, total });
    });
  }
  return rows;
}

// ---------------------------------------------------------------- the other sheets' scores (coursework / 30, exam / 70)
const TYPED = {
  "CSC 203": LECTURER, "CSC 205": LECTURER, "GST 201": GST_LECTURER, "MTH 201": MATHS_LECTURER, "STA 201": MATHS_LECTURER,
};
function typedScores(code, matric) {
  const n = Number(matric.slice(-4));
  const base = LEVEL[matric.slice(-4)] ?? 60;
  const course = [...code].reduce((sum, ch, i) => sum + ch.charCodeAt(0) * (i + 3), 0);
  const swing = ((n * 13 + course * 7) % 21) - 10; // each course a little different for each student
  const total = Math.max(32, Math.min(86, base + swing));
  const ca = Math.min(30, Math.max(8, Math.round(total * (0.27 + ((course + n) % 7) / 100))));
  return { ca, exam: Math.min(70, total - ca) };
}

// ---------------------------------------------------------------- off camera
for (const s of STUDENTS) await backstage.must(REGISTRY, "POST", "/results/history/imports", { rows: earlierRows(s) });

const structure = await backstage.must(ADMIN, "GET", "/academic/structure");
const departments = structure.faculties.flatMap((f) => f.departments);
const maths = departments.find((d) => d.code === "MTH");
const okeke = (await backstage.must(ADMIN, "GET", `/people?search=${encodeURIComponent(MATHS_LECTURER.email)}`)).items[0];
if (!okeke.roles.some((r) => r.role === "HOD")) {
  await backstage.must(ADMIN, "PUT", `/people/${okeke.id}/roles`, {
    roles: [...okeke.roles.map((r) => ({ role: r.role, scopeType: r.scopeType, scopeId: r.scopeId })), { role: "HOD", scopeType: "DEPARTMENT", scopeId: maths.id }],
  });
  await backstage.forget(MATHS_LECTURER);
}
const MATHS_HOD = { ...MATHS_LECTURER, role: "Head of Department" };

const sheets = await backstage.must(ADMIN, "GET", "/results/sheets");
const semesterId = sheets.semester.id;
for (const [code, lecturer] of Object.entries(TYPED)) {
  const row = sheets.items.find((x) => x.course.code === code);
  if (!row || row.status !== "DRAFT") continue;
  const as = code.startsWith("STA") || code.startsWith("MTH") ? { ...MATHS_LECTURER, role: "Lecturer" } : lecturer;
  const sheet = await backstage.must(as, "GET", `/results/sheets/${row.id}`);
  for (const r of sheet.rows) await backstage.must(as, "PUT", `/results/sheets/${row.id}/rows/${r.studentId}`, typedScores(code, r.matricNumber));
  await backstage.must(as, "POST", `/results/sheets/${row.id}/submit`, { confirm: true, answer: null });
}
await backstage.forget(MATHS_LECTURER); // he signs in again as head of department
for (const approver of [HOD, MATHS_HOD, DEAN, DIRECTOR]) {
  const inbox = await backstage.must(approver, "GET", `/results/approvals?semesterId=${semesterId}`);
  for (const group of inbox.groups ?? []) {
    const others = group.sheets.filter((x) => x.course.code !== "CSC 201");
    if (!others.length || others.length !== group.sheets.length) continue;
    await backstage.must(approver, "POST", "/results/approvals/approve", {
      semesterId, departmentId: group.department?.id ?? null, facultyId: approver === DIRECTOR ? group.faculty?.id ?? null : null, confirm: true,
    });
  }
}
const csc201 = sheets.items.find((x) => x.course.code === "CSC 201");
const csc201Full = await backstage.must(LECTURER, "GET", `/results/sheets/${csc201.id}`);
if (csc201Full.status !== "DRAFT") throw new Error(`CSC 201's sheet is ${csc201Full.statusLabel}: this take needs it as a draft`);
const missing = csc201Full.rows.filter((r) => r.missing?.length);
if (missing.length) throw new Error(`CSC 201 rows with something missing: ${missing.map((r) => `${r.fullName} ${r.missing}`).join(", ")}`);
const tobi = csc201Full.rows.find((r) => r.matricNumber === TOBILOBA.matric);
const states = {
  lecturer: await backstage.state(LECTURER), hod: await backstage.state(HOD), dean: await backstage.state(DEAN),
  director: await backstage.state(DIRECTOR), registry: await backstage.state(REGISTRY),
  adeola: await backstage.state({ matric: ADEOLA.matric, password: PASSWORD }),
};
if (process.env.SEED_ONLY) {
  console.log(`seeded: CSC 201 ${csc201Full.rows.map((r) => `${r.fullName} ${r.ca}+${r.exam}=${r.total} ${r.grade}`).join(" · ")}`);
  await backstage.closeBackstage();
  process.exit(0);
}

// ---------------------------------------------------------------- on camera
const video = await startVideo({ name: NAME, storageState: states.lecturer });
const page = video.page;
async function as(who, card) {
  await cover(video, card);
  await page.waitForTimeout(2200);
  await video.context.clearCookies();
  await video.context.addCookies(states[who].cookies);
}
/** Opens the Results inbox (under the card), then shows it; returns the group's Approve button. */
async function inbox(label) {
  await page.goto(`${DEMO}/staff/results`);
  await settle(video, 900);
  await uncover(video);
  await page.waitForTimeout(600);
  return page.getByRole("button", { name: new RegExp(`Approve (the )?(Department of )?${label}`) }).first();
}

await showKitPage(video, "title", cardPage({ eyebrow: "Wesley University ODeL", title: HEADING, sub: "For lecturers, heads of department, deans, the ODeL director, the Registry and students", crestUrl }));
video.captions.push({ at: 0, text: `[Title card] Wesley University ODeL · ${HEADING}` });
await page.waitForTimeout(4500);

// ---------------------------------------------------------------- the lecturer's score sheet
await page.goto(`${DEMO}/staff/results/sheets/${csc201.id}`);
await page.getByRole("heading", { name: /CSC 201/ }).first().waitFor();
await settle(video, 1200);
await caption(video, "Dr Bello opens the CSC 201 score sheet under Results. Each registered student has a row.", { place: "top" });
const caHeader = page.getByRole("columnheader", { name: /^CA \/ 30/ }).first();
await pointAt(video, caHeader);
await caption(video, "The coursework, out of 30, came from Assessments when she sent the gradebook.", { place: "top" });
const examHeader = page.getByRole("columnheader", { name: /^Exam \/ 70/ }).first();
await pointAt(video, examHeader);
await caption(video, "The exam score, out of 70, came from the CBT marking. Nobody typed either of them.", { place: "top" });
const gradeHeader = page.getByRole("columnheader", { name: /^Grade/ }).first();
await pointAt(video, gradeHeader);
await caption(video, "The total and grade follow the university's grading rules.", { place: "top" });
const submit = page.getByRole("button", { name: "Preview and submit" });
await pointAt(video, submit);
await caption(video, "She checks the sheet and submits it.", { place: await placeFor(submit) });
await clickOn(video, submit, { after: 900 });
const submitDialog = page.getByRole("dialog", { name: "Submit CSC 201?" });
await caption(video, "The preview sums it up: how many passed, and the grades.", { place: "top" });
await clickOn(video, submitDialog.getByText(/The scores are final/), { after: 500 });
await clickOn(video, submitDialog.getByRole("button", { name: /^(send )?Submit$/ }), { after: 0 });
await page.getByText("Submitted · with the HOD. The sheet is locked.").waitFor();
await settle(video, 1000);
await caption(video, "It goes to the head of department and is locked, so nothing changes on the way.");
await clearCaption(video);

// ---------------------------------------------------------------- the HOD returns it
await as("hod", { icon: "🏛️", title: "Prof. Kehinde Adeyemi", sub: "Head of the Department of Computer Science" });
await page.goto(`${DEMO}/staff/results`);
await settle(video, 900);
await uncover(video);
await page.waitForTimeout(600);
await caption(video, "Prof. Adeyemi's Results page lists the sheets waiting for him, by department.");
await page.goto(`${DEMO}/staff/results/sheets/${csc201.id}`);
await settle(video, 1000);
const tobiRow = page.getByRole("row", { name: new RegExp(TOBILOBA.name) }).first();
await scrollToMiddle(video, tobiRow);
await pointAt(video, tobiRow);
await caption(video, `${TOBILOBA.name}'s coursework, ${tobi.ca} of 30, is the lowest in the class. He asks Dr Bello to check it.`);
const returnButton = page.getByRole("button", { name: /^Return/ }).first();
await clickOn(video, returnButton, { after: 900 });
const returnPanel = page.getByRole("dialog", { name: /^Return CSC 201/ });
await typeInto(video, returnPanel.getByLabel(/What needs fixing/), `Please confirm ${TOBILOBA.name}'s coursework of ${tobi.ca}. It is the lowest in the class.`, { delay: 30 });
await caption(video, "A return always goes back to the lecturer, with his comment.", { place: "top" });
await clickOn(video, returnPanel.getByRole("button", { name: "Return CSC 201" }), { after: 0 });
await returnPanel.waitFor({ state: "hidden" });
await settle(video, 900);
await clearCaption(video);

// ---------------------------------------------------------------- the lecturer answers and resubmits
await as("lecturer", { icon: "👩🏾‍🏫", title: "Dr Funmi Bello gets an email", sub: "CSC 201 was returned by the HOD" });
await page.goto(`${DEMO}/staff/results/sheets/${csc201.id}`);
await settle(video, 900);
await uncover(video);
await page.waitForTimeout(600);
const returnedBanner = page.getByText(/^Returned by Prof\. Kehinde Adeyemi/).first();
await pointAt(video, returnedBanner);
await caption(video, "The sheet is open again, with the HOD's comment at the top.");
await caption(video, "She checks Assessments: he scored 4 of 8 on the quiz and 5 of 10 on the assignment. The coursework is right.");
const resubmit = page.getByRole("button", { name: "Preview and resubmit" });
await clickOn(video, resubmit, { after: 900 });
const resubmitDialog = page.getByRole("dialog", { name: "Resubmit CSC 201?" });
await typeInto(video, resubmitDialog.getByLabel(/Your answer to/), "Checked in Assessments: he scored 4 of 8 on the quiz and 5 of 10 on the assignment, so his coursework is correct.", { delay: 22 });
await caption(video, "She answers the HOD. The answer stays on the sheet's timeline.", { place: "top" });
await clickOn(video, resubmitDialog.getByText(/The scores are final/), { after: 500 });
await clickOn(video, resubmitDialog.getByRole("button", { name: /^(send )?Resubmit$/ }), { after: 0 });
await page.getByText(/ubmitted · with the HOD/).first().waitFor();
await settle(video, 900);
await clearCaption(video);

// ---------------------------------------------------------------- HOD, dean, director
await as("hod", { icon: "🏛️", title: "Prof. Adeyemi approves", sub: "Head of Department" });
let approve = await inbox("Computer Science");
await pointAt(video, approve);
await caption(video, "With her answer, he approves the department's sheets in one go.");
await clickOn(video, approve, { after: 900 });
let dialog = page.getByRole("dialog", { name: /^Approve .*Computer Science\?/ });
await clickOn(video, dialog.getByText("I have looked at the sheets and the flags"), { after: 400 });
await clickOn(video, dialog.getByRole("button", { name: "Approve", exact: true }), { after: 0 });
await page.getByText(/with the faculty board/).first().waitFor();
await settle(video, 900);
await caption(video, "CSC 201 moves on to the faculty board: the Dean of Science.");
await clearCaption(video);

await as("dean", { icon: "🎓", title: "Prof. Aisha Lawal", sub: "Dean, Faculty of Science" });
approve = await inbox("Computer Science");
await caption(video, "The dean sees the department's sheets with their pass rates and any flags, and approves.");
await clickOn(video, approve, { after: 900 });
dialog = page.getByRole("dialog", { name: /^Approve .*Computer Science\?/ });
await clickOn(video, dialog.getByText("I have looked at the sheets and the flags"), { after: 400 });
await clickOn(video, dialog.getByRole("button", { name: "Approve", exact: true }), { after: 0 });
await page.getByText(/with the ODeL director/).first().waitFor();
await settle(video, 900);
await clearCaption(video);

await as("director", { icon: "🏛️", title: "Prof. Olumide Akinwale", sub: "ODeL director" });
approve = await inbox("Faculty of Science");
await caption(video, "The ODeL director approves for the whole faculty.");
await clickOn(video, approve, { after: 900 });
dialog = page.getByRole("dialog", { name: /^Approve .*Faculty of Science\?/ });
await clickOn(video, dialog.getByText("I have looked at the sheets and the flags"), { after: 400 });
await clickOn(video, dialog.getByRole("button", { name: "Approve", exact: true }), { after: 0 });
await page.getByText(/waiting for senate/i).first().waitFor();
await settle(video, 900);
await caption(video, "Now the semester's sheets wait for Senate.");
await clearCaption(video);

if (DRY && process.env.STOP === "senate") {
  console.log("dry run stopped before Senate (reset-results.sh puts CSC 201 back to a draft)");
  await finishVideo(video, { heading: NAME });
  await backstage.closeBackstage();
  process.exit(0);
}

// ---------------------------------------------------------------- Senate, recorded by the Registry
await as("registry", { icon: "📜", title: "Mr Femi Adewale, Registry", sub: "After the Senate meeting" });
await page.goto(`${DEMO}/staff/results/senate`);
await settle(video, 1000);
await uncover(video);
await page.waitForTimeout(600);
await caption(video, "Senate approves results at its meeting. Mr Adewale of the Registry records its decision here.");
await clickOn(video, page.getByRole("radio", { name: /^Approved/ }), { after: 500 });
await clickOn(video, page.getByRole("radio", { name: /^All \d+ waiting/ }), { after: 500 });
const today = new Date(Date.now() + 3600_000).toISOString().slice(0, 10);
await typeInto(video, page.getByLabel("Senate minute reference"), `SEN/${today.slice(0, 4)}/${today.slice(5, 7)}/14`, { delay: 90 });
await page.getByLabel("Date of the Senate meeting").fill(today);
const record = page.getByRole("button", { name: "Record Senate approval" });
await pointAt(video, record);
await caption(video, "He enters the Senate minute number and the meeting date, so every result can be traced to it.", { place: await placeFor(record) });
await clickOn(video, record, { after: 0 });
await page.getByText(/^Senate approval recorded · \d+ course sheets? ready to publish$/).waitFor();
await settle(video, 1000);
await clearCaption(video);

// ---------------------------------------------------------------- the director publishes
await as("director", { icon: "🏛️", title: "Prof. Akinwale publishes the results", sub: "ODeL director" });
await page.goto(`${DEMO}/staff/results/publish`);
await page.getByRole("heading", { name: /^Publish results · / }).waitFor();
await settle(video, 900);
await uncover(video);
await page.waitForTimeout(600);
await caption(video, "Only the ODeL director publishes. He can publish now or set a date and time.");
await clickOn(video, page.getByRole("radio", { name: /^Now/ }), { after: 500 });
const publish = page.getByRole("button", { name: /Publish to \d+ students?$/ });
await clickOn(video, publish, { after: 900 });
const publishDialog = page.getByRole("dialog", { name: "Publish now?" });
for (const box of await publishDialog.getByRole("checkbox").all()) if (!(await box.isChecked())) await clickOn(video, box, { after: 400 });
await caption(video, "Each student gets an email and a statement with a code anyone can check.", { place: "top" });
await clickOn(video, publishDialog.getByRole("button", { name: /Publish now$/ }), { after: 0 });
await publishDialog.waitFor({ state: "hidden" });
await settle(video, 1200);
await caption(video, "Published.");
await clearCaption(video);

// ---------------------------------------------------------------- Adeola's results
await as("adeola", { icon: "🎓", title: "Adeola's results are out", sub: "She gets an email and opens Results" });
await page.goto(`${DEMO}/results/semesters/${semesterId}`);
await settle(video, 1200);
await uncover(video);
await page.waitForTimeout(600);
await caption(video, "Each course with her coursework, exam, total and grade.");
const gpa = page.getByText("GPA", { exact: true }).first();
await pointAt(video, gpa);
await caption(video, "Her GPA for this semester, and her CGPA, which counts her 100-level results too.");
const statement = page.getByRole("link", { name: /Download statement/ });
await scrollToMiddle(video, statement);
await pointAt(video, statement);
await caption(video, "She can download her statement of result as a PDF.", { place: await placeFor(statement) });
const check = page.getByRole("link", { name: /Check it at \/verify-results/ });
await pointAt(video, check);
await caption(video, "Its code lets an employer or another university check that the statement is genuine.", { place: await placeFor(check) });
await clickOn(video, check, { after: 0, leaving: true });
await page.waitForURL(/verify-results/);
await settle(video, 1200);
await caption(video, "The public check page needs no sign-in. It shows what the university holds, to compare with the paper.");
await clearCaption(video);

video.state.pointerHidden = true;
await showKitPage(video, "end", cardPage({ eyebrow: "Wesley University ODeL", title: "Next: 11. Getting help: tickets, help centre and forums", sub: `${UNIVERSITY} · ODeL`, crestUrl }));
video.captions.push({ at: Date.now() - video.startedAt, text: "[End card] Next: 11. Getting help: tickets, help centre and forums" });
await page.waitForTimeout(4000);

const result = await finishVideo(video, { heading: NAME });
await backstage.closeBackstage();
console.log(`\nSaved ${result.mp4} (${result.length})\nCaptions ${result.script}`);
