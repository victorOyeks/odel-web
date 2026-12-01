import { expect, test, type Page } from "@playwright/test";
import { consoleHost, enterCode, pickOption, signInAs, signInConsole, wesley } from "./helpers";

// B9 Support and community on the mock, end to end: Adeola searches the help centre and finds nothing ("scholarship
// grant"), raises a ticket with a screenshot → it reaches Mrs Bisi Ade at Akure; she adds a staff-only note, asks a question
// (the clock pauses), Adeola answers, Mrs Ade moves it up → the ODeL office assigns it, fixes the category and moves it up →
// the platform team marks it fixed on the console → Adeola says it is fixed and rates it, then reopens it → the ODeL admin
// sees the search with no answer and writes an article, edits a template (an unknown placeholder is refused) → the CSC 201
// forum: Adeola asks, Dr Bello replies, a reported post is hidden by Mr Dele Ojo → Mr Ojo messages his 5 inactive students →
// Adeola turns off forum reply emails. Edge cases: a centre with no coordinator, a coordinator answering in time (no move up),
// the clock running out, reopening after 7 days refused, a forum of a course she does not take, a hidden post not shown, a
// locked thread, an email that cannot be turned off, nobody inactive, management read-only, another university's ids.
const SHOTS = process.env.B9_SHOTS;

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
    if (role) await page.getByRole("radio", { name: role }).first().check();
    await page.getByRole("button", { name: /^Continue as/ }).click();
    await page.waitForURL((u) => !u.pathname.includes("/role"));
  }
  await page.waitForLoadState("networkidle").catch(() => undefined);
}

/** Adeola Okafor: activates her account the first time, or resets her password when an earlier spec already did. */
let adeolaPassword: string | null = null;
async function adeola(page: Page) {
  await page.context().clearCookies();
  if (adeolaPassword) {
    // the reset code is limited to 5 an hour: once her password is known, she signs in with it
    await page.goto(wesley("/sign-in"));
    await page.getByLabel(/Matric number or email/).fill("WU/ODL/24/0153");
    await page.getByLabel("Password", { exact: true }).fill(adeolaPassword);
    await page.getByRole("button", { name: /^Sign in/ }).click();
    await page.waitForURL((u) => !u.pathname.startsWith("/sign-in"));
    return;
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
    adeolaPassword = "Adeola2026";
  } else {
    await page.goto(wesley(`/reset-password?login=${encodeURIComponent("WU/ODL/24/0153")}`));
    await page.getByRole("button", { name: "Continue" }).click();
    await enterCode(page, "246810");
    await page.getByRole("button", { name: "Verify" }).click();
    await page.getByLabel("New password", { exact: true }).fill("Adeola2029");
    await page.getByLabel("Confirm password", { exact: true }).fill("Adeola2029");
    await page.getByRole("button", { name: "Save and sign in" }).click();
    adeolaPassword = "Adeola2029";
  }
  await page.waitForURL((u) => !u.pathname.startsWith("/activate") && !u.pathname.startsWith("/reset-password") && !u.pathname.startsWith("/sign-in"));
}

const ADMIN = /^ODeL admin, returning/;
const COORD = /Mrs Bisi Ade, Akure coordinator/;
const LECTURER = /Lecturer who is also HOD/;
const FACILITATOR = /Mr Dele Ojo, CSC 201 facilitator/;
const MANAGEMENT = /Prof\. Bayo Adebayo, management/;
const PNG = { name: "video-error.png", mimeType: "image/png", buffer: Buffer.from("89504e470d0a1a0a", "hex") };

let ticketId = "";

test.describe.configure({ mode: "serial" });

test.beforeAll(async ({ browser }) => {
  const page = await browser.newPage();
  await staff(page, ADMIN);
  expect((await call(page, "POST", "/dev/support/mock/reset")).status).toBe(200);
  await page.close();
});

test("H-01 / E-49 / H-04 / H-05: no answer for her search, so Adeola raises a ticket with a screenshot; it goes to Mrs Ade", async ({ page }) => {
  await adeola(page);
  await page.goto(wesley("/help"));
  await expect(page.getByRole("heading", { name: "Help", level: 1 })).toBeVisible();
  await expect(page.getByRole("link", { name: /Videos will not play/ })).toBeVisible();
  // live search finds an article as she types
  const box = page.getByRole("searchbox", { name: "Search help articles" });
  await box.fill("video");
  await expect(page.getByRole("heading", { name: /1 answer for “video”/ })).toBeVisible();
  await box.fill("scholarship grant");
  await expect(page.getByRole("heading", { name: "No answer for “scholarship grant”" })).toBeVisible();
  await box.press("Enter");
  await shot(page, "01-help-no-answer");
  await shot(page, "01b-help-no-answer-phone", true);
  await page.locator("section").filter({ hasText: "No answer for" }).getByRole("link", { name: "Raise a ticket" }).click();
  await expect(page).toHaveURL(/\/help\/tickets\/new\?subject=scholarship/);
  await expect(page.getByLabel("Subject")).toHaveValue("scholarship grant");
  await pickOption(page, "What is it about?", "CONTENT");
  await page.getByLabel("Subject").fill("Videos will not play since the update");
  await page.getByLabel("What happened?").fill("Since the update, every CSC 201 video stops at 0:03 on my Tecno Spark 10.");
  await page.getByLabel("Choose files to attach").setInputFiles(PNG);
  await expect(page.getByText("video-error.png").first()).toBeVisible();
  await shot(page, "02-raise-ticket");
  await page.getByRole("button", { name: "Send ticket" }).click();
  await expect(page.getByRole("heading", { name: "Ticket sent" })).toBeVisible();
  await expect(page.getByText(/Ticket TK-1005 sent to Mrs Bisi Ade at Akure Study Centre/).first()).toBeVisible();
  await expect(page.getByText("48 h left").first()).toBeVisible();
  await shot(page, "03-ticket-sent", true);
  await page.getByRole("link", { name: "Open the ticket" }).click();
  await expect(page.getByRole("heading", { name: "Videos will not play since the update" })).toBeVisible();
  await expect(page.getByRole("button", { name: /video-error\.png/ })).toBeVisible();
  ticketId = page.url().split("/").pop()!;
});

test("TQ-01 / TQ-02: Mrs Ade's queue; a staff-only note, a question that pauses the clock; Adeola answers; Mrs Ade moves it up", async ({ page }) => {
  await staff(page, COORD);
  await page.goto(wesley("/staff/support/tickets"));
  await expect(page.getByRole("heading", { name: "Support tickets · your centre" })).toBeVisible();
  await expect(page.getByRole("link", { name: /TK-1005/ })).toBeVisible();
  // live search
  await page.getByRole("searchbox", { name: "Search tickets" }).fill("Funke");
  await expect(page.getByRole("link", { name: /TK-1005/ })).toBeHidden();
  await expect(page.getByRole("link", { name: /TK-1002/ })).toBeVisible();
  await page.getByRole("searchbox", { name: "Search tickets" }).fill("");
  await expect(page.getByRole("link", { name: /TK-1005/ })).toBeVisible();
  await shot(page, "04-centre-queue");
  await page.getByRole("link", { name: /TK-1005/ }).click();
  await page.getByRole("radio", { name: "Staff-only note" }).click();
  await page.getByLabel("Note (only staff see it)").fill("Two other students at Akure have the same problem.");
  await page.getByRole("button", { name: "Add note" }).click();
  await expect(page.getByText("Note added · only staff see it").first()).toBeVisible();
  await page.getByRole("radio", { name: "Ask a question" }).click();
  await page.getByLabel("Your question").fill("Which app version do you see under More → About? And does it happen on Wi-Fi too?");
  await page.getByRole("button", { name: "Send question" }).click();
  await expect(page.getByText(/Question sent · the clock is paused/).first()).toBeVisible();
  await expect(page.getByText("Paused · waiting for the student").first()).toBeVisible();
  await shot(page, "05-ticket-centre-question");

  await adeola(page);
  await page.goto(wesley(`/help/tickets/${ticketId}`));
  await expect(page.getByText("We need your answer").first()).toBeVisible();
  // the staff-only note is never shown to her
  await expect(page.getByText("Two other students at Akure")).toBeHidden();
  await page.getByLabel("Message").fill("It says 1.4.2. Same problem on the centre Wi-Fi.");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText("Reply sent").first()).toBeVisible();
  await shot(page, "06-student-answered", true);

  await staff(page, COORD);
  await page.goto(wesley(`/staff/support/tickets/${ticketId}`));
  await page.getByRole("button", { name: "Move up" }).click();
  await page.getByRole("dialog", { name: "Move up to the ODeL office" }).getByLabel(/What you have tried/).fill("Cleared the app cache with her; still failing.");
  await page.getByRole("dialog", { name: "Move up to the ODeL office" }).getByRole("button", { name: "Move up" }).click();
  await expect(page.getByText("TK-1005 moved up to the ODeL office").first()).toBeVisible();
  // TQ-02c: still readable, and a note can be added
  await expect(page.getByText("This ticket is with the ODeL office now").first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Mark fixed" })).toBeHidden();
  await expect(page.getByLabel("Note (only staff see it)")).toBeVisible();
});

test("TQ-03 / TQ-04: the ODeL office assigns it, fixes the category and moves it up to the platform team", async ({ page }) => {
  await staff(page, ADMIN);
  await page.goto(wesley("/staff/support/tickets"));
  await expect(page.getByRole("link", { name: /TK-1005/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /TK-1003/ })).toBeVisible();
  await shot(page, "07-odel-office-queue");
  await page.getByRole("link", { name: /TK-1005/ }).click();
  await pickOption(page, "Category", "TECHNICAL");
  await expect(page.getByText("Category changed to The app is not working").first()).toBeVisible();
  await pickOption(page, "Assigned to", { label: "Me" });
  await expect(page.getByText(/Assigned to/).first()).toBeVisible();
  await page.getByRole("button", { name: "Move up" }).click();
  await page.getByRole("dialog", { name: "Move up to the platform team" }).getByRole("button", { name: "Move up" }).click();
  await expect(page.getByText("TK-1005 moved up to the platform team").first()).toBeVisible();
  await shot(page, "08-odel-office-ticket");
});

test("TQ-05 / TQ-06 / TQ-06b: the platform team marks it fixed on the console", async ({ page }) => {
  await signInConsole(page);
  await enterCode(page, "123456");
  await page.getByRole("button", { name: "Verify" }).click();
  await page.waitForURL((u) => !u.pathname.includes("two-step"));
  await page.goto(consoleHost("/support/tickets"));
  await expect(page.getByRole("heading", { name: "Platform tickets" })).toBeVisible();
  await expect(page.getByRole("cell", { name: "Wesley University" }).first()).toBeVisible();
  await page.getByRole("link", { name: /TK-1005/ }).click();
  // the whole conversation and the clock
  await expect(page.getByText("It says 1.4.2. Same problem on the centre Wi-Fi.").first()).toBeVisible();
  await expect(page.getByText(/48 h left|47 h left/).first()).toBeVisible();
  await shot(page, "09-platform-ticket");
  await page.getByRole("button", { name: "Mark fixed" }).click();
  await page.getByRole("dialog", { name: "Mark fixed" }).getByLabel("Your answer").fill("Found it: version 1.4.2 could not read the new video format. Update to 1.4.3 from the store.");
  await page.getByRole("dialog", { name: "Mark fixed" }).getByRole("button", { name: "Mark fixed" }).click();
  await expect(page.getByText(/TK-1005 marked fixed/).first()).toBeVisible();
});

test("H-08 / H-08b / E-52 / E-53: Adeola confirms and rates it, reopens it; an old ticket cannot be reopened", async ({ page }) => {
  await adeola(page);
  await page.goto(wesley(`/help/tickets/${ticketId}`));
  await expect(page.getByText("The platform team says it is fixed").first()).toBeVisible();
  await shot(page, "10-is-it-fixed", true);
  await page.getByRole("button", { name: "Yes, it is fixed" }).click();
  await page.getByRole("button", { name: "Very good" }).click();
  await page.getByRole("dialog", { name: "How was the help?" }).getByRole("button", { name: "Close the ticket" }).click();
  await expect(page.getByText("Ticket closed · thank you").first()).toBeVisible();
  await expect(page.getByText(/You rated the help Very good/).first()).toBeVisible();
  // reopen within 7 days
  await page.getByRole("button", { name: "Reopen" }).click();
  await page.getByLabel("Tell us what happens now").fill("Updated to 1.4.3. The video starts but has no sound.");
  await page.getByRole("dialog", { name: "What is still not working?" }).getByRole("button", { name: "Reopen" }).click();
  await expect(page.getByText(/Reopened · TK-1005 is back with the platform team/).first()).toBeVisible();
  await shot(page, "11-reopened", true);
  // TK-1001 closed 9 days ago: no Reopen, and the API refuses
  await page.goto(wesley("/help/tickets"));
  await expect(page.getByRole("heading", { name: "Open (1)" })).toBeVisible();
  await page.getByRole("link", { name: /TK-1001/ }).click();
  await expect(page.getByText(/It closed more than 7 days ago\. Raise a new ticket and mention TK-1001/).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Reopen" })).toBeHidden();
  const late = await call(page, "POST", "/support/my/tickets/tk-1001/reopen", { body: "Still not paid" });
  expect(late.status).toBe(409);
  expect(late.body.error).toBe("reopen_too_late");
});

test("Edge: a centre with no coordinator goes straight to the ODeL office", async ({ page }) => {
  await adeola(page);
  await call(page, "POST", "/dev/support/mock/no-coordinator", { on: true });
  await page.goto(wesley("/help/tickets/new"));
  await pickOption(page, "What is it about?", "PAYMENTS");
  await page.getByLabel("Subject").fill("Receipt shows the wrong name");
  await page.getByLabel("What happened?").fill("My receipt for the platform fee says Adeola Okafo.");
  await page.getByRole("button", { name: "Send ticket" }).click();
  await expect(page.getByText(/sent to the ODeL office\. Akure Study Centre has no coordinator yet\./).first()).toBeVisible();
  await call(page, "POST", "/dev/support/mock/no-coordinator", { on: false });
});

test("Edge: a coordinator who answers in time is not moved up; the clock running out moves the ticket up on its own", async ({ page }) => {
  await staff(page, COORD);
  // TK-1002 is 18 h old and answered: the job leaves it alone
  await page.goto(wesley("/staff/support/tickets/tk-1002"));
  await page.getByLabel("Your reply").fill("Try the download button under the player; the file is ready now.");
  await page.getByRole("button", { name: "Send reply" }).click();
  await expect(page.getByText("Reply sent").first()).toBeVisible();
  // TK-1004 is 44 h old: 5 more hours and the job moves it up
  await call(page, "POST", "/dev/support/tickets/tk-1004/age", { hours: 5 });
  const run = await call(page, "POST", "/dev/support/sla/run");
  expect(run.body.escalated).toBe(1);
  await page.goto(wesley("/staff/support/tickets/tk-1002"));
  await expect(page.getByText("TK-1002 · Centre").first()).toBeVisible();
  await page.goto(wesley("/staff/support/tickets/tk-1004"));
  await expect(page.getByText("Moved up to the ODeL office after 48 hours").first()).toBeVisible();
  await expect(page.getByText("This ticket is with the ODeL office now").first()).toBeVisible();
});

test("FQ-01 / FQ-02b: the ODeL admin sees the search with no answer, writes the article, unpublishes and deletes one", async ({ page }) => {
  await staff(page, ADMIN);
  await page.goto(wesley("/staff/support/articles?tab=no-answer"));
  await expect(page.getByRole("rowheader", { name: "“scholarship grant”" })).toBeVisible();
  await expect(page.getByRole("rowheader", { name: "“scholarship form”" })).toBeVisible();
  await shot(page, "12-searches-no-answer");
  await page.getByRole("row", { name: /scholarship grant/ }).getByRole("link", { name: "Write an article" }).click();
  const panel = page.getByRole("dialog", { name: "New article" });
  await expect(panel.getByLabel("Search words (optional)")).toHaveValue("scholarship grant");
  await panel.getByLabel("Title").fill("Scholarships and grants");
  await panel.getByLabel("Article").fill("1. Open Payments.\n2. Choose Scholarships.\n3. Upload your award letter.");
  await pickOption(panel, "Category", "PAYMENTS");
  await shot(page, "13-new-article");
  await panel.getByRole("button", { name: "Publish" }).click();
  await expect(page.getByText("Article published").first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Scholarships and grants" })).toBeVisible();
  // unpublish and delete the old draft
  await page.getByRole("row", { name: /Videos will not play/ }).getByRole("button", { name: "Unpublish" }).click();
  await expect(page.getByText(/Article unpublished|is unpublished/).first()).toBeVisible();
  await page.getByRole("row", { name: /Scholarship forms/ }).getByRole("button", { name: "Delete" }).click();
  await page.getByRole("dialog", { name: /Delete “Scholarship forms”/ }).getByRole("button", { name: "Delete" }).click();
  await expect(page.getByText("“Scholarship forms” is deleted").first()).toBeVisible();
  await page.getByRole("row", { name: /Videos will not play/ }).getByRole("button", { name: "Publish" }).click();
  await expect(page.getByText(/Article published|is published/).first()).toBeVisible();

  // Adeola now finds it
  await adeola(page);
  await page.goto(wesley("/help"));
  await page.getByRole("searchbox", { name: "Search help articles" }).fill("scholarship grant");
  await expect(page.getByRole("link", { name: /Scholarships and grants/ })).toBeVisible();
  await page.getByRole("link", { name: /Scholarships and grants/ }).click();
  await page.getByRole("button", { name: "Yes" }).click();
  await expect(page.getByText("Thanks for telling us.").first()).toBeVisible();
  await shot(page, "14-article-helpful", true);
});

test("NT-01 / NT-02: the admin edits a template; an unknown placeholder is refused; preview with sample data; reset", async ({ page }) => {
  await staff(page, ADMIN);
  await page.goto(wesley("/staff/templates"));
  await page.getByRole("searchbox", { name: "Search templates" }).fill("forum");
  await expect(page.getByRole("link", { name: "Forum reply" })).toBeVisible();
  await page.getByRole("link", { name: "Forum reply" }).click();
  const body = page.getByLabel("Email text");
  await body.fill("Hi {{name}}, {{author}} replied. Your matric is {{matric}}.");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText(/\{\{matric\}\} is not available in this message\. Use one of:/).first()).toBeVisible();
  await shot(page, "15-template-unknown-placeholder");
  await body.fill("Hi {{name}}, {{author}} replied in “{{thread}}”. Read it: {{url}}");
  await page.getByRole("button", { name: "Preview" }).click();
  await expect(page.getByText("Hi Adeola, Mr Dele Ojo replied in “Why does my delete fail on the last node?”", { exact: false }).first()).toBeVisible();
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText(/Email saved/).first()).toBeVisible();
  await expect(page.getByRole("tab", { name: /Email Changed/ })).toBeVisible();
  await shot(page, "16-template-preview");
  await page.getByRole("tab", { name: /Bell/ }).click();
  await expect(page.getByLabel("Bell text")).toHaveValue("{{author}} replied in {{thread}}");
  await page.getByRole("tab", { name: /Email/ }).click();
  await page.getByRole("button", { name: "Reset to default" }).click();
  await page.getByRole("dialog", { name: /Reset the email/ }).getByRole("button", { name: "Reset" }).click();
  await expect(page.getByText("Back to the default").first()).toBeVisible();
});

test("F-01 / F-02 / F-03 / FM: the CSC 201 forum: Adeola asks, Dr Bello replies, a reported post is hidden", async ({ page }) => {
  await adeola(page);
  const courses = await call(page, "GET", "/content/me/offerings");
  const csc = (courses.body?.items ?? []).find((o: { course: { code: string } }) => o.course.code === "CSC 201");
  await page.goto(wesley(csc ? `/courses/${csc.offeringId ?? csc.id}?tab=forum` : "/forum/fo-csc201"));
  await expect(page.getByRole("link", { name: /Read first: how to ask a good question/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /Assignment 1 full answers/ })).toBeVisible();
  await shot(page, "17-course-forum", true);
  // the rules thread is locked
  await page.getByRole("link", { name: /Read first/ }).click();
  await expect(page.getByText("This thread is locked").first()).toBeVisible();
  await expect(page.getByLabel("Reply")).toBeHidden();
  await page.goto(wesley("/forum/fo-csc201"));
  await page.getByRole("button", { name: "Ask a question" }).click();
  const panel = page.getByRole("dialog", { name: "Ask a question" });
  await panel.getByLabel("Your question in one line").fill("How do I reverse a linked list in place?");
  await panel.getByLabel("Details").fill("Week 5's example uses a new list. Can it be done without one?");
  await pickOption(panel, "Week (optional)", "5");
  await panel.getByRole("button", { name: "Post" }).click();
  await expect(page.getByRole("heading", { name: "How do I reverse a linked list in place?" })).toBeVisible();
  await expect(page.getByText("Posted · you follow this thread").first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Following" })).toBeVisible();
  const threadUrl = page.url().split("?")[0];
  // she reports Musa Ali's post
  await page.goto(wesley("/forum/fo-csc201"));
  await page.getByRole("link", { name: /Assignment 1 full answers/ }).click();
  await page.getByRole("button", { name: "Report" }).click();
  await page.getByRole("dialog", { name: "Report this post" }).getByLabel("Why? (optional)").fill("Shares assignment answers");
  await page.getByRole("dialog", { name: "Report this post" }).getByRole("button", { name: "Report" }).click();
  await expect(page.getByText("Thanks. A moderator will look at it.").first()).toBeVisible();
  await expect(page.getByText("You reported this post").first()).toBeVisible();
  // a forum of a course she does not take
  const other = await call(page, "GET", "/support/forums/courses/c-mth211");
  expect(other.status).toBe(403);
  expect(other.body.error).toBe("not_in_course");

  // Dr Bello replies
  await staff(page, LECTURER, /Lecturer/);
  await page.goto(threadUrl.replace("/forum/threads/", "/staff/forum/threads/"));
  await page.getByLabel("Reply").fill("Yes: keep three pointers, prev, current and next, and turn each link around as you walk.");
  await page.getByRole("button", { name: "Post reply" }).click();
  await expect(page.getByText("Reply posted").first()).toBeVisible();
  await shot(page, "18-lecturer-reply");

  // Mr Ojo hides the reported post
  await staff(page, FACILITATOR);
  await page.goto(wesley("/staff/forum"));
  await page.getByRole("link", { name: /CSC 201/ }).first().click();
  await page.getByRole("link", { name: /Reported posts/ }).click();
  await expect(page.getByText("Here are all the answers for Assignment 1").first()).toBeVisible();
  await expect(page.getByText(/3 reports/).first()).toBeVisible();
  await shot(page, "19-reported-posts");
  await page.getByRole("button", { name: "Hide" }).click();
  await page.getByRole("dialog", { name: "Hide this post" }).getByRole("button", { name: "Hide post" }).click();
  await expect(page.getByText("Post hidden · Musa Ali is told why").first()).toBeVisible();

  // the hidden post is gone for Adeola
  await adeola(page);
  await page.goto(wesley("/forum/fo-csc201"));
  await expect(page.getByRole("link", { name: /How do I reverse a linked list/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /Assignment 1 full answers/ })).toBeHidden();
  await page.goto(threadUrl);
  await expect(page.getByText(/turn each link around/).first()).toBeVisible();
});

test("FM-04: the ODeL office sees the hidden post in forum conduct", async ({ page }) => {
  await staff(page, ADMIN);
  await page.goto(wesley("/staff/forum/conduct"));
  await expect(page.getByRole("rowheader", { name: "Musa Ali" }).first()).toBeVisible();
  await expect(page.getByText("2 times").first()).toBeVisible();
  await shot(page, "20-forum-conduct");
});

test("FG-01 / FG-02 / FG-03 / FG-03b: Mr Ojo messages his 5 inactive students; Ondo has nobody inactive", async ({ page }) => {
  await staff(page, FACILITATOR);
  await page.goto(wesley("/staff/groups"));
  await expect(page.getByText("CSC 201 · Akure Study Centre").first()).toBeVisible();
  await shot(page, "21-my-groups");
  await page.getByRole("link", { name: /5\s*inactive 14\+ days/ }).click();
  await expect(page).toHaveURL(/activity=INACTIVE/);
  await expect(page.getByRole("link", { name: "Inactive (5)" })).toBeVisible();
  await page.getByRole("button", { name: "Message the 5 inactive" }).click();
  const panel = page.getByRole("dialog", { name: "Message 5 students" });
  await expect(panel.getByText(/To: 5 inactive students in CSC 201/)).toBeVisible();
  await panel.getByLabel("Message").fill("We have not seen you in CSC 201 for two weeks. Week 5 is open and Thursday's class is recorded.");
  await shot(page, "22-group-message");
  await panel.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText("Message sent to 5 students").first()).toBeVisible();
  await page.getByRole("link", { name: "See delivery" }).click();
  await expect(page.getByRole("cell", { name: "Delivered" }).first()).toBeVisible();
  await shot(page, "23-group-delivery");
  await page.goto(wesley("/staff/groups/messages"));
  await expect(page.getByRole("link", { name: /We miss you in CSC 201/ })).toBeVisible();
  // FG-02b
  await page.goto(wesley("/staff/groups/c-csc201/ce-ond?activity=INACTIVE"));
  await expect(page.getByText("Nobody in CSC 201 · Ondo has been inactive for 14 days.").first()).toBeVisible();
  const none = await call(page, "POST", "/support/groups/c-csc201/centres/ce-ond/messages", { to: "INACTIVE", subject: "Hi", body: "Hello" });
  expect(none.status).toBe(409);
  expect(none.body.error).toBe("no_recipient");
  // not his group
  expect((await call(page, "GET", "/support/groups/c-csc201/centres/ce-lag/students")).status).toBe(403);
});

test("N-01: Adeola turns off forum reply emails; payment emails cannot be turned off", async ({ page }) => {
  await adeola(page);
  await page.goto(wesley("/settings"));
  await expect(page.getByRole("heading", { name: "Notification settings" })).toBeVisible();
  await page.getByRole("switch", { name: "Email for Forum replies" }).click();
  await expect(page.getByText("Forum reply emails are off").first()).toBeVisible();
  await expect(page.getByRole("switch", { name: "Email for Forum replies" })).toHaveAttribute("aria-checked", "false");
  await expect(page.getByRole("switch", { name: "Email for Payments" })).toHaveCount(0);
  await expect(page.getByText(/Always on · your receipts/).first()).toBeVisible();
  await shot(page, "24-notification-settings", true);
  const refused = await call(page, "PUT", "/notifications/preferences", { category: "PAYMENTS", email: false });
  expect(refused.status).toBe(409);
  expect(refused.body.error).toBe("cannot_turn_off");
});

test("Management reads but cannot change; another university's ids are refused", async ({ page }) => {
  await staff(page, MANAGEMENT);
  await page.goto(wesley("/staff/support/tickets?level=ALL"));
  await page.getByRole("link", { name: /TK-1002/ }).click();
  await expect(page.getByRole("heading", { name: "Cannot download week 4 notes" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Move up" })).toBeHidden();
  await expect(page.getByRole("button", { name: "Mark fixed" })).toBeHidden();
  await expect(page.getByText("You can read it but not change it.").first()).toBeVisible();
  const write = await call(page, "POST", "/support/tickets/tk-1002/escalate", { note: "x" });
  expect(write.status).toBe(403);
  expect(write.body.error).toBe("read_only");
  expect((await call(page, "GET", "/support/tickets/tk-crestfield-9")).status).toBe(404);
});
