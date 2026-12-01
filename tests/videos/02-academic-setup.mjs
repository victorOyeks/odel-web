// Training video 2 · "Academic setup" (the ODeL admin, Mrs Ngozi Adebayo, on the demo university).
//
// Before a take the university has no academic setup (see reset-academic-setup.sh). Off camera: Mrs Adebayo is signed in
// (backstage.mjs) and the Lagos (Ikeja) centre is added with its room, so the video adds one centre by hand.
// Run: ODEL_DEV_CODE=… bun tests/videos/02-academic-setup.mjs
//
// On camera, by hand: the 2026/2027 session with both semesters; one course; the Akure centre and its computer room; the
// grading rules; the unit limits. By CSV import: the faculties, departments and programmes, and the rest of the catalogue.

import * as backstage from "./backstage.mjs";
import { DEMO, caption, cardPage, clearCaption, clickOn, finishVideo, placeFor, pointAt, scrollToMiddle, settle, showKitPage, spotlight, startVideo, typeInto } from "./kit.mjs";
import { ADMIN, AKURE, CALENDAR, COURSES, COURSES_BY_HAND, IKEJA, SESSION, STRUCTURE_CSV, UNIT_LIMITS, UNIVERSITY, catalogueCsv } from "./story.mjs";

const NAME = "02 Academic setup";
const HEADING = "2. Academic setup";
const crestUrl = `${DEMO}/api/v1/public/logos/82c30238-cba1-4c3c-8896-02dbb783b0af/ede1cd0f888e.png`;

// ---------------------------------------------------------------- off camera
const centres = (await backstage.must(ADMIN, "GET", "/academic/centres")).items;
if ((await backstage.must(ADMIN, "GET", "/academic/sessions")).items.length) throw new Error("the demo already has a session: run reset-academic-setup.sh first");
if (!centres.some((c) => c.code === IKEJA.code)) {
  const ikeja = await backstage.must(ADMIN, "POST", "/academic/centres", { name: IKEJA.name, code: IKEJA.code, address: IKEJA.address, state: IKEJA.state, phone: IKEJA.phone });
  for (const room of IKEJA.rooms) await backstage.must(ADMIN, "POST", `/academic/centres/${ikeja.id}/rooms`, room);
}
const storageState = await backstage.state(ADMIN);

// ---------------------------------------------------------------- on camera
const video = await startVideo({ name: NAME, storageState });
const page = video.page;
const csvFile = (name, rows) => ({ name, mimeType: "text/csv", buffer: Buffer.from(`${rows.join("\n")}\n`) });

/** Opens one of our dropdowns (a listbox) and chooses the option, with the pointer. */
async function choose(box, option) {
  await clickOn(video, box, { after: 500 });
  const item = page.getByRole("listbox").getByRole("option", { name: option }).first();
  await clickOn(video, item, { after: 500 });
}

/** A date box: the pointer goes to it and the date appears (typing dd/mm/yyyy key by key is not needed to follow along). */
async function dateInto(box, isoDate) {
  await pointAt(video, box, { pause: 250 });
  await box.fill(isoDate);
  await page.waitForTimeout(450);
}

/** The CSV import dialog: choose the file, wait for the check, import, done. */
async function importCsv(dialogName, fileName, rows, captions) {
  const dialog = page.getByRole("dialog", { name: dialogName });
  await dialog.waitFor();
  await page.waitForTimeout(600);
  await caption(video, captions.choose);
  await dialog.getByLabel("Choose a CSV file").setInputFiles(csvFile(fileName, rows));
  const importButton = dialog.getByRole("button", { name: /^Import( the rest)?$/ });
  await importButton.waitFor({ timeout: 60_000 });
  await page.waitForTimeout(800);
  await pointAt(video, dialog.getByText("Every row is ready"));
  await caption(video, captions.checked);
  await clickOn(video, importButton, { after: 0 });
  await dialog.getByRole("button", { name: "Done" }).waitFor({ timeout: 60_000 });
  await page.waitForTimeout(900);
  await caption(video, captions.done);
  await clickOn(video, dialog.getByRole("button", { name: "Done" }), { after: 900 });
}

// ---------------------------------------------------------------- title card
await showKitPage(video, "title", cardPage({ eyebrow: "Wesley University ODeL", title: HEADING, sub: "For the ODeL admin", crestUrl }));
video.captions.push({ at: 0, text: `[Title card] Wesley University ODeL · ${HEADING}` });
await page.waitForTimeout(4500);

await page.goto(`${DEMO}/staff/setup`);
await settle(video);
await caption(video, "Mrs Adebayo, the ODeL admin, sets up the university's academic year in the first steps of her checklist.");

// ---------------------------------------------------------------- 1. the session and its semesters
const sessionStart = page.getByRole("link", { name: /Session and semesters/ }).first();
await pointAt(video, sessionStart);
await caption(video, "Step 1 is the academic session. She opens it.");
await clickOn(video, sessionStart, { after: 0, leaving: true });
await page.waitForURL(/academic-setup\/sessions/);
await settle(video);
await caption(video, "A session is one academic year with two semesters. Students only see the active session.");
const newSession = page.getByRole("button", { name: "New session" }).first();
await clickOn(video, newSession, { after: 700 });
const sheet = page.getByRole("dialog", { name: "New session" });
await sheet.waitFor();
await typeInto(video, sheet.getByLabel("Session name"), SESSION);
const first = sheet.getByRole("group", { name: "First semester" });
const second = sheet.getByRole("group", { name: "Second semester" });
await caption(video, "She gives the first semester its start and end dates.");
await dateInto(first.getByLabel("Starts"), CALENDAR.first.startsOn);
await dateInto(first.getByLabel("Ends"), CALENDAR.first.endsOn);
await caption(video, "Then the registration window: when students can register their courses for the semester.");
await dateInto(first.getByLabel("Registration opens"), CALENDAR.first.opensOn);
await dateInto(first.getByLabel("Registration closes", { exact: true }), CALENDAR.first.closesOn);
const late = sheet.getByLabel(/Late registration closes/);
await pointAt(video, late);
await caption(video, "After the window closes, late registration needs the centre coordinator's approval, until this date.");
await dateInto(late, CALENDAR.first.lateClosesOn);
await caption(video, "And the second semester's dates. Its registration window can be added later.");
await dateInto(second.getByLabel("Starts"), CALENDAR.second.startsOn);
await dateInto(second.getByLabel("Ends"), CALENDAR.second.endsOn);
const makeActive = sheet.getByRole("button", { name: "Save and make active" });
await pointAt(video, makeActive);
await caption(video, "She saves the session and makes it active, so students will see it.", { place: "top" });
await clickOn(video, makeActive, { after: 0 });
await sheet.waitFor({ state: "hidden" });
await settle(video, 900);
const sessionRow = page.getByText(SESSION).first();
await pointAt(video, sessionRow);
await caption(video, "2026/2027 is now the active session, with both semesters and the registration dates.");

// ---------------------------------------------------------------- 2. faculties, departments and programmes (CSV)
const structureTab = page.getByRole("link", { name: "Academic structure" }).first();
await pointAt(video, structureTab);
await caption(video, "Step 2: the faculties, departments and programmes that students study in.");
await clickOn(video, structureTab, { after: 0, leaving: true });
await page.waitForURL(/academic-setup\/structure/);
await settle(video);
const importStructure = page.getByRole("button", { name: "Import from CSV" }).first();
await pointAt(video, importStructure);
await caption(video, "She could add them one by one. Wesley already keeps them in a spreadsheet, so she imports a CSV file.");
await clickOn(video, importStructure, { after: 700 });
await importCsv("Import faculties, departments and programmes", "wesley_structure.csv", STRUCTURE_CSV, {
  choose: "The file has one row per programme, with its faculty and department, in the template's columns.",
  checked: "The file is checked first and nothing is saved yet. Every row is ready, so she imports it.",
  done: "Two faculties, three departments and three programmes are added.",
});
await settle(video, 700);
const tree = page.getByRole("navigation", { name: "Faculties, departments and programmes" });
const science = tree.getByText("Faculty of Science").first();
await pointAt(video, science);
await caption(video, "Here they are as a tree: each faculty, its departments, and the programmes offered through ODeL.");
const programme = tree.getByRole("link", { name: /B\.Sc\. Computer Science/ }).first();
if (await programme.isVisible().catch(() => false)) {
  await clickOn(video, programme, { after: 1200 });
  await caption(video, "Each programme shows its length, its levels and the levels students can join at.");
}

// ---------------------------------------------------------------- 3. the course catalogue: one by hand, the rest by CSV
const coursesLink = page.getByRole("link", { name: "Courses", exact: true }).first();
await pointAt(video, coursesLink);
await caption(video, "Step 3: the course catalogue. She opens Courses.");
await clickOn(video, coursesLink, { after: 0, leaving: true });
await page.waitForURL(/\/staff\/courses/);
await settle(video);
const addCourse = page.getByRole("button", { name: "Add course" }).first();
await pointAt(video, addCourse);
await caption(video, "First she adds one course by hand: CSC 201, Computer Programming I.");
await clickOn(video, addCourse, { after: 700 });
const courseForm = page.getByRole("dialog", { name: "Add a course" });
const [code, title, units] = COURSES.find((c) => c[0] === COURSES_BY_HAND[0]);
await typeInto(video, courseForm.getByLabel("Code"), code);
await typeInto(video, courseForm.getByLabel("Units"), String(units));
await typeInto(video, courseForm.getByLabel("Title"), title, { delay: 70 });
await caption(video, "It is a 200-level course in the first semester.");
await choose(courseForm.getByLabel("Level"), "200L");
await choose(courseForm.getByLabel("Semester"), "First");
const offeredTo = courseForm.getByRole("button", { name: "Offered to" });
await caption(video, "She says which programme takes it: B.Sc. Computer Science, as a core course.");
await clickOn(video, offeredTo, { after: 600 });
await clickOn(video, courseForm.getByRole("list", { name: "Programmes" }).getByText("B.Sc. Computer Science", { exact: true }), { after: 700 });
await pointAt(video, courseForm.getByLabel("Lecturer (optional)"));
await caption(video, "The lecturer is chosen later, once staff are invited.");
const saveCourse = courseForm.getByRole("button", { name: "Add course" });
await clickOn(video, saveCourse, { after: 0 });
await courseForm.waitFor({ state: "hidden" });
await settle(video, 900);
const importCourses = page.getByRole("button", { name: "Import CSV" }).first();
await pointAt(video, importCourses);
await caption(video, "The other courses come from the faculty's course list, as a CSV file.");
await clickOn(video, importCourses, { after: 700 });
const rest = COURSES.map((c) => c[0]).filter((c) => !COURSES_BY_HAND.includes(c));
await importCsv("Import the course catalogue", "wesley_courses_200L.csv", catalogueCsv(rest), {
  choose: "Each row is one course and one programme that takes it, core or elective.",
  checked: "Every row is ready. She imports them.",
  done: `${rest.length} more courses are added, for both semesters.`,
});
await settle(video, 800);
await caption(video, "The catalogue lists every course with its units, level, semester and programmes.");

// ---------------------------------------------------------------- 4. study centres and rooms
const centresLink = page.getByRole("link", { name: "Centres", exact: true }).first();
await scrollToMiddle(video, centresLink);
await pointAt(video, centresLink);
await caption(video, "Step 4: the study centres, where students meet for tutorials and sit their exams.");
await clickOn(video, centresLink, { after: 0, leaving: true });
await page.waitForURL(/\/staff\/centres/);
await settle(video);
await pointAt(video, page.getByText(IKEJA.name).first());
await caption(video, "The Lagos (Ikeja) centre is already here, with its lecture room. Now she adds the Akure centre.");
await clickOn(video, page.getByRole("button", { name: "Add centre" }).first(), { after: 700 });
const centreForm = page.getByRole("dialog", { name: "Add a study centre" });
await typeInto(video, centreForm.getByLabel("Centre name"), AKURE.name, { delay: 70 });
await typeInto(video, centreForm.getByLabel("Code"), AKURE.code);
await caption(video, "The short code, AKR, is what the student import file uses for this centre.");
await choose(centreForm.getByLabel("State"), AKURE.state);
await typeInto(video, centreForm.getByLabel("Address"), AKURE.address, { delay: 45 });
await typeInto(video, centreForm.getByLabel(/Phone students can call/), AKURE.phone, { delay: 70 });
await clickOn(video, centreForm.getByRole("button", { name: "Add centre" }), { after: 0 });
const profile = page.getByRole("dialog", { name: AKURE.name });
await profile.waitFor();
await settle(video, 700);
await caption(video, "The centre is added. Next come its rooms, with their seats and computers.");
for (const room of AKURE.rooms) {
  await clickOn(video, profile.getByRole("button", { name: "Add room" }), { after: 600 });
  const roomForm = page.getByRole("dialog", { name: "Add a room" });
  await typeInto(video, roomForm.getByLabel("Room name"), room.name, { delay: 80 });
  await typeInto(video, roomForm.getByLabel("Seats"), String(room.seats));
  if (room.computers) await caption(video, "The CBT lab has 30 computers, for computer-based exams.");
  else await caption(video, "The tutorial room has no computers, so she enters 0.");
  await typeInto(video, roomForm.getByLabel("Computers"), String(room.computers));
  await clickOn(video, roomForm.getByRole("button", { name: "Add room" }), { after: 0 });
  await roomForm.waitFor({ state: "hidden" });
  await page.waitForTimeout(900);
}
const runsCbt = profile.getByRole("switch", { name: "Runs CBT" });
await scrollToMiddle(video, runsCbt);
await pointAt(video, runsCbt);
await caption(video, "Akure's CBT lab has computers, so she turns on Runs CBT: computer-based exams can be timetabled here.", { place: await placeFor(runsCbt) });
if ((await runsCbt.getAttribute("aria-checked")) !== "true") {
  await clickOn(video, runsCbt, { after: 1200 });
  if ((await runsCbt.getAttribute("aria-checked")) !== "true") throw new Error("Runs CBT did not turn on");
}
await caption(video, "Ikeja has no computers, so its students sit paper exams, or go to a centre that runs CBT.", { place: await placeFor(runsCbt) });
await page.keyboard.press("Escape");
await page.waitForTimeout(900);
await caption(video, "Each centre's coordinator is chosen later, in the Staffing step.");

// ---------------------------------------------------------------- 7. grading rules
const checklistLink = page.getByRole("link", { name: "Setup checklist" }).first();
await pointAt(video, checklistLink);
await caption(video, "Back on the checklist, the first four steps are ticked.");
await clickOn(video, checklistLink, { after: 0, leaving: true });
await page.waitForURL(/\/staff\/setup/);
await settle(video);
await pointAt(video, page.getByText(/of 9 steps complete/));
await page.waitForTimeout(1500);
const gradingStep = page.getByRole("link", { name: /Grading rules/ }).first();
await scrollToMiddle(video, gradingStep);
await pointAt(video, gradingStep);
await caption(video, "Step 7: the grading rules. She opens them to review.", { place: await placeFor(gradingStep) });
await clickOn(video, gradingStep, { after: 0, leaving: true });
await page.waitForURL(/academic-setup\/grading/);
await settle(video);
await pointAt(video, page.getByLabel("Coursework (CA)"));
await caption(video, "The default is ready: 30% coursework and 70% exam, with a pass mark of 40.");
const bands = page.getByText("Excellent").first();
await scrollToMiddle(video, bands);
await pointAt(video, bands);
await caption(video, "The grade bands turn a total score into a grade and grade points on a 5-point scale.", { place: await placeFor(bands) });
await caption(video, "They match Wesley's regulations, so she confirms them. She could change any value first.", { place: await placeFor(bands) });
await page.evaluate(() => window.scrollTo({ top: 0, behavior: "smooth" }));
await page.waitForTimeout(800);
const confirmRules = page.getByRole("button", { name: "Confirm these rules" });
await clickOn(video, confirmRules, { after: 0 });
await page.getByRole("button", { name: "Save rules" }).waitFor();
await settle(video, 900);

// ---------------------------------------------------------------- registration rules (unit limits)
const registrationLink = page.getByRole("link", { name: "Registration", exact: true }).first();
await pointAt(video, registrationLink);
await caption(video, "Last, the registration rules: how many units a student may register each semester.");
await clickOn(video, registrationLink, { after: 0, leaving: true });
await page.waitForURL(/\/staff\/registration/);
await settle(video);
const rulesTab = page.getByRole("link", { name: "Rules", exact: true }).first();
await clickOn(video, rulesTab, { after: 0, leaving: true });
await page.waitForURL(/registration\/rules/);
await settle(video);
await pointAt(video, page.getByText("Registration window").first());
await caption(video, "The window dates come from the session she just made.");
const fee = page.getByLabel("Students must pay before they register");
await scrollToMiddle(video, fee);
await pointAt(video, fee);
await caption(video, "Students pay the platform fee before they register. That stays on.");
const minUnits = page.getByLabel(`${UNIT_LIMITS.level}L minimum units`);
await scrollToMiddle(video, minUnits);
await caption(video, "For 200-level students she sets at least 12 and at most 15 units, with up to 2 electives.", { place: "top" });
for (const [label, value] of [["minimum units", UNIT_LIMITS.minUnits], ["maximum units", UNIT_LIMITS.maxUnits], ["electives", UNIT_LIMITS.maxElectives]]) {
  const box = page.getByLabel(new RegExp(`^${UNIT_LIMITS.level}L ${label}`)).first();
  await clickOn(video, box, { after: 200 });
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.type(String(value), { delay: 160 });
  await page.waitForTimeout(500);
}
const saveRules = page.getByRole("button", { name: "Save rules" });
await scrollToMiddle(video, saveRules);
await pointAt(video, saveRules);
await caption(video, "She saves the rules.", { place: "top" });
await clickOn(video, saveRules, { after: 1500 });

// ---------------------------------------------------------------- back to the checklist
await clickOn(video, page.getByRole("link", { name: "Setup checklist" }).first(), { after: 0, leaving: true });
await page.waitForURL(/\/staff\/setup/);
await settle(video);
await pointAt(video, page.getByText(/of 9 steps complete/));
await caption(video, "The academic setup is in place. Next she invites the staff and says who teaches each course.");
await clearCaption(video);

// ---------------------------------------------------------------- end card
video.state.pointerHidden = true;
await showKitPage(video, "end", cardPage({ eyebrow: "Wesley University ODeL", title: "Next: 3. Inviting staff and giving roles", sub: `${UNIVERSITY} · ODeL staff portal`, crestUrl }));
video.captions.push({ at: Date.now() - video.startedAt, text: "[End card] Next: 3. Inviting staff and giving roles" });
await page.waitForTimeout(4000);

const result = await finishVideo(video, { heading: NAME });
await backstage.closeBackstage();
console.log(`\nSaved ${result.mp4} (${result.length})\nCaptions ${result.script}`);
