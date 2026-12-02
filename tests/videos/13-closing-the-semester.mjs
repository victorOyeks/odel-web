// Training video 13 · "Closing the semester and starting the next" (Prof. Olumide Akinwale, ODeL director; Adeola Okafor).
//
// Before a take: videos 1–12 are done (every 1st-semester result is published). Off camera, idempotent:
//   - a result change waits for the director: Dr Chinedu Okeke asks to correct Ifeoma Nwosu's MTH 201 exam score after a re-mark,
//     and the HOD has approved it, so the close checklist has one thing that must be done first;
//   - people signed in.
// The 1st semester's close cannot be undone: this take runs once, and only when the checks before it pass.
// The last part looks ahead: the 2nd semester is closed off camera (nobody has registered for it yet, so nothing stops it), as at
// the end of the 2nd semester, so the next-session wizard can be shown. The next session is NOT started. Nothing runs after this video.
// Run: ODEL_DEV_CODE=… ODEL_DEV_DEFAULT_PASSWORD=… bun tests/videos/13-closing-the-semester.mjs
//
// On camera: Sessions & semesters; the 1st semester's close checklist with the blocking result change; the director signs it off;
// Check again; what closing will do; the close with its confirm; Adeola's "semester closed" card; the 2nd semester opened (the fee is
// shown read-only and reaches students only now); Adeola's new fee card; the next-session wizard: dates, copy review, promotion preview.

import * as backstage from "./backstage.mjs";
import {
  DEMO, DRY, caption, cardPage, clearCaption, clickOn, cover, finishVideo, mask, placeFor, pointAt, scrollToMiddle, settle,
  showKitPage, startVideo, uncover,
} from "./kit.mjs";
import { ADEOLA, ADMIN, DIRECTOR, HOD, MATHS_LECTURER, STUDENTS } from "./story.mjs";

const NAME = "13 Closing the semester and starting the next";
const HEADING = "13. Closing the semester and starting the next";
const crestUrl = `${DEMO}/api/v1/public/logos/82c30238-cba1-4c3c-8896-02dbb783b0af/ede1cd0f888e.png`;
const PASSWORD = process.env.ODEL_DEV_DEFAULT_PASSWORD ?? "";
if (!PASSWORD) throw new Error("Set ODEL_DEV_DEFAULT_PASSWORD");
const IFEOMA = STUDENTS.find((s) => s.first === "Ifeoma");
const SESSION = "2026/2027";
const SEM1 = `${SESSION} · 1st semester`;
const SEM2 = `${SESSION} · 2nd semester`;
const lagosDate = (ms = Date.now()) => new Date(ms + 3600_000).toISOString().slice(0, 10);

// ---------------------------------------------------------------- off camera
const sessions = await backstage.must(DIRECTOR, "GET", "/academic/sessions");
const session = sessions.items.find((x) => x.name === SESSION);
const sem1 = session.semesters.find((x) => x.number === 1);
const sem2 = session.semesters.find((x) => x.number === 2);
if (sem1.status === "CLOSED") throw new Error("The 1st semester is already closed: this video can only be recorded once");

const lecturer = { ...MATHS_LECTURER, role: "Lecturer" };
const sheets = await backstage.must(ADMIN, "GET", "/results/sheets");
const mth = sheets.items.find((x) => x.course.code === "MTH 201");
const changes = await backstage.must(DIRECTOR, "GET", `/results/changes?semesterId=${sem1.id}`);
let change = (changes.items ?? []).find((x) => x.course?.code === "MTH 201" && x.student?.matricNumber === IFEOMA.matric && x.status !== "DECLINED");
if (!change) {
  const full = await backstage.must(lecturer, "GET", `/results/sheets/${mth.id}`);
  const row = full.rows.find((r) => r.matricNumber === IFEOMA.matric);
  change = await backstage.must(lecturer, "POST", `/results/sheets/${mth.id}/changes`, {
    studentId: row.studentId, part: "EXAM", newScore: Math.min(70, row.exam + 6),
    reason: "Question 4 was marked out of 10 instead of 15. The re-marked script adds 6 marks.", evidence: "Exam script, question 4, re-marked by Dr Okeke and checked by the HOD",
  });
}
if (change.status === "WAITING_HOD") change = await backstage.must(HOD, "POST", `/results/changes/${change.id}/approve`, {});
const moves = change.old.grade === change.new.grade ? `raises Ifeoma Nwosu's total from ${change.old.total} to ${change.new.total}` : `moves Ifeoma Nwosu from ${change.old.grade} to ${change.new.grade}`;
const check = await backstage.must(DIRECTOR, "GET", `/academic/semesters/${sem1.id}/close-check`);
const blocking = check.items.filter((i) => i.state === "BLOCKING");
console.log(`   close check: ${check.items.map((i) => `${i.key}:${i.state}(${i.count})`).join(" ")}`);
if (blocking.length !== 1 || blocking[0].key !== "approvals") throw new Error(`the checklist should block only on the result change: ${JSON.stringify(blocking).slice(0, 400)}`);
const settings = await backstage.must(ADMIN, "GET", "/fees/settings").catch(() => null);
const accountName = settings?.settlementAccount?.accountName ?? null; // masked on camera, never logged
const states = { director: await backstage.state(DIRECTOR), adeola: await backstage.state({ matric: ADEOLA.matric, password: PASSWORD }) };
if (process.env.SEED_ONLY || DRY) {
  console.log("seeded (no dry run past this point: the close cannot be undone)");
  await backstage.closeBackstage();
  process.exit(0);
}

// ---------------------------------------------------------------- on camera
const video = await startVideo({ name: NAME, storageState: states.director });
const page = video.page;
if (accountName) await mask(video, accountName, "Account name hidden");
async function as(who, card) {
  await cover(video, card);
  await page.waitForTimeout(2200);
  await video.context.clearCookies();
  await video.context.addCookies(states[who].cookies);
}

await showKitPage(video, "title", cardPage({ eyebrow: "Wesley University ODeL", title: HEADING, sub: "For the ODeL director, the ODeL office and students", crestUrl }));
video.captions.push({ at: 0, text: `[Title card] Wesley University ODeL · ${HEADING}` });
await page.waitForTimeout(4500);

// ---------------------------------------------------------------- the close checklist
await page.goto(`${DEMO}/staff/academic-setup/sessions`);
await page.getByRole("region", { name: `${SESSION} · this session` }).waitFor();
await settle(video, 1200);
await caption(video, "Results are published. Prof. Akinwale, the ODeL director, closes the 1st semester from Sessions & semesters.");
const closeLink = page.getByRole("region", { name: `${SESSION} · this session` }).getByRole("link", { name: "Close semester" });
await clickOn(video, closeLink, { after: 0, leaving: true });
await page.getByRole("heading", { name: `Close ${SEM1}`, level: 1 }).waitFor();
await settle(video, 1200);
await caption(video, "First, a checklist. Anything under Must be done before closing stops the close.");
const showList = page.getByText(/^Show the list/).first();
await scrollToMiddle(video, showList);
await clickOn(video, showList, { after: 700 });
const waiting = page.getByText("Result change requests").first();
await pointAt(video, waiting);
await caption(video, "One thing is waiting for him: a result change. Dr Okeke re-marked a student's MTH 201 script.", { place: await placeFor(waiting) });
await caption(video, "Warnings do not stop the close. They say what the close will do, like cancel classes planned after today.", { place: await placeFor(waiting) });
await clearCaption(video);
const results = page.getByRole("link", { name: "Results", exact: true }).first();
await pointAt(video, results);
await caption(video, "Result changes are signed off under Results, Change requests.", { place: await placeFor(results) });
await clickOn(video, results, { after: 0, leaving: true });
await page.waitForURL(/\/staff\/results/);
await settle(video, 900);
await clickOn(video, page.getByRole("link", { name: "Change requests" }).first(), { after: 0, leaving: true });
await page.waitForURL(/\/staff\/results\/changes/);
await settle(video, 1200);
const signOff = page.getByRole("button", { name: "Sign off" }).filter({ visible: true }).first();
await pointAt(video, signOff);
await caption(video, `He reads the reason and the evidence. The HOD has approved it. It ${moves}.`, { place: await placeFor(signOff) });
await clickOn(video, signOff, { after: 900 });
const signDialog = page.getByRole("dialog", { name: "Sign off this change?" });
await caption(video, "Signing off applies it at once: her GPA is worked out again and she gets an amended statement.", { place: "top" });
await clickOn(video, signDialog.getByRole("button", { name: "Sign off and apply" }), { after: 0 });
await signDialog.waitFor({ state: "hidden" });
await settle(video, 1200);
await clearCaption(video);

// ---------------------------------------------------------------- check again, preview, close
await page.goto(`${DEMO}/staff/academic-setup/sessions/semesters/${sem1.id}/close`);
await page.getByRole("heading", { name: `Close ${SEM1}`, level: 1 }).waitFor();
await settle(video, 900);
const again = page.getByRole("button", { name: "Check again" });
await clickOn(video, again, { after: 0 });
const closeButton = page.getByRole("button", { name: `Close ${SEM1}` });
await closeButton.and(page.locator(":enabled")).waitFor({ timeout: 30_000 });
await settle(video, 900);
await caption(video, "Check again: nothing must be done first now.");
const effects = page.getByText(/What closing will do/).first();
await scrollToMiddle(video, effects);
await pointAt(video, effects);
await caption(video, "What closing will do: registrations are frozen, failed courses become carry-overs, students and staff are told.", { place: await placeFor(effects) });
await caption(video, "Course content stays open to its students as a read-only archive.", { place: await placeFor(effects) });
await scrollToMiddle(video, closeButton);
await pointAt(video, closeButton);
await caption(video, "He closes the semester.", { place: await placeFor(closeButton) });
await clickOn(video, closeButton, { after: 900 });
const closeDialog = page.getByRole("dialog", { name: `Close ${SEM1}?` });
await caption(video, "Closing cannot be undone, so the confirm names the semester and asks him to tick a box.", { place: "top" });
await clickOn(video, closeDialog.getByRole("button", { name: "Close the semester" }), { after: 700 });
await clickOn(video, closeDialog.getByLabel("I understand that closing cannot be undone"), { after: 600 });
await clickOn(video, closeDialog.getByRole("button", { name: "Close the semester" }), { after: 0 });
await page.getByText(`${SEM1} is closed`).first().waitFor({ timeout: 60_000 });
await settle(video, 1200);
await caption(video, "Closed. The page lists what the close did, and the next step: open the 2nd semester.");
await clearCaption(video);

// ---------------------------------------------------------------- the students' semester card
await as("adeola", { icon: "🎓", title: "Adeola's Home", sub: "Every student is told by email and in the app" });
await page.goto(`${DEMO}/`);
await page.getByText(new RegExp(`${SEM1.replace("/", "\\/")} is closed`)).first().waitFor();
await settle(video, 1000);
await uncover(video);
await page.waitForTimeout(600);
const card = page.getByText(new RegExp(`${SEM1.replace("/", "\\/")} is closed`)).first();
await pointAt(video, card);
await caption(video, "Her Home shows the semester's close: her GPA and CGPA, her standing, and any carry-overs.");
await caption(video, "Her courses stay open to read, marked Archived.");
await clearCaption(video);

// ---------------------------------------------------------------- open the 2nd semester
await as("director", { icon: "🏛️", title: "Opening the 2nd semester", sub: "Prof. Olumide Akinwale, ODeL director" });
await page.goto(`${DEMO}/staff/academic-setup/sessions/semesters/${sem2.id}/open`);
await page.getByRole("heading", { name: `Open ${SEM2}`, level: 1 }).waitFor();
await settle(video, 1000);
await uncover(video);
await page.waitForTimeout(600);
await caption(video, "He checks the 2nd semester's dates and sets its registration window.");
const opens = page.getByLabel("Registration opens", { exact: true });
const closes = page.getByLabel("Registration closes", { exact: true });
await clickOn(video, opens, { after: 200 });
await opens.fill(lagosDate());
await clickOn(video, closes, { after: 200 });
await closes.fill("2027-03-29");
const fee = page.getByText(/₦15,000/).first();
await scrollToMiddle(video, fee);
await pointAt(video, fee);
await caption(video, "The fee is shown but cannot be changed here: the platform provider sets it.", { place: await placeFor(fee) });
const openButton = page.getByRole("button", { name: `Open ${SEM2}` });
await scrollToMiddle(video, openButton);
await clickOn(video, openButton, { after: 900 });
const openDialog = page.getByRole("dialog", { name: `Open ${SEM2}?` });
await caption(video, "The confirm says when registration opens. Students are told, with the fee.", { place: "top" });
await clickOn(video, openDialog.getByRole("button", { name: "Open the semester" }), { after: 0 });
await page.getByText(`${SEM2} is open`).first().waitFor({ timeout: 60_000 });
await settle(video, 1000);
await clearCaption(video);

await as("adeola", { icon: "🎓", title: "Adeola's Home again", sub: "The 2nd semester is open" });
await page.goto(`${DEMO}/`);
await settle(video, 1200);
await uncover(video);
await page.waitForTimeout(600);
const feeCard = page.getByRole("region", { name: /^Platform fee/ }).first();
await pointAt(video, feeCard);
await caption(video, "Only now does the 2nd semester's fee appear. She pays it, then registers, as in video 5.");
await clearCaption(video);

// ---------------------------------------------------------------- looking ahead: the next session
await cover(video, { icon: "📅", title: "Later: the end of the session", sub: "When the 2nd semester's results are out, it is closed the same way. On this practice site we close it now to show what comes next." });
await backstage.must(DIRECTOR, "POST", `/academic/semesters/${sem2.id}/close`, { confirm: true });
await video.context.clearCookies();
await video.context.addCookies(states.director.cookies);
await page.goto(`${DEMO}/staff/academic-setup/sessions/next`);
await page.getByRole("heading", { name: /^Start \d{4}\/\d{4}$/, level: 1 }).waitFor();
await settle(video, 800);
await page.waitForTimeout(3500);
await uncover(video);
await page.waitForTimeout(600);
await caption(video, "With both semesters closed, the director starts the next session in four steps. First, its dates.");
const save = page.getByRole("button", { name: /Save draft and continue|Save and continue/ });
await scrollToMiddle(video, save);
await pointAt(video, save);
await caption(video, "Nothing changes for students until the last step.", { place: await placeFor(save) });
await clickOn(video, save, { after: 0 });
await page.waitForURL(/step=copy/, { timeout: 60_000 });
await page.getByText("Courses carried over").first().waitFor();
await settle(video, 1200);
await caption(video, "Step 2, the copy review: the courses, staff and centres carried over, and anything that needs attention.");
await clickOn(video, page.getByRole("link", { name: "Continue to promotion" }), { after: 0, leaving: true });
await page.getByRole("heading", { name: /Exceptions/ }).waitFor({ timeout: 60_000 });
await settle(video, 1200);
await caption(video, "Step 3, the promotion preview: who moves up a level, who stays, who graduates, worked out from the results.");
const exceptions = page.getByRole("heading", { name: /Exceptions/ });
await scrollToMiddle(video, exceptions);
await pointAt(video, exceptions);
await caption(video, "Students who do not simply move up are listed first, with the reason.", { place: await placeFor(exceptions) });
await caption(video, "Step 4 confirms the start. The ODeL office then has 24 hours to undo the promotion if something is wrong.");
await clearCaption(video);

video.state.pointerHidden = true;
await showKitPage(video, "end", cardPage({ eyebrow: "Wesley University ODeL", title: "This is the end of the series", sub: "Thank you for watching · Wesley University, Ondo · ODeL", crestUrl }));
video.captions.push({ at: Date.now() - video.startedAt, text: "[End card] This is the end of the series" });
await page.waitForTimeout(4500);

const result = await finishVideo(video, { heading: NAME });
await backstage.closeBackstage();
console.log(`\nSaved ${result.mp4} (${result.length})\nCaptions ${result.script}`);
