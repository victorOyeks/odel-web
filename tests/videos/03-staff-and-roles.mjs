// Training video 3 · "Inviting staff and giving roles" (the ODeL admin, then a lecturer's first sign-in).
//
// Before a take: video 2's academic setup is in place and no staff but the first admin exist (reset-staff.sh for a retake).
// Run: ODEL_DEV_CODE=… bun tests/videos/03-staff-and-roles.mjs
//
// On camera: Dr Funmi Bello invited by hand; the other staff from one CSV file; a person's roles; Staffing for CSC 201
// (lecturer, a facilitator per centre, the exam officer) and the Lagos (Ikeja) coordinator; Dr Bello's first sign-in.
// Off camera, while a card says so: the other courses get their lecturers (the same dialog, through the API).
// Cut as in video 1: the Google stand-in and the two-step set-up page are covered by cards; the QR code, key and backup codes
// are masked; the code typed is a real authenticator code from the set-up's secret (kept in memory only).

import * as backstage from "./backstage.mjs";
import {
  DEMO, caption, cardPage, clearCaption, clickOn, cover, finishVideo, inboxPage, latestEmailHtml, latestEmailSubject, placeFor,
  pointAt, scrollToMiddle, settle, showKitPage, startVideo, syncOverlay, totpCode, typeInto, uncover,
} from "./kit.mjs";
import { ADMIN, COORDINATOR, EXAM_OFFICER, FACILITATOR, HOD, IKEJA, AKURE, INVITED_BY_CSV, LECTURER, TEACHES, UNIVERSITY } from "./story.mjs";

const NAME = "03 Inviting staff and giving roles";
const HEADING = "3. Inviting staff and giving roles";
const crestUrl = `${DEMO}/api/v1/public/logos/82c30238-cba1-4c3c-8896-02dbb783b0af/ede1cd0f888e.png`;

// ---------------------------------------------------------------- off camera
const people = (await backstage.must(ADMIN, "GET", "/people?size=100")).items;
if (people.length > 1) throw new Error("staff other than the first admin exist: run reset-staff.sh first");
const structure = await backstage.must(ADMIN, "GET", "/academic/structure");
const departmentName = (code) => structure.faculties.flatMap((f) => f.departments).find((d) => d.code === code).name;
const storageState = await backstage.state(ADMIN);

// ---------------------------------------------------------------- on camera
const video = await startVideo({ name: NAME, storageState });
const page = video.page;
const csvFile = (name, rows) => ({ name, mimeType: "text/csv", buffer: Buffer.from(`${rows.join("\n")}\n`) });
let mfaSecret = null;
page.on("response", async (response) => {
  if (response.request().method() === "POST" && response.url().endsWith("/api/v1/auth/mfa/setup") && response.ok()) {
    mfaSecret = (await response.json()).secret;
  }
});

async function choose(box, option) {
  await clickOn(video, box, { after: 500 });
  await clickOn(video, page.getByRole("listbox").getByRole("option", { name: option }).first(), { after: 500 });
}

await showKitPage(video, "title", cardPage({ eyebrow: "Wesley University ODeL", title: HEADING, sub: "For the ODeL admin, and each new staff member", crestUrl }));
video.captions.push({ at: 0, text: `[Title card] Wesley University ODeL · ${HEADING}` });
await page.waitForTimeout(4500);

await page.goto(`${DEMO}/staff/setup`);
await settle(video);
await caption(video, "With the academic setup done, Mrs Adebayo invites the staff who will run ODeL with her.");
const peopleStep = page.getByRole("link", { name: /People and roles/ }).first();
await scrollToMiddle(video, peopleStep);
await pointAt(video, peopleStep);
await caption(video, "Step 5 of the checklist: People and roles.", { place: await placeFor(peopleStep) });
await clickOn(video, peopleStep, { after: 0, leaving: true });
await page.waitForURL(/\/staff\/people/);
await settle(video);

// ---------------------------------------------------------------- one invitation by hand
const invite = page.getByRole("button", { name: "Invite staff" }).first();
await pointAt(video, invite);
await caption(video, "First she invites Dr Funmi Bello, who lectures CSC 201, by hand.");
await clickOn(video, invite, { after: 700 });
const form = page.getByRole("dialog", { name: "Invite a staff member" });
await typeInto(video, form.getByLabel("Full name"), LECTURER.name, { delay: 80 });
await typeInto(video, form.getByLabel("Work email"), LECTURER.email, { delay: 60 });
await caption(video, "Her work email must be a Wesley address. She signs in with it through the university's Google.");
const lecturerChip = form.getByRole("button", { name: "Lecturer", exact: true });
await pointAt(video, lecturerChip);
await caption(video, "She gives her the Lecturer role. A role decides what a person sees and may do.");
await clickOn(video, lecturerChip, { after: 700 });
await caption(video, "A role also says where it applies. Dr Bello lectures in the Department of Computer Science.");
await choose(form.getByLabel("Department", { exact: true }), departmentName("CSC"));
const send = form.getByRole("button", { name: "Send invite" });
await pointAt(video, send);
await caption(video, "She sends the invitation. Dr Bello gets it by email.", { place: "top" });
await clickOn(video, send, { after: 0 });
await form.waitFor({ state: "hidden" });
await settle(video, 1200);

// ---------------------------------------------------------------- the rest from one CSV file
const bulk = page.getByRole("button", { name: "Bulk invite (CSV)" }).first();
await pointAt(video, bulk);
await caption(video, "The other eleven staff come from one CSV file: name, email, role and where the role applies.");
await clickOn(video, bulk, { after: 700 });
const bulkDialog = page.getByRole("dialog", { name: "Invite staff from a CSV file" });
await bulkDialog.waitFor();
await page.waitForTimeout(600);
const rows = ["full_name,email,role,scope_type,scope_code", ...INVITED_BY_CSV.map((x) => `${x.name},${x.email},${x.role},${x.scopeType},${x.scopeCode}`)];
await caption(video, "They include the ODeL director, the head of department, the dean, the exam officer and the Akure coordinator.");
await bulkDialog.getByLabel("Choose a CSV file").setInputFiles(csvFile("wesley_odel_staff.csv", rows));
const importButton = bulkDialog.getByRole("button", { name: /^Import( the rest)?$/ });
await importButton.waitFor({ timeout: 60_000 });
await page.waitForTimeout(800);
await pointAt(video, bulkDialog.getByText("Every row is ready"));
await caption(video, "Every row is checked first. All are ready, so she sends the invitations.");
await clickOn(video, importButton, { after: 0 });
await bulkDialog.getByRole("button", { name: "Done" }).waitFor({ timeout: 60_000 });
await page.waitForTimeout(1200);
await clickOn(video, bulkDialog.getByRole("button", { name: "Done" }), { after: 0 });
await bulkDialog.waitFor({ state: "hidden" });
await page.reload();
await settle(video, 900);
await caption(video, "Everyone is listed as Invited until their first sign-in.");

// a person's roles
const hodRow = page.getByRole("button", { name: HOD.name }).first();
await pointAt(video, hodRow);
await caption(video, "She opens a person to see their roles, for example Prof. Kehinde Adeyemi.");
await clickOn(video, hodRow, { after: 1200 });
const personSheet = page.getByRole("dialog", { name: HOD.name });
await personSheet.waitFor();
await settle(video, 600);
await caption(video, "He is Head of the Computer Science department. Edit roles adds a role or changes where it applies.");
const editRoles = personSheet.getByRole("button", { name: /Edit roles/ }).first();
if (await editRoles.isVisible().catch(() => false)) await pointAt(video, editRoles);
await caption(video, "One person may hold more than one role. They then choose which role to work in when they sign in.");
await page.keyboard.press("Escape");
await page.waitForTimeout(800);

// ---------------------------------------------------------------- Staffing
const setupLink = page.getByRole("link", { name: "Setup checklist" }).first();
await clickOn(video, setupLink, { after: 0, leaving: true });
await page.waitForURL(/\/staff\/setup/);
await settle(video);
const staffingStep = page.getByRole("link", { name: /Assign staff to courses and centres/ }).first();
await scrollToMiddle(video, staffingStep);
await pointAt(video, staffingStep);
await caption(video, "Step 6, Staffing: who teaches each course this session, and who runs each centre.", { place: await placeFor(staffingStep) });
await clickOn(video, staffingStep, { after: 0, leaving: true });
await page.waitForURL(/academic-setup\/staffing/);
await settle(video);
const assign201 = page.getByRole("button", { name: /(Assign|Edit) staff for CSC 201/ });
await pointAt(video, assign201);
await caption(video, "She starts with CSC 201, Computer Programming I.");
await clickOn(video, assign201, { after: 900 });
const who = page.getByRole("dialog", { name: /Who teaches CSC 201/ });
await who.waitFor();
await page.waitForTimeout(800);
await caption(video, "Dr Bello is the lecturer. She writes the course content and the assessments.");
await choose(who.getByLabel("Lecturer"), /Funmi Bello/);
await caption(video, "A facilitator runs the tutorials at each centre. Mr Dele Ojo takes both Akure and Ikeja.");
await choose(who.getByLabel(new RegExp(`^${AKURE.name}`)), /Dele Ojo/);
await choose(who.getByLabel(new RegExp(`^${IKEJA.name.replace(/[()]/g, "\\$&")}`)), /Dele Ojo/);
await caption(video, "Mr Kayode Ojo is the exam officer. He sets up the course's exam.");
await choose(who.getByLabel("Exam officer"), /Kayode Ojo/);
const notify = who.getByText("Email them that they have been assigned");
await pointAt(video, notify);
await caption(video, "Each of them gets an email saying what they have been given.", { place: "top" });
await clickOn(video, who.getByRole("button", { name: "Save" }), { after: 0 });
await page.getByText("Saved who teaches CSC 201.").waitFor();
await settle(video, 900);

// the other courses, the same way (off camera, while a card says so)
await cover(video, { icon: "📋", title: "She gives every other course its lecturer the same way", sub: "Dr Bello's other CSC courses, and the Mathematics, General Studies and Accounting lecturers" });
const staffing = await backstage.must(ADMIN, "GET", "/academic/staffing");
const byEmail = Object.fromEntries((await backstage.must(ADMIN, "GET", "/people?size=100")).items.map((x) => [x.email.toLowerCase(), x.id]));
for (const row of staffing.courses) {
  if (row.lecturer) continue;
  const lecturer = TEACHES[row.course.code];
  await backstage.must(ADMIN, "PUT", `/academic/staffing/courses/${row.course.id}`, {
    sessionId: null, lecturerId: byEmail[lecturer.email], facilitators: [], examOfficerId: byEmail[EXAM_OFFICER.email], notify: true,
  });
}
await page.waitForTimeout(3500);
await page.reload();
await settle(video, 300);
await uncover(video);
await page.waitForTimeout(600);
await caption(video, "Now every course has a lecturer.");

// centres
const centresTab = page.getByRole("link", { name: /^Centres \(/ });
await pointAt(video, centresTab);
await caption(video, "Then the centres. Each centre has one coordinator, who looks after its students.");
await clickOn(video, centresTab, { after: 0, leaving: true });
await settle(video, 900);
await pointAt(video, page.getByText(COORDINATOR.name).first());
await caption(video, "Mrs Bisi Ade already coordinates Akure: the CSV file gave her that role.");
const ikejaButton = page.getByRole("button", { name: /(Assign|Edit) coordinator for Lagos \(Ikeja\) Study Centre/ });
await pointAt(video, ikejaButton);
await caption(video, "She also takes Lagos (Ikeja).");
await clickOn(video, ikejaButton, { after: 900 });
const coordDialog = page.getByRole("dialog", { name: `Coordinator for ${IKEJA.name}` });
await coordDialog.waitFor();
await choose(coordDialog.getByLabel("Coordinator"), /Bisi Ade/);
await page.waitForTimeout(1200);
await caption(video, "The page warns that she will coordinate both centres. That is what Wesley wants.", { place: "top" });
await clickOn(video, coordDialog.getByRole("button", { name: "Save" }), { after: 0 });
await page.getByText(`Saved the coordinator for ${IKEJA.name}.`).waitFor();
await settle(video, 900);
await caption(video, "Every course and centre is now staffed. The checklist ticks steps 5 and 6.");
await clearCaption(video);

// ---------------------------------------------------------------- Dr Bello's first sign-in
await cover(video, { icon: "✉️", title: "Meanwhile, Dr Funmi Bello opens her invitation", sub: "Her first sign-in to the staff portal" });
await page.waitForTimeout(3000);
await video.context.clearCookies();
const subject = latestEmailSubject(LECTURER.email, "invited");
const html = latestEmailHtml(LECTURER.email, "invited");
video.state.cover = null;
video.state.pointerHidden = false;
await showKitPage(video, "inbox-bello", inboxPage({ to: LECTURER.email, initials: "FB", from: `${UNIVERSITY} ODeL`, subject, html }));
await uncover(video);
await caption(video, "Dr Bello's invitation says she signs in with her Wesley Google account.");
const signInLink = page.frameLocator("iframe").getByRole("link").first();
await pointAt(video, signInLink);
await caption(video, "She opens the link in the email.");
await clickOn(video, signInLink, { after: 300, leaving: true });
await page.waitForURL(/\/staff\/sign-in/);
await settle(video);
const google = page.getByRole("link", { name: "Continue with university Google account" });
await pointAt(video, google);
await caption(video, "She continues with her university Google account.");
// The card goes up before the click, so the dev site's Google stand-in page is never painted.
await cover(video, { icon: "🔑", title: "Google asks which account to use", sub: "She chooses her @wesleyuni.edu.ng work account", note: "Google sign-in (shown as a card)" });
await page.waitForTimeout(400);
await google.click();
await page.waitForURL(/auth\/dev\/google/);
await syncOverlay(video);
await clearCaption(video);
await page.waitForTimeout(3000);
await page.getByRole("button", { name: /Funmi Bello/ }).click();
await page.waitForURL(/sign-in\/set-up/);
await cover(video, { icon: "📱", title: "Scan the QR code with your authenticator app", sub: "Every staff member sets up two-step sign-in the first time, as Mrs Adebayo did" });
await settle(video, 300);
await caption(video, "Like every staff member, she sets up two-step sign-in the first time. We hide the QR code.");
await uncover(video);
await page.getByRole("button", { name: "Turn on two-step sign-in" }).waitFor();
await caption(video, "She types the 6-digit code from her app and turns two-step sign-in on.");
if (!mfaSecret) throw new Error("the two-step set-up did not return a secret");
await typeInto(video, page.locator('input[inputmode="numeric"]').first(), await totpCode(mfaSecret), { delay: 200 });
await clickOn(video, page.getByRole("button", { name: "Turn on two-step sign-in" }), { after: 0 });
await page.getByRole("button", { name: /saved them/ }).waitFor();
await settle(video, 500);
await caption(video, "She keeps her backup codes somewhere safe. They are hidden here.");
const continueButton = page.getByRole("button", { name: /saved them/ });
await clickOn(video, continueButton, { after: 0, leaving: true });
mfaSecret = null;
await page.waitForURL((url) => url.pathname.startsWith("/staff") && !url.pathname.startsWith("/staff/sign-in"));
await settle(video, 1200);
await caption(video, "She lands on her own home page. As a lecturer her menu shows teaching, not the admin's set-up pages.");
const myCourses = page.getByRole("link", { name: "My courses" }).first();
await pointAt(video, myCourses);
await caption(video, "She opens My courses.");
await clickOn(video, myCourses, { after: 0, leaving: true });
await page.waitForURL(/\/staff\/teaching/);
await settle(video, 1200);
await caption(video, "Here are the three courses she teaches this semester. Video 6 shows how she fills them with content.");
await clearCaption(video);

video.state.pointerHidden = true;
await showKitPage(video, "end", cardPage({ eyebrow: "Wesley University ODeL", title: "Next: 4. Bringing in students", sub: `${UNIVERSITY} · ODeL staff portal`, crestUrl }));
video.captions.push({ at: Date.now() - video.startedAt, text: "[End card] Next: 4. Bringing in students" });
await page.waitForTimeout(4000);

const result = await finishVideo(video, { heading: NAME });
await backstage.closeBackstage();
console.log(`\nSaved ${result.mp4} (${result.length})\nCaptions ${result.script}`);
