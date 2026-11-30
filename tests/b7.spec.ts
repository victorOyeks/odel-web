import { expect, test, type Browser, type Page } from "@playwright/test";
import { enterCode, pickOption, signInAs, wesley } from "./helpers";

// B7 Centres and dashboards on the mock, end to end: Mrs Bisi Ade's Akure dashboard (412 students, 37 inactive) → she messages
// the inactive students (ticked and "Message these 37") and Adeola from her record, adds a note, exports the list → marks two
// CBT Room 1 computers out of service (30 → 28) and puts one back (29), records a check → adds, edits and cancels a session →
// opens check-in for Saturday's MTH 211 revision tutorial; Adeola scans the QR on her phone and is present; Grace Eze (not on
// the list) is refused; an old code has expired; after closing, check-in is closed → the register with an offline mark sent
// later, "some not marked", a correction on a past register → a centre change request the ODeL admin approves → Dr Afolabi's
// programme health across 28 centres, a course not ready and a message to its lecturer, reports → Prof. Adebayo's read-only
// overview. Edge cases: a new session with no data, no camera, another centre refused, management cannot change anything.
const SHOTS = process.env.B7_SHOTS;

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
    await page.getByRole("button", { name: /^Continue as/ }).click();
    await page.waitForURL((u) => !u.pathname.includes("/role"));
  }
  // every B7 role is sent on from /staff to its own dashboard
  await page.waitForURL((u) => u.pathname !== "/staff");
  await page.waitForLoadState("load");
}

/** Adeola Okafor on her phone: activates her account the first time, or resets her password when another spec already did. */
async function adeola(browser: Browser) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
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
  return page;
}

/** Grace Eze (Akure, not registered for MTH 211) on her phone. */
async function grace(browser: Browser) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  // no camera permission (CI-02e)
  await ctx.addInitScript(() => {
    if (navigator.mediaDevices) navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException("Permission denied", "NotAllowedError"));
  });
  const page = await ctx.newPage();
  await page.goto(wesley("/sign-in"));
  await page.getByLabel(/Matric number or email/).fill("WU/ODL/25/0107");
  await page.getByLabel("Password", { exact: true }).fill("Password1");
  await page.getByRole("button", { name: /^Sign in/ }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/sign-in"));
  return page;
}

const COORD = /Mrs Bisi Ade, Akure coordinator/;
const DIRECTOR = /Dr Ronke Afolabi, ODeL director/;
const MANAGEMENT = /Prof\. Bayo Adebayo, management/;

test.describe.configure({ mode: "serial" });

test.beforeAll(async ({ browser }) => {
  const page = await browser.newPage();
  await staff(page, COORD);
  expect((await call(page, "POST", "/dev/centre/mock/reset")).status).toBe(200);
  await page.close();
});

test("CD-01 Akure's dashboard: cards open their lists; 37 inactive students", async ({ page }) => {
  await staff(page, COORD);
  await expect(page).toHaveURL(/\/staff\/centre$/);
  await expect(page.getByRole("heading", { name: "Akure Study Centre", level: 1 })).toBeVisible();
  await expect(page.getByText("412", { exact: true })).toBeVisible();
  await expect(page.getByText("389", { exact: true })).toBeVisible();
  await expect(page.getByText("371", { exact: true })).toBeVisible();
  await expect(page.getByText("71%", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "37 inactive students" })).toBeVisible();
  await expect(page.getByText(/Updated (just now|\d+ min ago)/).first()).toBeVisible();
  await expect(page.getByRole("link", { name: "GST 201 tutorial" })).toBeVisible();
  await shot(page, "01-coordinator-dashboard");
  // a card opens its list with the filter on
  await page.getByRole("link", { name: /^Fee paid: 389/ }).click();
  await expect(page).toHaveURL(/fee=PAID/);
  await expect(page.getByText(/389 of 412 students · Fee paid/)).toBeVisible();
});

test("CD-02c / CD-08: message ticked inactive students and all 37; delivery per recipient; export", async ({ page }) => {
  await staff(page, COORD);
  await page.getByRole("link", { name: "37 inactive students" }).click();
  await expect(page).toHaveURL(/activity=INACTIVE/);
  await expect(page.getByText(/37 of 412 students · Inactive 14\+ days/)).toBeVisible();
  const ticks = page.locator("table").getByRole("checkbox", { name: /^Tick (?!every)/ });
  for (let i = 0; i < 3; i++) await ticks.nth(i).check();
  await expect(page.getByText("3 selected")).toBeVisible();
  await shot(page, "02-students-inactive-three-ticked");
  await page.getByRole("button", { name: "Message 3 students" }).click();
  const panel = page.getByRole("dialog", { name: "Message 3 students" });
  await expect(panel.getByText("Sent by email and in the portal's bell. No SMS.")).toBeVisible();
  await panel.getByLabel("Subject").fill("We miss you at Akure");
  await panel.getByLabel("Message").fill("We have not seen you on the portal for two weeks. Call the centre on 0803 412 7712 if you need help.");
  await panel.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText(/Message sent to 3 students/)).toBeVisible();
  await page.getByRole("button", { name: "Clear" }).click();
  await page.getByRole("button", { name: "Message these 37" }).click();
  const all = page.getByRole("dialog", { name: "Message these 37" });
  await all.getByLabel("Subject").fill("Your centre is open on Saturday");
  await all.getByLabel("Message").fill("Come to the MTH 211 revision tutorial on Saturday at 10 am in Hall B.");
  await all.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText(/Message sent to 37 students/)).toBeVisible();
  await page.getByRole("link", { name: "See delivery" }).click();
  await expect(page.getByRole("heading", { name: "Your centre is open on Saturday" })).toBeVisible();
  await expect(page.getByRole("table", { name: "Delivery per recipient" }).getByRole("row")).toHaveCount(38);
  await shot(page, "03-message-delivery");
  // export the filtered list (CD-02b)
  await page.goto(wesley("/staff/centre/students?activity=INACTIVE"));
  const dl = page.waitForEvent("download");
  await page.getByRole("button", { name: "Excel" }).click();
  expect((await dl).suggestedFilename()).toBe("akure-students.xlsx");
  await expect(page.getByText("Export ready · akure-students.xlsx")).toBeVisible();
});

test("CD-02 live search → CD-03 record, CD-03b note, CD-08b message Adeola", async ({ page }) => {
  await staff(page, COORD);
  await page.goto(wesley("/staff/centre/students"));
  await page.getByRole("searchbox", { name: "Search students" }).fill("Adeola");
  await expect(page).toHaveURL(/q=Adeola/);
  await page.locator("table").getByRole("link", { name: "Adeola Okafor" }).click();
  await expect(page.getByRole("heading", { name: "Adeola Okafor", level: 1 })).toBeVisible();
  await expect(page.getByText("Phone screen cracked; uses the centre lab for live classes.")).toBeVisible();
  await page.getByRole("button", { name: "Add a note" }).click();
  await page.getByRole("dialog").getByLabel("Note").fill("Asked for a printed timetable for the MTH 211 revision class.");
  await page.getByRole("dialog").getByRole("button", { name: "Save note" }).click();
  await expect(page.getByText("Asked for a printed timetable for the MTH 211 revision class.")).toBeVisible();
  await page.getByRole("button", { name: "Message Adeola" }).click();
  const m = page.getByRole("dialog", { name: "Message Adeola" });
  await expect(m.getByText("To: Adeola Okafor · WU/ODL/24/0153")).toBeVisible();
  await m.getByLabel("Subject").fill("Your place at Saturday's MTH 211 revision");
  await m.getByLabel("Message").fill("Your place is kept. Scan the code on the screen when you arrive.");
  await m.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText(/Message sent to 1 student/)).toBeVisible();
  await shot(page, "04-student-record");
});

test("CD-04: two computers out of service (30 → 28), one back in service (29), a check recorded", async ({ page }) => {
  await staff(page, COORD);
  await page.goto(wesley("/staff/centre/computers"));
  await page.getByRole("button", { name: "CBT Room 1" }).click();
  await expect(page.getByRole("heading", { name: "CBT Room 1 · 30 of 30 working" })).toBeVisible();
  await page.getByRole("button", { name: "Mark out of service" }).click();
  const d = page.getByRole("dialog", { name: "Mark computers out of service" });
  await d.getByLabel("Computers (seat numbers)").fill("B-07, B-12");
  await d.getByLabel("What is wrong (optional)").fill("No display");
  await expect(d.getByText("CBT Room 1 exam capacity: 30 → 28 working computers.")).toBeVisible();
  await shot(page, "05-out-of-service-dialog");
  await d.getByRole("button", { name: "Mark out of service" }).click();
  await expect(page.getByText("B-07, B-12 out of service · CBT Room 1 now has 28 working (was 30)")).toBeVisible();
  await expect(page.getByRole("heading", { name: "CBT Room 1 · 28 of 30 working" })).toBeVisible();
  await page.getByRole("button", { name: "B-07 out of service, put back in service" }).click();
  const fix = page.getByRole("dialog", { name: "Put B-07 back in service" });
  await fix.getByLabel("What was done (optional)").fill("New monitor");
  await fix.getByRole("button", { name: "Mark as fixed" }).click();
  await expect(page.getByText("B-07 back in service · CBT Room 1 has 29 working")).toBeVisible();
  await expect(page.getByRole("heading", { name: "CBT Room 1 · 29 of 30 working" })).toBeVisible();
  await page.getByRole("button", { name: "Record a check" }).click();
  await page.getByRole("dialog", { name: "Record a check" }).getByRole("button", { name: "Save check" }).click();
  await expect(page.getByText(/^Check recorded · /)).toBeVisible();
  await shot(page, "06-computers-after-fix");
});

test("CD-05b / CD-05c: add a session, edit it, cancel it with the students told", async ({ page }) => {
  await staff(page, COORD);
  await page.goto(wesley("/staff/centre/sessions"));
  await page.getByRole("button", { name: "Add a session" }).click();
  const d = page.getByRole("dialog", { name: "Add an in-person session" });
  await pickOption(d, "Course", /CSC 201/);
  await d.getByLabel("Title (optional)").fill("CSC 201 study group");
  await pickOption(d, "Room", /Hall B/);
  const date = new Date(Date.now() + 3600_000 + 3 * 86400_000).toISOString().slice(0, 10);
  await d.getByLabel("Date").fill(date);
  await d.getByLabel("Starts").fill("14:00");
  await d.getByLabel("Ends").fill("13:00");
  await d.getByRole("button", { name: "Add tutorial" }).click();
  await expect(d.getByText("The end time must be after the start time.")).toBeVisible();
  await d.getByLabel("Ends").fill("16:00");
  await d.getByRole("button", { name: "Add tutorial" }).click();
  await expect(page.getByText(/Tutorial added · \d+ students told/)).toBeVisible();
  const row = page.getByRole("row", { name: /CSC 201 study group/ }).filter({ hasText: "Upcoming" });
  await row.getByRole("button", { name: "Edit" }).click();
  const e = page.getByRole("dialog", { name: "Edit CSC 201 study group" });
  await e.getByLabel("Starts").fill("15:00");
  await e.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText(/Tutorial changed · \d+ students told/)).toBeVisible();
  await page.getByRole("row", { name: /CSC 201 study group/ }).filter({ hasText: "Upcoming" }).getByRole("button", { name: "Edit" }).click();
  const c = page.getByRole("dialog", { name: "Edit CSC 201 study group" });
  await c.getByRole("button", { name: "Cancel this tutorial" }).click();
  await page.getByRole("dialog", { name: "Cancel CSC 201 study group" }).getByLabel("Why is it cancelled?").fill("Hall B is being painted");
  await page.getByRole("dialog", { name: "Cancel CSC 201 study group" }).getByRole("button", { name: "Cancel this tutorial" }).click();
  await expect(page.getByText(/Tutorial cancelled · \d+ students told/)).toBeVisible();
  await expect(page.getByText("Hall B is being painted").first()).toBeVisible();
});

test("CD-06c / CI-01..03: check-in QR; Adeola checks in; Grace refused; expired; closed; no camera", async ({ page, browser }) => {
  await staff(page, COORD);
  // Saturday's MTH 211 revision tutorial, moved to start in 5 minutes (the API's dev shift)
  expect((await call(page, "POST", "/dev/centre/sessions/se-mth211/shift", { startInMinutes: 5 })).status).toBe(200);
  await page.goto(wesley("/staff/centre/sessions/se-mth211/check-in"));
  await page.getByRole("button", { name: "Open check-in" }).click();
  const qr = page.getByRole("img", { name: "Check-in QR code" });
  await expect(qr).toBeVisible();
  await expect(page.getByRole("status", { name: "0 of 24 checked in" })).toBeVisible();
  await expect(page.getByText(/New code in \d+ s/)).toBeVisible();
  await shot(page, "07-check-in-qr");
  const token = (await qr.getAttribute("data-token"))!;
  const old = (await call(page, "GET", "/dev/centre/sessions/se-mth211/old-token")).body.token as string;

  // Adeola scans with her phone's camera: the QR opens /check-in?t=…
  const a = await adeola(browser);
  await expect(a.getByText(/Check-in is open · MTH 211 revision tutorial/)).toBeVisible();
  await shot(a, "08-student-home-check-in-card", true);
  await a.goto(wesley(`/check-in?t=${encodeURIComponent(token)}`));
  await expect(a.getByRole("heading", { name: "You're checked in" })).toBeVisible();
  await expect(a.getByText(/You're marked present for MTH 211 revision tutorial/)).toBeVisible();
  await shot(a, "09-student-checked-in", true);
  // the same code again: already checked in, never a second mark
  await a.goto(wesley(`/check-in?t=${encodeURIComponent(token)}`));
  await expect(a.getByRole("heading", { name: "You are already checked in" })).toBeVisible();
  // CI-02b an old code
  await a.goto(wesley(`/check-in?t=${encodeURIComponent(old)}`));
  await expect(a.getByText("The code has changed")).toBeVisible();
  await expect(a.getByText("This code has changed. Scan the code on the screen again.")).toBeVisible();
  await shot(a, "10-student-code-expired", true);

  await expect(page.getByRole("status", { name: "1 of 24 checked in" })).toBeVisible({ timeout: 10_000 });
  await expect(page.getByText(/Adeola Okafor/)).toBeVisible();

  // CI-02e no camera → type the code; CI-02c Grace is not on the list
  const g = await grace(browser);
  await g.goto(wesley("/check-in"));
  await g.getByRole("button", { name: "Scan the code" }).click();
  await expect(g.getByText(/Camera not allowed\. Type the 6-character code/)).toBeVisible();
  await shot(g, "11-student-no-camera", true);
  const code = (await page.locator("[data-code]").getAttribute("data-code"))!;
  await g.getByLabel("Code under the QR").fill(`${code.slice(0, 3)} ${code.slice(3)}`);
  await g.getByRole("button", { name: "Check in" }).click();
  await expect(g.getByText("You are not on this list")).toBeVisible();
  await expect(g.getByText(/It is for students registered for MTH 211 at Akure Study Centre/)).toBeVisible();
  await shot(g, "12-student-not-on-list", true);
  await g.getByLabel("Code under the QR").fill("ZZZ 999");
  await g.getByRole("button", { name: "Check in" }).click();
  await expect(g.getByText("That code is not right. Check the code under the QR and try again.")).toBeVisible();
  await expect(page.getByText(/Grace Eze · Not on this tutorial's list/)).toBeVisible({ timeout: 10_000 });

  // CD-06g close; CI-02d closed
  await page.getByRole("button", { name: "Close check-in" }).click();
  await expect(page.getByRole("heading", { name: "Check-in closed" })).toBeVisible();
  await shot(page, "13-check-in-closed");
  await a.goto(wesley(`/check-in?t=${encodeURIComponent(token)}`));
  await expect(a.getByText("Check-in has closed")).toBeVisible();
  await a.context().close();
  await g.context().close();
});

test("CD-06 / CD-06b / CD-06d: register with an offline mark sent later; some not marked → absent", async ({ page, context }) => {
  await staff(page, COORD);
  await page.goto(wesley("/staff/centre/sessions/se-mth211"));
  await expect(page.getByRole("heading", { name: /Mark attendance · MTH 211 revision tutorial/ })).toBeVisible();
  const reg = page.getByRole("list", { name: "Register" });
  await expect(reg.getByRole("radiogroup", { name: "Mark Adeola Okafor" }).getByRole("radio", { name: "Present" })).toHaveAttribute("aria-checked", "true");
  await reg.getByRole("radiogroup", { name: "Mark Tunde Ajayi" }).getByRole("radio", { name: "Present" }).click();
  await context.setOffline(true);
  await expect(page.getByText("You are offline")).toBeVisible();
  const third = reg.getByRole("radiogroup").nth(3);
  await third.getByRole("radio", { name: "Late" }).click();
  await shot(page, "14-register-offline");
  await context.setOffline(false);
  await expect(page.getByText("Back online · attendance sent")).toBeVisible();
  await page.getByRole("button", { name: "Save attendance" }).click();
  const ask = page.getByRole("alertdialog", { name: /students are not marked/ });
  await expect(ask).toBeVisible();
  await shot(page, "15-some-not-marked");
  await ask.getByRole("button", { name: "Mark them absent" }).click();
  await expect(page).toHaveURL(/\/staff\/centre\/sessions/);
  await expect(page.getByText(/Attendance saved · 3 of 24 present/)).toBeVisible();
});

test("CD-05d: a past register, corrected with a reason", async ({ page }) => {
  await staff(page, COORD);
  await page.goto(wesley("/staff/centre/sessions/se-csc201"));
  await expect(page.getByRole("heading", { name: "Attendance · CSC 201 study group" })).toBeVisible();
  await expect(page.getByText(/15 of 18 · saved/)).toBeVisible();
  const absent = page.getByRole("list", { name: "Register" }).getByRole("listitem").filter({ hasText: "Absent" }).first();
  const name = (await absent.locator("span").first().textContent())!.trim();
  await absent.getByRole("button", { name: /^Correct/ }).click();
  const d = page.getByRole("dialog", { name: `Correct attendance · ${name}` });
  await d.getByLabel("Reason").fill("Arrived after the register was taken");
  await d.getByRole("button", { name: "Save correction" }).click();
  await expect(page.getByText(`Attendance corrected · ${name} is now present`)).toBeVisible();
  await expect(page.getByText(/Absent → Present · “Arrived after the register was taken”/)).toBeVisible();
  await shot(page, "16-past-register-corrected");
});

test("CD-07b / CD-07c and W-14: a change request, refused twice, approved by the ODeL admin", async ({ page }) => {
  await staff(page, COORD);
  await page.goto(wesley("/staff/centre/profile"));
  await page.getByRole("button", { name: "Request a change" }).click();
  const d = page.getByRole("dialog", { name: "Request a change" });
  await d.getByLabel("New value").fill("Mon–Sat 8:00 am – 7:00 pm");
  await d.getByLabel("Why (optional)").fill("Students ask to stay after work.");
  await d.getByRole("button", { name: "Send request" }).click();
  await expect(page.getByText(/Opening hours: change requested .* waiting for the ODeL office/).first()).toBeVisible();
  await page.getByRole("button", { name: "Request a change" }).click();
  await d.getByLabel("New value").fill("Mon–Sat 7:00 am – 7:00 pm");
  await d.getByRole("button", { name: "Send request" }).click();
  await expect(d.getByText("There is already a request for opening hours waiting. Withdraw it first.")).toBeVisible();
  await shot(page, "17-change-requested");

  await staff(page, /^ODeL admin, returning/);
  await page.goto(wesley("/staff/centres"));
  await page.getByRole("link", { name: "Review" }).click();
  const row = page.getByRole("row", { name: /Akure Study Centre/ });
  await row.getByRole("button", { name: "Approve" }).click();
  await expect(page.getByText("Approved · Akure Study Centre · Opening hours is now Mon–Sat 8:00 am – 7:00 pm")).toBeVisible();
  await staff(page, COORD);
  await page.goto(wesley("/staff/centre/profile"));
  await expect(page.getByText("Mon–Sat 8:00 am – 7:00 pm").first()).toBeVisible();
  await expect(page.getByText(/Opening hours: approved/)).toBeVisible();
});

test("a coordinator asking for another centre is refused plainly", async ({ page }) => {
  await staff(page, COORD);
  await page.goto(wesley("/staff/centre?centre=ce-lag"));
  await expect(page.getByRole("heading", { name: "This is not your centre" })).toBeVisible();
  await expect(page.getByText(/This is Lagos \(Ikeja\) Study Centre\. You can only see the centres you coordinate\./)).toBeVisible();
  await page.goto(wesley("/staff/centre/students/ce-lag-kola"));
  await expect(page.getByText(/Kola Obi is a student at Lagos \(Ikeja\) Study Centre, not Akure Study Centre\./)).toBeVisible();
  const r = await call(page, "POST", "/centre/centres/ce-akr/messages", { to: { studentIds: ["ce-lag-kola"] }, subject: "Hi", body: "Hi" });
  expect(r.status).toBe(403);
  expect(r.body.error).toBe("not_your_centre");
  await page.goto(wesley("/staff/dashboard"));
  await expect(page).toHaveURL(/\/staff\/centre$/);
  await shot(page, "18-another-centre-refused");
});

test("DR-01 … DR-08: programme health, a centre in detail, a course not ready, message its lecturer, reports, refresh", async ({ page }) => {
  await staff(page, DIRECTOR);
  await expect(page).toHaveURL(/\/staff\/dashboard$/);
  await expect(page.getByRole("heading", { name: "Programme health" })).toBeVisible();
  await expect(page.getByText(/28 centres/)).toBeVisible();
  await expect(page.getByText("3,512", { exact: true })).toBeVisible();
  await expect(page.getByText("Waiting for you")).toBeVisible();
  await shot(page, "19-director-dashboard");
  await page.getByRole("button", { name: "Refresh now" }).click();
  await expect(page.getByText("Refresh started. The numbers update in a minute.")).toBeVisible();
  await page.getByRole("button", { name: "Refresh now" }).click();
  await expect(page.getByText(/You can refresh again from/)).toBeVisible();
  // a summary number opens its list
  await page.getByRole("link", { name: /^Weekly active: / }).click();
  await expect(page).toHaveURL(/sort=weeklyActive/);
  await expect(page.getByRole("table", { name: "Study centres" }).getByRole("row").nth(1)).toContainText("Port Harcourt");
  await page.getByRole("link", { name: /Needs attention/ }).click();
  await expect(page.getByRole("table", { name: "Study centres" })).toContainText("No coordinator");
  await page.getByRole("link", { name: "Port Harcourt" }).click();
  await expect(page.getByRole("heading", { name: "Port Harcourt", level: 1 })).toBeVisible();
  await expect(page.getByText("Needs a call")).toBeVisible();
  await page.getByRole("button", { name: "Message the coordinator" }).click();
  const mc = page.getByRole("dialog", { name: "Message the coordinator" });
  await expect(mc.getByText("To: Ibim George · Port Harcourt")).toBeVisible();
  await mc.getByLabel("Subject").fill("Weekly activity at Port Harcourt");
  await mc.getByLabel("Message").fill("Activity is at 48%. Can we talk on Monday about the inactive students?");
  await mc.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText("Message sent to Ibim George")).toBeVisible();
  await shot(page, "20-director-centre");
  await page.getByRole("link", { name: "Courses", exact: true }).click();
  await expect(page.getByRole("table", { name: "Courses at this centre" })).toBeVisible();
  await page.getByRole("link", { name: "Students", exact: true }).click();
  await expect(page.getByRole("table", { name: "Students" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Message \d+ students|Message these/ })).toHaveCount(0);

  await page.goto(wesley("/staff/dashboard"));
  await page.getByRole("link", { name: /No content for 2 weeks/ }).click();
  await expect(page).toHaveURL(/filter=NO_CONTENT/);
  await page.getByRole("link", { name: /MTH 211/ }).click();
  await expect(page.getByRole("heading", { name: "MTH 211 · Linear Algebra I" })).toBeVisible();
  await expect(page.getByText(/No new content for two weeks/)).toBeVisible();
  await page.getByRole("button", { name: "Message lecturer" }).click();
  const ml = page.getByRole("dialog", { name: "Message lecturer" });
  await ml.getByLabel("Copy the HOD (Dr Bola Ojo)").check();
  await ml.getByLabel("Subject").fill("MTH 211 content for weeks 4 and 5");
  await ml.getByLabel("Message").fill("Students have had no new MTH 211 content for two weeks. Please upload weeks 4 and 5 by Friday.");
  await ml.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText("Message sent to Prof. Kunle Ade")).toBeVisible();
  await shot(page, "21-course-not-ready");
  // ECO 203 has no lecturer: the row offers the HOD (DR-05c)
  await page.goto(wesley("/staff/dashboard/courses?filter=NO_LECTURER"));
  await expect(page.getByRole("row", { name: /ECO 203/ }).getByRole("button", { name: "Message HOD" })).toBeVisible();

  await page.goto(wesley("/staff/dashboard/programmes"));
  await expect(page.getByRole("table", { name: "Programmes" })).toContainText("B.Sc. Computer Science");
  await page.goto(wesley("/staff/dashboard/reports"));
  await page.getByRole("button", { name: "Show report" }).click();
  await expect(page.getByRole("heading", { name: /Enrolment by centre/ })).toBeVisible();
  const dl = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download Excel" }).click();
  expect((await dl).suggestedFilename()).toBe("enrolment-by-centre.xlsx");
  await expect(page.getByText("Export ready · enrolment-by-centre.xlsx")).toBeVisible();
  await shot(page, "22-reports-preview");
});

test("MG-01 … MG-05: management reads everything and can change nothing", async ({ page }) => {
  await staff(page, MANAGEMENT);
  await expect(page).toHaveURL(/\/staff\/dashboard$/);
  await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible();
  await expect(page.getByText("Students per lecturer")).toBeVisible();
  await expect(page.getByRole("button", { name: "Refresh now" })).toHaveCount(0);
  const dl = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download overview (PDF)" }).click();
  expect((await dl).suggestedFilename()).toBe("odel-overview-2026-2027.pdf");
  await shot(page, "23-management-overview");
  await page.getByRole("link", { name: /^Study centres: 28/ }).click();
  await expect(page.getByRole("table", { name: "Study centres" })).toBeVisible();
  await page.getByRole("link", { name: "Akure" }).click();
  await expect(page.getByRole("button", { name: "Message the coordinator" })).toHaveCount(0);
  await page.goto(wesley("/staff/dashboard/courses"));
  await expect(page.getByRole("button", { name: /Message (lecturer|HOD)/ })).toHaveCount(0);
  await page.goto(wesley("/staff/dashboard/results"));
  await expect(page.getByRole("heading", { name: "Pass rates" })).toBeVisible();
  for (const [m, p, b] of [
    ["POST", "/reporting/refresh", {}],
    ["POST", "/centre/centres/ce-akr/messages", { to: { filter: { activity: "INACTIVE" } }, subject: "Hi", body: "Hi" }],
    ["POST", "/centre/messages/staff", { to: "LECTURER", courseId: "c-mth211", subject: "Hi", body: "Hi" }],
    ["POST", "/centre/centres/ce-akr/change-requests", { field: "PHONE", proposed: "0800" }],
  ] as const) {
    const r = await call(page, m, p, b);
    expect(r.status, p).toBe(403);
    expect(r.body.error, p).toBe("read_only");
  }
});

test("CD-01b / DR-01b: a new session with no data", async ({ page }) => {
  await staff(page, COORD);
  expect((await call(page, "PUT", "/dev/centre/mock", { newSession: true })).status).toBe(200);
  await page.goto(wesley("/staff/centre"));
  await expect(page.getByRole("heading", { name: "A new session is starting" })).toBeVisible();
  await expect(page.getByText("Students imported · by the ODeL office · 20 Sep")).toBeVisible();
  await shot(page, "24-coordinator-new-session");
  await staff(page, DIRECTOR);
  await expect(page.getByRole("heading", { name: "Week 1 of a new session" })).toBeVisible();
  await shot(page, "25-director-new-session");
  expect((await call(page, "POST", "/dev/centre/mock/reset")).status).toBe(200);
});

test("Mr Femi Ola coordinates two centres: the centre switcher", async ({ page }) => {
  await staff(page, /Mr Femi Ola, coordinator of two centres/);
  await expect(page.getByRole("heading", { name: "Ondo (main campus)", level: 1 })).toBeVisible();
  await pickOption(page, page.getByRole("combobox", { name: "Choose a centre" }).or(page.getByRole("button", { name: "Choose a centre" })), /Ibadan Study Centre/);
  await expect(page.getByRole("heading", { name: "Ibadan Study Centre", level: 1 })).toBeVisible();
});
