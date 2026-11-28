import { expect, test, type Page } from "@playwright/test";
import { consoleHost, enterCode, signInConsole } from "./helpers";

// The provider console signs in with email and password, then the authenticator code (owner's decision, 28 Nov 2026).
// Mock accounts: chuka.obi@odel.dev / Console2026 (authenticator set up), new.member@odel.dev (no password yet),
// paused@odel.dev (paused). Set CONSOLE_SHOTS=<folder> to also save review screenshots at 1440×900 and 390×844.

const SHOTS = process.env.CONSOLE_SHOTS;
const DESKTOP = { width: 1440, height: 900 };
const PHONE = { width: 390, height: 844 };
let n = 0;

async function shots(page: Page, name: string) {
  if (!SHOTS) return;
  await page.waitForLoadState("networkidle");
  n += 1;
  const num = String(n).padStart(2, "0");
  const size = page.viewportSize();
  await page.setViewportSize(DESKTOP);
  await page.screenshot({ path: `${SHOTS}/${num}a ${name} (desktop).png`, fullPage: true });
  await page.setViewportSize(PHONE);
  await page.screenshot({ path: `${SHOTS}/${num}b ${name} (phone).png`, fullPage: true });
  if (size) await page.setViewportSize(size);
}

test.describe.configure({ mode: "serial" });

test("sign-in page: wording, no Google, no word university", async ({ page }) => {
  await page.goto(consoleHost("/sign-in"));
  await expect(page.getByRole("heading", { name: "Sign in to the console" })).toBeVisible();
  await expect(page.getByLabel("Email")).toBeVisible();
  await expect(page.getByLabel("Password", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Forgot password?" })).toBeVisible();
  await expect(page.getByText("After your password you confirm it is you with the 6-digit code from your authenticator app.")).toBeVisible();
  await expect(page.getByText("Platform team only. Every sign-in is recorded.")).toBeVisible();
  await expect(page.getByText(/Google/)).toHaveCount(0);
  expect((await page.locator("body").innerText()).toLowerCase()).not.toContain("university");
  await shots(page, "Sign in");

  // Empty boxes say what to type.
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByText("Enter your work email, for example name@oyeksglobal.com.")).toBeVisible();
});

test("wrong password counts down, then a pause with a way forward", async ({ page }) => {
  await page.goto(consoleHost("/sign-in"));
  await page.getByLabel("Email").fill("chuka.obi@odel.dev");
  await page.getByLabel("Password", { exact: true }).fill("not-it-1");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByText(/The email or password is not right\. 4 tries left/)).toBeVisible();
  await shots(page, "Wrong password");

  await page.getByLabel("Email").fill("paused@odel.dev");
  await page.getByLabel("Password", { exact: true }).fill("Console2026");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByText("Sign-in is paused for 15 minutes")).toBeVisible();
  await expect(page.getByRole("button", { name: "Sign in", exact: true })).toBeDisabled();
  await expect(page.getByRole("link", { name: "Set a new password" })).toBeVisible();
  await shots(page, "Paused after five wrong passwords");

  // The old Google link lands on a plain explanation.
  await page.goto(consoleHost("/api/v1/auth/google/start?returnTo=/"));
  await expect(page.getByText("The console now signs in with your email and password")).toBeVisible();
});

test("returning platform admin: password, then the authenticator code (backup code and trust box offered)", async ({ page }) => {
  await signInConsole(page);
  await expect(page.getByText("Trust this computer for 30 days")).toBeVisible();
  await expect(page.getByRole("checkbox", { name: "Trust this computer for 30 days" })).not.toBeChecked();
  await expect(page.getByRole("button", { name: "Use a backup code instead" })).toBeVisible();
  await shots(page, "Two-step code");
  await enterCode(page, "123456");
  await page.getByRole("button", { name: "Verify" }).click();
  await expect(page.getByRole("heading", { name: "Universities on the platform" })).toBeVisible();

  // Settings › Your password.
  await page.goto(consoleHost("/settings"));
  await page.getByLabel("Current password").fill("Console2026");
  await page.getByLabel("New password", { exact: true }).fill("Console2027");
  await page.getByLabel("Confirm new password").fill("Console2027");
  await page.getByRole("button", { name: "Change password" }).click();
  await expect(page.getByText("Password changed")).toBeVisible();
  await shots(page, "Settings - password changed");
  // Back to the mock's usual password, for the other specs.
  await page.getByLabel("Current password").fill("Console2027");
  await page.getByLabel("New password", { exact: true }).fill("Console2026");
  await page.getByLabel("Confirm new password").fill("Console2026");
  await page.getByRole("button", { name: "Change password" }).click();
  await expect(page.getByText("Password changed")).toBeVisible();
});

test("first time: set your password by emailed code, then the authenticator set-up", async ({ page }) => {
  await page.goto(consoleHost("/sign-in"));
  await page.getByRole("link", { name: "First time here? Set your password" }).click();
  await expect(page.getByRole("heading", { name: "Set your password" })).toBeVisible();
  await shots(page, "Set your password - email");
  await page.getByLabel("Email").fill("new.member@odel.dev");
  await page.getByRole("button", { name: "Email me a code" }).click();
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
  await expect(page.getByText(/If new\.member@odel\.dev is on the platform team/)).toBeVisible();
  await enterCode(page, "000000");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText(/That code is not right\. 2 tries left/)).toBeVisible();
  await shots(page, "Set your password - code");
  await enterCode(page, "482913");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { name: "Choose your password" })).toBeVisible();
  await page.getByLabel("New password", { exact: true }).fill("short");
  await page.getByLabel("Confirm password", { exact: true }).fill("short");
  await page.getByRole("button", { name: "Save and continue" }).click();
  await expect(page.getByText("At least 8 characters, with a letter and a number.").first()).toBeVisible();
  await shots(page, "Set your password - new password");
  await page.getByLabel("New password", { exact: true }).fill("Welcome2026");
  await page.getByLabel("Confirm password", { exact: true }).fill("Welcome2026");
  await page.getByRole("button", { name: "Save and continue" }).click();
  await expect(page.getByRole("heading", { name: "Protect your account" })).toBeVisible();
  await shots(page, "Authenticator set-up after the new password");
});

test("forgot password: same steps, the existing authenticator is kept", async ({ page }) => {
  await page.goto(consoleHost("/sign-in/password?email=chuka.obi%40odel.dev"));
  await expect(page.getByRole("heading", { name: "Forgot your password?" })).toBeVisible();
  await page.getByRole("button", { name: "Email me a code" }).click();
  await enterCode(page, "482913");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByLabel("New password", { exact: true }).fill("Console2026");
  await page.getByLabel("Confirm password", { exact: true }).fill("Console2026");
  await page.getByRole("button", { name: "Save and continue" }).click();
  await expect(page.getByRole("heading", { name: "Enter your 6-digit code" })).toBeVisible();
});
