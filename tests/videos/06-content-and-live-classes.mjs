// Training video 6 · "Course content and live classes" (the lecturer, Dr Funmi Bello, and a student, Adeola Okafor).
//
// Before a take: video 5 is done (six students registered for CSC 201) and CSC 201 has no content yet. Off camera:
//   - a 40-minute "Welcome class" with a pasted Zoom link has taken place (present = 30 minutes or more; the script
//     schedules it itself when missing, and waits for it to end before recording);
//   - a short PDF of week 1 notes is made in the browser (page.pdf) to upload;
//   - Dr Bello and Adeola are signed in.
// Run: ODEL_DEV_CODE=… ODEL_DEV_DEFAULT_PASSWORD=… bun tests/videos/06-content-and-live-classes.mjs
//
// On camera: week 1 (opens today) with a text page, the notes PDF and a link; week 2 dated next week (students do not see it
// yet); Adeola reads the page and marks it done; Dr Bello schedules next Thursday's class with a pasted Zoom link (Zoom's own
// page is never opened); after the welcome class she uploads Zoom's participant list and matches the one name it could not place.

import { chromium } from "playwright";
import * as backstage from "./backstage.mjs";
import {
  DEMO, caption, cardPage, clearCaption, clickOn, cover, finishVideo, placeFor, pointAt, scrollToMiddle, settle, showKitPage, startVideo,
  typeInto, uncover,
} from "./kit.mjs";
import { ADEOLA, LECTURER, STUDENTS, UNIVERSITY } from "./story.mjs";

const NAME = "06 Course content and live classes";
const HEADING = "6. Course content and live classes";
const crestUrl = `${DEMO}/api/v1/public/logos/82c30238-cba1-4c3c-8896-02dbb783b0af/ede1cd0f888e.png`;
const PASSWORD = process.env.ODEL_DEV_DEFAULT_PASSWORD ?? "";
if (!PASSWORD) throw new Error("Set ODEL_DEV_DEFAULT_PASSWORD");
const WELCOME = "Welcome class: how CSC 201 runs";
const WELCOME_MINUTES = 40; // attendance counts "present" from 30 minutes in class (the ODeL office's rule)
const ZOOM = "https://us06web.zoom.us/j/84512093377?pwd=WesleyCSC201";

const lagos = (ms = Date.now()) => new Date(ms + 3600_000).toISOString();
const addDays = (iso, n) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * 86400_000).toISOString().slice(0, 10);
const today = lagos().slice(0, 10);
const nextThursday = (() => { for (let i = 7; i <= 13; i++) { const d = addDays(today, i); if (new Date(`${d}T12:00:00Z`).getUTCDay() === 4) return d; } })();

// ---------------------------------------------------------------- off camera
const lecturer = { email: LECTURER.email };
const student = { matric: ADEOLA.matric, password: PASSWORD };
const all = [...(await backstage.must(lecturer, "GET", "/live/classes?tab=upcoming")).items, ...(await backstage.must(lecturer, "GET", "/live/classes?tab=past")).items];
let welcome = all.find((c) => c.title === WELCOME && c.status !== "CANCELLED");
if (!welcome) {
  const courses = await backstage.must(lecturer, "GET", "/live/courses");
  const csc = (courses.items ?? courses).find((c) => (c.code ?? c.course?.code) === "CSC 201");
  const startMs = Math.ceil((Date.now() + 3 * 60_000) / 300_000) * 300_000;
  const made = await backstage.must(lecturer, "POST", "/live/classes", {
    courseId: csc.id ?? csc.courseId ?? csc.course.id, semesterId: null, title: WELCOME, date: lagos(startMs).slice(0, 10), startTime: lagos(startMs).slice(11, 16),
    durationMinutes: WELCOME_MINUTES, repeatWeekly: false, until: null, note: "Meet Dr Bello and see how the course works.", mode: "LINK", meetingUrl: ZOOM, notifyStudents: true, allowClash: true,
  });
  welcome = made.classes[0];
}
const endsAt = Date.parse(welcome.endsAt);
if (Date.now() < endsAt + 60_000) {
  console.log(`   waiting for the welcome class to end (${Math.round((endsAt + 60_000 - Date.now()) / 60000)} min)`);
  await new Promise((r) => setTimeout(r, endsAt + 60_000 - Date.now()));
  await backstage.forget(lecturer); // a staff session ends after 30 idle minutes: sign in again for the take
}
// Zoom's participant list for the welcome class: names with the matric number at the end; one joined from a phone.
const start = Date.parse(welcome.startsAt);
const zoomTime = (min) => {
  const d = new Date(start + min * 60_000 + 3600_000).toISOString();
  const [h, m] = d.slice(11, 16).split(":").map(Number);
  return `${d.slice(5, 7)}/${d.slice(8, 10)}/${d.slice(0, 4)} ${String(h % 12 || 12).padStart(2, "0")}:${String(m).padStart(2, "0")}:00 ${h >= 12 ? "PM" : "AM"}`;
};
const short = (x) => `${x.name} ${x.matric.slice(-7)}`; // "Adeola Okafor 25/0101"
const zoomCsv = [
  "Name (Original Name),User Email,Join Time,Leave Time,Duration (Minutes),Guest",
  `Dr Funmi Bello,${LECTURER.email},${zoomTime(-2)},${zoomTime(40)},42,No`,
  `${short(ADEOLA)},,${zoomTime(0)},${zoomTime(40)},40,Yes`,
  `${short(STUDENTS[1])},,${zoomTime(1)},${zoomTime(39)},38,Yes`,
  `${short(STUDENTS[2])},,${zoomTime(2)},${zoomTime(37)},35,Yes`,
  `${short(STUDENTS[4])},,${zoomTime(5)},${zoomTime(37)},32,Yes`,
  `Tobi's phone,,${zoomTime(3)},${zoomTime(39)},36,Yes`,
];
// The week 1 notes as a small PDF, made in a browser.
const pdfBrowser = await chromium.launch();
const pdfPage = await pdfBrowser.newPage();
await pdfPage.setContent(`<html><body style="font-family:Georgia,serif;padding:48px;line-height:1.5">
  <p style="color:#1A2368;font:600 14px Arial">Wesley University, Ondo · ODeL · CSC 201 Computer Programming I</p>
  <h1 style="color:#1A2368">Week 1 · Your first program</h1>
  <h2>1. What a program is</h2><p>A program is a list of instructions the computer follows one after another. In this course we write them in Python.</p>
  <h2>2. Variables</h2><p>A variable is a name for a value: <code>matric = "WU/ODL/25/0101"</code>. You can change the value later.</p>
  <h2>3. Input and output</h2><p><code>name = input("Your name: ")</code> reads what the user types; <code>print("Welcome,", name)</code> shows it.</p>
  <h2>Exercise</h2><p>Write a program that asks for a student's name and centre and prints a welcome line. Bring it to Saturday's tutorial.</p>
</body></html>`);
const notesPdf = await pdfPage.pdf({ format: "A4" });
await pdfBrowser.close();

const lecturerState = await backstage.state(lecturer);
const studentState = await backstage.state(student);

// ---------------------------------------------------------------- on camera
const video = await startVideo({ name: NAME, storageState: lecturerState });
const page = video.page;
async function becomes(state) {
  await video.context.clearCookies();
  await video.context.addCookies(state.cookies);
}
async function choose(box, option) {
  await clickOn(video, box, { after: 500 });
  await clickOn(video, page.getByRole("listbox").getByRole("option", { name: option }).first(), { after: 500 });
}
async function dateInto(box, isoDate) {
  await pointAt(video, box, { pause: 250 });
  await box.fill(isoDate);
  await page.waitForTimeout(450);
}

await showKitPage(video, "title", cardPage({ eyebrow: "Wesley University ODeL", title: HEADING, sub: "For lecturers, and the students who learn from them", crestUrl }));
video.captions.push({ at: 0, text: `[Title card] Wesley University ODeL · ${HEADING}` });
await page.waitForTimeout(4500);

await page.goto(`${DEMO}/staff/teaching`);
await settle(video, 1000);
await caption(video, "Dr Funmi Bello lectures CSC 201. She builds the course in My courses, week by week.");
const setUp = page.getByRole("link", { name: /Set up course/ }).first();
await pointAt(video, setUp);
await caption(video, "She opens CSC 201.");
await clickOn(video, setUp, { after: 0, leaving: true });
await settle(video, 900);
await caption(video, "The course is empty: its six students see nothing yet. She adds the first week.");
await clickOn(video, page.getByRole("link", { name: "Add the first week" }).first(), { after: 0, leaving: true });
await page.waitForURL(/\/content/);
await settle(video, 900);
await clickOn(video, page.getByRole("button", { name: "Add week", exact: true }).last(), { after: 800 });

// week 1
const weekForm = page.getByRole("dialog", { name: /Add week/ });
await weekForm.waitFor();
await typeInto(video, weekForm.getByLabel("Title"), "Your first program", { delay: 80 });
await caption(video, "Week 1 opens to students today. A week with a date in the future stays hidden until then.");
await dateInto(weekForm.getByLabel("Opens to students on"), today);
await typeInto(video, weekForm.getByLabel("Note to students (optional)"), "Read the notes, then try the exercise before Saturday's tutorial.", { delay: 30 });
await clickOn(video, weekForm.getByRole("button", { name: "Add week" }), { after: 0 });
await weekForm.waitFor({ state: "hidden" });
await settle(video, 900);

// a text page
const addPage = page.getByRole("button", { name: "Add text page" });
await pointAt(video, addPage);
await caption(video, "First a short text page that students read in the portal, even on a slow connection.");
await clickOn(video, addPage, { after: 700 });
const pageForm = page.getByRole("dialog", { name: "Add a text page" });
await typeInto(video, pageForm.getByLabel("Title"), "Start here: how this week works", { delay: 60 });
await pointAt(video, pageForm.getByLabel("Text"));
await pageForm.getByLabel("Text").fill("Welcome to CSC 201.\n\nThis week you write your first Python program. Read the notes (PDF), watch the short demo on the link below, then try the exercise.\n\nBring your program to Saturday's tutorial at your study centre. Mr Dele Ojo will help you get it running.");
await page.waitForTimeout(1200);
await clickOn(video, pageForm.getByRole("button", { name: "Add page" }), { after: 0 });
await pageForm.waitFor({ state: "hidden" });
await settle(video, 900);

// the notes PDF
const upload = page.getByRole("button", { name: "Upload files" });
await pointAt(video, upload);
await caption(video, "Then the lecture notes, as a PDF document. Slides and Word files become PDFs too.");
await clickOn(video, upload, { after: 800 });
await page.locator('input[type="file"][multiple]').setInputFiles({ name: "CSC 201 Week 1 notes.pdf", mimeType: "application/pdf", buffer: notesPdf });
await page.getByText(/Ready ·|Uploaded|Done/).first().waitFor({ timeout: 60_000 }).catch(() => {});
await page.waitForTimeout(2500);
await caption(video, "The notes are uploaded into week 1.");
await clickOn(video, page.getByRole("button", { name: "Done" }).last(), { after: 900 });
await settle(video, 600);

// a link
const addLink = page.getByRole("button", { name: "Add link" });
await clickOn(video, addLink, { after: 700 });
const linkForm = page.getByRole("dialog", { name: "Add a link" });
await caption(video, "And a link to a short outside video, with a line on why to open it.");
await typeInto(video, linkForm.getByLabel("Title"), "Python in 10 minutes (video)", { delay: 60 });
await pointAt(video, linkForm.getByLabel("Web address"));
await linkForm.getByLabel("Web address").fill("https://www.youtube.com/watch?v=kqtD5dpn9C8");
await page.waitForTimeout(700);
await typeInto(video, linkForm.getByLabel("Why students should open it (optional)"), "Watch it before you try the exercise.", { delay: 45 });
const warnData = linkForm.getByText("Warn students it uses mobile data");
await caption(video, "Videos use mobile data, so she warns students.");
await clickOn(video, warnData, { after: 500 });
await clickOn(video, linkForm.getByRole("button", { name: "Add link" }), { after: 0 });
await linkForm.waitFor({ state: "hidden" });
await settle(video, 900);
const items = page.getByRole("list", { name: "Week 1 items" });
await pointAt(video, items);
await caption(video, "Week 1 is ready: a page, the notes and a link. Students see it from today.");

// week 2
await clickOn(video, page.getByRole("button", { name: "Add week", exact: true }).first(), { after: 800 });
const week2 = page.getByRole("dialog", { name: /Add week/ });
await typeInto(video, week2.getByLabel("Title"), "Decisions and loops", { delay: 80 });
await caption(video, "She plans week 2 for next week. Students will see it only from that date.");
await dateInto(week2.getByLabel("Opens to students on"), addDays(today, 7));
await clickOn(video, week2.getByRole("button", { name: "Add week" }), { after: 0 });
await week2.waitFor({ state: "hidden" });
await settle(video, 1000);
await clearCaption(video);

// ---------------------------------------------------------------- the student reads
await cover(video, { icon: "🎓", title: "Adeola opens CSC 201", sub: "On her student portal" });
await page.waitForTimeout(2000);
await becomes(studentState);
await page.goto(`${DEMO}/courses`);
await settle(video, 600);
await uncover(video);
await page.waitForTimeout(500);
await caption(video, "Adeola's courses are the ones she registered. She opens CSC 201.");
await clickOn(video, page.getByText("CSC 201").first(), { after: 0, leaving: true });
await settle(video, 1200);
const week1 = page.getByRole("link", { name: /Week 1/ }).first();
await pointAt(video, week1);
await caption(video, "Week 1 is open. Week 2 shows when it opens.");
await clickOn(video, week1, { after: 0, leaving: true });
await settle(video, 1000);
const startHere = page.getByRole("link", { name: /Start here/ }).first();
await clickOn(video, startHere, { after: 0, leaving: true });
await settle(video, 1200);
await caption(video, "She reads the page.");
const markDone = page.getByRole("button", { name: /Mark as done/ }).first();
await scrollToMiddle(video, markDone);
await pointAt(video, markDone);
await caption(video, "When she has read it, she marks it done. Her progress, and Dr Bello's view of it, update.", { place: await placeFor(markDone) });
await clickOn(video, markDone, { after: 0, leaving: true });
await settle(video, 1200);
await caption(video, "The notes and the link come next. The notes can be downloaded to read offline.");
await clearCaption(video);

// ---------------------------------------------------------------- a live class with a pasted link
await cover(video, { icon: "🎥", title: "Live classes", sub: "Dr Bello schedules a class" });
await page.waitForTimeout(2000);
await becomes(lecturerState);
await page.goto(`${DEMO}/staff/live-classes`);
await settle(video, 600);
await uncover(video);
await page.waitForTimeout(500);
await caption(video, "Live classes run on Google Meet, made for her once she connects her Google account. Or she pastes a Zoom or Teams link.");
await clickOn(video, page.getByRole("button", { name: "Schedule a class" }).first(), { after: 900 });
const sched = page.getByRole("dialog", { name: "Schedule a live class" });
await sched.waitFor();
const pasteInstead = sched.getByText(/Paste a meeting link( instead)?/).first();
if (await pasteInstead.isVisible().catch(() => false)) await clickOn(video, pasteInstead, { after: 700 });
const course = sched.getByLabel("Course");
if (await course.isVisible().catch(() => false)) await choose(course, /CSC 201/);
await typeInto(video, sched.getByLabel("Title students will see"), "Week 1 Q&A: your first program", { delay: 55 });
await caption(video, "Next Thursday at 6 pm, for an hour, repeated every Thursday until the semester ends.");
await dateInto(sched.getByLabel("Date", { exact: true }), nextThursday);
await pointAt(video, sched.getByLabel("Starts", { exact: true }));
await sched.getByLabel("Starts", { exact: true }).fill("18:00");
await page.waitForTimeout(500);
await choose(sched.getByLabel("Length"), /1 hour|60/);
const linkBox = sched.getByLabel("Meeting link", { exact: true });
await scrollToMiddle(video, linkBox);
await caption(video, "She pastes the Zoom meeting link. Students get it only when the class is about to start.", { place: await placeFor(linkBox) });
await pointAt(video, linkBox);
await linkBox.fill(ZOOM);
await page.waitForTimeout(1200);
const scheduleButton = sched.getByRole("button", { name: /^Schedule/ }).last();
await scrollToMiddle(video, scheduleButton);
await pointAt(video, scheduleButton);
await caption(video, "Students are told now by push and email, and reminded a day and 30 minutes before.", { place: "top" });
await clickOn(video, scheduleButton, { after: 0, leaving: true });
await page.waitForURL(/\/staff\/live-classes\/[0-9a-f-]{36}/, { timeout: 60_000 });
await settle(video, 1200);
await caption(video, "The weekly classes are scheduled. When one starts, she opens it from here.");

// ---------------------------------------------------------------- attendance of the welcome class
await clickOn(video, page.getByRole("link", { name: "Live classes" }).first(), { after: 0, leaving: true });
await settle(video, 900);
const past = page.getByRole("link", { name: /^Past/ }).or(page.getByRole("tab", { name: /^Past/ })).first();
await caption(video, "Earlier today she held a welcome class on Zoom. Its attendance comes from Zoom's participant list.");
await clickOn(video, past, { after: 0 });
await settle(video, 900);
const welcomeRow = page.getByRole("row", { name: new RegExp(WELCOME) }).first();
await pointAt(video, welcomeRow.getByText(WELCOME));
await clickOn(video, welcomeRow.getByRole("link", { name: "Open" }), { after: 0, leaving: true });
await page.waitForURL(/\/staff\/live-classes\/[0-9a-f-]{36}$/);
await settle(video, 1000);
const toAttendance = page.getByRole("link", { name: /Upload the participant list/ }).first();
await pointAt(video, toAttendance);
await caption(video, "The class has ended. Zoom gives no attendance to the portal by itself, so she opens Attendance.");
await clickOn(video, toAttendance, { after: 0, leaving: true });
await page.waitForURL(/\/attendance/);
await settle(video, 1000);
const uploadList = page.getByRole("button", { name: "Upload participant list" }).first();
await scrollToMiddle(video, uploadList);
await pointAt(video, uploadList);
await caption(video, "She downloads the participant list from Zoom as a CSV file and uploads it here.", { place: await placeFor(uploadList) });
await clickOn(video, uploadList, { after: 800 });
const sheet = page.getByRole("dialog", { name: "Upload the participant list" });
await sheet.locator('input[type="file"]').setInputFiles({ name: "zoom_participants_csc201_welcome.csv", mimeType: "text/csv", buffer: Buffer.from(`${zoomCsv.join("\n")}\n`) });
await page.waitForTimeout(900);
await caption(video, "Students join with their name and matric number, so each one is matched to the class list.", { place: "top" });
await clickOn(video, sheet.getByRole("button", { name: "Upload and match" }), { after: 0 });
await sheet.getByRole("button", { name: "Done" }).waitFor({ timeout: 60_000 });
await settle(video, 900);
await caption(video, "Five students joined. One name had no matric number.", { place: "top" });
await clickOn(video, sheet.getByRole("button", { name: "Done" }), { after: 900 });
const names = page.getByText(/^Names to check/).first();
await scrollToMiddle(video, names);
await pointAt(video, names);
await caption(video, "\"Tobi's phone\" was Tobiloba Ogunleye. Dr Bello says so, and the attendance counts it.", { place: await placeFor(names) });
await choose(page.getByLabel("This is").first(), /Tobiloba Ogunleye/);
const save = page.getByRole("button", { name: /^Save 1 match$/ });
await clickOn(video, save, { after: 1500 });
await settle(video, 900);
await page.evaluate(() => window.scrollTo({ top: 0, behavior: "smooth" }));
await page.waitForTimeout(800);
await caption(video, "Present means 30 minutes or more in the class. Babatunde missed it, so he is absent.");
await caption(video, "Each centre coordinator sees the attendance for their own students too.");
await clearCaption(video);

video.state.pointerHidden = true;
await showKitPage(video, "end", cardPage({ eyebrow: "Wesley University ODeL", title: "Next: 7. Study centre: dashboard, tutorials and check-in", sub: `${UNIVERSITY} · ODeL`, crestUrl }));
video.captions.push({ at: Date.now() - video.startedAt, text: "[End card] Next: 7. Study centre: dashboard, tutorials and check-in" });
await page.waitForTimeout(4000);

const result = await finishVideo(video, { heading: NAME });
await backstage.closeBackstage();
console.log(`\nSaved ${result.mp4} (${result.length})\nCaptions ${result.script}`);
