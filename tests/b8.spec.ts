import { expect, test, type Browser, type Page } from "@playwright/test";
import { enterCode, signInAs, wesley } from "./helpers";

// B8 Assessments on the mock, end to end: Dr Funmi Bello's CSC 201 (four published assessments, coursework 30 of 30, two on
// hold) → she adds a bank question, builds Quiz 4 (cannot publish with no questions, then adds from the bank and publishes),
// builds an assignment with a rubric (Abuja has no facilitator) and tries weights that add up to 35 → Adeola Okafor takes
// Quiz 2 on her phone: answers save, a second tab moves the attempt ("Resume here"), she submits and sees 6 of 6; her
// second attempt runs out of time (auto-submitted) and both attempts are used → she uploads Assignment 2 (too large and wrong
// type refused, then a receipt, then version 2), asks for more time on CSC 203's closed assignment, reads her Assignment 1
// feedback and her coursework → Mr Dele Ojo marks the Akure group with the rubric → Dr Bello clears Tunde Ajayi's 41% match,
// releases marks (preview, then confirm), changes a released mark (reason needed), decides and grants more time, marks
// Quiz 1's short answers and finishes, sends the gradebook to the score sheet, which shows "From assessments" and refuses
// typing until the source changes → the HOD and management read and change nothing; another lecturer is refused CSC 201.
const SHOTS = process.env.B8_SHOTS;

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

async function staff(page: Page, persona: RegExp, role?: RegExp) {
  await page.context().clearCookies();
  await signInAs(page, wesley("/staff/sign-in"), persona);
  await enterCode(page, "246810");
  await page.getByRole("button", { name: "Verify" }).click();
  await page.waitForURL((u) => !u.pathname.includes("two-step"));
  if (page.url().includes("/role")) {
    if (role) await page.getByRole("radiogroup", { name: "Your roles" }).getByText(role).click();
    await page.getByRole("button", { name: /^Continue as/ }).click();
    await page.waitForURL((u) => !u.pathname.includes("/role"));
  }
  await page.waitForLoadState("networkidle").catch(() => undefined);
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

const LECTURER = /Lecturer who is also HOD/;
const FACILITATOR = /Mr Dele Ojo, facilitator/;
const HOD = /Prof\. Kehinde Adeyemi, HOD/;
const MANAGEMENT = /Prof\. Bayo Adebayo, management/;
const LAWAL = /Dr Musa Lawal, lecturer/;
const pdf = (name: string, size = 2000) => ({ name, mimeType: "application/pdf", buffer: Buffer.alloc(size, 37) });

test.describe.configure({ mode: "default" });

test.beforeAll(async ({ browser }) => {
  const page = await browser.newPage();
  await staff(page, LECTURER, /^Lecturer$/);
  expect((await call(page, "POST", "/dev/assessments/mock/reset")).status).toBe(200);
  // the score sheets too (the B6 spec submits CSC 201's)
  expect((await call(page, "POST", "/dev/results/mock/reset")).status).toBe(200);
  await page.close();
});

test("AB-01 CSC 201: assessments, coursework 30 of 30, on-hold banner; the bank gets a fill-in question", async ({ page }) => {
  await staff(page, LECTURER, /^Lecturer$/);
  await page.goto(wesley("/staff/assessments"));
  await expect(page.getByRole("heading", { name: "Assessments", level: 1 })).toBeVisible();
  await page.getByRole("link", { name: /CSC 201/ }).click();
  await expect(page.getByRole("heading", { name: "CSC 201 · Assessments" })).toBeVisible();
  const table = page.locator("table");
  await expect(table.getByRole("link", { name: "Quiz 1 · Arrays" })).toBeVisible();
  await expect(table.getByRole("link", { name: "Assignment 1 · Linked lists" })).toBeVisible();
  await expect(table.getByText("30 of 30")).toBeVisible();
  await expect(page.getByText("2 submissions on hold for originality")).toBeVisible();
  await shot(page, "01-course-assessments");

  await page.getByRole("link", { name: "Question bank", exact: true }).click();
  await expect(page.getByText("Explain why inserting at the front of an array is slow.")).toBeVisible();
  await page.getByRole("button", { name: "New question" }).click();
  const form = page.getByRole("dialog", { name: "New question" });
  await form.getByRole("combobox", { name: "Kind of question" }).click();
  await page.getByRole("option", { name: "Fill in the blank" }).click();
  await form.getByLabel("Question", { exact: true }).fill("A queue is first in, ______ out.");
  await form.getByRole("button", { name: "Add question" }).click();
  await expect(form.getByText("Give at least one accepted answer.")).toBeVisible();
  await form.getByLabel("Accepted answers, one per line").fill("first");
  await form.getByLabel("Topic (optional)").fill("Queues");
  await form.getByRole("button", { name: "Add question" }).click();
  await expect(page.getByText("Question added to the bank")).toBeVisible();
  await expect(page.getByText("A queue is first in, ______ out.")).toBeVisible();
  await shot(page, "02-question-bank");
});

test("AB-02 … AB-04b a new quiz cannot be published empty; from the bank, reorder, publish", async ({ page }) => {
  await staff(page, LECTURER, /^Lecturer$/);
  await page.goto(wesley("/staff/assessments/courses/c-csc201"));
  await page.getByRole("button", { name: "New assessment" }).click();
  const panel = page.getByRole("dialog", { name: /New assessment/ });
  await panel.getByLabel("Title").fill("Quiz 4 · Queues");
  await panel.getByLabel("Closes").fill("2027-12-20T23:59");
  await panel.getByRole("button", { name: "Create draft" }).click();
  await expect(page.getByRole("heading", { name: "Quiz 4 · Queues", level: 1 })).toBeVisible();
  // AB-04b
  await page.getByRole("button", { name: "Publish" }).click();
  await page.getByRole("dialog", { name: /Publish Quiz 4/ }).getByRole("button", { name: "Publish" }).click();
  await expect(page.getByText("Cannot publish yet")).toBeVisible();
  await expect(page.getByText(/Add at least one question/)).toBeVisible();
  await shot(page, "03-cannot-publish");
  // AB-03h from the bank
  await page.getByRole("button", { name: "Add from question bank" }).click();
  const picker = page.getByRole("dialog", { name: "Add from the CSC 201 bank" });
  await picker.getByLabel("Search the bank").fill("queue");
  await picker.getByRole("checkbox").first().check();
  await picker.getByLabel("Search the bank").fill("stack");
  await picker.getByRole("checkbox", { name: /Which operation removes the top element/ }).check();
  await expect(picker.getByText("2 selected · 2 marks")).toBeVisible();
  await shot(page, "04-bank-picker");
  await picker.getByRole("button", { name: "Add 2 questions" }).click();
  await expect(page.getByRole("heading", { name: "Questions (2) · 2 marks" })).toBeVisible();
  await page.getByRole("button", { name: "Move question 2 up" }).click();
  await expect(page.getByText("Question moved to number 1")).toBeVisible();
  await page.getByRole("button", { name: "Publish" }).click();
  await page.getByRole("dialog", { name: /Publish Quiz 4/ }).getByRole("button", { name: "Publish" }).click();
  await expect(page.getByText(/^Published · opens/)).toBeVisible();
});

test("AB-05 assignment with a rubric; AB-05b warns Abuja has no facilitator; AB-06b weights adding up to 35", async ({ page }) => {
  await staff(page, LECTURER, /^Lecturer$/);
  await page.goto(wesley("/staff/assessments/courses/c-csc201"));
  await page.getByRole("button", { name: "New assessment" }).click();
  const panel = page.getByRole("dialog", { name: /New assessment/ });
  await panel.getByText("Assignment", { exact: true }).click();
  await panel.getByLabel("Title").fill("Assignment 3 · Trees");
  await panel.getByLabel("Due").fill("2027-12-20T23:59");
  await panel.getByRole("button", { name: "Create draft" }).click();
  await expect(page.getByRole("heading", { name: "Assignment 3 · Trees", level: 1 })).toBeVisible();
  await page.getByRole("button", { name: "Add criterion" }).click();
  await page.getByRole("textbox", { name: "Line 1" }).fill("Correct traversal");
  await expect(page.getByText("Rubric adds up to 2")).toBeVisible();
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page.getByText("Draft saved")).toBeVisible();
  await expect(page.getByText("No facilitator for Abuja", { exact: true })).toBeVisible();
  await shot(page, "05-assignment-builder");
  await page.getByRole("button", { name: "Publish" }).click();
  const confirm = page.getByRole("dialog", { name: /Publish Assignment 3/ });
  await expect(confirm.getByText(/No facilitator for Abuja/)).toBeVisible();
  await confirm.getByRole("button", { name: "Cancel" }).click();

  await page.goto(wesley("/staff/assessments/courses/c-csc201/weights"));
  await page.getByLabel("Counts for: Quiz 2 · Stacks").fill("10");
  await expect(page.getByText("35 of 30")).toBeVisible();
  await page.getByRole("button", { name: "Save weighting" }).click();
  await expect(page.getByText(/The weights add up to 35, but coursework is out of 30\. Lower one of them by 5\./)).toBeVisible();
  await expect(page.getByLabel("Counts for: Quiz 2 · Stacks")).toHaveAttribute("aria-invalid", "true");
  await shot(page, "06-weights-error");
  await page.getByLabel("Counts for: Quiz 2 · Stacks").fill("5");
  await page.getByRole("button", { name: "Save weighting" }).click();
  await expect(page.getByText("Weighting saved · coursework adds up to 30")).toBeVisible();
});

test("AS-01 … AS-07 Adeola takes Quiz 2 on her phone: autosave, a second tab, Resume here, result; time runs out on attempt 2", async ({ browser }) => {
  const page = await adeola(browser);
  await page.goto(wesley("/assessments"));
  await expect(page.getByRole("heading", { name: "Assessments", level: 1 })).toBeVisible();
  await expect(page.getByRole("link", { name: /Quiz 2 · Stacks/ })).toBeVisible();
  await shot(page, "10-student-list", true);
  await page.getByRole("link", { name: /Quiz 2 · Stacks/ }).click();
  await expect(page.getByText("20 minutes once you start")).toBeVisible();
  await shot(page, "11-quiz-intro", true);
  await page.getByRole("link", { name: "Start attempt 1 of 2" }).click();
  await expect(page.getByRole("timer")).toContainText(/1\d:\d\d|20:00/);
  await page.getByText("pop", { exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: /Saved$/ })).toBeVisible();
  await shot(page, "12-player-phone", true);
  await page.getByRole("button", { name: "Next question" }).click();
  await page.getByText("True", { exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: /Saved$/ })).toBeVisible();

  // a second tab takes the attempt over; the first tab's next save is refused
  const tab2 = await page.context().newPage();
  await tab2.goto(wesley("/assessments/as-q2/quiz"));
  await expect(tab2.getByText(/Welcome back · 2 answers are saved/)).toBeVisible();
  await page.getByRole("button", { name: "Next question" }).click();
  await page.getByRole("textbox", { name: "Your answer" }).fill("Push");
  await page.getByRole("textbox", { name: "Your answer" }).blur();
  const moved = page.getByRole("alertdialog", { name: "This quiz is open somewhere else" });
  await expect(moved).toBeVisible();
  await shot(page, "13-attempt-moved", true);
  await tab2.close();
  await moved.getByRole("button", { name: "Resume here" }).click();
  await expect(moved).toBeHidden();
  await page.getByRole("button", { name: "Question 3, not answered" }).click();
  await page.getByRole("textbox", { name: "Your answer" }).fill("push");
  await page.getByRole("button", { name: "Next question" }).click();
  await page.getByRole("textbox", { name: "Your answer" }).fill("Nothing is there to remove, so the stack underflows and an error is raised.");
  await page.getByRole("textbox", { name: "Your answer" }).blur();
  await expect(page.getByRole("status").filter({ hasText: /Saved$/ })).toBeVisible();
  await page.getByRole("button", { name: "Submit quiz" }).first().click();
  await page.getByRole("dialog", { name: "Submit your answers?" }).getByRole("button", { name: "Submit" }).click();
  await expect(page.getByText("Your answers were submitted")).toBeVisible();
  await expect(page.getByText("3 of 5")).toBeVisible();
  await expect(page.getByText(/1 short answer is being marked/)).toBeVisible();
  await shot(page, "14-quiz-result", true);

  // attempt 2: the time runs out (the server's clock), the saved answers are submitted
  await page.goto(wesley("/assessments/as-q2"));
  await page.getByRole("link", { name: "Start attempt 2 of 2" }).click();
  await expect(page.getByRole("timer")).toBeVisible();
  const mine = await call(page, "GET", "/assessments/me/as-q2");
  await call(page, "POST", `/dev/assessments/attempts/${mine.body.quiz.activeAttemptId}/shift`, { minutes: -30 });
  await page.getByText("push", { exact: true }).click();
  await expect(page.getByText("Time is up. Your saved answers were submitted.")).toBeVisible();
  await shot(page, "15-time-up", true);
  await page.goto(wesley("/assessments/as-q2"));
  await expect(page.getByText("You have used both attempts.")).toBeVisible();
  // a refused start through the API too
  expect((await call(page, "POST", "/assessments/me/as-q2/attempts")).body.error).toBe("no_attempts_left");
  await page.context().close();
});

test("AS-09 … AS-16 Adeola uploads Assignment 2 (too large, wrong type, receipt, version 2), asks for more time, reads feedback and coursework", async ({ browser }) => {
  const page = await adeola(browser);
  await page.goto(wesley("/assessments/as-a2"));
  await expect(page.getByRole("heading", { name: "Assignment 2 · Queues" })).toBeVisible();
  const chooser = page.getByLabel("Choose your file");
  await chooser.setInputFiles(pdf("queues.pdf", 11 * 1024 * 1024));
  await expect(page.getByText(/Your file is 11 MB; the limit is 10 MB/)).toBeVisible();
  await chooser.setInputFiles({ name: "queues.exe", mimeType: "application/octet-stream", buffer: Buffer.alloc(100) });
  await expect(page.getByText("Upload a PDF, DOCX or TXT file.")).toBeVisible();
  await chooser.setInputFiles(pdf("adeola-queues.pdf", 40_000));
  await page.getByRole("button", { name: "Submit my work" }).click();
  await expect(page.getByText(/^Submitted · receipt A2-/)).toBeVisible();
  await shot(page, "16-receipt", true);
  await page.reload();
  await page.getByLabel("Choose your file").setInputFiles(pdf("adeola-queues-v2.pdf", 42_000));
  await page.getByRole("button", { name: "Submit the new file" }).click();
  await expect(page.getByText(/version 2/).first()).toBeVisible();

  // CSC 203's assignment closed with no late work: ask for more time
  await page.goto(wesley("/assessments/as-203-a1"));
  await expect(page.getByText("Closed · not submitted")).toBeVisible();
  await page.getByRole("button", { name: "Ask for more time" }).click();
  await page.getByRole("button", { name: "Send request" }).click();
  await expect(page.getByText("Say why you need more time.")).toBeVisible();
  await page.getByLabel("Why do you need more time?").fill("I had malaria from Sat 6 to Tue 9. I have the clinic note.");
  const later = new Date(Date.now() + 3 * 86_400_000 + 3_600_000).toISOString().slice(0, 10);
  await page.getByLabel("New date you are asking for").fill(later);
  await page.getByRole("button", { name: "Send request" }).click();
  await expect(page.getByText("You asked for more time")).toBeVisible();
  await shot(page, "17-more-time-asked", true);
  // CSC 203 quiz closed before she attempted it (E-36b)
  await page.goto(wesley("/assessments/as-203-q1"));
  await expect(page.getByText(/before you attempted it\. You can ask Dr Musa Lawal to reopen it\./)).toBeVisible();
  // AS-16 feedback on Assignment 1 (released)
  await page.goto(wesley("/assessments/as-a1"));
  await expect(page.getByRole("heading", { name: "Your mark" })).toBeVisible();
  await expect(page.getByText(/The tail is not updated when you delete the last node/)).toBeVisible();
  await shot(page, "18-feedback", true);
  await page.goto(wesley("/assessments/coursework"));
  await expect(page.getByRole("heading", { name: "CSC 201 · Data Structures and Algorithms" })).toBeVisible();
  await shot(page, "19-coursework", true);
  await page.context().close();
});

test("MK-00 … MK-02 Mr Dele Ojo marks the Akure group with the rubric; another centre's work is not his", async ({ page }) => {
  await staff(page, FACILITATOR);
  await page.goto(wesley("/staff/assessments/marking"));
  await expect(page.getByRole("heading", { name: "Marking", level: 1 })).toBeVisible();
  await expect(page.getByRole("link", { name: "CSC 201 · Assignment 1 · Linked lists" })).toBeVisible();
  await shot(page, "20-marking-queue");
  await page.getByRole("link", { name: "Continue marking" }).first().click();
  await expect(page.getByText(/Akure Study Centre group/)).toBeVisible();
  await page.locator("table").getByRole("link").first().click();
  await expect(page.getByRole("heading", { name: "Rubric" })).toBeVisible();
  for (const name of ["Full · 4", "Full · 3", "Clear · 2", "Yes · 1"]) await page.getByText(name, { exact: true }).click();
  await page.getByLabel("Overall feedback").fill("Well done. Insert and delete both work and your tests are clear.");
  await shot(page, "21-mark-submission");
  await page.getByRole("button", { name: "Save mark" }).click();
  await expect(page.getByText(/^Marked · (10|9) of 10/)).toBeVisible();
  // a submission from another centre
  const other = await call(page, "PUT", "/assessments/submissions/sb-a1-st-2/mark", { criteria: [] });
  expect(other.status).toBe(403);
  expect(other.body.error).toBe("not_your_group");
});

test("MK-03 / MK-01c / MK-04 / MK-05 the lecturer clears a match, releases, remarks with a reason, decides more time, marks short answers", async ({ page }) => {
  await staff(page, LECTURER, /^Lecturer$/);
  await page.goto(wesley("/staff/assessments/courses/c-csc201/on-hold"));
  await page.getByRole("link", { name: "Tunde Ajayi" }).click();
  await expect(page.getByText("41%")).toBeVisible();
  await shot(page, "22-originality");
  await page.getByRole("button", { name: "Clear and release with the others" }).click();
  await expect(page.getByText("Cleared · the mark goes out with the next release")).toBeVisible();

  // release: preview then confirm
  await page.goto(wesley("/staff/assessments/as-a1/submissions"));
  await page.getByRole("button", { name: "Release marks" }).click();
  const dialog = page.getByRole("dialog", { name: /^Release \d+ marks?\?/ });
  await expect(dialog.getByText(/not marked yet/)).toBeVisible();
  await shot(page, "23-release-preview");
  await dialog.getByRole("button", { name: "Release and tell students" }).click();
  await expect(page.getByText(/^Marks released · \d+ students? told/)).toBeVisible();

  // a released mark changes only with a reason
  await page.goto(wesley("/staff/assessments/submissions/sb-a1-st-1"));
  await page.getByText("Missing · 0", { exact: true }).first().click();
  await page.getByRole("button", { name: "Save change" }).click();
  await expect(page.getByText(/Give a reason for the change/)).toBeVisible();
  await page.getByLabel("Reason for changing a released mark").fill("Insertion at the head is missing; I misread it the first time.");
  await page.getByRole("button", { name: "Save change" }).click();
  await expect(page.getByText(/^Mark changed to .* · Adeola Okafor is told/)).toBeVisible();

  // more time: approve a different date too late, then the date asked for; grant one without a request
  await page.goto(wesley("/staff/assessments/as-a1/extensions"));
  await page.getByRole("button", { name: "Decide" }).first().click();
  const decide = page.getByRole("dialog", { name: /^Decide ·/ });
  await decide.getByText("Approve a different date").click();
  await decide.getByLabel("New due date (11:59 pm)").fill(new Date(Date.now() + 20 * 86_400_000).toISOString().slice(0, 10));
  await decide.getByRole("button", { name: "Save decision" }).click();
  await expect(decide.getByText(/Choose a date up to/)).toBeVisible();
  await decide.getByText(/the date asked for/).click();
  await decide.getByRole("button", { name: "Save decision" }).click();
  await expect(page.getByText(/^More time given until .* has been told/)).toBeVisible();
  await shot(page, "24-extensions");

  // short answers: finishing is refused while some are left; mark them all, then finish
  await page.goto(wesley("/staff/assessments/as-q1/short-answers"));
  await page.getByRole("button", { name: "Finish marking and tell students" }).click();
  await expect(page.getByText(/short answers? (is|are) still to mark/)).toBeVisible();
  await shot(page, "25-short-answers");
  for (let i = 0; i < 20; i++) {
    const box = page.getByLabel("Marks (of 2)").first();
    if (!(await box.isVisible().catch(() => false))) break;
    await box.fill("1.5");
    await page.getByRole("button", { name: "Save mark" }).first().click();
    await expect(page.getByText("Marked · 1.5 of 2").first()).toBeVisible();
    await page.reload();
  }
  await page.getByRole("button", { name: "Finish marking and tell students" }).click();
  await expect(page.getByText(/^All short answers marked/)).toBeVisible();
});

test("MK-06 / MK-07 gradebook to the score sheet: From assessments, typing refused until the source changes", async ({ page }) => {
  await staff(page, LECTURER, /^Lecturer$/);
  await page.goto(wesley("/staff/assessments/courses/c-csc201/gradebook"));
  await expect(page.getByRole("heading", { name: "CSC 201 · Gradebook" })).toBeVisible();
  await expect(page.getByText("Not submitted").first()).toBeVisible();
  await page.getByLabel("Search students").fill("Okafor");
  await expect(page.locator("tbody tr")).toHaveCount(1);
  await shot(page, "26-gradebook");
  await page.getByRole("button", { name: "Send to the score sheet" }).click();
  await page.getByRole("dialog", { name: /Send coursework/ }).getByRole("button", { name: "Send" }).click();
  await expect(page.getByText(/^Sent to the CSC 201 score sheet · \d+ students/)).toBeVisible();
  await expect(page.getByText(/^Sent to the score sheet/)).toBeVisible();

  await page.goto(wesley("/staff/results/sheets/sh-csc201"));
  await expect(page.getByText("Coursework from assessments")).toBeVisible();
  await expect(page.getByRole("button", { name: "Upload coursework", exact: true })).toHaveCount(0);
  await shot(page, "27-score-sheet-from-assessments");
  const typed = await call(page, "PUT", "/results/sheets/sh-csc201/rows/st-1", { ca: 20 });
  expect(typed.status).toBe(409);
  expect(typed.body.error).toBe("ca_from_assessments");
  await page.getByRole("button", { name: "Type or upload coursework here instead" }).click();
  await page.getByRole("button", { name: "Yes, type it here instead" }).click();
  await expect(page.getByText(/Coursework source changed to Typed/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Upload coursework", exact: true })).toBeVisible();
});

test("HOD and management read only; another lecturer is refused CSC 201", async ({ page }) => {
  await staff(page, HOD);
  await page.goto(wesley("/staff/assessments/courses/c-csc201"));
  await expect(page.getByText("View only")).toBeVisible();
  await expect(page.getByRole("button", { name: "New assessment" })).toHaveCount(0);
  expect((await call(page, "POST", "/assessments/as-q3/publish")).body.error).toBe("read_only");
  await shot(page, "28-hod-read-only");

  await staff(page, MANAGEMENT);
  await page.goto(wesley("/staff/assessments/courses/c-csc201/gradebook"));
  await expect(page.getByRole("heading", { name: "CSC 201 · Gradebook" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Send/ })).toHaveCount(0);
  expect((await call(page, "POST", "/assessments/courses/c-csc201/gradebook/send")).body.error).toBe("read_only");

  await staff(page, LAWAL);
  await page.goto(wesley("/staff/assessments/courses/c-csc201"));
  await expect(page.getByText(/You do not teach CSC 201 this session/)).toBeVisible();
});
