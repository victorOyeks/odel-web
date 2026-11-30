import { expect, test } from "@playwright/test";
import { enterCode, signInConsole } from "./helpers";

// Regression: a long dropdown list (Paystack's ~120 banks) snapped back to the top on every scroll, so it could not be scrolled.
test("a long dropdown list scrolls and keeps its place (settlement bank list)", async ({ page }) => {
  const banks = Array.from({ length: 120 }, (_, i) => ({ code: String(100 + i), name: `Test Bank ${String(i + 1).padStart(3, "0")}` }));
  await page.route("**/platform/payments/banks", (r) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ items: banks }) }));

  await signInConsole(page);
  await enterCode(page, "123456");
  await page.getByRole("button", { name: "Verify" }).click();
  await page.getByRole("link", { name: "Add a university" }).click();
  await page.getByLabel("Full name").fill("Scroll Check University");
  await page.getByLabel("Web address").fill("odl.scrollcheck.edu.ng");
  await page.getByLabel(/First admin’s name/).fill("Tunde Ajayi");
  await page.getByLabel("Staff email domain").fill("scrollcheck.edu.ng");
  await page.getByLabel(/First admin’s email/).fill("tunde.ajayi@scrollcheck.edu.ng");
  await page.getByRole("button", { name: "Next: branding" }).click();
  await page.getByRole("button", { name: "Next: rules and payments" }).click();
  await expect(page.getByRole("heading", { name: "Settlement account (optional now)" })).toBeVisible();

  await page.getByLabel("Bank").click();
  const list = page.getByRole("listbox");
  await expect(list).toBeVisible();
  const box = await list.boundingBox();
  if (!box) throw new Error("no list");
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  for (let i = 0; i < 12; i++) await page.mouse.wheel(0, 400);
  await page.waitForTimeout(300);
  expect(await list.evaluate((el) => el.scrollTop)).toBeGreaterThan(1000);
  const last = list.getByRole("option", { name: "Test Bank 120" });
  await expect(last).toBeInViewport();
  await last.click();
  await expect(list).toBeHidden();
  await expect(page.getByLabel("Bank")).toContainText("Test Bank 120");
});
