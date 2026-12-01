// Training video 5 · "Paying the fee and registering courses" (Adeola Okafor, then Mrs Bisi Ade and Mrs Ngozi Adebayo).
//
// Before a take: video 4 is done (eight students imported, Adeola active, the others not yet). Off camera, idempotent:
//   - the other seven students activate; five of them pay through Paystack's test checkout and register (Amina Yusuf and
//     Oluwaseun Adeyemo stay unpaid), so the staff views have a cohort to show;
//   - B.Sc. Mathematics and B.Sc. Accounting get their own 200L unit limits (they have fewer ODeL courses than the default 12);
//   - Mrs Bisi Ade and Mrs Adebayo are signed in.
// Run: ODEL_DEV_CODE=… ODEL_DEV_DEFAULT_PASSWORD=… bun tests/videos/05-fee-and-registration.mjs
//
// On camera: Adeola's fee card, the pay page, Paystack's own test checkout (captioned as the payment page; the settlement
// account's name is masked wherever it appears), the receipt, registration within the unit limits, the slip and its check
// page, a course change request; Mrs Ade approves it; Mrs Adebayo's Payments (the account name masked) and Registration views.

import * as backstage from "./backstage.mjs";
import {
  DEMO, caption, cardPage, clearCaption, clickOn, cover, finishVideo, mask, placeFor, pointAt, scrollToMiddle, settle, showKitPage,
  startVideo, syncOverlay, typeInto, uncover,
} from "./kit.mjs";
import { ADEOLA, ADMIN, COORDINATOR, STUDENTS, UNIVERSITY } from "./story.mjs";

const NAME = "05 Paying the fee and registering courses";
const HEADING = "5. Paying the fee and registering courses";
const crestUrl = `${DEMO}/api/v1/public/logos/82c30238-cba1-4c3c-8896-02dbb783b0af/ede1cd0f888e.png`;
const PASSWORD = process.env.ODEL_DEV_DEFAULT_PASSWORD ?? "";
if (!PASSWORD) throw new Error("Set ODEL_DEV_DEFAULT_PASSWORD");
const UNPAID = ["WU/ODL/25/0107", "WU/ODL/25/0108"];

// ---------------------------------------------------------------- off camera
const structure = await backstage.must(ADMIN, "GET", "/academic/structure");
const programmes = Object.fromEntries(structure.faculties.flatMap((f) => f.departments).flatMap((d) => d.programmes).map((p) => [p.code, p.id]));
for (const [code, minUnits] of [["BSC-MTH", 8], ["BSC-ACC", 5]]) {
  const rules = await backstage.must(ADMIN, "GET", `/registration/rules?programmeId=${programmes[code]}`);
  const level = (rules.levels ?? []).find((l) => l.level === 200);
  if (level && level.minUnits === minUnits && !rules.inheritedFromDefault) continue;
  await backstage.must(ADMIN, "PUT", "/registration/rules", {
    semesterId: null, changesCloseOn: rules.window?.changesCloseOnDefault ? null : rules.window?.changesCloseOn ?? null, fee: rules.fee,
    programmeId: programmes[code],
    levels: rules.levels.map((l) => ({ level: l.level, minUnits: l.level === 200 ? minUnits : l.minUnits, maxUnits: l.maxUnits, maxElectives: l.maxElectives })),
  });
}
for (const student of STUDENTS) {
  if (student === ADEOLA) continue;
  const row = ((await backstage.must(ADMIN, "GET", `/students?q=${encodeURIComponent(student.matric)}&size=5`)).items ?? [])[0];
  if (row && row.status !== "ACTIVE") await backstage.activateStudent(student, PASSWORD);
  if (UNPAID.includes(student.matric)) continue;
  const person = { matric: student.matric, password: PASSWORD };
  const fee = await backstage.must(person, "GET", "/payments/fees/current");
  if (fee.status !== "PAID") await backstage.payFee(student, PASSWORD);
  const me = await backstage.must(person, "GET", "/registration/me");
  if (!me.registration) {
    const courses = await backstage.must(person, "GET", "/registration/me/courses");
    const electiveIds = courses.electives.slice(0, 1).map((c) => c.courseId);
    await backstage.must(person, "POST", "/registration/me/submit", { semesterId: null, electiveIds, confirm: true });
  }
}
if (process.env.SEED_ONLY) {
  console.log("seeded");
  await backstage.closeBackstage();
  process.exit(0);
}
const adeolaFee = await backstage.must({ matric: ADEOLA.matric, password: PASSWORD }, "GET", "/payments/fees/current");
if (adeolaFee.status === "PAID") throw new Error("Adeola has already paid: this take needs her fee unpaid");
const settings = await backstage.must(ADMIN, "GET", "/fees/settings").catch(() => null);
const accountName = settings?.settlementAccount?.accountName ?? null; // masked on camera, never logged
const adeolaState = await backstage.state({ matric: ADEOLA.matric, password: PASSWORD });
const coordinatorState = await backstage.state({ email: COORDINATOR.email });
const adminState = await backstage.state(ADMIN);

// ---------------------------------------------------------------- on camera
const video = await startVideo({ name: NAME, storageState: adeolaState, headed: true });
const page = video.page;
if (accountName) await mask(video, accountName, "Account name hidden");

async function becomes(storageState) {
  await video.context.clearCookies();
  await video.context.addCookies(storageState.cookies);
}

await showKitPage(video, "title", cardPage({ eyebrow: "Wesley University ODeL", title: HEADING, sub: "For students, centre coordinators and the ODeL office", crestUrl }));
video.captions.push({ at: 0, text: `[Title card] Wesley University ODeL · ${HEADING}` });
await page.waitForTimeout(4500);

await page.goto(`${DEMO}/`);
await settle(video, 1200);
const feeCard = page.getByRole("region", { name: /^Platform fee/ }).first();
await pointAt(video, feeCard);
await caption(video, "Adeola's Home shows this semester's platform fee: ₦15,000. She pays it before she can register.");
const payLink = feeCard.getByRole("link", { name: /^Pay ₦/ });
await pointAt(video, payLink);
await caption(video, "She chooses Pay.");
await clickOn(video, payLink, { after: 0, leaving: true });
await page.getByRole("heading", { name: /Pay your platform fee/ }).waitFor();
await settle(video, 900);
await caption(video, "The page shows the fee and Paystack's charge. She can pay by card, bank transfer or USSD.");
const card = page.getByRole("radio", { name: /Debit card/ });
await clickOn(video, card, { after: 700 });
const payByCard = page.getByRole("button", { name: /^Pay ₦[\d,]+ by card$/ });
await pointAt(video, payByCard);
await caption(video, "She pays by debit card.", { place: await placeFor(payByCard) });
await clickOn(video, payByCard, { after: 0, leaving: true });

// Paystack's own page
await page.waitForURL(/checkout\.paystack\.com/, { timeout: 30_000 });
await syncOverlay(video);
const frames = () => [page.mainFrame(), ...page.frames()];
async function onCheckout(selector) {
  for (const frame of frames()) {
    const found = frame.locator(selector).first();
    if (await found.count().catch(() => 0)) return found;
  }
  return null;
}
for (let i = 0; i < 60 && !(await onCheckout('text="Success"')); i++) await page.waitForTimeout(1000);
await syncOverlay(video);
await caption(video, "This is Paystack's secure payment page. On this practice site it is Paystack's test page, so no real money moves.", { place: "top" });
await caption(video, "On the live site she enters her card details here. The test page offers test cards instead.", { place: "top" });
const success = await onCheckout('text="Success"');
await clickOn(video, success, { after: 800 });
const payNow = await onCheckout('button:has-text("Pay NGN")');
await pointAt(video, payNow);
await caption(video, "She pays.", { place: "top" });
await clickOn(video, payNow, { after: 0, leaving: true });
await page.waitForURL(/\/payments\/return/, { timeout: 90_000 });
await settle(video, 600);
await caption(video, "Paystack sends her back to the portal while it confirms the payment.");
await page.getByRole("heading", { name: "Payment received" }).waitFor({ timeout: 120_000 });
await settle(video, 800);
await caption(video, "Payment received. The receipt is emailed to her and kept under Payments.");
const receipt = page.getByRole("link", { name: /receipt/i }).first();
if (await receipt.isVisible().catch(() => false)) {
  await clickOn(video, receipt, { after: 0, leaving: true });
  await settle(video, 1200);
  await caption(video, "Her receipt shows the reference, the amount and the date. She can print it.");
}

// ---------------------------------------------------------------- registration
const registrationLink = page.getByRole("link", { name: "Registration", exact: true }).first();
await pointAt(video, registrationLink);
await caption(video, "With the fee paid, registration opens. She goes to Registration.");
await clickOn(video, registrationLink, { after: 0, leaving: true });
await page.getByRole("heading", { name: /^Register first semester courses$/ }).waitFor();
await settle(video, 900);
const locked = page.getByRole("heading", { name: /Already included/ });
await pointAt(video, locked);
await caption(video, "Her compulsory courses are already included: 11 units she cannot remove.");
const electives = page.getByRole("heading", { name: /Electives/ });
await scrollToMiddle(video, electives);
await pointAt(video, electives);
await caption(video, "She may add up to two electives, but 200-level students take at most 15 units.", { place: await placeFor(electives) });
const csc205 = page.getByText("CSC 205", { exact: false }).first();
const sta201 = page.getByText("STA 201", { exact: false }).first();
await clickOn(video, csc205, { after: 900 });
await clickOn(video, sta201, { after: 1400 });
const summary = page.getByRole("complementary", { name: "Your registration" });
await pointAt(video, summary);
await caption(video, "Both electives make 16 units, one over the limit. The page says so and will not let her go on.", { place: await placeFor(summary) });
await clickOn(video, sta201, { after: 1200 });
await pointAt(video, summary);
await caption(video, "With Introduction to Web Design only, she has 13 units: within the limits.", { place: await placeFor(summary) });
const review = page.getByRole("button", { name: "Review registration" });
await clickOn(video, review, { after: 0 });
await page.getByRole("heading", { name: "Review your registration" }).waitFor();
await settle(video, 900);
await caption(video, "She checks the list. Once submitted, changes need her coordinator's approval.");
const confirm = page.getByLabel(/^These are my courses for/);
await scrollToMiddle(video, confirm);
await clickOn(video, confirm, { after: 600 });
const submit = page.getByRole("button", { name: "Submit registration" });
await pointAt(video, submit);
await caption(video, "She confirms these are her courses and submits.", { place: await placeFor(submit) });
await clickOn(video, submit, { after: 0 });
await page.getByText("You are registered").first().waitFor({ timeout: 30_000 });
await settle(video, 1000);
await caption(video, "She is registered. Her registration slip is emailed to her.");
const slip = page.getByRole("link", { name: "Download slip (PDF)" });
await scrollToMiddle(video, slip);
await pointAt(video, slip);
await caption(video, "She can download the slip as a PDF at any time.", { place: await placeFor(slip) });
const verifyLink = page.getByRole("link", { name: "/verify" });
await pointAt(video, verifyLink);
await caption(video, "Each slip has a verification code. Anyone, like an exam officer, can check a slip with it.", { place: await placeFor(verifyLink) });
await clickOn(video, verifyLink, { after: 0, leaving: true });
await page.waitForURL(/\/verify/);
await settle(video, 1500);
await caption(video, "The check page confirms the slip is genuine and shows the student and her courses.");
await page.goBack();
await settle(video, 900);

// course change
const change = page.getByRole("link", { name: "Request a course change" });
await scrollToMiddle(video, change);
await pointAt(video, change);
await caption(video, "A week later she would rather take Statistics than Web Design. She asks for a course change.", { place: await placeFor(change) });
await clickOn(video, change, { after: 0, leaving: true });
await page.getByRole("heading", { name: "Ask to change your courses" }).waitFor();
await settle(video, 900);
await clickOn(video, page.getByText("CSC 205").first(), { after: 800 });
await clickOn(video, page.getByText("STA 201").first(), { after: 800 });
await typeInto(video, page.getByLabel("Why do you want this change?"), "I need Statistics for my final-year project.", { delay: 45 });
const send = page.getByRole("button", { name: "Send for approval" });
await scrollToMiddle(video, send);
await pointAt(video, send);
await caption(video, "She sends it. Her centre coordinator decides.", { place: await placeFor(send) });
await clickOn(video, send, { after: 0 });
await page.waitForURL((u) => u.pathname === "/registration", { timeout: 30_000 }).catch(() => {});
await settle(video, 1200);
await clearCaption(video);

// ---------------------------------------------------------------- the coordinator approves
await cover(video, { icon: "🏫", title: "Mrs Bisi Ade, coordinator of the Akure and Lagos (Ikeja) centres", sub: "Signed in to the staff portal" });
await page.waitForTimeout(2500);
await becomes(coordinatorState);
await page.goto(`${DEMO}/staff/registration/requests`);
await settle(video, 600);
await uncover(video);
await page.waitForTimeout(600);
const request = page.getByRole("list", { name: "Requests" }).getByRole("button", { name: /Adeola Okafor/ }).first();
await pointAt(video, request);
await caption(video, "Mrs Ade's Approvals list Adeola's request. She opens it.");
await clickOn(video, request, { after: 1200 });
await caption(video, "She sees what changes, the units before and after, and Adeola's reason.");
const approve = page.getByRole("button", { name: "Approve", exact: true });
await pointAt(video, approve);
await caption(video, "She approves. Adeola gets an email and a new slip.", { place: await placeFor(approve) });
await clickOn(video, approve, { after: 0 });
await page.getByText(/^Approved Adeola Okafor's course change/).waitFor({ timeout: 30_000 });
await settle(video, 1200);
await caption(video, "A late registration request, after the window closes, is decided here the same way.");
await clearCaption(video);

// ---------------------------------------------------------------- the ODeL office's views
await cover(video, { icon: "🏛️", title: "The ODeL office follows payments and registration", sub: "Mrs Ngozi Adebayo, ODeL admin" });
await page.waitForTimeout(2500);
await becomes(adminState);
await page.goto(`${DEMO}/staff/payments`);
await settle(video, 800);
await uncover(video);
await page.waitForTimeout(600);
await caption(video, "Payments shows who has paid this semester's fee, and who has not.");
const unpaid = page.getByText("Amina Yusuf").first();
if (await unpaid.isVisible().catch(() => false)) {
  await pointAt(video, unpaid);
  await caption(video, "Amina Yusuf has not paid yet. Her centre can remind her.");
}
const account = page.getByText("Fee and settlement account").first();
await scrollToMiddle(video, account);
await pointAt(video, account);
await caption(video, "The fee and the university's settlement account are set by the platform provider. We hide the account name.", { place: await placeFor(account) });
await page.evaluate(() => window.scrollTo({ top: 0, behavior: "smooth" }));
await page.waitForTimeout(700);
const registration = page.getByRole("link", { name: "Registration", exact: true }).first();
await clickOn(video, registration, { after: 0, leaving: true });
await page.waitForURL(/\/staff\/registration/);
await settle(video, 1000);
await caption(video, "Registration shows every student: registered, paid but not registered, or not paid.");
await caption(video, "Adeola's row shows her courses and units after the approved change.");
await clearCaption(video);

video.state.pointerHidden = true;
await showKitPage(video, "end", cardPage({ eyebrow: "Wesley University ODeL", title: "Next: 6. Course content and live classes", sub: `${UNIVERSITY} · ODeL`, crestUrl }));
video.captions.push({ at: Date.now() - video.startedAt, text: "[End card] Next: 6. Course content and live classes" });
await page.waitForTimeout(4000);

const result = await finishVideo(video, { heading: NAME });
await backstage.closeBackstage();
console.log(`\nSaved ${result.mp4} (${result.length})\nCaptions ${result.script}`);
