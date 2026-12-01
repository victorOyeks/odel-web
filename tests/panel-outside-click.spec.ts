import { expect, test } from "@playwright/test";
import { signInAdmin } from "./helpers";

// A side panel (here a study centre's) closes on a click on the dimmed page, and not on a press inside it.
test("a panel closes when the dimmed page outside it is clicked", async ({ page }) => {
  await signInAdmin(page);
  await page.goto("/staff/centres");
  await page.getByRole("button", { name: "Akure Study Centre" }).click();
  const panel = page.getByRole("dialog");
  await expect(panel).toBeVisible();

  // A press inside the panel (on its heading) keeps it open.
  await panel.getByRole("heading").first().click();
  await expect(panel).toBeVisible();

  // A click on the dimmed page to the left of the side panel closes it.
  await page.mouse.click(60, 400);
  await expect(panel).toBeHidden();
});
