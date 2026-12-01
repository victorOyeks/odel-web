// Training video 4 · "Bringing in students" (the ODeL admin, then a student, Adeola Okafor).
//
// Before a take: videos 2 and 3 are done (session, programmes, both centres, staffing) and no students exist yet.
// Run: ODEL_DEV_CODE=… ODEL_DEV_DEFAULT_PASSWORD=… bun tests/videos/04-students.mjs
//
// On camera: the portal CSV imported with one bad row (a wrong centre code), the fixed file uploaded again, then imported;
// the students list; welcome emails sent; Adeola's welcome email in a plain inbox frame; she activates her account (the
// emailed 6-digit code is shown on a card, read from the dev email log), sets her password, accepts the privacy notice,
// checks her details, signs out and signs in again with her matric number and password; her Home.

import * as backstage from "./backstage.mjs";
import {
  DEMO, caption, cardPage, clearCaption, clickOn, cover, finishVideo, inboxPage, latestEmailHtml, latestEmailSubject, placeFor,
  pointAt, scrollToMiddle, settle, showKitPage, startVideo, typeInto, uncover,
} from "./kit.mjs";
import { ADEOLA, ADMIN, STUDENTS, UNIVERSITY } from "./story.mjs";

const NAME = "04 Bringing in students";
const HEADING = "4. Bringing in students";
const crestUrl = `${DEMO}/api/v1/public/logos/82c30238-cba1-4c3c-8896-02dbb783b0af/ede1cd0f888e.png`;
const PASSWORD = process.env.ODEL_DEV_DEFAULT_PASSWORD ?? "";
if (!PASSWORD) throw new Error("Set ODEL_DEV_DEFAULT_PASSWORD (the password the student sets, typed into a masked box)");

// ---------------------------------------------------------------- off camera
const existing = await backstage.must(ADMIN, "GET", "/students?size=5");
if ((existing.items ?? []).length) throw new Error("students already exist on the demo university");
const storageState = await backstage.state(ADMIN);

const header = "matric_number,surname,first_name,other_names,programme_code,level,study_centre,email,phone";
const row = (x, i, centre = x.centre) => `${x.matric},${x.surname},${x.first},,${x.programme},200,${centre},${x.email},0803 610 ${String(2101 + i)}`;
const BAD = STUDENTS[5]; // Babatunde Fashola: the portal export wrote his centre as LAG instead of IKJ
const firstFile = [header, ...STUDENTS.map((x, i) => row(x, i, x === BAD ? "LAG" : x.centre))];
const fixedFile = [header, ...STUDENTS.map((x, i) => row(x, i))];
const csvFile = (name, rows) => ({ name, mimeType: "text/csv", buffer: Buffer.from(`${rows.join("\n")}\n`) });

// ---------------------------------------------------------------- on camera
const video = await startVideo({ name: NAME, storageState });
const page = video.page;

await showKitPage(video, "title", cardPage({ eyebrow: "Wesley University ODeL", title: HEADING, sub: "For the ODeL admin, and each new student", crestUrl }));
video.captions.push({ at: 0, text: `[Title card] Wesley University ODeL · ${HEADING}` });
await page.waitForTimeout(4500);

await page.goto(`${DEMO}/staff/setup`);
await settle(video);
const importStep = page.getByRole("link", { name: /Import students/ }).first();
await scrollToMiddle(video, importStep);
await pointAt(video, importStep);
await caption(video, "Step 8: Mrs Adebayo brings in the admitted ODeL students from the university portal.", { place: await placeFor(importStep) });
await clickOn(video, importStep, { after: 0, leaving: true });
await page.waitForURL(/students\/import/);
await settle(video);
await caption(video, "The portal exports the admitted students as a CSV file: matric number, name, programme, level, centre and email.");
await caption(video, "She chooses the file. It is checked first; nothing is saved yet.");
await page.getByLabel("Choose the portal CSV file").setInputFiles(csvFile("portal_odel_admitted_2025.csv", firstFile));
await page.getByRole("heading", { name: "Check before importing" }).waitFor({ timeout: 60_000 });
await settle(video, 900);
await pointAt(video, page.getByText("Errors to fix").first());
await caption(video, "Seven rows are ready. One has an error.");
const problemRow = page.getByRole("cell", { name: /LAG/ }).first();
await scrollToMiddle(video, problemRow);
await pointAt(video, problemRow);
await caption(video, "Babatunde Fashola's centre is written LAG. The Lagos (Ikeja) centre's code is IKJ.", { place: await placeFor(problemRow) });
await caption(video, "She corrects the code in the file and uploads the fixed file.", { place: await placeFor(problemRow) });
await page.evaluate(() => window.scrollTo({ top: 0, behavior: "smooth" }));
await page.waitForTimeout(700);
await pointAt(video, page.getByRole("button", { name: "Upload a fixed file" }));
await page.getByLabel("Choose the portal CSV file").setInputFiles(csvFile("portal_odel_admitted_2025_fixed.csv", fixedFile));
await page.getByText("Every row is ready").waitFor({ timeout: 60_000 });
await settle(video, 900);
const importButton = page.getByRole("button", { name: /^Import 8 valid rows$/ });
await pointAt(video, importButton);
await caption(video, "Now all eight rows are ready. She imports them.");
await clickOn(video, importButton, { after: 0 });
await page.getByRole("heading", { name: "Students imported" }).waitFor({ timeout: 60_000 });
await settle(video, 900);
await caption(video, "Eight students are imported. No email has gone out yet.");

const seeStudents = page.getByRole("link", { name: "See students" });
await clickOn(video, seeStudents, { after: 0, leaving: true });
await page.waitForURL(/\/staff\/students/);
await settle(video);
await caption(video, "The students list shows each one's programme, level and study centre. They have not activated yet.");

// ---------------------------------------------------------------- welcome emails
await clickOn(video, page.getByRole("link", { name: "Setup checklist" }).first(), { after: 0, leaving: true });
await page.waitForURL(/\/staff\/setup/);
await settle(video);
const welcomeStep = page.getByRole("link", { name: /Send welcome messages/ }).first();
await scrollToMiddle(video, welcomeStep);
await pointAt(video, welcomeStep);
await caption(video, "Step 9: welcome emails, so each student can activate their account.", { place: await placeFor(welcomeStep) });
await clickOn(video, welcomeStep, { after: 0, leaving: true });
await page.waitForURL(/students\/welcome/);
await settle(video);
const preview = page.getByRole("article", { name: "Email preview" });
await scrollToMiddle(video, preview);
await pointAt(video, preview);
await caption(video, "This is the email they get, with a link to activate their account.", { place: await placeFor(preview) });
await page.evaluate(() => window.scrollTo({ top: 0, behavior: "smooth" }));
await page.waitForTimeout(700);
const sendTo = page.getByRole("button", { name: /^Send to 8 students$/ });
await pointAt(video, sendTo);
await caption(video, "She sends it to all eight students.");
await clickOn(video, sendTo, { after: 800 });
const sendNow = page.getByRole("button", { name: "Send now" });
await clickOn(video, sendNow, { after: 0 });
const report = page.getByRole("dialog", { name: "Welcome messages sent" });
await report.waitFor({ timeout: 180_000 });
await settle(video, 700);
await caption(video, "The report lists anyone the email did not reach, so the centre can follow up.");
await caption(video, "On this practice site emails are only recorded, never sent, so all eight show here. On the live site they go out.");
await page.keyboard.press("Escape");
await page.waitForTimeout(600);
await clearCaption(video);

// ---------------------------------------------------------------- Adeola activates her account
await cover(video, { icon: "🎓", title: "Adeola Okafor, a 200-level Computer Science student at Akure", sub: "She opens her welcome email" });
await page.waitForTimeout(3000);
await video.context.clearCookies();
const subject = latestEmailSubject(ADEOLA.email, "activate");
const html = latestEmailHtml(ADEOLA.email, "activate");
video.state.cover = null;
video.state.pointerHidden = false;
await showKitPage(video, "inbox-adeola", inboxPage({ to: ADEOLA.email, initials: "AO", from: `${UNIVERSITY} ODeL`, subject, html,
  others: [["Mon", "Akure Study Centre", "Tutorial timetable, first semester"], ["Fri", "Student Affairs", "Hostel and ID card notice"]] }));
await uncover(video);
await caption(video, "Adeola's welcome email gives her matric number and a link to activate her account.");
const activateLink = page.frameLocator("iframe").getByRole("link").first();
await pointAt(video, activateLink);
await caption(video, "She opens the link.");
const activateHref = await activateLink.getAttribute("href");
await clickOn(video, activateLink, { after: 300, leaving: true });
try {
  await page.waitForURL(/activate/, { timeout: 6000 });
} catch {
  console.log(`   (the click did not leave the inbox frame: ${new URL(page.url()).pathname}; opening the link's address)`);
  await page.screenshot({ path: `${process.env.TMPDIR ?? "/tmp"}/v4-link-click.png` });
  await page.goto(activateHref.replace(/&amp;/g, "&"));
}
await settle(video);
const sendCode = page.getByRole("button", { name: "Send my code" });
await pointAt(video, sendCode);
await caption(video, "To prove the account is hers, the portal emails her a 6-digit code.");
const asked = Date.now();
await clickOn(video, sendCode, { after: 0 });
await page.getByRole("heading", { name: "Enter the 6-digit code" }).waitFor();
let code = null;
for (let i = 0; i < 30 && !code; i++) {
  const s = latestEmailSubject(ADEOLA.email, "activation code");
  code = (s.match(/\b(\d{6})\b/) ?? [])[1] ?? null;
  if (code && i === 0 && Date.now() - asked < 1500) code = null; // wait for the new one
  if (!code) await page.waitForTimeout(2000);
}
if (!code) throw new Error("no activation code email");
await cover(video, { icon: "✉️", title: `Her email: "Your activation code is ${code}"`, sub: "The code works once, for a few minutes", note: "The activation code email (shown as a card)" });
await page.waitForTimeout(3500);
await uncover(video);
await typeInto(video, page.locator('input[inputmode="numeric"]').first(), code, { delay: 220 });
await clickOn(video, page.getByRole("button", { name: "Verify" }), { after: 0 });
await page.getByRole("heading", { name: "Create a password" }).waitFor();
await settle(video, 600);
await caption(video, "She creates her own password. It is hidden as she types.");
await typeInto(video, page.getByLabel("New password", { exact: true }), PASSWORD, { delay: 130 });
await typeInto(video, page.getByLabel("Confirm password", { exact: true }), PASSWORD, { delay: 130 });
await clickOn(video, page.getByRole("button", { name: "Continue" }), { after: 0 });
const consent = page.getByLabel("I have read and accept the privacy notice");
await consent.waitFor();
await settle(video, 600);
await caption(video, "She reads how Wesley uses her data, and accepts the privacy notice.");
await clickOn(video, consent, { after: 500 });
await clickOn(video, page.getByRole("button", { name: "Accept and continue" }), { after: 0 });
await page.getByRole("heading", { name: "Check your details" }).waitFor();
await settle(video, 700);
await caption(video, "She checks the details the university holds: programme, level, centre, phone.");
await caption(video, "If something is wrong, she asks for a correction later from her profile.");
const save = page.getByRole("button", { name: "Save and go to my dashboard" });
await pointAt(video, save);
await clickOn(video, save, { after: 0, leaving: true });
await page.waitForURL((u) => !/activate|welcome/.test(u.pathname));
await settle(video, 1200);
await caption(video, "Her account is active. Next time she signs in with her matric number and password.");

// sign out, then sign in again
const signOut = page.getByRole("button", { name: "Sign out" }).filter({ visible: true }).first();
await scrollToMiddle(video, signOut);
await clickOn(video, signOut, { after: 600 });
await clickOn(video, page.getByRole("dialog").getByRole("button", { name: "Sign out" }), { after: 0, leaving: true });
await page.waitForURL(/sign-in/);
await settle(video);
await caption(video, "This is the student sign-in page. She types her matric number and her password.");
await typeInto(video, page.getByLabel("Matric number or email"), ADEOLA.matric, { delay: 100 });
await typeInto(video, page.getByLabel("Password", { exact: true }), PASSWORD, { delay: 120 });
await clickOn(video, page.getByRole("button", { name: "Sign in" }), { after: 0, leaving: true });
await page.waitForURL((u) => !u.pathname.startsWith("/sign-in"));
await settle(video, 1500);

// her Home
await caption(video, "Her Home shows what to do next. This semester starts with paying the platform fee.");
const nav = page.getByRole("navigation").first();
await pointAt(video, nav);
await caption(video, "The menu leads to her courses, classes, assessments, exams, results and payments.");
await caption(video, "She can also use the portal on her phone, with the same matric number and password.");
await clearCaption(video);

video.state.pointerHidden = true;
await showKitPage(video, "end", cardPage({ eyebrow: "Wesley University ODeL", title: "Next: 5. Paying the fee and registering courses", sub: `${UNIVERSITY} · ODeL student portal`, crestUrl }));
video.captions.push({ at: Date.now() - video.startedAt, text: "[End card] Next: 5. Paying the fee and registering courses" });
await page.waitForTimeout(4000);

const result = await finishVideo(video, { heading: NAME });
await backstage.closeBackstage();
console.log(`\nSaved ${result.mp4} (${result.length})\nCaptions ${result.script}`);
