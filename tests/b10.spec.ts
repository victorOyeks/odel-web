import { expect, test, type Browser, type Page } from "@playwright/test";
import { consoleHost, enterCode, pickOption, signInAs, signInConsole, wesley } from "./helpers";

// B10 Full operations on the mock, end to end: Mr Kayode Ojo sets online exam rules (a window shorter than the exam refused) →
// Adeola Okafor's camera is blocked, then she checks again, agrees and sits MTH 202 online from home (photos, autosave, two
// warnings for leaving the page), her phone is refused as a second device, she submits → Kayode reviews the flagged sitting
// (timeline, photos) and clears it; a lecturer and the director cannot decide; a panel case gets its outcome; a held score
// shows on the sheet → Adeola asks for an official transcript; the Registry holds, releases and signs it; anyone checks the
// code (TRANSCRIPT) → a broadsheet per programme as Excel and PDF; assessment completion; the NUC pack → Mrs Bisi Ade books
// a room (a clash offers the free room), weekly, moves and cancels, marks a room out of use; logs a centre issue, assigns and
// resolves it → the provider finds Wesley, switches online exams off (the student and the exam officer see feature_off),
// checks platform health and opens a support view with a reason and a ticket that expires.
// Edge cases: camera refused, a second device, a review by a non-exam officer, a transcript for a student with a hold,
// a support view without a reason, after its time, a feature switched off, another centre refused.
const SHOTS = process.env.B10_SHOTS;

test.use({ launchOptions: { args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] } });

async function shot(page: Page, name: string, phone = false) {
  if (!SHOTS) return;
  const [w, h] = phone ? [390, 844] : [1440, 900];
  const before = page.viewportSize();
  await page.setViewportSize({ width: w, height: h });
  await page.waitForTimeout(250);
  await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true });
  if (before) await page.setViewportSize(before);
}

/** An API call as the signed-in person (with the CSRF header). */
const call = (page: Page, method: string, path: string, body?: unknown) =>
  page.evaluate(
    async ([m, p, b]) => {
      if (!document.cookie.includes("XSRF-TOKEN")) await fetch("/api/v1/public/context");
      const x = document.cookie.match(/XSRF-TOKEN=([^;]+)/)?.[1] ?? "";
      const r = await fetch(`/api/v1${p}`, { method: m as string, headers: { "content-type": "application/json", "x-xsrf-token": decodeURIComponent(x) }, body: b === undefined ? undefined : JSON.stringify(b) });
      return { status: r.status, body: await r.json().catch(() => null) };
    },
    [method, path, body] as const,
  );

async function staff(page: Page, persona: RegExp) {
  await page.context().clearCookies();
  await signInAs(page, wesley("/staff/sign-in"), persona);
  await enterCode(page, "246810");
  await page.getByRole("button", { name: "Verify" }).click();
  await page.waitForURL((u) => !u.pathname.includes("two-step"));
  if (page.url().includes("/role")) {
    await page.getByRole("button", { name: /^Continue as/ }).first().click();
    await page.waitForURL((u) => !u.pathname.includes("/role"));
  }
  // the coordinator, director and management are sent on from /staff to their own pages
  await page.waitForLoadState("networkidle");
}

/** Adeola Okafor: activates her account the first time, or resets her password when another spec already did. */
async function adeola(browser: Browser, opts: { camera?: boolean; phone?: boolean } = {}) {
  const ctx = await browser.newContext({ viewport: opts.phone ? { width: 390, height: 844 } : { width: 1440, height: 900 }, ...(opts.phone ? { isMobile: true, hasTouch: true } : {}) });
  if (opts.camera === false)
    await ctx.addInitScript(() => {
      if (navigator.mediaDevices) navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException("Permission denied", "NotAllowedError"));
    });
  const page = await ctx.newPage();
  // one sign-in for the whole spec (activation and reset codes are rate-limited per hour); later contexts reuse its cookies
  if (adeolaCookies) {
    await ctx.addCookies(adeolaCookies);
    await page.goto(wesley("/"));
    return page;
  }
  await page.goto(wesley(`/activate?matric=${encodeURIComponent("WU/ODL/24/0153")}`));
  await page.getByRole("button", { name: "Send my code" }).click();
  const first = await Promise.race([
    page.getByRole("heading", { name: "Enter the 6-digit code" }).waitFor().then(() => "code" as const),
    page.getByText("This account is already active").waitFor().then(() => "active" as const),
  ]);
  if (first === "code") {
    await enterCode(page, "472913");
    await page.getByRole("button", { name: "Verify" }).click();
    await page.getByLabel("New password", { exact: true }).fill("Adeola2026");
    await page.getByLabel("Confirm password", { exact: true }).fill("Adeola2026");
    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByLabel("I have read and accept the privacy notice").check();
    await page.getByRole("button", { name: "Accept and continue" }).click();
    await page.getByRole("button", { name: "Save and go to my dashboard" }).click();
  } else {
    await page.goto(wesley(`/reset-password?login=${encodeURIComponent("WU/ODL/24/0153")}`));
    await page.getByRole("button", { name: "Continue" }).click();
    await enterCode(page, "246810");
    await page.getByRole("button", { name: "Verify" }).click();
    await page.getByLabel("New password", { exact: true }).fill("Adeola2029");
    await page.getByLabel("Confirm password", { exact: true }).fill("Adeola2029");
    await page.getByRole("button", { name: "Save and sign in" }).click();
  }
  await page.waitForURL((u) => u.pathname === "/" || u.pathname.startsWith("/registration") || u.pathname.startsWith("/payments"));
  adeolaCookies = (await ctx.cookies()).filter((c) => c.name === "ODEL_SESSION");
  return page;
}
let adeolaCookies: Awaited<ReturnType<import("@playwright/test").BrowserContext["cookies"]>> | null = null;

/** Leaves the exam page (the window loses focus) and comes back. */
async function leaveAndComeBack(page: Page) {
  await page.evaluate(() => window.dispatchEvent(new Event("blur")));
  await page.waitForTimeout(600);
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
}

const EXAM_OFFICER = /Kayode Ojo, exam officer/;
const LECTURER = /Dr Musa Lawal, lecturer/;
const DIRECTOR = /Dr Ronke Afolabi, ODeL director/;
const MANAGEMENT = /Prof\. Bayo Adebayo, management/;
const REGISTRY = /Mr Gbenga Adewale, Registry/;
const COORD = /Mrs Bisi Ade, Akure coordinator/;
const WESLEY_ID = "7b0f8a52-1c1e-4f0e-9f61-6b1f8c1a0001";

const nextSaturday = () => {
  const now = new Date(Date.now() + 3600_000);
  const add = (6 - now.getUTCDay() + 7) % 7 || 7;
  return new Date(now.getTime() + add * 86400_000).toISOString().slice(0, 10);
};

test.describe.configure({ mode: "serial" });

test.beforeAll(async ({ browser }) => {
  const page = await browser.newPage();
  await staff(page, COORD);
  expect((await call(page, "POST", "/dev/b10/reset")).status).toBe(200);
  expect((await call(page, "POST", "/dev/centre/mock/reset")).status).toBe(200);
  await page.close();
});

test.afterAll(async ({ browser }) => {
  // leave the shared mock as the other specs expect it
  const page = await browser.newPage();
  await staff(page, COORD);
  await call(page, "POST", "/dev/b10/reset");
  await call(page, "POST", "/dev/results/mock/reset");
  await page.close();
});

test("PR-03 online exam rules: a window shorter than the exam is refused; saved; the lecturer only reads", async ({ page }) => {
  await staff(page, EXAM_OFFICER);
  await page.goto(wesley("/staff/exams/ex-c103"));
  await page.getByRole("link", { name: "Online exam rules", exact: true }).click();
  await expect(page.getByRole("heading", { name: /Online exam rules ·/ })).toBeVisible();
  await page.getByLabel("Students sit this exam online from home, with the camera on (proctored)").check();
  const opens = page.getByLabel("Window opens (Lagos time)");
  const value = await opens.inputValue();
  const shortClose = new Date(Date.parse(`${value}:00Z`) + 30 * 60_000).toISOString().slice(0, 16);
  await page.getByLabel("Window closes (Lagos time)").fill(shortClose);
  await page.getByRole("button", { name: "Save rules" }).click();
  await expect(page.getByText(/The window is shorter than the exam/)).toBeVisible();
  await page.getByLabel("Window closes (Lagos time)").fill(new Date(Date.parse(`${value}:00Z`) + 3 * 3600_000).toISOString().slice(0, 16));
  await page.getByRole("button", { name: "Save rules" }).click();
  await expect(page.getByText("Online exam rules saved")).toBeVisible();
  await shot(page, "01-online-exam-rules");
  // MTH 202 is in use: read-only
  await page.goto(wesley("/staff/exams/ex-mth202/online"));
  await expect(page.getByText("Students have started this exam online. Its rules cannot change now.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Save rules" })).toHaveCount(0);
});

test("PX-01b camera refused: she cannot start, and the message says why", async ({ browser }) => {
  const page = await adeola(browser, { camera: false });
  await page.goto(wesley("/exams"));
  await expect(page.getByRole("heading", { name: "Online exams (from home)" })).toBeVisible();
  await page.locator("li").filter({ hasText: "MTH 202" }).getByRole("link", { name: "Open", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Check your camera and browser" })).toBeVisible();
  await page.getByRole("button", { name: "Check my camera" }).click();
  await expect(page.getByText("Your camera is blocked")).toBeVisible();
  await expect(page.getByText(/This exam needs your camera, and your browser blocked it\. Click the camera icon/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Check again" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Start the exam/ })).toHaveCount(0);
  await shot(page, "02-camera-refused");
  await page.context().close();
});

test("PX-01 → PX-02 → PX-04: the exam with photos, autosave and two warnings; a second device refused; PX-06 submitted", async ({ browser }) => {
  const page = await adeola(browser);
  await page.goto(wesley("/exams/online/ex-mth202"));
  await page.getByRole("button", { name: "Check my camera" }).click();
  await expect(page.getByRole("heading", { name: "The exam rules" })).toBeVisible();
  // not agreeing is refused with the way to a centre seat
  await page.getByRole("button", { name: "Agree and continue" }).click();
  await expect(page.getByText(/ask the ODeL office for a seat at your centre/).first()).toBeVisible();
  await page.getByLabel("I have read the rules and I agree to sit the exam with my camera on").check();
  await shot(page, "03-consent");
  await page.getByRole("button", { name: "Agree and continue" }).click();
  await expect(page.getByRole("heading", { name: "You are ready to start" })).toBeVisible();
  await shot(page, "04-ready-to-start");
  await page.getByRole("button", { name: "Start the exam" }).click();
  await expect(page.getByText("Question 1 of 4 · 1 mark")).toBeVisible();
  await expect(page.getByRole("timer")).toBeVisible();
  await page.getByRole("radio", { name: /2$/ }).first().click();
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByRole("radio", { name: /\[\[2, 4\], \[1, 2\]\]/ }).click();
  await expect(page.getByText(/^Saved \d/)).toBeVisible({ timeout: 10_000 });
  // a photo went up (upload link → PUT → confirm): no warning that it did not send
  await page.waitForTimeout(2500);
  await expect(page.getByText("Your camera photo did not send")).toHaveCount(0);
  // she leaves the page twice: one warning each time
  await leaveAndComeBack(page);
  await expect(page.getByText("Warning 1 of 3").first()).toBeVisible();
  await expect(page.getByText(/stay on the exam page\. After 3 warnings your exam is submitted for review\./)).toBeVisible();
  await leaveAndComeBack(page);
  await expect(page.getByText("Warning 2 of 3").first()).toBeVisible();
  await shot(page, "05-exam-warning-2-of-3");

  // her phone: another device is refused
  const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await phone.addCookies((await page.context().cookies()).filter((c) => c.name === "ODEL_SESSION"));
  const p2 = await phone.newPage();
  await p2.goto(wesley("/exams/online/ex-mth202"));
  await p2.getByRole("button", { name: "Carry on" }).click();
  await expect(p2.getByText("This exam is open on another device")).toBeVisible();
  await expect(p2.getByText(/you can sit it on one device only\. This has been noted for the exam officer\./)).toBeVisible();
  await shot(p2, "06-second-device-refused", true);
  await phone.close();

  // PX-04d submit with two unanswered
  await page.getByRole("button", { name: "Question 4" }).click();
  await page.getByRole("button", { name: "Submit exam" }).click();
  const ask = page.getByRole("alertdialog", { name: "Submit the exam?" });
  await expect(ask.getByText(/2 questions are unanswered: 3, 4\./)).toBeVisible();
  await shot(page, "07-submit-the-exam");
  await ask.getByRole("button", { name: "Submit now" }).click();
  await expect(page.getByRole("heading", { name: "Your exam is submitted" })).toBeVisible();
  await expect(page.getByText("Being reviewed by the exam officer")).toBeVisible();
  await shot(page, "08-submitted");
  await page.context().close();
});

test("PR-01 / PR-02 / PR-02b: the queue with the exam picker; the lecturer and the director cannot decide; Kayode clears it", async ({ page }) => {
  await staff(page, EXAM_OFFICER);
  await page.goto(wesley("/staff/proctoring"));
  await expect(page.getByRole("heading", { name: "Online exam review", level: 1 })).toBeVisible();
  await expect(page.getByRole("link", { name: "To review 10", exact: true })).toBeVisible();
  await page.getByRole("searchbox", { name: "Search sittings" }).fill("Adeola");
  await page.waitForURL(/q=Adeola/);
  await expect(page.locator("table").getByText("Left the exam twice (1 allowed)")).toBeVisible();
  await expect(page.locator("table").getByText("Tried to open the exam on another device")).toBeVisible();
  await shot(page, "09-review-queue");
  await page.locator("table").getByRole("link", { name: "Adeola Okafor", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Adeola Okafor", level: 1 })).toBeVisible();
  await expect(page.getByText("Tried to open the exam on another device").first()).toBeVisible();
  await expect(page.getByText("Left the exam window").first()).toBeVisible();
  const sittingId = page.url().split("/").pop()!;
  await shot(page, "10-sitting-timeline-and-photos");
  // the lecturer and the director cannot decide
  await staff(page, LECTURER);
  expect((await call(page, "POST", `/exam/proctoring/sittings/${sittingId}/decision`, { decision: "CLEARED", note: "Looks fine" })).body.error).toBe("not_exam_officer");
  await page.goto(wesley(`/staff/proctoring/${sittingId}`));
  await expect(page.getByRole("button", { name: "Decide" })).toHaveCount(0);
  await staff(page, DIRECTOR);
  expect((await call(page, "POST", `/exam/proctoring/sittings/${sittingId}/decision`, { decision: "CLEARED", note: "Looks fine" })).body.error).toBe("read_only");
  // Kayode decides: a note is required
  await staff(page, EXAM_OFFICER);
  await page.goto(wesley(`/staff/proctoring/${sittingId}`));
  await page.getByRole("button", { name: "Decide" }).click();
  const d = page.getByRole("dialog", { name: /Decide on Adeola Okafor/ });
  await d.getByRole("button", { name: "Save decision" }).click();
  await expect(d.getByText("Write what you saw (at least 5 characters).")).toBeVisible();
  await d.getByLabel("Note (what you saw)").fill("Both times she left for under ten seconds; the phone attempt was her, refused at once.");
  await shot(page, "11-decide");
  await d.getByRole("button", { name: "Save decision" }).click();
  await expect(page.getByText("Cleared · the student is told and the score is released")).toBeVisible();
  await expect(page.getByText(/Cleared · Kayode Ojo/)).toBeVisible();
  // PR-04 a panel case gets its outcome
  await page.goto(wesley("/staff/proctoring?filter=REFERRED"));
  await page.locator("table").getByRole("link", { name: "Tunde Ajayi", exact: true }).click();
  await page.getByRole("button", { name: "Record the panel's outcome" }).click();
  const o = page.getByRole("dialog", { name: "Record the panel's outcome" });
  await o.getByText("The panel marked the exam zero").click();
  await o.getByLabel("Note (what you saw)").fill("Hearing on 26 April: a second person helped her.");
  await o.getByRole("button", { name: "Save outcome" }).click();
  await expect(page.getByText("Outcome saved · the student is told in the app")).toBeVisible();
  await shot(page, "12-panel-outcome");
});

test("PX-07 Adeola sees the review result; a held score shows on the sheet", async ({ browser, page }) => {
  const a = await adeola(browser);
  await a.goto(wesley("/exams/online/ex-mth202"));
  await expect(a.getByText("Reviewed · released for marking").first()).toBeVisible();
  await expect(a.getByText(/Both times she left for under ten seconds/)).toBeVisible();
  await shot(a, "13-review-result");
  await a.context().close();
  await staff(page, DIRECTOR);
  expect((await call(page, "POST", "/dev/b10/held-exam")).status).toBe(200);
  await page.goto(wesley("/staff/results/sheets/sh-csc201"));
  await expect(page.getByText("Exam held for a proctoring review").first()).toBeVisible();
  await shot(page, "14-held-score-on-the-sheet");
});

test("TR-00 … TR-04 / RX-01 … RX-02d: a transcript requested, held, released, signed, downloaded and checked; a hold refuses a request", async ({ browser, page }) => {
  const a = await adeola(browser);
  await a.goto(wesley("/results/transcripts"));
  await expect(a.getByText(/TRN-0287 · Student copy/)).toBeVisible();
  await a.getByRole("button", { name: "Request a transcript" }).first().click();
  const form = a.getByRole("dialog", { name: "Request a transcript" });
  await form.getByLabel("Who receives it").fill("MTN Foundation Scholarships");
  await form.getByRole("button", { name: /^Request · ₦5,000/ }).click();
  await expect(form.getByText(/Write the receiver's email address/)).toBeVisible();
  await form.getByLabel("Receiver's email address").fill("scholarships@mtnfoundation.org");
  await form.getByLabel("What is it for? (optional)").fill("Scholarship application");
  await shot(a, "15-request-a-transcript");
  await form.getByRole("button", { name: /^Request · ₦5,000/ }).click();
  await expect(a.getByText("Request sent · TRN-0316")).toBeVisible();
  await expect(a.getByText("Being checked by the Registry").first()).toBeVisible();

  // RX-01 / RX-02
  await staff(page, REGISTRY);
  await page.goto(wesley("/staff/transcripts"));
  await expect(page.getByRole("link", { name: "To check 6", exact: true })).toBeVisible();
  await page.getByRole("searchbox", { name: "Search transcript requests" }).fill("Adeola");
  await page.waitForURL(/q=Adeola/);
  await shot(page, "16-registry-list");
  await page.getByRole("link", { name: "TRN-0316 · Adeola Okafor", exact: true }).click();
  await expect(page.getByText("The verification code is added when you sign.")).toBeVisible();
  await page.getByRole("button", { name: "Put on hold" }).click();
  const hold = page.getByRole("dialog", { name: "Put TRN-0316 on hold" });
  await hold.getByLabel("Reason").fill("The receiver's details need confirming");
  await hold.getByLabel("Message to the student (optional)").fill("MTN Foundation's email address was returned as not found. Please confirm the right address.");
  await hold.getByRole("button", { name: "Put on hold" }).click();
  await expect(page.getByText(/TRN-0316 on hold · Adeola Okafor is told/)).toBeVisible();
  await shot(page, "17-on-hold");
  await page.getByRole("button", { name: "Release the hold" }).click();
  await expect(page.getByText(/Hold released/)).toBeVisible();
  await page.getByRole("button", { name: "Sign and issue" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Sign now" }).click();
  await expect(page.getByText(/Signed · verification code TRN-/)).toBeVisible();
  const code = ((await page.getByText(/Signed · verification code TRN-/).textContent()) ?? "").match(/TRN-[A-Z0-9]{4}-[A-Z0-9]{4}/)![0];
  await shot(page, "18-signed");
  // the director reads but cannot act
  await staff(page, DIRECTOR);
  expect((await call(page, "POST", "/results/transcripts/trn-310/sign")).body.error).toBe("read_only");

  // TR-03 Adeola downloads her copy
  await a.reload();
  await expect(a.getByText("Signed and sent").first()).toBeVisible();
  await expect(a.getByText(code).first()).toBeVisible();
  const pdf = await a.request.get(wesley(`/api/v1/results/me/transcripts/trn-316/transcript.pdf`));
  expect((await pdf.body()).subarray(0, 4).toString()).toBe("%PDF");
  await shot(a, "19-signed-download");

  // TR-04 anyone checks the code
  const anon = await browser.newPage();
  await anon.goto(wesley(`/verify-results?code=${code}`));
  await expect(anon.getByText("TRANSCRIPT", { exact: true })).toBeVisible();
  await expect(anon.getByText(/This official transcript is genuine\. Signed for the Registrar by Mr Gbenga Adewale/)).toBeVisible();
  await shot(anon, "20-verify-transcript", true);
  await anon.goto(wesley("/verify-results?code=TRN-2222-2222"));
  await expect(anon.getByText("We could not find a document with this code. Check the code on the document.")).toBeVisible();
  await anon.close();

  // a student whose results are held cannot ask
  expect((await call(page, "POST", "/dev/b10/transcript-hold", { on: true })).status).toBe(200);
  await a.goto(wesley("/results/transcripts"));
  await a.getByRole("button", { name: "Request a transcript" }).first().click();
  const f2 = a.getByRole("dialog", { name: "Request a transcript" });
  await f2.getByText("Student copy (not official) · ₦2,000").click();
  await f2.getByRole("button", { name: /^Request · ₦2,000/ }).click();
  await expect(f2.getByText("You cannot request a transcript yet")).toBeVisible();
  await expect(f2.getByText("Results are on hold (a conduct case), so a transcript cannot be issued yet. Contact the Registry.")).toBeVisible();
  await shot(a, "21-transcript-refused-hold");
  expect((await call(page, "POST", "/dev/b10/transcript-hold", { on: false })).status).toBe(200);
  await a.context().close();
});

test("RS-09d broadsheet per programme as Excel and PDF; RP assessment completion; RP-04 the NUC pack and past packs", async ({ page }) => {
  await staff(page, DIRECTOR);
  await page.goto(wesley("/staff/results/broadsheet?departmentId=d-csc&level=200"));
  await pickOption(page, page.getByRole("button", { name: /^Programme:/ }), { label: "B.Sc. Computer Science" });
  await page.waitForURL(/programmeId=pg-csc/);
  await expect(page.getByRole("heading", { name: /Broadsheet · B\.Sc\. Computer Science 200L/ })).toBeVisible();
  const xl = page.waitForEvent("download");
  await page.getByRole("button", { name: "Excel" }).click();
  expect((await xl).suggestedFilename()).toBe("broadsheet-bsc-csc-odl-200.xlsx");
  const pd = page.waitForEvent("download");
  await page.getByRole("button", { name: "PDF" }).click();
  expect((await pd).suggestedFilename()).toBe("broadsheet-bsc-csc-odl-200.pdf");
  await shot(page, "22-broadsheet-programme");

  await page.goto(wesley("/staff/dashboard/reports"));
  await pickOption(page, "Report", { label: "Assessment completion" }, { exact: true });
  await page.getByRole("button", { name: "Show report" }).click();
  await expect(page.getByRole("heading", { name: /Assessment completion by centre .* waiting for quizzes and assignments/ })).toBeVisible();
  await pickOption(page, "Report", { label: "Results (pass rate)" }, { exact: true });
  await expect(page.getByLabel("Centre", { exact: true })).toBeVisible();
  await expect(page.getByLabel("Programme", { exact: true })).toBeVisible();
  const zip = page.waitForEvent("download");
  await page.getByRole("button", { name: "Build and download the pack" }).click();
  expect((await zip).suggestedFilename()).toBe("nuc-pack-2026-2027.zip");
  await expect(page.getByText(/Pack ready · nuc-pack-2026-2027\.zip/)).toBeVisible();
  await expect(page.getByRole("table", { name: "Past NUC packs" }).getByRole("row")).toHaveCount(3);
  await shot(page, "23-reports-nuc-pack");
  // a coordinator cannot build it
  await staff(page, COORD);
  expect((await call(page, "POST", "/reporting/nuc-packs")).body.error).toBe("not_your_centre");
});

test("CT-01 / CT-02 / CT-02b room timetable: a clash offers the free room; weekly; move; cancel the series; a room out of use", async ({ page }) => {
  await staff(page, COORD);
  const sat = nextSaturday();
  await page.goto(wesley(`/staff/centre/timetable?week=${sat}`));
  await expect(page.getByRole("heading", { name: /Room timetable · Akure Study Centre/ })).toBeVisible();
  await expect(page.getByText("Mock CBT for 100 level")).toBeVisible();
  await shot(page, "24-room-timetable");
  // a clash with the mock CBT: the free room is offered
  await page.getByRole("button", { name: "Book a room" }).click();
  const book = page.getByRole("dialog", { name: "Book a room" });
  await pickOption(book, "Room", /^CBT Room 1/);
  await pickOption(book, "What for", { label: "Revision" });
  await book.getByLabel("Title").fill("CSC 201 revision class");
  await book.getByLabel("Date").fill(sat);
  await book.getByLabel("Starts").fill("10:00");
  await book.getByLabel("Ends").fill("12:00");
  await book.getByRole("button", { name: "Book the room" }).click();
  await expect(book.getByText(/CBT Room 1 has Mock CBT for 100 level at that time .* Free instead: CBT Lab 1\./)).toBeVisible();
  await shot(page, "25-clash-free-room");
  await book.getByRole("button", { name: "Use CBT Lab 1 instead" }).click();
  await expect(page.getByText(/CBT Lab 1 booked ·/)).toBeVisible();
  await expect(page.getByText("CSC 201 revision class")).toBeVisible();
  // weekly for 3 weeks, then cancel the series
  await page.getByRole("button", { name: "Book a room" }).click();
  await pickOption(book, "Room", /^Hall B/);
  await pickOption(book, "What for", { label: "Meeting" });
  await book.getByLabel("Title").fill("Tutors' meeting");
  await book.getByLabel("Date").fill(sat);
  await book.getByLabel("Starts").fill("13:00");
  await book.getByLabel("Ends").fill("14:00");
  await book.getByLabel("Repeat every week").check();
  await book.getByLabel("For how many weeks").fill("3");
  await book.getByRole("button", { name: "Book for 3 weeks" }).click();
  await expect(page.getByText("Hall B booked for 3 weeks")).toBeVisible();
  const meeting = page.locator("li").filter({ hasText: "Tutors' meeting" });
  await meeting.getByRole("button", { name: "Move" }).click();
  const move = page.getByRole("dialog", { name: "Move Tutors' meeting" });
  await move.getByLabel("Starts").fill("15:00");
  await move.getByLabel("Ends").fill("16:00");
  await move.getByRole("button", { name: "Move it" }).click();
  await expect(page.getByText(/Moved to .* 3:00 pm – 4:00 pm/)).toBeVisible();
  await meeting.getByRole("button", { name: "Cancel" }).click();
  const cancel = page.getByRole("dialog", { name: "Cancel Tutors' meeting" });
  await cancel.getByLabel("Why is it cancelled?").fill("Moved to the main campus");
  await cancel.getByLabel("Also cancel every later week of this series").check();
  await cancel.getByRole("button", { name: "Cancel the booking" }).click();
  await expect(page.getByText("3 bookings cancelled")).toBeVisible();
  // CT-01b out of use: nothing can be booked there
  const room = page.locator("section").filter({ has: page.getByRole("heading", { name: "CBT Room 1 · 30 seats" }) });
  await room.getByRole("button", { name: "Out of use" }).click();
  await page.getByRole("dialog", { name: "Mark CBT Room 1 out of use" }).getByLabel("Why").fill("The roof is leaking");
  await page.getByRole("dialog", { name: "Mark CBT Room 1 out of use" }).getByRole("button", { name: "Mark out of use" }).click();
  await expect(page.getByText("Out of use · The roof is leaking")).toBeVisible();
  await page.getByRole("button", { name: "Book a room" }).click();
  await pickOption(book, "Room", /^CBT Room 1/);
  await book.getByLabel("Title").fill("Staff meeting");
  await book.getByLabel("Date").fill(sat);
  await book.getByLabel("Starts").fill("16:00");
  await book.getByLabel("Ends").fill("17:00");
  await book.getByRole("button", { name: "Book the room" }).click();
  await expect(book.getByText("CBT Room 1 is out of use (The roof is leaking). Choose another room.")).toBeVisible();
  await shot(page, "26-room-out-of-use");
  await book.getByRole("button", { name: "Close" }).first().click();
  await room.getByRole("button", { name: "Back in use" }).click();
  await expect(page.getByText("CBT Room 1 is back in use")).toBeVisible();
});

test("CT-03 / CT-04 / CT-03b centre issues: log, assign, resolve, history; another centre refused; management reads only", async ({ page }) => {
  await staff(page, COORD);
  await page.goto(wesley("/staff/issues"));
  await expect(page.getByRole("heading", { name: "Centre issues · Akure Study Centre" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Generator down since morning", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Log an issue" }).click();
  const log = page.getByRole("dialog", { name: "Log an issue at Akure Study Centre" });
  await pickOption(log, "Kind", { label: "Internet" });
  await log.getByRole("button", { name: "Log the issue" }).click();
  await expect(log.getByText(/Write a short title/)).toBeVisible();
  await log.getByLabel("Title").fill("No internet in CBT Room 1");
  await log.getByLabel("What is happening (optional)").fill("The router lost power after the storm.");
  await pickOption(log, "Room (optional)", /^CBT Room 1/);
  await log.getByLabel("It affects an exam room in the next 7 days").check();
  await shot(page, "27-log-an-issue");
  await log.getByRole("button", { name: "Log the issue" }).click();
  await expect(page.getByText("Issue logged · the exams unit is told")).toBeVisible();
  await page.getByRole("button", { name: "Add an update" }).click();
  const up = page.getByRole("dialog", { name: "Add an update" });
  await pickOption(up, "Status", { label: "Assigned to someone" });
  await up.getByRole("button", { name: "Post update" }).click();
  await expect(up.getByText(/Write who is fixing it/)).toBeVisible();
  await up.getByLabel("Who is fixing it").fill("Mr Tunde (technician)");
  await up.getByLabel("What has changed").fill("Technician booked for tomorrow 9 am.");
  await up.getByRole("button", { name: "Post update" }).click();
  await expect(page.getByText("Update posted · Assigned")).toBeVisible();
  await page.getByRole("button", { name: "Add an update" }).click();
  await pickOption(up, "Status", { label: "Resolved" });
  await up.getByLabel("What has changed").fill("Router replaced; tested on all 30 computers.");
  await up.getByRole("button", { name: "Post update" }).click();
  await expect(page.getByText("Update posted · Resolved")).toBeVisible();
  await expect(page.getByText("Assigned → Resolved")).toBeVisible();
  const issueUrl = page.url().split("?")[0];
  await shot(page, "28-issue-history");
  // another centre is refused
  await page.goto(wesley("/staff/issues?centre=ce-ond"));
  await expect(page.getByRole("heading", { name: "This is not your centre" })).toBeVisible();
  // CT-05 the ODeL office sees every centre; management reads only
  await staff(page, DIRECTOR);
  await page.goto(wesley("/staff/issues?status=ALL"));
  await expect(page.getByRole("link", { name: "Power cuts during evening classes", exact: true })).toBeVisible();
  await shot(page, "29-all-centres-issues");
  await staff(page, MANAGEMENT);
  await page.goto(issueUrl);
  await expect(page.getByRole("heading", { name: "No internet in CBT Room 1" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Add an update" })).toHaveCount(0);
});

test("SA-01 / SA-07 / SA-06 / SA-08: find a university; switch online exams off (feature_off where the web hits it); health; a support view that ends", async ({ browser, page }) => {
  await signInConsole(page);
  await enterCode(page, "123456");
  await page.getByRole("button", { name: "Verify" }).click();
  await expect(page.getByRole("heading", { name: "Universities on the platform" })).toBeVisible();
  await page.getByRole("searchbox", { name: "Search universities" }).fill("wesl");
  await page.waitForURL(/q=wesl/);
  await expect(page.locator("table").getByRole("link", { name: /Wesley University/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /^Live \d+$/ })).toBeVisible();
  await shot(page, "30-universities-search");

  // SA-07 / SA-07b
  await page.goto(consoleHost(`/features?tenant=${WESLEY_ID}`));
  await page.getByRole("switch", { name: /Online proctored exams for Wesley/ }).click();
  const sw = page.getByRole("dialog", { name: /Turn off online proctored exams for Wesley/ });
  await sw.getByRole("button", { name: "Switch off" }).click();
  await expect(sw.getByText(/Write the reason/)).toBeVisible();
  await sw.getByLabel("Reason").fill("The university asked to pause online exams until the new term.");
  await shot(page, "31-switch-off");
  await sw.getByRole("button", { name: "Switch off" }).click();
  await expect(page.getByText("Online proctored exams switched off · logged")).toBeVisible();
  await expect(page.getByRole("switch", { name: /Online proctored exams for Wesley/ })).toHaveAttribute("aria-checked", "false");
  await expect(page.getByText("Not available yet")).toBeVisible();

  // where the web hits it
  const ex = await browser.newPage();
  await staff(ex, EXAM_OFFICER);
  await ex.goto(wesley("/staff/proctoring"));
  await expect(ex.getByText("Online proctored exams are switched off for your university. Ask the ODeL office if you need them.")).toBeVisible();
  await shot(ex, "32-feature-off-exam-officer");
  await ex.close();
  const a = await adeola(browser);
  await a.goto(wesley("/exams/online/ex-c103"));
  await a.getByRole("button", { name: "Check my camera" }).click();
  await expect(a.getByText("Online exams are switched off")).toBeVisible();
  await expect(a.getByText(/Ask the ODeL office if you need them\./)).toBeVisible();
  await shot(a, "33-feature-off-student");
  await a.context().close();
  await page.getByRole("switch", { name: /Online proctored exams for Wesley/ }).click();
  await page.getByRole("dialog", { name: /Turn on online proctored exams/ }).getByLabel("Reason").fill("Back on for the new term.");
  await page.getByRole("dialog", { name: /Turn on online proctored exams/ }).getByRole("button", { name: "Switch on" }).click();
  await expect(page.getByText("Online proctored exams switched on · logged")).toBeVisible();

  // SA-06
  await page.goto(consoleHost("/health"));
  await expect(page.getByText("All systems working")).toBeVisible();
  await expect(page.getByRole("table", { name: "Services" })).toBeVisible();
  await expect(page.getByText("3 emails failed in the last 24 hours.")).toBeVisible();
  await page.getByRole("button", { name: "Check now" }).click();
  await shot(page, "34-platform-health");

  // SA-08: reason and ticket required; the banner; ended
  await page.goto(consoleHost("/support"));
  await page.getByRole("searchbox", { name: "Find an account" }).fill("adeola");
  await page.waitForURL(/q=adeola/);
  await page.getByRole("button", { name: "View account" }).first().click();
  const start = page.getByRole("dialog", { name: "Support view of Adeola Okafor" });
  await start.getByRole("button", { name: "Start the view" }).click();
  await expect(start.getByText("Write why you need to look (at least 10 characters).")).toBeVisible();
  await expect(start.getByText("Link the support ticket, like TK-2047.")).toBeVisible();
  await start.getByLabel("Why do you need to look?").fill("Adeola cannot see her MTH 202 review result");
  await start.getByLabel("Linked ticket (required)").fill("TK-2047");
  await start.getByRole("button", { name: "Start the view" }).click();
  await expect(page.getByText(/Support view of Adeola Okafor · read-only · ends .* · every view is logged/)).toBeVisible();
  await expect(page.getByRole("button", { name: "End view" })).toBeVisible();
  await shot(page, "35-support-view");
  const viewId = page.url().split("/").pop()!;
  expect((await call(page, "POST", `/dev/support-views/${viewId}/expire`)).status).toBe(200);
  await page.reload();
  await expect(page.getByRole("heading", { name: "This support view has ended" })).toBeVisible();
  await expect(page.getByText(/Start a new one with a reason if you still need to look\./)).toBeVisible();
  await shot(page, "36-support-view-ended");
  await page.goto(consoleHost(`/audit?tenantId=${WESLEY_ID}`));
  await expect(page.getByText(/started a support view of Adeola Okafor \(TK-2047\)/).first()).toBeVisible();
  await expect(page.getByText(/Online proctored exams switched off for Wesley/).first()).toBeVisible();
  await shot(page, "37-audit-trail");
});
