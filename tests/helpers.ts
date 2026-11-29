import { expect, type Locator, type Page } from "@playwright/test";

export const PORT = Number(process.env.PORT ?? 3100);
export const wesley = (path = "/") => `http://wesley.localhost:${PORT}${path}`;
export const crestfield = (path = "/") => `http://crestfield.localhost:${PORT}${path}`;
export const consoleHost = (path = "/") => `http://console.localhost:${PORT}${path}`;

/** Fill the six OTP boxes by typing into the first one (it spreads across). */
export async function enterCode(page: Page, code: string) {
  await page.getByLabel("Digit 1 of 6").first().click();
  await page.keyboard.type(code);
}

/** W-01 → mock Google → chosen persona. */
export async function signInAs(page: Page, startUrl: string, persona: RegExp) {
  await page.goto(startUrl);
  await page.getByRole("link", { name: "Continue with university Google account" }).click();
  await expect(page.getByRole("heading", { name: "Mock Google sign-in" })).toBeVisible();
  await page.getByRole("link", { name: persona }).first().click();
}

/** The provider console (mock): email and password, then the authenticator code page (the caller enters the code). */
export async function signInConsole(page: Page, email = "chuka.obi@odel.dev", password = "Console2026") {
  await page.goto(consoleHost("/sign-in"));
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("heading", { name: /Enter your 6-digit code|Protect your account/ })).toBeVisible();
}

/** Signs in as the returning ODeL admin of Wesley (seeded with the D1 demo data) and lands on W-10. */
export async function signInAdmin(page: Page, host = wesley) {
  await signInAs(page, host("/staff/sign-in"), /^ODeL admin, returning/);
  await enterCode(page, "246810");
  await page.getByRole("button", { name: "Verify" }).click();
  await expect(page).toHaveURL(/\/staff\/setup$/);
}

/** A CSV file for a file input. */
export const csv = (name: string, rows: string[]) => ({ name, mimeType: "text/csv", buffer: Buffer.from(rows.join("\n") + "\n") });

/**
 * A form dropdown (SelectField, InlineSelect: our own listbox, not the browser's popup): open the box and click the option
 * with this value, whose text matches the RegExp, whose text is exactly `{ label }`, or the `{ index }`th option.
 * `label` is the field's label (looked up in `scope`) or the box itself.
 */
export async function pickOption(scope: Page | Locator, label: string | RegExp | Locator, want: string | RegExp | { label: string } | { index: number }, opts: { exact?: boolean } = {}) {
  const box = typeof label === "string" || label instanceof RegExp ? scope.getByLabel(label, { exact: opts.exact }) : label;
  await box.click();
  const list = box.page().getByRole("listbox");
  const option =
    typeof want === "string"
      ? list.locator(`[role="option"][data-value=${JSON.stringify(want)}]`)
      : want instanceof RegExp
        ? list.getByRole("option", { name: want })
        : "index" in want
          ? list.getByRole("option").nth(want.index)
          : list.getByRole("option", { name: want.label, exact: true });
  await option.first().click();
  await expect(list).toBeHidden();
}
