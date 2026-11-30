import { expect, test, type Page } from "@playwright/test";
import { enterCode, pickOption, signInAs, wesley } from "./helpers";

// B5 staff and student screens on the mock: banks, import with the row report, exam setup and preview, the timetable plan,
// seats and the console, theory marking, paper scores, the student's timetable and slip.
const SHOTS = process.env.B5_SHOTS;

async function shot(page: Page, name: string) {
  if (!SHOTS) return;
  for (const [w, h, tag] of [[1440, 900, "desktop"], [390, 844, "phone"]] as const) {
    await page.setViewportSize({ width: w, height: h });
    await page.waitForTimeout(250);
    await page.screenshot({ path: `${SHOTS}/${name}-${tag}.png`, fullPage: true });
  }
  await page.setViewportSize({ width: 1366, height: 768 });
}

async function staff(page: Page, persona: RegExp, role?: RegExp) {
  await signInAs(page, wesley("/staff/sign-in"), persona);
  await enterCode(page, "246810");
  await page.getByRole("button", { name: "Verify" }).click();
  await page.waitForURL((u) => !u.pathname.includes("two-step"));
  if (page.url().includes("/role")) {
    await page.getByRole("button", { name: role ?? /./ }).first().click();
    await page.waitForURL((u) => !u.pathname.includes("/role"));
  }
  // B7: the coordinator, director and management are sent on from /staff to their dashboards; let that finish first
  await page.waitForLoadState("networkidle").catch(() => undefined);
}

test("exam officer: bank review, import with fixes, exam rules with a too-few check, two previews, timetable plan", async ({ page }) => {
  await staff(page, /Kayode Ojo, exam officer/);
  await page.goto(wesley("/staff/question-banks"));
  await expect(page.getByRole("heading", { name: "Question banks", level: 1 })).toBeVisible();
  await shot(page, "01-banks");
  await page.getByRole("link", { name: /CSC 201 · Data Structures/ }).first().click();
  await expect(page.getByText(/Locked for exam by Kayode Ojo/)).toBeVisible();
  // unlock to review and import
  await page.getByRole("button", { name: "Unlock" }).click();
  await page.getByLabel("Why unlock it?").fill("Two questions need a correction before the make-up sitting.");
  await page.getByRole("button", { name: "Unlock", exact: true }).last().click();
  await expect(page.getByText(/bank unlocked/)).toBeVisible();
  await page.getByRole("link", { name: /Awaiting review \(2\)/ }).click();
  await page.getByRole("link", { name: /Which end of a queue/ }).click();
  await expect(page.getByRole("heading", { name: /Question \d+/ })).toBeVisible();
  await shot(page, "02-question-review");
  await page.getByRole("button", { name: "Approve", exact: true }).click();
  await expect(page.getByText(/Question \d+ approved/).first()).toBeVisible();
  await page.keyboard.press("Escape");

  // XO-04 import: two bad rows, fix one, skip one, add
  await page.goto(wesley("/staff/question-banks/bank-csc201/import"));
  const csv = [
    "type,topic,difficulty,marks,question,option_a,option_b,option_c,option_d,option_e,option_f,answer,marking_guide",
    "single,Arrays,easy,1,What is an array's length property for?,Size,Type,Name,Colour,,,A,",
    "single,Tree,easy,1,Which traversal visits the root before its children?,Inorder,Preorder,Postorder,Level,,,B,",
    "single,Linked lists,medium,1,What does a queue's dequeue operation return?,Front,Back,Middle,Nothing,,,,",
    "theory,Trees,hard,15,Explain amortised analysis with a dynamic array.,,,,,,,,Doubling (5); Total cost (5); Average (5)",
  ].join("\n");
  await page.locator('input[type="file"]').setInputFiles({ name: "csc201-questions.csv", mimeType: "text/csv", buffer: Buffer.from(csv) });
  await page.getByRole("button", { name: "Check the file" }).click();
  await expect(page.getByRole("heading", { name: "Rows to fix (2)" })).toBeVisible();
  await expect(page.getByText(/did you mean “Trees”/)).toBeVisible();
  await shot(page, "03-import-report");
  await page.getByRole("button", { name: "Fix row 3" }).click();
  await pickOption(page.getByRole("dialog"), "Topic", "Trees");
  await page.getByRole("button", { name: "Check the row again" }).click();
  await expect(page.getByRole("heading", { name: "Rows to fix (1)" })).toBeVisible();
  await page.getByRole("button", { name: "Skip" }).first().click();
  await page.getByRole("button", { name: /Add 3 questions/ }).click();
  await expect(page.getByText(/3 questions added/)).toBeVisible();

  // XO-05 CSC 203 draft: a rule that asks for more than the bank has
  await page.goto(wesley("/staff/exams"));
  await shot(page, "04-exams");
  await page.getByRole("link", { name: /CSC 203/ }).first().click();
  await page.getByRole("button", { name: /Number systems/ }).click();
  await page.getByLabel("Number systems easy").fill("5");
  await expect(page.getByText("Not enough questions")).toBeVisible();
  await shot(page, "05-exam-too-few");

  // XO-06 previews differ
  await page.goto(wesley("/staff/exams/ex-csc201/preview"));
  await expect(page.getByRole("heading", { name: "Sample paper 1 of 34" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Sample paper 2 of 34" })).toBeVisible();
  await shot(page, "06-preview");

  // XO-08 schedule: the live plan
  await page.goto(wesley("/staff/exam-timetable"));
  await shot(page, "07-timetable");
  await page.getByRole("button", { name: "Schedule a sitting" }).click();
  await expect(page.getByRole("heading", { name: "The plan" })).toBeVisible();
  await expect(page.getByText(/candidates ·/).first()).toBeVisible();
  await shot(page, "08-schedule-plan");

  // XO-10 exam day at all centres
  await page.keyboard.press("Escape");
  await page.goto(wesley("/staff/exam-day"));
  await expect(page.getByRole("heading", { name: "Exam day · all centres" })).toBeVisible();
  await shot(page, "09-exam-day");
});

test("coordinator: seats for CSC 103 confirmed with slips; the CSC 201 console starts", async ({ page }) => {
  await staff(page, /Mrs Bisi Ade/);
  await page.goto(wesley("/staff/exam-seats"));
  await expect(page.getByRole("heading", { name: "Exam seats" })).toBeVisible();
  await shot(page, "10-exam-seats");
  await page.getByRole("link", { name: "Give seats" }).first().click();
  await page.getByRole("button", { name: /Allocate seats/ }).click();
  await expect(page.getByText(/seated in/)).toBeVisible();
  await page.getByRole("button", { name: "Confirm seats and send slips" }).click();
  await page.getByRole("button", { name: "Confirm and send" }).click();
  await expect(page.getByText(/Seats confirmed · \d+ slips sent/).first()).toBeVisible();
  await shot(page, "11-seats-confirmed");
  await page.goto(wesley("/staff/exam-day"));
  await page.getByRole("link", { name: /CSC 201/ }).first().click();
  await expect(page.getByRole("heading", { name: "Hall link" })).toBeVisible();
  await shot(page, "12-console-before-start");
  // (the hall spec may have started this room already on the shared mock)
  if (await page.getByRole("button", { name: "Start the exam" }).isVisible()) {
    await page.getByRole("button", { name: "Start the exam" }).click();
    await page.getByRole("button", { name: "Start now" }).click();
    await expect(page.getByText(/Started/).first()).toBeVisible();
  }
  await expect(page.getByRole("button", { name: "Pause room" })).toBeVisible();
  await page.getByRole("button", { name: /^A-14/ }).click();
  await expect(page.getByText("WU/ODL/24/0153", { exact: false }).first()).toBeVisible();
  await shot(page, "13-console-seat");
  await page.keyboard.press("Escape");

  // hall computers: a setup code large on the screen, the room's list, removing one
  await expect(page.getByText(/\d+ computers set up/).first()).toBeVisible();
  await page.getByRole("button", { name: "Set up a computer" }).click();
  await expect(page.getByTestId("setup-code")).toHaveText(/^[2-9A-HJKMNP-Z]{3} [2-9A-HJKMNP-Z]{3}$/);
  await expect(page.getByText(/Works on any number of computers for \d+:\d\d more/)).toBeVisible();
  await shot(page, "13b-console-setup-code");
  await page.getByRole("button", { name: "Done" }).click();
  await page.getByRole("button", { name: "See computers" }).click();
  const before = Number((await page.getByText(/^\d+ computers set up\./).first().textContent())?.match(/^(\d+)/)?.[1]);
  await page.getByRole("button", { name: "Remove" }).first().click();
  await page.getByLabel("Why? (optional)").fill("Screen flickering");
  await page.getByRole("button", { name: "Remove computer" }).click();
  await expect(page.getByText(/^Computer A-\d+ removed\./).first()).toBeVisible();
  await expect(page.getByText(`${before - 1} computers set up.`, { exact: false }).first()).toBeVisible();
  await shot(page, "13c-console-computers");
});

test("lecturer: theory marking and paper scores", async ({ page }) => {
  await staff(page, /Lecturer who is also HOD/, /Lecturer/);
  await page.goto(wesley("/staff/marking/ex-csc201"));
  await expect(page.getByRole("heading", { name: /Marking · CSC 201/ })).toBeVisible();
  await shot(page, "14-scripts-to-mark");
  await page.getByRole("link", { name: /Start marking|Continue marking/ }).first().click();
  await expect(page.getByText(/names are hidden/i).first()).toBeVisible();
  const boxes = page.locator('aside input[inputmode="decimal"]');
  const n = await boxes.count();
  for (let i = 0; i < n; i++) await boxes.nth(i).fill("2");
  await shot(page, "15-theory-marking");
  await page.getByRole("button", { name: "Save and next script" }).click();
  await expect(page.getByText(/saved/).first()).toBeVisible();

  await page.goto(wesley("/staff/marking/ex-gst201/scores"));
  const sheet = ["matric_number,full_name,centre,score", "WU/ODL/24/0153,Adeola Okafor,Akure,58", "WU/ODL/24/0166,Tunde Ajayi,Akure,74", "WU/ODL/24/9999,Nobody,Akure,40"].join("\n");
  await page.locator('input[type="file"]').setInputFiles({ name: "gst201-scores.csv", mimeType: "text/csv", buffer: Buffer.from(sheet) });
  await expect(page.getByRole("heading", { name: "Rows with errors (2)" })).toBeVisible();
  await expect(page.getByText("Score is above 70")).toBeVisible();
  await shot(page, "16-paper-scores-report");
});

test("student: exam timetable with seat and slip code", async ({ page }) => {
  await page.goto(wesley("/sign-in"));
  await page.getByLabel(/Matric number or email/).fill("WU/ODL/24/0201");
  await page.getByLabel("Password", { exact: true }).fill("Password1");
  await page.getByRole("button", { name: /^Sign in/ }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/sign-in"));
  await page.goto(wesley("/exams"));
  await expect(page.getByRole("heading", { name: "Exams", level: 1 })).toBeVisible();
  await expect(page.getByText(/CSC 201/).first()).toBeVisible();
  await expect(page.getByRole("link", { name: /Download slip/ })).toBeVisible();
  await shot(page, "17-student-exams");
});
