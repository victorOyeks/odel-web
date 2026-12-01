// Training video 7 · "Study centre: dashboard, tutorials and check-in" (the coordinator, Mrs Bisi Ade, and students).
//
// Before a take: videos 2 to 6 are done (Akure has four registered students, Ikeja two unpaid ones). Off camera: Mrs Ade,
// Adeola Okafor and Zainab Musa are signed in. The tutorial is added on camera and starts within the hour (check-in opens up
// to 60 minutes before the start).
// Run: ODEL_DEV_CODE=… ODEL_DEV_DEFAULT_PASSWORD=… bun tests/videos/07-study-centre.mjs
//
// On camera: the centre dashboard; the students list; a message to the students who have not paid (no one is inactive yet
// this early in the semester, and the caption says so); a computer out of service and back; a CSC 201 tutorial; check-in by
// QR on the projector, Adeola checking in by the QR's link on her phone (390 × 844) and Zainab typing the code; the register.

import * as backstage from "./backstage.mjs";
import {
  DEMO, caption, cardPage, clearCaption, clickOn, cover, finishVideo, phonePage, placeFor, pointAt, scrollToMiddle, settle, showKitPage,
  startVideo, typeInto, uncover,
} from "./kit.mjs";
import { ADEOLA, COORDINATOR, STUDENTS, UNIVERSITY } from "./story.mjs";

const NAME = "07 Study centre - dashboard, tutorials and check-in"; // no colon: Finder shows a colon in a file name as a slash
const HEADING = "7. Study centre: dashboard, tutorials and check-in";
const crestUrl = `${DEMO}/api/v1/public/logos/82c30238-cba1-4c3c-8896-02dbb783b0af/ede1cd0f888e.png`;
const PASSWORD = process.env.ODEL_DEV_DEFAULT_PASSWORD ?? "";
if (!PASSWORD) throw new Error("Set ODEL_DEV_DEFAULT_PASSWORD");
const ZAINAB = STUDENTS.find((x) => x.first === "Zainab");
const TUTORIAL = "CSC 201 tutorial: your first program";

const lagos = (ms = Date.now()) => new Date(ms + 3600_000).toISOString();
const startMs = Math.ceil((Date.now() + 25 * 60_000) / 900_000) * 900_000; // the next quarter hour at least 25 minutes away
const start = lagos(startMs);
const end = lagos(startMs + 60 * 60_000);

// ---------------------------------------------------------------- off camera
const coordinatorState = await backstage.state({ email: COORDINATOR.email });
const adeolaState = await backstage.state({ matric: ADEOLA.matric, password: PASSWORD });
const zainabState = await backstage.state({ matric: ZAINAB.matric, password: PASSWORD });

// ---------------------------------------------------------------- on camera
const video = await startVideo({ name: NAME, storageState: coordinatorState });
const page = video.page;
async function becomes(state) {
  await video.context.clearCookies();
  await video.context.addCookies(state.cookies);
}
async function choose(box, option) {
  await clickOn(video, box, { after: 500 });
  await clickOn(video, page.getByRole("listbox").getByRole("option", { name: option }).first(), { after: 500 });
}
async function fillAt(box, value) {
  await pointAt(video, box, { pause: 250 });
  await box.fill(value);
  await page.waitForTimeout(450);
}

await showKitPage(video, "title", cardPage({ eyebrow: "Wesley University ODeL", title: HEADING, sub: "For centre coordinators, and the students at their centres", crestUrl }));
video.captions.push({ at: 0, text: `[Title card] Wesley University ODeL · ${HEADING}` });
await page.waitForTimeout(4500);

// ---------------------------------------------------------------- dashboard
await page.goto(`${DEMO}/staff/centre`);
await settle(video, 1200);
await caption(video, "Mrs Bisi Ade coordinates the Akure and Lagos (Ikeja) centres. Her dashboard shows one centre at a time.");
const centreSwitch = page.getByRole("button", { name: "Choose a centre" }).first();
await pointAt(video, centreSwitch);
await caption(video, "She switches centre here.");
const cards = page.getByRole("link", { name: /Students/ }).first();
await pointAt(video, cards);
await caption(video, "Akure has four students. All have paid and registered, and all were active this week.");
const inactive = page.getByText(/inactive students/).first();
await pointAt(video, inactive);
await caption(video, "Students with no activity for 14 days are counted here, so she can follow them up.");
await pointAt(video, page.getByText("Computers").first());
await caption(video, "She also sees the computers, this week's tutorials and live classes.");

// ---------------------------------------------------------------- students and a message
const studentsLink = page.getByRole("link", { name: "Students", exact: true }).first();
await clickOn(video, studentsLink, { after: 0, leaving: true });
await page.waitForURL(/\/staff\/centre\/students/);
await settle(video, 1000);
await caption(video, "The students list shows each student's registration, fee and last activity.");
await choose(page.getByRole("button", { name: "Choose a centre" }).first(), /Lagos \(Ikeja\)/);
await settle(video, 1000);
await caption(video, "At Ikeja, two students have not paid yet.");
const notPaid = page.getByRole("link", { name: /^Not paid/ }).first();
await clickOn(video, notPaid, { after: 0, leaving: true });
await settle(video, 1200);
await caption(video, "No one is inactive yet this early in the semester. She writes to the two who have not paid, the same way.");
const messageThese = page.getByRole("button", { name: /^Message these/ }).first();
await clickOn(video, messageThese, { after: 900 });
const dialog = page.getByRole("dialog").last();
await typeInto(video, dialog.getByLabel("Subject"), "Your platform fee for this semester", { delay: 45 });
await pointAt(video, dialog.getByLabel("Message"));
await dialog.getByLabel("Message").fill("Good afternoon. Your platform fee for the first semester is still unpaid. Please pay it from your portal's Home page so you can register your courses before 18 December. Call the centre if you need help.");
await page.waitForTimeout(1500);
await caption(video, "They get it by email and in the portal's bell. Her name and centre are added at the end.");
await clickOn(video, dialog.getByRole("button", { name: /^Send/ }).last(), { after: 1500 });
await settle(video, 800);

// ---------------------------------------------------------------- computers
await choose(page.getByRole("button", { name: "Choose a centre" }).first(), /Akure/);
await settle(video, 600);
const computersLink = page.getByRole("link", { name: "Computers", exact: true }).first();
await clickOn(video, computersLink, { after: 0, leaving: true });
await page.waitForURL(/\/staff\/centre\/computers/);
await settle(video, 1000);
await caption(video, "Akure's CBT lab has 30 computers. Exam seats follow the computers that work.");
const outButton = page.getByRole("button", { name: "Mark out of service" }).first();
await pointAt(video, outButton);
await caption(video, "Computer A-07 will not start. She marks it out of service.");
await clickOn(video, outButton, { after: 800 });
const outForm = page.getByRole("dialog", { name: "Mark computers out of service" });
await typeInto(video, outForm.getByLabel("Computers (seat numbers)"), "A-07");
await typeInto(video, outForm.getByLabel("What is wrong (optional)"), "Does not power on. Technician called.", { delay: 40 });
await clickOn(video, outForm.getByRole("button", { name: "Mark out of service" }), { after: 0 });
await outForm.waitFor({ state: "hidden" });
await settle(video, 1000);
const seat = page.getByRole("button", { name: /^A-07 out of service/ }).first();
await scrollToMiddle(video, seat);
await pointAt(video, seat);
await caption(video, "A-07 is grey now, and the lab counts 29 working computers for exams.", { place: await placeFor(seat) });
await caption(video, "Two days later it is fixed. She taps the grey seat to put it back in service.", { place: await placeFor(seat) });
await clickOn(video, seat, { after: 800 });
const fixForm = page.getByRole("dialog", { name: /back in service/ });
await typeInto(video, fixForm.getByLabel("What was done (optional)"), "Power supply replaced.", { delay: 45 });
await clickOn(video, fixForm.getByRole("button", { name: "Mark as fixed" }), { after: 0 });
await fixForm.waitFor({ state: "hidden" });
await settle(video, 1000);
await caption(video, "All 30 computers are working again.");

// ---------------------------------------------------------------- a tutorial with QR check-in
const inPerson = page.getByRole("link", { name: "In person", exact: true }).first();
await clickOn(video, inPerson, { after: 0, leaving: true });
await page.waitForURL(/\/staff\/centre\/sessions/);
await settle(video, 1000);
await caption(video, "In person lists the tutorials and paper exams at her centre. She adds today's CSC 201 tutorial.");
await clickOn(video, page.getByRole("button", { name: "Add a session" }).first(), { after: 900 });
const form = page.getByRole("dialog", { name: "Add an in-person session" });
await choose(form.getByLabel("Course"), /^CSC 201/);
await typeInto(video, form.getByLabel("Title (optional)"), TUTORIAL, { delay: 40 });
await choose(form.getByLabel("Room"), /^Tutorial Room 2/);
await fillAt(form.getByLabel("Date"), start.slice(0, 10));
await fillAt(form.getByLabel("Starts"), start.slice(11, 16));
await fillAt(form.getByLabel("Ends"), end.slice(11, 16));
await typeInto(video, form.getByLabel("Facilitator (optional)"), "Mr Dele Ojo", { delay: 60 });
await caption(video, "The four Akure students taking CSC 201 are told by email and in the portal.", { place: "top" });
await clickOn(video, form.getByRole("button", { name: "Add tutorial" }), { after: 0 });
await form.waitFor({ state: "hidden" });
await settle(video, 1000);
const row = page.getByText(TUTORIAL).first();
await pointAt(video, row);
await caption(video, "At the tutorial, she opens its register.");
await clickOn(video, row, { after: 0, leaving: true });
await settle(video, 1200);
const openQr = page.getByRole("link", { name: /Open check-in QR|Check-in QR/ }).or(page.getByRole("button", { name: /Open check-in QR/ })).first();
await pointAt(video, openQr);
await caption(video, "Instead of calling names, she shows a check-in QR code on the projector.");
await clickOn(video, openQr, { after: 0, leaving: true });
await settle(video, 1000);
const openButton = page.getByRole("button", { name: /^Open check-in/ }).first();
if (await openButton.isVisible().catch(() => false)) await clickOn(video, openButton, { after: 0 });
const qr = page.getByRole("img", { name: "Check-in QR code" });
await qr.waitFor();
await settle(video, 1200);
await caption(video, "The QR and the code under it change every 20 seconds, so a photo sent to a friend at home will not work.", { place: "top" });
const checkInPage = page.url();

// Adeola scans the QR (her phone's camera opens the link inside it)
let token = await qr.getAttribute("data-token");
await cover(video, { icon: "📱", title: "Adeola scans the QR with her phone's camera", sub: "The camera opens the link inside the code" });
await page.waitForTimeout(1500);
token = await qr.getAttribute("data-token");
await becomes(adeolaState);
video.state.cover = null;
video.state.pointerHidden = false;
await showKitPage(video, "phone-adeola", phonePage({ src: `/check-in?t=${encodeURIComponent(token)}`, side: "Adeola's phone" }));
await page.frameLocator("iframe").getByRole("heading", { name: /checked in/ }).waitFor({ timeout: 30_000 });
await caption(video, "She is checked in. She must be signed in and on the tutorial's list, so no one can check in for her.");

// Zainab types the code
await clearCaption(video);
await becomes(coordinatorState);
await page.goto(checkInPage);
await settle(video, 800);
const code = await page.locator("[data-code]").getAttribute("data-code");
await pointAt(video, page.locator("[data-code]"));
await caption(video, "Zainab's camera is broken. She types the code under the QR instead.", { place: "top" });
await becomes(zainabState);
await showKitPage(video, "phone-zainab", phonePage({ src: "/check-in", side: "Zainab's phone" }));
const phone = page.frameLocator("iframe");
const typeIt = phone.getByRole("button", { name: "Type the code instead" }).first();
await typeIt.waitFor();
await clickOn(video, typeIt, { after: 700 });
const box = phone.getByLabel("Code under the QR");
await clickOn(video, box, { after: 300 });
await page.keyboard.type(code, { delay: 180 });
await clickOn(video, phone.getByRole("button", { name: "Check in" }), { after: 0 });
await phone.getByRole("heading", { name: /checked in/ }).waitFor({ timeout: 30_000 });
await settle(video, 600);
await caption(video, "Zainab is checked in too.");

// the register
await clearCaption(video);
await becomes(coordinatorState);
await page.goto(checkInPage);
await settle(video, 1500);
await pointAt(video, page.getByRole("status").first());
await caption(video, "The projector counts who has checked in, with their names.", { place: "top" });
const close = page.getByRole("button", { name: "Close check-in" });
await clickOn(video, close, { after: 0 });
await page.getByRole("heading", { name: /Check-in (is )?closed/ }).waitFor({ timeout: 20_000 });
await settle(video, 1000);
await caption(video, "When the tutorial is under way she closes check-in.", { place: "top" });
const registerLink = page.getByRole("link", { name: /register/i }).first();
if (await registerLink.isVisible().catch(() => false)) {
  await clickOn(video, registerLink, { after: 0, leaving: true });
  await settle(video, 1200);
}
await caption(video, "The register shows Adeola and Zainab present. Tobiloba forgot his phone, so she marks him present by hand.");
const tobi = page.getByRole("radiogroup", { name: /Tobiloba Ogunleye/ });
if (await tobi.isVisible().catch(() => false)) {
  await scrollToMiddle(video, tobi);
  await clickOn(video, tobi.getByRole("radio", { name: /Present/ }), { after: 1000 });
}
await caption(video, "Chukwuemeka did not come: she marks him absent. The register can be exported for the centre's records.");
const chuk = page.getByRole("radiogroup", { name: /Chukwuemeka Eze/ });
if (await chuk.isVisible().catch(() => false)) await clickOn(video, chuk.getByRole("radio", { name: /Absent/ }), { after: 1000 });
const saveRegister = page.getByRole("button", { name: /^Save/ }).first();
if (await saveRegister.isVisible().catch(() => false)) await clickOn(video, saveRegister, { after: 1500 });
await settle(video, 800);
await caption(video, "Each student's attendance builds up through the semester on the students list and the reports.");
await clearCaption(video);

video.state.pointerHidden = true;
await showKitPage(video, "end", cardPage({ eyebrow: "Wesley University ODeL", title: "Next: 8. Assessments", sub: `${UNIVERSITY} · ODeL`, crestUrl }));
video.captions.push({ at: Date.now() - video.startedAt, text: "[End card] Next: 8. Assessments" });
await page.waitForTimeout(4000);

const result = await finishVideo(video, { heading: NAME });
await backstage.closeBackstage();
console.log(`\nSaved ${result.mp4} (${result.length})\nCaptions ${result.script}`);
