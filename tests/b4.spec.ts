import { expect, test, type Page } from "@playwright/test";
import { enterCode, pickOption, signInAs, wesley } from "./helpers";

const SHOTS = process.env.B4_SHOTS;

async function shot(page: Page, name: string) {
  if (!SHOTS) return;
  for (const [w, h, tag] of [[1440, 900, "desktop"], [390, 844, "phone"]] as const) {
    await page.setViewportSize({ width: w, height: h });
    await page.waitForTimeout(250);
    await page.screenshot({ path: `${SHOTS}/${name}-${tag}.png`, fullPage: true });
  }
  await page.setViewportSize({ width: 1366, height: 768 });
}

async function lecturer(page: Page) {
  await signInAs(page, wesley("/staff/sign-in"), /Lecturer who is also HOD/);
  await enterCode(page, "246810");
  await page.getByRole("button", { name: "Verify" }).click();
  await page.waitForURL((u) => !u.pathname.includes("two-step"));
  if (page.url().includes("/role")) {
    await page.getByRole("button", { name: /Lecturer/ }).first().click();
    await page.waitForURL((u) => !u.pathname.includes("/role"));
  }
}

test("lecturer: live classes list, schedule with a clash, class page, move, attendance with names to check", async ({ page }) => {
  await lecturer(page);
  await page.goto(wesley("/staff/live-classes"));
  await expect(page.getByRole("heading", { name: "Live classes", level: 1 })).toBeVisible();
  await expect(page.getByText("Meet link failed").first()).toBeVisible();
  await expect(page.getByRole("button", { name: /Open Meet again/ }).first()).toBeVisible();
  await shot(page, "01-staff-list");

  // LC-02 / LC-02c: schedule at the time of the class that is live now's next week → clash with a suggestion.
  await page.getByRole("button", { name: "Schedule a class" }).click();
  await page.getByLabel("Title students will see").fill("Binary trees Q&A");
  await expect(page.getByRole("button", { name: /Schedule \d+ classes/ })).toBeVisible();
  await shot(page, "02-schedule");
  await page.getByRole("button", { name: /Schedule \d+ classes/ }).click();
  await page.waitForURL(/\/staff\/live-classes\/[^/]+\?done=/);
  await expect(page.getByText(/classes scheduled/)).toBeVisible();
  await expect(page.getByText(/meet\.google\.com\//).first()).toBeVisible();
  await shot(page, "03-class-detail");

  // LC-04 move this class.
  await page.getByRole("button", { name: "Move", exact: true }).click();
  await page.getByLabel("Starts").fill("10:00");
  await page.getByLabel("Message to students").fill("The faculty board meets in the evening, so this class moves to the morning. Same Meet link.");
  await page.getByRole("button", { name: /Move and tell students/ }).click();
  await expect(page.getByText(/Moved from/)).toBeVisible();

  // Past class: attendance with names to check, then match one.
  await page.goto(wesley("/staff/live-classes?tab=past"));
  await shot(page, "04-staff-past");
  await page.getByRole("row", { name: /Linked lists I Q&A/ }).getByRole("link").first().click();
  await expect(page.getByRole("heading", { name: "Recording" })).toBeVisible();
  await shot(page, "05-class-ended");
  await page.getByRole("link", { name: /Open attendance/ }).click();
  await expect(page.getByRole("heading", { name: /Names to check \(2\)/ })).toBeVisible();
  await shot(page, "06-attendance");
  const box = page.getByLabel("This is").first();
  const opt = await box.locator("xpath=following-sibling::select[1]").locator("option").nth(1).getAttribute("value");
  if (opt) {
    await pickOption(page, box, opt);
    await page.getByRole("button", { name: /Save \d match/ }).click();
    await expect(page.getByText(/\d students? matched/)).toBeVisible();
  }
  await page.getByRole("button", { name: "Change" }).first().click();
  await page.getByLabel("Reason").fill("Joined on her sister's phone.");
  await page.getByRole("button", { name: "Save change" }).click();
  await expect(page.getByText(/Changed by Dr Funmi Bello/).first()).toBeVisible();

  // The pasted Teams class: CSV upload panel lists the formats.
  await page.goto(wesley("/staff/live-classes?tab=past"));
  // the class title is a link too
  await page.getByRole("row", { name: /Revision: arrays and records/ }).getByRole("link", { name: "Revision: arrays and records" }).click();
  // a pasted link never speaks of Meet: upload the platform's participant list
  await expect(page.getByText("This class used a pasted link. Upload the participant list (CSV) from the meeting; then change any student by hand if you need to.")).toBeVisible();
  await expect(page.getByText(/Meet gave no attendance|personal Google account/)).toHaveCount(0);
  await page.getByRole("link", { name: /Upload the participant list/ }).click();
  await expect(page.getByText("This class used a pasted link, so attendance comes from the meeting's participant list.", { exact: false })).toBeVisible();
  await expect(page.getByText(/Meet gave no attendance|personal Google account/)).toHaveCount(0);
  await shot(page, "07a-pasted-link-attendance");
  await page.getByRole("button", { name: "Upload participant list" }).click();
  await expect(page.getByText("Microsoft Teams", { exact: true })).toBeVisible();
  await page.locator('input[type="file"]').setInputFiles({ name: "participants.csv", mimeType: "text/csv", buffer: Buffer.from("Name,First Join,Last Leave,In-Meeting Duration\nChidinma Okeke 24/0201,5:01 PM,6:00 PM,59m\nGrace Eze 24/0181,5:05 PM,5:20 PM,15m\nMummy's phone,5:02 PM,5:50 PM,48m\n") });
  await page.getByRole("button", { name: "Upload and match" }).click();
  await expect(page.getByText(/3 people read from the Teams report/)).toBeVisible();
  await shot(page, "07-csv-upload");
});

test("student: this week, class live now with Join and naming advice, cancelled class, recordings, Home card", async ({ page }) => {
  await page.goto(wesley("/sign-in"));
  await page.getByLabel(/Matric number or email/).fill("WU/ODL/24/0201");
  await page.getByLabel("Password", { exact: true }).fill("Password1");
  await page.getByRole("button", { name: /^Sign in/ }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/sign-in"));
  await page.goto(wesley("/"));
  await expect(page.getByText("Live now").first()).toBeVisible();
  await shot(page, "11-student-home");
  await page.goto(wesley("/live-classes"));
  await expect(page.getByRole("heading", { name: /This week/ })).toBeVisible();
  await shot(page, "12-student-week");
  await page.getByRole("link", { name: /Linked lists Q&A/ }).first().click();
  await expect(page.getByRole("button", { name: "Join class" })).toBeVisible();
  await shot(page, "13-student-class-live");
  await page.getByRole("button", { name: "Join class" }).click();
  await expect(page.getByText("Chidinma Okeke 24/0201").first()).toBeVisible();
  await page.getByRole("button", { name: /The meeting does not open/ }).click();
  await shot(page, "14-student-join");
  await page.keyboard.press("Escape");
  await page.goto(wesley("/live-classes?tab=all"));
  await shot(page, "15-student-all");
  await page.getByRole("link", { name: "Pipelining" }).click();
  await expect(page.getByText("This class is cancelled")).toBeVisible();
  await shot(page, "16-student-cancelled");
  await page.goto(wesley("/live-classes?tab=recordings"));
  await expect(page.getByText("Linked lists I Q&A")).toBeVisible();
  await shot(page, "17-student-recordings");
  await page.goto(wesley("/classes"));
  await expect(page).toHaveURL(/\/live-classes$/);
});
