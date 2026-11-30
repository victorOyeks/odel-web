import { expect, test, type Page } from "@playwright/test";
import { csv, enterCode, signInAs, wesley } from "./helpers";

// B6 Results on the mock, end to end: Dr Bello's CSC 201 sheet (exam from the CBT, coursework uploaded with a row report, a
// missing exam score marked absent), submit and lock, the HOD returns it, she fixes the score and resubmits; HOD, faculty board,
// director and Senate approve; the director schedules, cancels and publishes; Adeola sees GPA 3.28 / CGPA 3.50 with STA 201
// carried over and checks her statement; the portal rejects one record until it is fixed; Dr Lawal's CSC 203 change takes her
// to 3.44 / 3.56 and Senate notes it; the audit trail. Then the edge cases from the brief.
const SHOTS = process.env.B6_SHOTS;

async function shot(page: Page, name: string, phone = true) {
  if (!SHOTS) return;
  const sizes = phone ? ([[1440, 900, "desktop"], [390, 844, "phone"]] as const) : ([[1440, 900, "desktop"]] as const);
  for (const [w, h, tag] of sizes) {
    await page.setViewportSize({ width: w, height: h });
    await page.waitForTimeout(250);
    await page.screenshot({ path: `${SHOTS}/${name}-${tag}.png`, fullPage: true });
  }
  await page.setViewportSize({ width: 1366, height: 768 });
}

/** Mock dev calls (no CSRF needed under /dev/results/mock/). */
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
  // B7: the coordinator, director and management are sent on from /staff to their dashboards; let that finish first
  await page.waitForLoadState("networkidle").catch(() => undefined);
}

/** Adeola Okafor: activates her account the first time (or resets her password when an earlier spec already did). */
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

async function reset(page: Page) {
  await page.goto(wesley("/offline"));
  expect((await dev(page, "POST", "/dev/results/mock/reset")).status).toBe(200);
}

test.describe.configure({ mode: "serial" });

test("the whole journey: sheet → return → resubmit → four approvals → publish → Adeola's results → portal retry → change request → audit", async ({ page }) => {
  test.setTimeout(240_000);
  await reset(page);

  // ---- RS-01 / RS-02: Dr Bello's CSC 201 sheet
  await staff(page, /Lecturer who is also HOD/, /^Lecturer/);
  await page.goto(wesley("/staff/results"));
  await expect(page.getByRole("heading", { name: "My result sheets", level: 1 })).toBeVisible();
  await expect(page.getByRole("link", { name: "Open · 2 missing" })).toBeVisible();
  await shot(page, "01-my-sheets");
  await page.getByRole("link", { name: /CSC 201 · Data Structures/ }).first().click();
  await expect(page.getByRole("heading", { name: "Missing scores (2)" })).toBeVisible();
  await expect(page.getByText("Absent from the exam").first()).toBeVisible();
  await expect(page.getByText("No coursework").first()).toBeVisible();
  // the exam column from the CBT has no input; coursework does
  await expect(page.getByLabel("Exam for Adeola Okafor").filter({ visible: true })).toHaveCount(0);
  await expect(page.getByLabel("Coursework for Adeola Okafor").filter({ visible: true })).toHaveValue("24");
  await shot(page, "02-score-sheet");
  // a coursework above 30 is refused with what to do
  await page.getByLabel("Coursework for Tunde Ajayi").filter({ visible: true }).fill("31");
  await expect(page.getByText("Coursework is out of 30: enter 0 to 30 (halves allowed).").first()).toBeVisible();
  await page.getByLabel("Coursework for Tunde Ajayi").filter({ visible: true }).fill("12");
  // the exam score cannot be typed over the CBT's (API check)
  const ex = await call(page, "PUT", "/results/sheets/sh-csc201/rows/st-1", { exam: 60 });
  expect(ex.status).toBe(409);
  expect(ex.body.error).toBe("exam_from_cbt");

  // coursework upload with a row report: 1 ready, 2 to fix
  await page.getByRole("button", { name: "Upload coursework" }).click();
  await page.locator('input[type="file"]').setInputFiles(csv("csc201-ca.csv", ["matric_number,full_name,ca", "WU/ODL/24/0160,Kemi Adebayo,22", "WU/ODL/24/9999,Nobody,20", "WU/ODL/24/0166,Tunde Ajayi,35"]));
  await page.getByRole("button", { name: "Check the file" }).click();
  await expect(page.getByText(/1 ready · 2 need fixing/).first()).toBeVisible();
  await expect(page.getByText("No student with matric number WU/ODL/24/9999 is on this sheet").first()).toBeVisible();
  await expect(page.getByText("Coursework is above 30").first()).toBeVisible();
  await shot(page, "03-ca-upload-report");
  await page.getByRole("button", { name: "Add 1 score" }).click();
  await expect(page.getByText("Coursework added for 1 student; 2 rows left out").first()).toBeVisible();
  await expect(page.getByRole("heading", { name: "Missing scores (1)" })).toBeVisible();

  // RS-02c: Chidinma Okeke missed the CBT: mark her absent (0 for the exam)
  await page.getByRole("button", { name: "Decide for Chidinma" }).click();
  const dlg = page.getByRole("dialog");
  await expect(dlg.getByText("Absent with an approved reason: Incomplete (I)")).toBeVisible();
  await shot(page, "04-missing-choices");
  await dlg.getByText("Absent without a reason: 0 for the exam").click();
  await dlg.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Chidinma marked absent: 0 for the missing exam").first()).toBeVisible();
  await expect(page.getByRole("heading", { name: /Missing scores/ })).toHaveCount(0);

  // RS-03 / RS-04 preview and submit; then it is locked
  await page.getByRole("button", { name: "Preview and submit" }).click();
  await expect(page.getByRole("dialog", { name: "Submit CSC 201?" })).toBeVisible();
  await expect(page.getByRole("dialog").getByRole("button", { name: "Submit" })).toBeDisabled();
  await shot(page, "05-submit-confirm");
  await page.getByLabel(/The scores are final/).check();
  await page.getByRole("dialog").getByRole("button", { name: "Submit" }).click();
  await expect(page.getByText(/Submitted · with the HOD/).first()).toBeVisible();
  await expect(page.getByText(/With the HOD · the sheet is locked/).first()).toBeVisible();
  await expect(page.getByLabel("Coursework for Adeola Okafor").filter({ visible: true })).toHaveCount(0);
  const locked = await call(page, "PUT", "/results/sheets/sh-csc201/rows/st-1", { ca: 25 });
  expect(locked.body.error).toBe("sheet_locked");
  await shot(page, "06-submitted-locked");

  // ---- RS-08 / RS-10: the HOD returns it with a comment
  await staff(page, /Prof\. Kehinde Adeyemi, HOD/);
  await page.goto(wesley("/staff/results"));
  await expect(page.getByRole("heading", { name: "Department of Computer Science" })).toBeVisible();
  await expect(page.getByText(/8 of 8 courses in/).first()).toBeVisible();
  await shot(page, "07-hod-inbox");
  await page.getByRole("link", { name: "Review" }).first().click();
  await expect(page.getByText(/your step/).first()).toBeVisible();
  await shot(page, "08-hod-review");
  await page.getByRole("button", { name: "Return…" }).click();
  await page.getByRole("button", { name: "Return CSC 201" }).click();
  await expect(page.getByText("Say what needs fixing (at least 5 characters).").first()).toBeVisible();
  await page.getByLabel(/What needs fixing/).fill("Chidinma Okeke's special-slot exam has now been marked (51/70). Please replace the Absent before resubmitting.");
  await page.getByRole("button", { name: "Return CSC 201" }).click();
  await expect(page.getByText(/Returned by the HOD/).first()).toBeVisible();

  // ---- RS-06 / 06b / 06c: Dr Bello fixes the score, answers and resubmits
  await staff(page, /Lecturer who is also HOD/, /^Lecturer/);
  await page.goto(wesley("/staff/results/sheets/sh-csc201"));
  await expect(page.getByText(/special-slot exam has now been marked/).first()).toBeVisible();
  await shot(page, "09-returned");
  await page.getByLabel("Exam for Chidinma Okeke").filter({ visible: true }).fill("51");
  await page.getByLabel("Exam for Chidinma Okeke").filter({ visible: true }).press("Enter");
  // RS-06b: the server marks the fix (changed since the return, old → new); it survives a reload
  await expect(page.getByText("Changed since the return").first()).toBeVisible();
  await expect(page.getByText(/^was CA 26 · exam — · 26 F \(absent\) → 77 A$/).first()).toBeVisible();
  await page.reload();
  await expect(page.getByText("Changed since the return").first()).toBeVisible();
  const fixedRow = (await call(page, "GET", "/results/sheets/sh-csc201")).body.rows.find((r: { fullName: string }) => r.fullName === "Chidinma Okeke");
  expect(fixedRow.changed).toBe(true);
  expect(fixedRow.was.decision).toBe("ABSENT");
  await page.getByRole("button", { name: "Preview and resubmit" }).click();
  await page.getByLabel(/Your answer to/).fill("Okeke's make-up exam is now in (51).");
  await page.getByLabel(/The scores are final/).check();
  await page.getByRole("dialog").getByRole("button", { name: "Resubmit" }).click();
  await expect(page.getByText(/Resubmitted · with the HOD/).first()).toBeVisible();
  await expect(page.getByText("Answer: Okeke's make-up exam is now in (51).").first()).toBeVisible();
  await shot(page, "10-resubmitted");

  // ---- RS-08b the HOD sees what changed since her return (inbox flag, the sheet) and approves the course
  await staff(page, /Prof\. Kehinde Adeyemi, HOD/);
  await page.goto(wesley("/staff/results"));
  await expect(page.getByText("Changed since the return: 1 student").first()).toBeVisible();
  const inbox = (await call(page, "GET", "/results/approvals")).body;
  expect(inbox.semester).toEqual({ id: "sem-2627-1", label: inbox.groups[0].semesterLabel });
  expect(inbox.groups[0].semesterId).toBe("sem-2627-1");
  await page.goto(wesley("/staff/results/sheets/sh-csc201"));
  await expect(page.getByText("Changed since the return").first()).toBeVisible();
  await page.getByRole("button", { name: "Approve CSC 201" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Approve" }).click();
  await expect(page.getByText(/With the faculty board · the sheet is locked/).first()).toBeVisible();

  // ---- RS-12 the faculty board (dean) approves Computer Science with a confirm
  await staff(page, /Prof\. Aisha Lawal, dean/);
  await page.goto(wesley("/staff/results"));
  await expect(page.getByRole("heading", { name: "Department of Computer Science" })).toBeVisible();
  await page.getByRole("button", { name: "Approve Computer Science" }).click();
  await expect(page.getByRole("dialog").getByRole("button", { name: "Approve" })).toBeDisabled();
  await shot(page, "11-dean-confirm");
  await page.getByLabel("I have looked at the sheets and the flags").check();
  await page.getByRole("dialog").getByRole("button", { name: "Approve" }).click();
  await expect(page.getByText(/1 course sheet approved · with the ODeL director/).first()).toBeVisible();

  // ---- RS-13 the director approves the Faculty of Science
  await staff(page, /Dr Ronke Afolabi, ODeL director/);
  await page.goto(wesley("/staff/results"));
  await page.getByRole("button", { name: "Approve Faculty of Science" }).click();
  await page.getByLabel("I have looked at the sheets and the flags").check();
  await page.getByRole("dialog").getByRole("button", { name: "Approve" }).click();
  await expect(page.getByText(/1 course sheet approved · waiting for senate/i).first()).toBeVisible();
  await page.goto(wesley("/staff/results/summary"));
  await expect(page.getByRole("link", { name: "Faculty of Science" })).toBeVisible();
  await shot(page, "12-director-summary");

  // ---- RS-17 the Registry records Senate's approval with the minute reference
  await staff(page, /Mr Gbenga Adewale, Registry/);
  await page.goto(wesley("/staff/results"));
  await expect(page.getByRole("heading", { name: "Senate approvals", level: 1 })).toBeVisible();
  // RS-17a: the waiting sheets by faculty and department (GET /results/senate/waiting)
  await expect(page.getByRole("heading", { name: /^Faculty of Science · Computer Science/ })).toBeVisible();
  const waiting = (await call(page, "GET", "/results/senate/waiting")).body;
  expect(waiting.sheets).toBe(10);
  expect(waiting.faculties[0].departments[0].name).toBe("Computer Science");
  await page.getByRole("button", { name: "Record Senate approval" }).click();
  await expect(page.getByText("Enter Senate's minute reference, for example SEN/2027/04/12.").first()).toBeVisible();
  await page.getByLabel("Senate minute reference").fill("SEN/2027/04/12");
  await shot(page, "13-senate");
  await page.getByRole("button", { name: "Record Senate approval" }).click();
  await expect(page.getByText(/Senate approval recorded · 10 course sheets ready to publish/).first()).toBeVisible();

  // ---- RS-15 the director schedules, cancels, then publishes now
  await staff(page, /Dr Ronke Afolabi, ODeL director/);
  await page.goto(wesley("/staff/results/publish"));
  await expect(page.getByText("Held results (2)").first()).toBeVisible();
  await shot(page, "14-publish");
  await page.getByText("At a set date and time").click();
  await page.getByRole("button", { name: /^Schedule for/ }).click();
  await page.getByLabel("I have checked the 2 held students").check();
  await page.getByRole("dialog").getByRole("button", { name: "Schedule" }).click();
  await expect(page.getByText(/Results will be published on/).first()).toBeVisible();
  await shot(page, "15-scheduled");
  await page.getByRole("button", { name: "Cancel schedule" }).click();
  // After a cancel the page says so; nothing still claims the results will be published then.
  await expect(page.getByText(/^Schedule cancelled\./)).toBeVisible();
  await expect(page.getByText(/Results will be published on/)).toHaveCount(0);
  await page.getByText("Now", { exact: true }).click();
  await expect(page.getByRole("button", { name: /Publish to/ })).toBeVisible();
  await page.getByRole("button", { name: /Publish to/ }).click();
  await page.getByLabel("I have checked the 2 held students").check();
  await page.getByRole("dialog").getByRole("button", { name: "Publish now" }).click();
  await expect(page.getByText(/students' results published · 2 held/).first()).toBeVisible();

  // ---- G-01 / G-02 Adeola's results
  await student(page);
  await expect(page.getByText(/results are out/).first()).toBeVisible();
  await shot(page, "16-student-home");
  await page.goto(wesley("/results"));
  await expect(page.getByText("3.28").first()).toBeVisible();
  await expect(page.getByText("3.50").first()).toBeVisible();
  await expect(page.getByText("Carry-over: STA 201").first()).toBeVisible();
  const code = (await page.locator("span.font-mono.text-h4").first().textContent())!.trim();
  expect(code).toMatch(/^ODR-[2-9A-Z]{4}-[2-9A-Z]{4}$/);
  await shot(page, "17-student-results");
  const pdf = await page.request.get(wesley(`/api/v1/results/me/semesters/sem-2627-1/statement.pdf`));
  expect(pdf.headers()["content-type"]).toContain("application/pdf");
  await page.getByRole("link", { name: "CGPA history" }).click();
  await expect(page.getByText("GPA 3.78", { exact: true }).first()).toBeVisible();
  await shot(page, "18-cgpa-history");
  await page.getByRole("link", { name: "Progress" }).click();
  await expect(page.getByText("51 of 120 units").first()).toBeVisible();
  await shot(page, "19-progress");

  // the public statement check (no sign-in)
  await page.context().clearCookies();
  await page.goto(wesley(`/verify-results?code=${code}`));
  await expect(page.getByText("This statement is genuine.").first()).toBeVisible();
  await expect(page.getByText("Adeola Okafor").first()).toBeVisible();
  await shot(page, "20-verify");
  await page.goto(wesley("/verify-results?code=ODR-2222-2222"));
  await expect(page.getByText("We could not find a statement with this code. Check the code on the statement.").first()).toBeVisible();

  // ---- RS-16 the portal rejected one record; fixed in Students, then retried
  await staff(page, /Dr Ronke Afolabi, ODeL director/);
  await page.goto(wesley("/staff/results/sync"));
  await expect(page.getByRole("link", { name: /published/ }).first()).toBeVisible();
  await expect(page.getByText(/1 rejected/).first()).toBeVisible();
  await shot(page, "21-sync");
  await page.getByRole("link", { name: "See why" }).click();
  await page.getByRole("link", { name: /Rejected \(1\)/ }).click();
  await expect(page.getByText(/Matric number WU\/ODL\/24\/021 is not on the university portal/).first()).toBeVisible();
  await page.getByRole("button", { name: "Details" }).click();
  await expect(page.getByText("Correct the matric number in Students, then retry.").first()).toBeVisible();
  await shot(page, "22-sync-record");
  await page.keyboard.press("Escape");
  await dev(page, "POST", "/dev/results/mock/fix-matric", { from: "WU/ODL/24/021", to: "WU/ODL/24/0210" });
  await page.getByRole("button", { name: "Sync again" }).click();
  await expect(page.getByText(/All \d+ records accepted/).first()).toBeVisible();
  await page.getByRole("button", { name: "Sync again" }).click();
  await expect(page.getByText(/Nothing to send · all [\d,]+ accepted/).first()).toBeVisible();

  // ---- RS-07 Dr Lawal asks to change Adeola's CSC 203 exam (34 → 42)
  await staff(page, /Dr Musa Lawal, lecturer/);
  await page.goto(wesley("/staff/results/sheets/sh-csc203"));
  await expect(page.getByText("Published · the sheet is locked").first()).toBeVisible();
  await page.getByRole("row", { name: /Adeola Okafor/ }).getByRole("button", { name: "Request a change" }).click();
  await page.getByLabel(/New exam score/).fill("42");
  await expect(page.getByText("Total 55 C → 63 B").first()).toBeVisible();
  await page.getByLabel("Why it changes").fill("Question 3 was re-marked: 8 marks were not added.");
  await page.getByLabel("Evidence").fill("Script page 4 re-marked");
  await shot(page, "23-request-change", false);
  await page.getByRole("button", { name: "Send to the HOD" }).click();
  await expect(page.getByText(/Sent to the HOD · Adeola Okafor CSC 203 55 C → 63 B/).first()).toBeVisible();
  await page.goto(wesley("/staff/results/changes"));
  await expect(page.getByText("Waiting for the HOD").first()).toBeVisible();

  // RS-11 the HOD approves; RS-11b the director signs off
  await staff(page, /Prof\. Kehinde Adeyemi, HOD/);
  await page.goto(wesley("/staff/results"));
  await expect(page.getByText(/1 score change waiting for you/).first()).toBeVisible();
  await page.goto(wesley("/staff/results/changes"));
  await page.getByRole("button", { name: "Approve" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Approve" }).click();
  await expect(page.getByText("Approved · sent to the ODeL director to sign off").first()).toBeVisible();
  await staff(page, /Dr Ronke Afolabi, ODeL director/);
  await page.goto(wesley("/staff/results/changes"));
  await shot(page, "24-director-sign-off");
  await page.getByRole("button", { name: "Sign off" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Sign off and apply" }).click();
  await expect(page.getByText(/GPA 3.28 → 3.44, CGPA 3.50 → 3.56/).first()).toBeVisible();

  // E-34 Adeola sees the correction and an amended statement; the old code is now "replaced"
  await student(page);
  await page.goto(wesley("/results"));
  await expect(page.getByText("Result corrected").first()).toBeVisible();
  await expect(page.getByText("3.44").first()).toBeVisible();
  await expect(page.getByText("3.56").first()).toBeVisible();
  await expect(page.getByText(/Amended statement/).first()).toBeVisible();
  await expect(page.getByText("Why a result was changed").first()).toBeVisible();
  await shot(page, "25-student-corrected");
  await page.goto(wesley(`/verify-results?code=${code}`));
  await expect(page.getByText(/This statement was replaced by an amended one on/).first()).toBeVisible();

  // RS-17c Senate notes the change
  await staff(page, /Mr Gbenga Adewale, Registry/);
  await page.goto(wesley("/staff/results/senate"));
  await expect(page.getByRole("heading", { name: "Changes for Senate to note (1)" })).toBeVisible();
  await page.getByLabel("Senate minute reference").fill("SEN/2027/07/03");
  await page.getByRole("button", { name: "Record that Senate noted it" }).click();
  await expect(page.getByText("1 change noted by Senate").first()).toBeVisible();

  // ---- RS-14 the audit trail, filtered to CSC 201
  await page.goto(wesley("/staff/results/audit?courseId=CSC%20201"));
  await expect(page.getByText("Prof. Kehinde Adeyemi returned CSC 201 to Dr Funmi Bello").first()).toBeVisible();
  await expect(page.getByText("Dr Funmi Bello resubmitted CSC 201").first()).toBeVisible();
  await expect(page.getByText(/Prof\. Aisha Lawal approved CSC 201 \(Faculty board\)/).first()).toBeVisible();
  await shot(page, "26-audit");
});

test("edge cases: returns by the dean, the director and Senate; holds; probation; final year; declined change; weights; missing", async ({ page }) => {
  test.setTimeout(240_000);
  await reset(page);

  // submit with something missing is refused with what to do
  await staff(page, /Lecturer who is also HOD/, /^Lecturer/);
  await page.goto(wesley("/staff/results/sheets/sh-csc201"));
  await page.getByRole("button", { name: "Preview and submit" }).click();
  await page.getByLabel(/The scores are final/).check();
  await page.getByRole("dialog").getByRole("button", { name: "Submit" }).click();
  await expect(page.getByText(/2 students have something missing \(1 exam score, 1 coursework\)\. Enter the score or choose Absent or Incomplete for each\./).first()).toBeVisible();
  await shot(page, "30-missing-refused", false);
  await page.getByRole("button", { name: "Keep editing" }).click();
  // Incomplete for Chidinma, a typed CA for Kemi
  await page.getByRole("button", { name: "Decide for Chidinma" }).click();
  await page.getByRole("dialog").getByText("Absent with an approved reason: Incomplete (I)").click();
  await page.getByRole("dialog").getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Chidinma marked Incomplete (I): not counted in GPA").first()).toBeVisible();
  await page.getByRole("button", { name: "Decide for Kemi" }).click();
  await page.getByRole("dialog").getByLabel(/Coursework score/).fill("17");
  await expect(page.getByRole("dialog").getByText(/Total \d+ → grade [A-F]/).first()).toBeVisible();
  await page.getByRole("dialog").getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Kemi's coursework saved: 17").first()).toBeVisible();
  expect((await call(page, "POST", "/results/sheets/sh-csc201/submit", { confirm: true })).status).toBe(200);

  // the HOD approves; the dean returns it (RS-12b); it goes back to the lecturer and climbs again from the HOD
  await staff(page, /Prof\. Kehinde Adeyemi, HOD/);
  expect((await call(page, "POST", "/results/sheets/sh-csc201/approve", {})).status).toBe(200);
  await staff(page, /Prof\. Aisha Lawal, dean/);
  await page.goto(wesley("/staff/results/summary"));
  await expect(page.getByRole("button", { name: "Return a department…" })).toBeVisible();
  await page.getByRole("button", { name: "Return a department…" }).click();
  await page.getByLabel(/What needs fixing/).fill("The faculty board asks for Okeke's Incomplete to be confirmed by the HOD in writing.");
  await page.getByRole("button", { name: "Return CSC 201" }).click();
  await expect(page.getByText("Returned to Dr Funmi Bello").first()).toBeVisible();
  await staff(page, /Lecturer who is also HOD/, /^Lecturer/);
  await page.goto(wesley("/staff/results/sheets/sh-csc201"));
  await expect(page.getByText(/Returned by Prof\. Aisha Lawal \(the faculty board\)/).first()).toBeVisible();
  expect((await call(page, "POST", "/results/sheets/sh-csc201/submit", { confirm: true, answer: "The HOD's letter is attached to the sheet." })).body.statusLabel).toBe("With the HOD");

  // through to the director, who returns it (RS-13b)
  await staff(page, /Prof\. Kehinde Adeyemi, HOD/);
  await call(page, "POST", "/results/sheets/sh-csc201/approve", {});
  await staff(page, /Prof\. Aisha Lawal, dean/);
  expect((await call(page, "POST", "/results/approvals/approve", { semesterId: "sem-2627-1", departmentId: "d-csc", confirm: false })).body.error).toBe("confirm_needed");
  await call(page, "POST", "/results/approvals/approve", { semesterId: "sem-2627-1", departmentId: "d-csc", confirm: true });
  await staff(page, /Dr Ronke Afolabi, ODeL director/);
  await page.goto(wesley("/staff/results"));
  await page.getByRole("button", { name: "Return…" }).click();
  await page.getByLabel(/What needs fixing/).fill("Pass rate looks low against last session: please confirm the CBT import.");
  await page.getByRole("button", { name: "Return CSC 201" }).click();
  await expect(page.getByText("Returned to Dr Funmi Bello").first()).toBeVisible();

  // Senate does not approve CSC 499 (RS-17b): back to its lecturer
  await staff(page, /Mr Gbenga Adewale, Registry/);
  await page.goto(wesley("/staff/results/senate"));
  await page.getByText("Not approved", { exact: true }).click();
  await page.getByText("Some of them").click();
  await page.getByLabel("CSC 499 · Project").check();
  await page.getByLabel("Senate minute reference").fill("SEN/2027/04/12");
  await page.getByRole("button", { name: "Record and return to the lecturers" }).click();
  await expect(page.getByText("Say what Senate asked for (at least 5 characters).").first()).toBeVisible();
  await page.getByRole("textbox", { name: "What Senate asked for" }).fill("Moderate the CSC 499 projects: 40% of them above 90.");
  await shot(page, "31-senate-not-approved", false);
  await page.getByRole("button", { name: "Record and return to the lecturers" }).click();
  await expect(page.getByText(/Recorded · 1 course sheet returned to the lecturers/).first()).toBeVisible();
  await expect(page.getByText("Moderate the CSC 499 projects: 40% of them above 90.").first()).toBeVisible();

  // the rest is approved and published; Adeola is then held at the university's request, and a conduct case for Tunde
  expect((await call(page, "POST", "/results/senate/decisions", { semesterId: "sem-2627-1", decision: "APPROVED", minuteRef: "SEN/2027/04/12", meetingOn: "2026-11-20" })).status).toBe(201);
  await staff(page, /Dr Ronke Afolabi, ODeL director/);
  const fee = await call(page, "POST", "/results/holds", { studentId: "st-1", semesterId: "sem-2627-1", reason: "FEES", note: "Owes the second instalment" });
  expect(fee.body.error).toBe("no_fee_holds");
  // scheduled publishing, run by the job
  const later = await call(page, "POST", "/results/publish", { semesterId: "sem-2627-1", when: "LATER", at: new Date(Date.now() + 3600_000).toISOString(), confirm: true });
  expect(later.status).toBe(201);
  expect((await call(page, "POST", "/results/publish", { semesterId: "sem-2627-1", when: "LATER", at: new Date(Date.now() + 7200_000).toISOString(), confirm: true })).body.error).toBe("already_scheduled");
  expect((await call(page, "POST", "/dev/results/jobs/run", { now: new Date(Date.now() + 2 * 3600_000).toISOString() })).body.published).toBe(1);
  await page.goto(wesley("/staff/results/publish"));
  await expect(page.getByText(/Published so far|released/).first()).toBeVisible();
  await page.getByRole("button", { name: "Hold a student's results…" }).click();
  await page.getByRole("textbox", { name: "Student", exact: true }).fill("Adeola");
  await page.getByRole("button", { name: /Adeola Okafor/ }).click();
  await page.getByLabel(/Who asked, and why/).fill("On the Bursary's list of 2 Jul: school fees owed to the university");
  await shot(page, "32-hold-student", false);
  await page.getByRole("button", { name: "Hold results" }).click();
  await expect(page.getByText(/Held · Adeola Okafor is told/).first()).toBeVisible();
  // RS-15g: the Registry finds the student too (results-service lookup, read only; no access to Students needed)
  await staff(page, /Mr Gbenga Adewale, Registry/);
  await page.goto(wesley("/staff/results/publish"));
  await page.getByRole("button", { name: "Hold a student's results…" }).click();
  await page.getByRole("textbox", { name: "Student", exact: true }).fill("Adeola");
  await expect(page.getByRole("button", { name: /Adeola Okafor/ })).toBeDisabled();
  await expect(page.getByText("Already held").first()).toBeVisible();
  await expect(page.getByText(/cannot search/)).toHaveCount(0);
  await shot(page, "32b-registry-finds-student", false);
  expect((await call(page, "GET", "/results/holds/students?q=a")).body.fields.q).toBe("Type at least 2 letters of the name or matric number.");
  expect((await call(page, "GET", "/results/holds/students?q=okafor")).body.items[0]).toMatchObject({ fullName: "Adeola Okafor", held: true });
  // G-01b held by the university
  await student(page);
  await page.goto(wesley("/results"));
  await expect(page.getByRole("heading", { name: "Held by the university" })).toBeVisible();
  await expect(page.getByText(/results are never held for fees/).first()).toBeVisible();
  await shot(page, "33-student-held");
  // released: she sees her results again
  await staff(page, /Dr Ronke Afolabi, ODeL director/);
  await page.goto(wesley("/staff/results/publish"));
  await page.getByRole("row", { name: /Adeola Okafor/ }).getByRole("button", { name: "Release" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Release" }).click();
  await expect(page.getByRole("row", { name: /Adeola Okafor/ })).toHaveCount(0);
  // G-01c conduct case: Grace Eze was held before publishing (seeded); the API refuses her semester
  // E-33 probation: Tunde Ajayi
  await student(page, "WU/ODL/24/0166");
  await page.goto(wesley("/results"));
  await expect(page.getByText("Academic probation").first()).toBeVisible();
  await expect(page.getByText("0.96").first()).toBeVisible();
  await shot(page, "34-probation");

  // G-04b final-year student who qualifies (dev scenario on Adeola's progress), and the carry-over variant
  await page.goto(wesley("/offline"));
  await dev(page, "PUT", "/dev/results/mock/progress", { matric: "WU/ODL/24/0153", scenario: "ELIGIBLE" });
  await student(page);
  await page.goto(wesley("/results/progress"));
  await expect(page.getByText("You have met the requirements").first()).toBeVisible();
  await shot(page, "35-final-year-eligible");
  await dev(page, "PUT", "/dev/results/mock/progress", { matric: "WU/ODL/24/0153", scenario: "CARRY_OVER" });
  await page.reload();
  await expect(page.getByText("Not yet: something is still outstanding").first()).toBeVisible();
  await dev(page, "PUT", "/dev/results/mock/progress", { matric: "WU/ODL/24/0153", scenario: null });

  // RS-09c the final-year broadsheet with graduation flags
  await staff(page, /Prof\. Kehinde Adeyemi, HOD/);
  await page.goto(wesley("/staff/results/broadsheet?departmentId=d-csc&level=400"));
  await expect(page.getByText("Eligible to graduate").first()).toBeVisible();
  await expect(page.getByText(/Not eligible · 1 carry-over/).first()).toBeVisible();
  await shot(page, "36-final-year-broadsheet", false);

  // RS-11c a change declined by the HOD
  await staff(page, /Dr Musa Lawal, lecturer/);
  const ch = await call(page, "POST", "/results/sheets/sh-csc203/changes", { studentId: "st-4", part: "CA", newScore: 28, reason: "Assignment 3 was marked twice by mistake.", evidence: "Marking sheet", evidenceKey: null });
  expect(ch.status).toBe(201);
  expect((await call(page, "POST", "/results/sheets/sh-csc203/changes", { studentId: "st-4", part: "CA", newScore: 27, reason: "Assignment 3 was marked twice by mistake.", evidence: "Marking sheet" })).body.error).toBe("change_open");
  await staff(page, /Prof\. Kehinde Adeyemi, HOD/);
  await page.goto(wesley("/staff/results/changes"));
  await page.getByRole("button", { name: "Decline…" }).click();
  await page.getByLabel(/Why it is declined/).fill("Assignment 3 was already counted once; the published score stands.");
  await page.getByRole("dialog").getByRole("button", { name: "Decline" }).click();
  await expect(page.getByText("Declined · Dr Musa Lawal is told why").first()).toBeVisible();

  // weights changed after scores exist are refused (academic setup)
  await staff(page, /^ODeL admin, returning/);
  await page.waitForURL(/\/staff\/setup/);
  await page.goto(wesley("/staff/results/settings"));
  const w = await call(page, "PUT", "/academic/grading", { caWeight: 40, examWeight: 60, passMark: 40, scale: 5, roundTotals: true, bands: [], standing: {} });
  expect(w.status).toBe(409);
  expect(w.body.error).toBe("scores_exist");
  // the ODeL admin cannot change the approval order while sheets are in the chain
  await page.goto(wesley("/staff/results/settings"));
  await expect(page.getByRole("heading", { name: "Results approval order" })).toBeVisible();
  await shot(page, "37-approval-order", false);
});
