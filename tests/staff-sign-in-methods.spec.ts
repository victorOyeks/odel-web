import { expect, test } from "@playwright/test";
import { PORT, consoleHost, enterCode, signInAs, wesley } from "./helpers";

const lakeside = (path = "/") => `http://lakeside.localhost:${PORT}${path}`;
const northgate = (path = "/") => `http://northgate.localhost:${PORT}${path}`;

test("each university's sign-in page shows its own method", async ({ page }) => {
  await page.goto(wesley("/staff/sign-in"));
  await expect(page.getByRole("link", { name: "Continue with university Google account" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Continue with Microsoft" })).toHaveCount(0);

  await page.goto(lakeside("/staff/sign-in"));
  await expect(page.getByText("Use your @lakeside.edu.ng Microsoft account.")).toBeVisible();
  await expect(page.getByText("After Microsoft, you confirm it is you")).toBeVisible();
  await page.getByRole("link", { name: "Continue with Microsoft" }).click();
  await expect(page.getByRole("heading", { name: "Mock Microsoft sign-in" })).toBeVisible();
  await page.getByRole("link", { name: /^First ODeL admin, first sign-in/ }).first().click();
  await expect(page.getByRole("heading", { name: "Protect your account" })).toBeVisible();

  // Google is not Lakeside's method.
  await page.goto(lakeside("/api/v1/auth/google/start?returnTo=/staff"));
  await expect(page).toHaveURL(/error=wrong_method/);
  await expect(page.getByText("This university signs staff in another way")).toBeVisible();
});

test("email code: wrong domain, wrong code three times, then in to the two-step", async ({ page }) => {
  await page.goto(northgate("/staff/sign-in"));
  await expect(page.getByRole("link", { name: /Continue with/ })).toHaveCount(0);
  await page.getByLabel("Work email").fill("someone@gmail.com");
  await page.getByRole("button", { name: "Email me a code" }).click();
  await expect(page.getByText("Use your @northgate.edu.ng work email.")).toBeVisible();

  await page.getByLabel("Work email").fill("halima.bello@northgate.edu.ng");
  await page.getByRole("button", { name: "Email me a code" }).click();
  await expect(page.getByText("Check your email")).toBeVisible();
  await expect(page.getByText(/If halima.bello@northgate.edu.ng is a staff account at Northgate University/)).toBeVisible();

  for (const left of ["2 tries left", "1 try left"]) {
    await enterCode(page, "000000");
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(page.getByText(new RegExp(`That code is not right. ${left}`))).toBeVisible();
  }
  await enterCode(page, "000000");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText(/so we sent a new one/)).toBeVisible();

  await enterCode(page, "999999");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText("That code has expired. Send a new one.")).toBeVisible();

  await enterCode(page, "482913");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { name: "Protect your account" })).toBeVisible();
});

test("provider chooses the method when adding a university and can change it later", async ({ page }) => {
  await signInAs(page, consoleHost("/sign-in"), /^Chuka Obi, platform admin/);
  await enterCode(page, "123456");
  await page.getByRole("button", { name: "Verify" }).click();
  await expect(page.getByRole("heading", { name: "Universities on the platform" })).toBeVisible();
  await page.goto(consoleHost("/universities/new"));
  await expect(page.getByText("Staff sign in with their work email on this domain")).toBeVisible();
  await expect(page.getByRole("radio", { name: /Google Workspace/ })).toBeChecked();
  await page.getByRole("radio", { name: /Email code/ }).check();

  await page.goto(consoleHost("/universities/7b0f8a52-1c1e-4f0e-9f61-6b1f8c1a0004"));
  const card = page.getByRole("region", { name: "Staff sign-in" });
  await expect(card.getByText("Microsoft 365", { exact: true })).toBeVisible();
  await card.getByRole("button", { name: "Change" }).click();
  await card.getByRole("radio", { name: /Email code/ }).check();
  await card.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Change to Email code?" })).toBeVisible();
  await page.getByRole("button", { name: "Change sign-in" }).click();
  await expect(card.getByText(/Saved\. Lakeside University staff now see/)).toBeVisible();
  await page.goto(lakeside("/staff/sign-in"));
  await expect(page.getByLabel("Work email")).toBeVisible();
});
