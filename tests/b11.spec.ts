import { expect, test, type Page } from "@playwright/test";
import { enterCode, pickOption, signInAs, wesley } from "./helpers";

// B11 Close the semester, start the next, on the mock: Dr Ronke Afolabi closes 2026/2027's 1st semester (blocked by an
// unpublished sheet and two requests until they are dealt with), opens the 2nd (the fee read-only), Adeola sees her
// "Semester closed" card and Chidinma her archived courses, the coordinator gets the read-only notice; the 2nd closes, the
// next-session wizard runs (dates → copy review → promotion preview with live search → confirm), the promotion is undone,
// applied again and cannot be undone after 24 hours; Tunde has graduated. Then the edge cases from the brief.
const SHOTS = process.env.B11_SHOTS;

async function shot(page: Page, name: string, phone = false) {
  if (!SHOTS) return;
  const sizes = phone ? ([[1440, 900, "desktop"], [390, 844, "phone"]] as const) : ([[1440, 900, "desktop"]] as const);
  for (const [w, h, tag] of sizes) {
    await page.setViewportSize({ width: w, height: h });
    await page.waitForTimeout(250);
    await page.screenshot({ path: `${SHOTS}/${name}-${tag}.png`, fullPage: true });
  }
  await page.setViewportSize({ width: 1366, height: 768 });
}

/** Mock dev calls (no CSRF under /dev/). */
const dev = (page: Page, method: string, path: string, body?: unknown) =>
  page.evaluate(
    async ([m, p, b]) => {
      const r = await fetch(`/api/v1${p}`, { method: m as string, headers: { "content-type": "application/json" }, body: b === undefined ? undefined : JSON.stringify(b) });
      return { status: r.status, body: await r.json().catch(() => null) };
    },
    [method, path, body] as const,
  );

/** An API call as the signed-in person (with the CSRF header). */
const call = (page: Page, method: string, path: string, body?: unknown) =>
  page.evaluate(
    async ([m, p, b]) => {
      const x = document.cookie.match(/XSRF-TOKEN=([^;]+)/)?.[1] ?? "";
      const r = await fetch(`/api/v1${p}`, { method: m as string, headers: { "content-type": "application/json", "x-xsrf-token": decodeURIComponent(x) }, body: b === undefined ? undefined : JSON.stringify(b) });
      return { status: r.status, body: await r.json().catch(() => null) };
    },
    [method, path, body] as const,
  );

async function staff(page: Page, persona: RegExp, role?: RegExp) {
  await page.context().clearCookies();
  await signInAs(page, wesley("/staff/sign-in"), persona);
  await enterCode(page, "246810");
  await page.getByRole("button", { name: "Verify" }).click();
  await page.waitForURL((u) => !u.pathname.includes("two-step"));
  if (page.url().includes("/role")) {
    if (role) await page.getByRole("radio", { name: role }).first().check();
    await page.getByRole("button", { name: /^Continue as/ }).click();
    await page.waitForURL((u) => !u.pathname.includes("/role"));
  }
  await page.waitForLoadState("networkidle").catch(() => undefined);
}

/** Adeola Okafor activates her account the first time (or resets her password when an earlier spec already did); others sign in. */
async function student(page: Page, matric = "WU/ODL/24/0153", password = "Password1") {
  await page.context().clearCookies();
  if (matric !== "WU/ODL/24/0153") {
    await page.goto(wesley("/sign-in"));
    await page.getByLabel(/Matric number or email/).fill(matric);
    await page.getByLabel("Password", { exact: true }).fill(password);
    await page.getByRole("button", { name: /^Sign in/ }).click();
    await page.waitForURL((u) => !u.pathname.startsWith("/sign-in"));
    return;
  }
  await page.goto(wesley(`/activate?matric=${encodeURIComponent(matric)}`));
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
    await page.goto(wesley(`/reset-password?login=${encodeURIComponent(matric)}`));
    await page.getByRole("button", { name: "Continue" }).click();
    await enterCode(page, "246810");
    await page.getByRole("button", { name: "Verify" }).click();
    await page.getByLabel("New password", { exact: true }).fill("Adeola2028");
    await page.getByLabel("Confirm password", { exact: true }).fill("Adeola2028");
    await page.getByRole("button", { name: "Save and sign in" }).click();
  }
  await page.waitForURL((u) => u.pathname === "/" || u.pathname.startsWith("/registration") || u.pathname.startsWith("/payments"));
}

async function scenario(page: Page, name: string, extra: Record<string, unknown> = {}) {
  await page.goto(wesley("/offline"));
  expect((await dev(page, "POST", "/dev/academic/mock/reset")).status).toBe(200);
  expect((await dev(page, "PUT", "/dev/academic/mock", { scenario: name, ...extra })).status).toBe(200);
}

const DIRECTOR = /Dr Ronke Afolabi, ODeL director/;
const SESSIONS = wesley("/staff/academic-setup/sessions");

test.describe.configure({ mode: "serial" });
test.use({ actionTimeout: 15_000 });

test.afterAll(async ({ browser }) => {
  // put the sessions and students back for the specs that follow
  const page = await browser.newPage();
  await page.goto(wesley("/offline"));
  await dev(page, "POST", "/dev/academic/mock/reset");
  await page.close();
});

test("the whole journey: close the 1st → open the 2nd → students see it → close the 2nd → start 2027/2028 → undo → apply again", async ({ page }) => {
  test.setTimeout(300_000);
  await scenario(page, "blocked");

  // ---- Sessions & semesters: the three steps
  await staff(page, DIRECTOR);
  await page.goto(SESSIONS);
  const cycle = page.getByRole("region", { name: "2026/2027 · this session" });
  await expect(cycle).toBeVisible();
  await expect(cycle.getByText("Opens after the 1st semester closes.")).toBeVisible();
  // the 2nd semester is not started (not "Open") until the director opens it
  await expect(cycle.getByRole("listitem").filter({ hasText: "2nd semester" }).getByText("Not started", { exact: true })).toBeVisible();
  await expect(cycle.getByRole("link", { name: "Open 2nd semester" })).toHaveCount(0);
  await shot(page, "01-sessions-open");
  await cycle.getByRole("link", { name: "Close semester" }).click();

  // ---- close page: blocked by an unpublished sheet and two requests
  await expect(page.getByRole("heading", { name: "Close 2026/2027 · 1st semester", level: 1 })).toBeVisible();
  const must = page.getByRole("region", { name: "Must be done" });
  await expect(must.getByText("Results published")).toBeVisible();
  await expect(must.getByText("Pending approvals")).toBeVisible();
  await expect(must.getByRole("link", { name: "Fix this" }).first()).toHaveAttribute("href", "/staff/results/publish?semesterId=sem-2627-1");
  await expect(must.getByRole("link", { name: "Fix this" }).nth(1)).toHaveAttribute("href", "/staff/registration/requests");
  await must.getByText("Show the list (1)").first().click();
  await expect(must.getByText("STA 201 Statistics for Computing")).toBeVisible();
  await expect(page.getByRole("region", { name: "Worth a look" }).getByRole("link", { name: "Open" }).last()).toHaveAttribute("href", "/staff/live-classes");
  await expect(page.getByText("Carry-overs").first()).toBeVisible(); // the preview
  await expect(page.getByRole("button", { name: "Close 2026/2027 · 1st semester" })).toBeDisabled();
  await shot(page, "02-close-blocked");
  const refused = await call(page, "POST", "/academic/semesters/sem-2627-1/close", { confirm: true });
  expect(refused.status).toBe(409);
  expect(refused.body.error).toBe("not_ready");

  // the sheet is published and the requests decided: check again, then close with the confirm naming the semester
  await dev(page, "POST", "/dev/academic/mock/resolve");
  await page.getByRole("button", { name: "Check again" }).click();
  await expect(page.getByRole("region", { name: "Must be done" })).toHaveCount(0);
  await page.getByRole("button", { name: "Close 2026/2027 · 1st semester" }).click();
  const dlg = page.getByRole("dialog", { name: "Close 2026/2027 · 1st semester?" });
  await expect(dlg).toBeVisible();
  await shot(page, "03-close-confirm");
  await dlg.getByRole("button", { name: "Close the semester" }).click();
  await expect(dlg.getByText("Tick the box to confirm, then close the semester.")).toBeVisible();
  await dlg.getByLabel("I understand that closing cannot be undone").check();
  await dlg.getByRole("button", { name: "Close the semester" }).click();
  await expect(page.getByText("2026/2027 · 1st semester is closed")).toBeVisible();
  await expect(page.getByRole("heading", { name: "What the close did" })).toBeVisible();
  await expect(page.getByText("214 students got carry-overs", { exact: false })).toBeVisible();
  await shot(page, "04-closed");

  // closing twice: already closed, said plainly
  const again = await call(page, "POST", "/academic/semesters/sem-2627-1/close", { confirm: true });
  expect(again.status).toBe(200);
  expect(again.body.result).toBe("already_closed");
  await page.goto(wesley("/staff/academic-setup/sessions/semesters/sem-2627-1/close"));
  await expect(page.getByText("This semester is already closed")).toBeVisible();
  await expect(page.getByText(/was already closed on .* by Dr Ronke Afolabi/)).toBeVisible();
  await shot(page, "05-already-closed");

  // ---- open the 2nd semester: dates, window, the fee read-only
  await page.getByRole("link", { name: "Open the 2nd semester" }).click();
  await expect(page.getByRole("heading", { name: "Open 2026/2027 · 2nd semester", level: 1 })).toBeVisible();
  await expect(page.getByText("₦15,000", { exact: true })).toBeVisible();
  await expect(page.getByLabel(/fee/i)).toHaveCount(0); // no fee input
  await page.getByLabel("Starts", { exact: true }).fill("2027-02-10");
  await page.getByLabel("Registration opens", { exact: true }).fill("2027-03-01");
  await page.getByLabel("Registration closes", { exact: true }).fill("2027-03-15");
  await page.getByRole("button", { name: "Open 2026/2027 · 2nd semester" }).click();
  await page.getByRole("dialog", { name: "Open 2026/2027 · 2nd semester?" }).getByRole("button", { name: "Open the semester" }).click();
  await expect(page.getByText("The second semester must start after the first one ends (26 Feb 2027).").first()).toBeVisible();
  await page.getByLabel("Starts", { exact: true }).fill("2027-03-15");
  await shot(page, "06-open-second");
  await page.getByRole("button", { name: "Open 2026/2027 · 2nd semester" }).click();
  await page.getByRole("dialog", { name: "Open 2026/2027 · 2nd semester?" }).getByRole("button", { name: "Open the semester" }).click();
  await expect(page.getByText("2026/2027 · 2nd semester is open")).toBeVisible();
  await page.goto(SESSIONS);
  await expect(cycle.getByText(/Closed .* by Dr Ronke Afolabi/)).toBeVisible();
  await expect(cycle.getByRole("link", { name: "Close semester" })).toBeVisible();
  await shot(page, "07-sessions-first-closed");

  // ---- the coordinator's read-only notice
  await staff(page, /Mrs Bisi Ade, Akure coordinator/);
  await expect(page.getByText("2026/2027 · 1st semester is closed · read-only")).toBeVisible();
  await shot(page, "08-coordinator-notice");
  await page.getByRole("button", { name: "Dismiss the notice" }).click();
  await page.reload();
  await expect(page.getByText("2026/2027 · 1st semester is closed · read-only")).toHaveCount(0);

  // ---- Adeola's Home card
  await student(page);
  await page.goto(wesley("/"));
  const card = page.getByRole("region", { name: "2026/2027 · 1st semester is closed" });
  await expect(card).toBeVisible();
  await expect(card.getByText("3.28")).toBeVisible();
  await expect(card.getByText("STA 201")).toBeVisible();
  await expect(card.getByText("Good standing")).toBeVisible();
  await expect(card.getByText(/Registration for 2026\/2027 · 2nd semester opens/)).toBeVisible();
  await expect(card.getByText("₦15,000", { exact: true })).toBeVisible();
  await shot(page, "09-student-semester-closed", true);

  // ---- Chidinma's closed semester: a read-only archive with a semester picker
  await student(page, "WU/ODL/24/0201");
  await page.goto(wesley("/courses"));
  await expect(page.getByText("Register your courses first")).toBeVisible();
  await pickOption(page, page.getByRole("button", { name: "Semester" }), /2026\/2027 · 1st semester · archived/);
  await expect(page).toHaveURL(/semesterId=sem-2627-1/);
  await expect(page.getByText("Archived").first()).toBeVisible();
  await expect(page.getByText("Its courses are kept as a read-only archive")).toBeVisible();
  await shot(page, "10-student-archive", true);

  // ---- close the 2nd semester
  await staff(page, DIRECTOR);
  await page.goto(SESSIONS);
  await cycle.getByRole("link", { name: "Close semester" }).click();
  await expect(page.getByRole("heading", { name: "Close 2026/2027 · 2nd semester", level: 1 })).toBeVisible();
  await page.getByRole("button", { name: "Close 2026/2027 · 2nd semester" }).click();
  await page.getByLabel("I understand that closing cannot be undone").check();
  await page.getByRole("dialog").getByRole("button", { name: "Close the semester" }).click();
  await expect(page.getByText("2026/2027 · 2nd semester is closed")).toBeVisible();

  // ---- the next-session wizard
  await page.getByRole("link", { name: "Start the next session" }).click();
  await expect(page.getByRole("heading", { name: "Start 2027/2028", level: 1 })).toBeVisible();
  await expect(page.getByLabel("Session name")).toHaveValue("2027/2028");
  await expect(page.getByText("₦15,000", { exact: true })).toBeVisible();
  await expect(page.getByLabel(/fee/i)).toHaveCount(0);
  await page.getByLabel("Registration opens", { exact: true }).fill("");
  await page.getByRole("button", { name: "Save draft and continue" }).click();
  await expect(page.getByText("Enter the date registration opens.").first()).toBeVisible();
  await page.getByLabel("Registration opens", { exact: true }).fill("2028-02-02");
  await shot(page, "11-next-dates");
  await page.getByRole("button", { name: "Save draft and continue" }).click();

  await expect(page.getByRole("heading", { name: "Needs attention (2)" })).toBeVisible();
  await expect(page.getByText("CSC 301 Software Engineering")).toBeVisible();
  await expect(page.getByRole("link", { name: "Fix" }).first()).toHaveAttribute("href", /^\/staff\/academic-setup\/staffing\?sessionId=/);
  await shot(page, "12-next-copy");
  await page.getByRole("link", { name: "Continue to promotion" }).click();

  await expect(page.getByRole("heading", { name: "Exceptions (38)" })).toBeVisible();
  await expect(page.getByText("Tunde Ajayi").first()).toBeVisible();
  await expect(page.getByText("Page 1 of 2")).toBeVisible();
  await shot(page, "13-next-promotion");
  await page.getByRole("link", { name: "Next" }).click();
  await expect(page.getByText("Page 2 of 2")).toBeVisible();
  await page.getByRole("searchbox", { name: "Search the exceptions" }).fill("Kemi");
  await expect(page.getByText("Showing 1–1 of 1 student")).toBeVisible();
  await expect(page.getByText("On probation: stays at 200L").first()).toBeVisible();
  await page.getByRole("searchbox", { name: "Search the exceptions" }).fill("Nobody here");
  await expect(page.getByText("No student matches “Nobody here”", { exact: false })).toBeVisible();
  await page.getByRole("link", { name: "Continue to confirm" }).click();

  await expect(page.getByText("2027/2028 becomes the active session.", { exact: false })).toBeVisible();
  await page.getByRole("button", { name: "Start 2027/2028" }).click();
  await expect(page.getByText("Tick the box to say you have checked everything, then start.")).toBeVisible();
  await page.getByLabel("I have checked the dates, the copy and the promotion").check();
  await shot(page, "14-next-confirm");
  await page.getByRole("button", { name: "Start 2027/2028" }).click();
  await page.getByRole("dialog", { name: "Start 2027/2028?" }).getByRole("button", { name: "Start the session" }).click();
  await expect(page.getByRole("heading", { name: "2027/2028 has started", level: 1 })).toBeVisible();
  await expect(page.getByText(/You can undo until .* left/)).toBeVisible();
  await shot(page, "15-started-undo");

  // undo within 24 hours, then apply again
  await page.getByRole("button", { name: "Undo the promotion" }).click();
  await page.getByRole("dialog", { name: "Undo the promotion?" }).getByRole("button", { name: "Undo the promotion" }).click();
  await expect(page.getByText("The promotion was undone", { exact: false })).toBeVisible();
  await shot(page, "16-undone");
  await page.getByRole("link", { name: "Continue to confirm" }).click();
  await page.getByLabel("I have checked the dates, the copy and the promotion").check();
  await page.getByRole("button", { name: "Start 2027/2028" }).click();
  await page.getByRole("dialog", { name: "Start 2027/2028?" }).getByRole("button", { name: "Start the session" }).click();
  await expect(page.getByRole("heading", { name: "2027/2028 has started", level: 1 })).toBeVisible();

  // Sessions & semesters: 2027/2028 active, 2026/2027 archived, the undo offered
  await page.goto(SESSIONS);
  await expect(page.getByText(/2027\/2028 started/)).toBeVisible();
  await expect(page.getByRole("link", { name: "Review or undo the promotion" })).toBeVisible();
  await expect(page.getByText("Archived").first()).toBeVisible();
  await shot(page, "17-sessions-new-session");

  // after 24 hours: no undo
  const link = await page.getByRole("link", { name: "Review or undo the promotion" }).getAttribute("href");
  const sid = new URL(link!, wesley()).searchParams.get("sessionId")!;
  const applied = (await call(page, "GET", `/academic/sessions/${sid}/promotion?size=1`)).body.applied;
  expect((await call(page, "POST", `/dev/academic/promotions/${applied.id}/backdate`, { hours: 25 })).status).toBe(200);
  await page.goto(wesley(link!));
  await expect(page.getByText(/The 24 hours to undo ended/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Undo the promotion" })).toHaveCount(0);
  const late = await call(page, "POST", `/academic/promotions/${applied.id}/undo`, { confirm: true });
  expect(late.status).toBe(409);
  expect(late.body.error).toBe("undo_expired");
  await shot(page, "18-undo-expired");

  // ---- Tunde graduated: congratulations, the statement, no registration
  await student(page, "WU/ODL/24/0166");
  await page.goto(wesley("/"));
  await expect(page.getByRole("heading", { name: "Congratulations!" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Download my statement (PDF)" })).toHaveAttribute("href", "/api/v1/results/me/semesters/sem-2627-2/statement.pdf");
  await shot(page, "19-graduate-home", true);
  await page.goto(wesley("/registration"));
  await expect(page.getByRole("heading", { name: "You have graduated" })).toBeVisible();
  const sub = await call(page, "POST", "/registration/me/submit", { electiveIds: [], confirm: true });
  expect(sub.status).toBe(403);
  expect(sub.body.error).toBe("graduated");
  await shot(page, "20-graduate-registration", true);
});

test("edge cases: a non-director, management with no buttons, the 2nd semester still open, an unpaid earlier fee, a closed semester", async ({ page }) => {
  test.setTimeout(180_000);

  // a lecturer cannot open the close page or close
  await scenario(page, "ready");
  await staff(page, /Dr Musa Lawal, lecturer/);
  await page.goto(wesley("/staff/academic-setup/sessions/semesters/sem-2627-1/close"));
  await expect(page.getByText("This page is for the ODeL admin.", { exact: false })).toBeVisible();
  const lect = await call(page, "POST", "/academic/semesters/sem-2627-1/close", { confirm: true });
  expect(lect.status).toBe(403);

  // management reads everything and has no buttons
  await staff(page, /Prof. Bayo Adebayo, management/);
  await page.goto(SESSIONS);
  await expect(page.getByText("You can view this page but not change it")).toBeVisible();
  await expect(page.getByRole("button", { name: "New session" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Close semester" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Edit/ })).toHaveCount(0);
  await shot(page, "21-management-sessions");
  await page.getByRole("link", { name: "View the checklist" }).click();
  await expect(page.getByRole("heading", { name: "Close 2026/2027 · 1st semester", level: 1 })).toBeVisible();
  await expect(page.getByText("Carry-overs").first()).toBeVisible(); // management may preview
  await expect(page.getByRole("button", { name: /^Close 2026\/2027/ })).toHaveCount(0);
  await shot(page, "22-management-close");
  const mg = await call(page, "POST", "/academic/semesters/sem-2627-1/close", { confirm: true });
  expect(mg.status).toBe(403);
  expect(mg.body.error).toBe("read_only");

  // the next session cannot start while the 2nd semester is open
  await scenario(page, "second-open");
  await staff(page, DIRECTOR);
  await page.goto(wesley("/staff/academic-setup/sessions/next"));
  await expect(page.getByRole("heading", { name: "The next session cannot start yet" })).toBeVisible();
  await expect(page.getByText("Close the 2nd semester of 2026/2027 before starting the next session.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Go to the 2nd semester's close" })).toBeVisible();
  await shot(page, "23-next-while-second-open");
  const early = await call(page, "POST", "/academic/sessions/next", { name: "2027/2028", semesters: [] });
  expect(early.status).toBe(409);
  expect(early.body.error).toBe("second_semester_open");
  // and the 2nd semester cannot be opened twice-over once closed / the 1st cannot be "opened"
  await page.goto(wesley("/staff/academic-setup/sessions/semesters/sem-2627-1/open"));
  await expect(page.getByText("Only the 2nd semester is opened here.", { exact: false })).toBeVisible();

  // an earlier semester's fee not paid: Pay first
  await scenario(page, "first-closed", { earlierUnpaid: true });
  await student(page, "WU/ODL/24/0201");
  await page.goto(wesley("/registration"));
  await expect(page.getByText("Pay your earlier semester's fee first").first()).toBeVisible();
  await expect(page.getByText(/Pay the ₦15,000 platform fee for 2025\/2026 · 2nd semester first/)).toBeVisible();
  await shot(page, "24-earlier-fee-not-paid", true);
  const unpaid = await call(page, "POST", "/registration/me/submit", { electiveIds: [], confirm: true });
  expect(unpaid.status).toBe(402);
  expect(unpaid.body.payPath).toBe("/payments");
  await page.getByRole("link", { name: "Pay the earlier fee" }).click();
  await expect(page).toHaveURL(/\/payments$/);

  // every semester closed: registrations cannot change
  await scenario(page, "both-closed");
  await student(page);
  await page.goto(wesley("/registration"));
  await expect(page.getByRole("heading", { name: "2026/2027 · 2nd semester is closed" })).toBeVisible();
  await shot(page, "25-registration-semester-closed", true);
});
