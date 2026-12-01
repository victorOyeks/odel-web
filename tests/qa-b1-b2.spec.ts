import { expect, test, type Page } from "@playwright/test";
import { csv, signInAdmin, wesley } from "./helpers";

// Fixes from QA's B1 and B2 test sheets (1 Dec 2026), against the mock (ODEL_MOCK_API=1).

async function signInChidinma(page: Page) {
  await page.goto(wesley("/sign-in"));
  await page.getByLabel("Matric number or email").fill("WU/ODL/24/0201");
  await page.getByLabel("Password", { exact: true }).fill("Password1");
  await page.getByRole("button", { name: /sign in/i }).click();
  await expect(page).toHaveURL(wesley("/"));
}

test("B2-002: printing a receipt prints only the receipt, not the menus, header or buttons", async ({ page }) => {
  await signInChidinma(page);
  await page.goto(wesley("/payments"));
  await page.getByRole("link", { name: /receipt/i }).first().click();
  const receipt = page.getByRole("article", { name: "Receipt" });
  await expect(receipt).toBeVisible();
  await page.emulateMedia({ media: "print" });
  await expect(receipt).toBeVisible();
  await expect(page.getByRole("button", { name: "Print" })).toBeHidden();
  await expect(page.getByRole("link", { name: "Back" })).toBeHidden();
  // Every link and button of the app's frame (menu, Home, Classes, bell) is hidden in print.
  for (const el of await page.locator("nav a, header button").all()) await expect(el).toBeHidden();
  await page.emulateMedia({ media: "screen" });
  await expect(page.getByRole("button", { name: "Print" })).toBeVisible();
});

test("B2-008: choosing a programme for the unit limits keeps the page where it is", async ({ page }) => {
  await signInAdmin(page);
  await page.goto(wesley("/staff/registration/rules"));
  const box = page.getByLabel("Limits for");
  await box.scrollIntoViewIfNeeded();
  await page.mouse.wheel(0, 400);
  await page.waitForTimeout(300);
  const before = await page.evaluate(() => window.scrollY);
  expect(before).toBeGreaterThan(100);
  await box.click();
  await page.getByRole("listbox").getByRole("option").nth(1).click();
  await expect(page).toHaveURL(/programmeId=/);
  await page.waitForTimeout(500);
  const after = await page.evaluate(() => window.scrollY);
  expect(after).toBeGreaterThan(100);
});

test("B2-003 and B2-009: a carry-over on a registration has no Remove; an import of one that exists lists the row", async ({ page }) => {
  await signInAdmin(page);
  await page.goto(wesley("/staff/registration/carry-overs"));
  await page.getByPlaceholder("Find a student: name or matric no.").fill("Chidinma");
  await page.getByRole("button", { name: /Chidinma Okeke/ }).click();
  const table = page.getByRole("table", { name: "Carry-overs" });
  await expect(table).toContainText("CSC 103");
  await expect(table.getByText("On the registration")).toBeVisible();
  await expect(table.getByRole("button", { name: "Remove" })).toHaveCount(0);

  await page.locator('input[type="file"]').setInputFiles(csv("carry.csv", ["matric_number,course_code,from_session", "WU/ODL/24/0201,CSC 103,2025/2026"]));
  await expect(page.getByText("Imported 0 carry-overs from 1 row")).toBeVisible();
  await expect(page.getByText("1 skipped.")).toBeVisible();
  await expect(page.getByText("Row 2: carry-over already exists")).toBeVisible();
});

test("B2-007: the old approvals link from a notification opens Approvals", async ({ page }) => {
  await signInAdmin(page);
  await page.goto(wesley("/staff/registration/approvals"));
  await expect(page).toHaveURL(/\/staff\/registration\/requests/);
  await expect(page.getByRole("heading", { name: "Approvals", level: 1 })).toBeVisible();
});

test("B1-009: clicking the arrow of a filter opens its list", async ({ page }) => {
  await signInAdmin(page);
  await page.goto(wesley("/staff/courses"));
  const filter = page.getByRole("button", { name: /^Programme:/ });
  const at = (await filter.boundingBox())!;
  await page.mouse.click(at.x + at.width - 14, at.y + at.height / 2);
  await expect(page.getByRole("listbox", { name: "Programme" })).toBeVisible();
});

test("B1-005: a new grade band starts empty with grey hints; editing keeps the numbers", async ({ page }) => {
  await signInAdmin(page);
  await page.goto(wesley("/staff/academic-setup/grading"));
  await page.getByRole("button", { name: "Edit bands" }).click();
  const first = page.getByRole("group").filter({ has: page.getByLabel("From") }).first();
  await expect(first.getByLabel("From")).not.toHaveValue("");
  await page.getByRole("button", { name: "Add a band" }).click();
  const added = page.getByRole("group", { name: /^Band \d+$/ }).last();
  for (const name of ["From", "To", "Grade point"]) {
    await expect(added.getByLabel(name)).toHaveValue("");
    await expect(added.getByLabel(name)).toHaveAttribute("placeholder", /\d/);
  }
});

test("B1-007 and B1-011: Add a student needs an email, and the new student shows in the list at once", async ({ page }) => {
  await signInAdmin(page);
  await page.goto(wesley("/staff/students"));
  await page.getByRole("button", { name: "Add a student" }).click();
  const sheet = page.getByRole("dialog", { name: "Add a student" });
  await sheet.getByLabel("First name").fill("Late2");
  await sheet.getByLabel("Surname").fill("Qastudent");
  await sheet.getByLabel("Matric number").fill("WU/ODL/25/0399");
  await sheet.getByLabel("Programme and level").click();
  await page.getByRole("listbox").getByRole("option").nth(1).click();
  await sheet.getByLabel("Study centre").click();
  await page.getByRole("listbox").getByRole("option").nth(1).click();
  await sheet.getByRole("button", { name: "Add student" }).click();
  await expect(sheet.getByText("Enter the student's email. It is needed to send the welcome email.")).toBeVisible();
  await sheet.getByLabel("Email (for the welcome email)").fill("late2.qastudent@gmail.com");
  await sheet.getByLabel("Send the welcome email now").uncheck();
  await sheet.getByRole("button", { name: "Add student" }).click();
  await expect(page.getByText("Added Late2 Qastudent.")).toBeVisible();
  await expect(page.getByRole("table", { name: "Students" }).getByText("Late2 Qastudent")).toBeVisible();
  await expect(page).toHaveURL(/q=WU%2FODL%2F25%2F0399/);
});

test("B1-001 and B1-003: names need letters; invite refuses 123455", async ({ page }) => {
  await signInAdmin(page);
  await page.goto(wesley("/staff/people"));
  await page.getByRole("button", { name: "Invite staff" }).first().click();
  const dlg = page.getByRole("dialog", { name: "Invite a staff member" });
  await dlg.getByLabel("Full name").fill("123455");
  await dlg.getByLabel("Work email").fill("x.person@wesleyuni.edu.ng");
  await dlg.getByRole("button", { name: "ODeL admin" }).click();
  await dlg.getByRole("button", { name: "Send invite" }).click();
  await expect(dlg.getByText("Not a valid name: type their real full name, for example Funmi Bello.")).toBeVisible();
});
