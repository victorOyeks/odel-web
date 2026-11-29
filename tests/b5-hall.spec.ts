import { expect, test, type Page } from "@playwright/test";
import { wesley } from "./helpers";

// The exam hall offline behaviour (docs/api-b5-cbt.md §5): sign in, answer 20, lose the internet, keep answering, reload
// mid-offline (the page comes back from the service worker, the answers from IndexedDB), come back online → every answer
// reaches the server exactly once; then time runs out offline, the exam submits itself and the final batch is sent later.
// The mock records every sequence number it receives (GET /api/v1/dev/cbt/mock/attempt).

const SHOTS = process.env.B5_SHOTS;
const ROOM = "hk-akr-csc201";

async function shot(page: Page, name: string) {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` });
}
const call = (page: Page, method: string, path: string, body?: unknown) =>
  page.evaluate(
    async ([m, p, b]) => {
      const r = await fetch(`/api/v1${p}`, { method: m as string, headers: { "content-type": "application/json" }, body: b === undefined ? undefined : JSON.stringify(b) });
      return r.json();
    },
    [method, path, body] as const,
  );
interface Seen {
  received: number[];
  stored: number[];
  ackedThrough: number;
  duplicates: number;
  answers: Record<string, { optionIds?: string[] }>;
  finalSeq: number | null;
  submitted: boolean;
  syncedLate: boolean;
}

async function answerCurrent(page: Page, option = 0) {
  await page.locator("fieldset label").nth(option).click();
}
async function next(page: Page) {
  await page.getByRole("button", { name: /^Next/ }).click();
}
const pill = (page: Page) => page.getByRole("status").filter({ hasText: /All answers saved|Sending|Offline ·/ }).first();

test("exam hall: offline answers, a reload while offline, sync exactly once, time up offline then sent", async ({ page, context }) => {
  test.setTimeout(240_000);
  await page.goto(wesley(`/exam-hall?room=${ROOM}`));
  const ready = await call(page, "POST", "/dev/cbt/mock/hall-ready");
  expect(ready.slipCode).toBe("K7Q-2MX");
  const startedAt = Date.now();
  await page.reload();
  // the service worker controls the page (needed for the reload while offline)
  await page.waitForFunction(() => !!navigator.serviceWorker?.controller, undefined, { timeout: 20_000 }).catch(async () => {
    await page.reload();
    await page.waitForFunction(() => !!navigator.serviceWorker?.controller, undefined, { timeout: 20_000 });
  });
  await expect(page.getByRole("heading", { name: "Sign in to your exam" })).toBeVisible();
  await shot(page, "01-hall-sign-in");

  // wrong code first (plain message), then the right one
  await page.getByLabel("Matric number").fill("WU/ODL/24/0153");
  await page.getByLabel("Slip code").fill("K7Q2MA");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "do not match" })).toBeVisible();
  await page.getByLabel("Slip code").fill("K7Q2MX");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Question 1" })).toBeVisible();
  await shot(page, "02-hall-question");

  // 20 answers online
  for (let i = 0; i < 20; i++) {
    await answerCurrent(page, i % 3);
    await next(page);
  }
  await expect(page.getByText("All answers saved")).toBeVisible({ timeout: 15_000 });
  let seen: Seen = await call(page, "GET", "/dev/cbt/mock/attempt?matric=WU/ODL/24/0153");
  expect(seen.stored).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
  await page.waitForTimeout(3000); // the page's files are in the hall cache

  // the internet goes: keep answering (E-25)
  await context.setOffline(true);
  for (let i = 0; i < 10; i++) {
    await answerCurrent(page, 1);
    await next(page);
  }
  await expect(page.getByText(/No internet\./)).toBeVisible();
  await expect(pill(page)).toHaveText(/Offline · 10 saved here/);
  await shot(page, "03-hall-offline");

  // a reload (or a power cut) while offline: the page and the answers come back from this computer (E-30)
  await page.reload();
  await expect(page.getByRole("heading", { name: /Welcome back, Adeola/ })).toBeVisible({ timeout: 20_000 });
  await shot(page, "04-hall-resume-offline");
  await page.getByLabel("Slip code").fill("K7Q-2MX");
  await page.getByRole("button", { name: "Sign in and carry on" }).click();
  await expect(page.getByRole("heading", { name: "Question 31" })).toBeVisible();
  for (let i = 0; i < 5; i++) {
    await answerCurrent(page, 0);
    await next(page);
  }
  // change the first answer while offline: the newer sequence number wins on the server
  await page.getByRole("button", { name: /^Question 1,/ }).click();
  await answerCurrent(page, 3);
  await expect(pill(page)).toHaveText(/Offline · 16 saved here/);

  // back online (E-26): everything sent, each sequence number exactly once
  await context.setOffline(false);
  await expect(page.getByText("All answers saved")).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText(/Back online · \d+ saved answers? sent/)).toBeVisible();
  await shot(page, "05-hall-back-online");
  seen = await call(page, "GET", "/dev/cbt/mock/attempt?matric=WU/ODL/24/0153");
  expect(seen.stored).toEqual(Array.from({ length: 36 }, (_, i) => i + 1));
  expect(seen.ackedThrough).toBe(36);
  expect(seen.duplicates).toBe(0);
  expect([...seen.received].sort((x, y) => x - y)).toEqual(seen.stored);
  expect(Object.keys(seen.answers).length).toBe(35);

  // time runs out while offline (E-28): move the server clock to 15 s before the end, let the page learn it, cut the internet
  const elapsedMin = (Date.now() - startedAt) / 60_000;
  await call(page, "PUT", "/dev/cbt/clock", { advanceMinutes: 90 - elapsedMin - 0.5 });
  await page.getByRole("button", { name: /^Question 36,/ }).click();
  await answerCurrent(page, 2);
  await expect(page.getByText("All answers saved")).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText(/Five minutes left/)).toBeVisible();
  await shot(page, "06-hall-five-minutes");
  await context.setOffline(true);
  await page.getByRole("button", { name: /^Question 37,/ }).click();
  await answerCurrent(page, 1);
  await expect(page.getByRole("heading", { name: "Time is up" })).toBeVisible({ timeout: 45_000 });
  await expect(page.getByText(/kept safely on this computer/)).toBeVisible();
  await shot(page, "07-hall-time-up-offline");

  await context.setOffline(false);
  await expect(page.getByRole("heading", { name: "Exam submitted" })).toBeVisible({ timeout: 30_000 });
  await shot(page, "08-hall-submitted");
  seen = await call(page, "GET", "/dev/cbt/mock/attempt?matric=WU/ODL/24/0153");
  expect(seen.submitted).toBe(true);
  expect(seen.finalSeq).toBe(38);
  expect(seen.stored).toEqual(Array.from({ length: 38 }, (_, i) => i + 1));
  expect(seen.duplicates).toBe(0);
  await call(page, "DELETE", "/dev/cbt/clock");
});
