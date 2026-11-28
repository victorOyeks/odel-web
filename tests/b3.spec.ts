import { expect, test } from "@playwright/test";
import { enterCode, signInAs, wesley } from "./helpers";

test("student: My courses → CSC 201 → Week 5 → lecture (data cost first) → closed week; My profile", async ({ page }) => {
  await page.goto(wesley("/sign-in"));
  await page.getByLabel(/Matric number or email/).fill("WU/ODL/24/0201");
  await page.getByLabel("Password", { exact: true }).fill("Password1");
  await page.getByRole("button", { name: /^Sign in/ }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/sign-in"));
  await page.goto(wesley("/courses"));
  await page.getByRole("link", { name: /CSC 201/ }).first().click();
  await expect(page.getByRole("heading", { name: /CSC 201 · Data Structures/ })).toBeVisible();
  await page.getByRole("link", { name: /Week 5: Linked lists II/ }).click();
  await expect(page.getByText(/Note from/i)).toBeVisible();
  await page.getByRole("link", { name: /Lecture 5: Linked lists/ }).click();
  await expect(page.getByText(/Plays at 360p: about/)).toBeVisible();
  await expect(page.getByRole("button", { name: /Audio only/ }).first()).toBeVisible();
  await page.goto(wesley("/courses"));
  await page.getByRole("link", { name: /CSC 201/ }).first().click();
  await page.getByRole("link", { name: /Week 7: Hashing/ }).click();
  await expect(page.getByText(/Come back then/)).toBeVisible();
  await page.goto(wesley("/profile"));
  await page.getByRole("button", { name: /Change\s+phone/ }).click();
  await page.getByLabel("New phone number").fill("123");
  await page.getByLabel("Your password").fill("Password1");
  await page.getByRole("button", { name: "Save number" }).click();
  await expect(page.getByText(/Enter a Nigerian mobile number/)).toBeVisible();
});

test("lecturer: content builder (link check) and the students' progress", async ({ page }) => {
  await signInAs(page, wesley("/staff/sign-in"), /Lecturer who is also HOD/);
  await enterCode(page, "246810");
  await page.getByRole("button", { name: "Verify" }).click();
  await page.waitForURL((u) => !u.pathname.includes("two-step"));
  if (page.url().includes("/role")) {
    await page.getByRole("button", { name: /Lecturer/ }).first().click();
    await page.waitForURL((u) => !u.pathname.includes("/role"));
  }
  await page.goto(wesley("/staff/teaching"));
  await page.getByRole("link", { name: "Open course" }).first().click();
  await expect(page.getByRole("heading", { name: /Week 5 · Linked lists II/ })).toBeVisible();
  await page.getByRole("button", { name: "Add link" }).click();
  await page.getByLabel("Title").fill("Visualgo");
  await page.getByLabel("Web address").fill("visualgo.net");
  await page.getByRole("button", { name: "Add link" }).last().click();
  await expect(page.getByText(/Paste the full address/)).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("navigation", { name: "Course" }).getByRole("link", { name: "Students" }).click();
  await expect(page.getByRole("link", { name: /Inactive 14\+ days/ })).toBeVisible();
});
