import { expect, test, type Page } from "@playwright/test";
import { wesley } from "./helpers";

// The exam hall offline behaviour (docs/api-b5-cbt.md §5): sign in, answer 20, lose the internet, keep answering, reload
// mid-offline (the page comes back from the service worker, the answers from IndexedDB), come back online → every answer
// reaches the server exactly once; then time runs out offline, the exam submits itself and the final batch is sent later.
// The mock records every sequence number it receives (GET /api/v1/dev/cbt/mock/attempt). Every hall browser is a fresh
// computer: it is set up for the room first with a setup code (docs/api-b5-cbt.md §5 "Hall computers").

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
  flagged: string[];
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
/** Sets this browser up as a hall computer of the room with a fresh setup code (as the invigilator's console gives it). */
async function enrol(page: Page) {
  await expect(page.getByRole("heading", { name: "This computer is not set up for this room" })).toBeVisible();
  const r = await call(page, "POST", `/dev/cbt/rooms/${ROOM}/setup-code`);
  await page.getByLabel("Setup code").fill(r.code);
  await page.getByRole("button", { name: "Set up this computer" }).click();
  await expect(page.getByRole("heading", { name: "Sign in to your exam" })).toBeVisible();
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
  await enrol(page);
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

  // a reload (or a power cut) right after the last move, while offline: the page, the answers and the question she was on
  // (Question 31, saved the moment she moved) come back from this computer (E-30)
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
  await expect(page.getByText(/Back online · \d+ saved changes? sent/)).toBeVisible();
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

// Another computer (a move, or her computer died): the new browser has nothing saved. The sign-in brings back her answers and
// where the numbering stands, so the navigator shows them and the next answer carries on from the server's last seq.
test("exam hall: another computer carries on with her answers and the numbering", async ({ page, browser }) => {
  test.setTimeout(120_000);
  await page.goto(wesley(`/exam-hall?room=${ROOM}`));
  await call(page, "POST", "/dev/cbt/mock/hall-ready");
  await page.reload();
  await enrol(page);
  await page.getByLabel("Matric number").fill("WU/ODL/24/0153");
  await page.getByLabel("Slip code").fill("K7Q-2MX");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Question 1" })).toBeVisible();
  for (let i = 0; i < 10; i++) {
    await answerCurrent(page, i % 3);
    await next(page);
  }
  await expect(page.getByText("All answers saved")).toBeVisible({ timeout: 15_000 });
  let seen: Seen = await call(page, "GET", "/dev/cbt/mock/attempt?matric=WU/ODL/24/0153");
  expect(seen.stored).toEqual(Array.from({ length: 10 }, (_, i) => i + 1));

  // the computer dies; the invigilator gives her another one (a fresh browser: no IndexedDB, no outbox)
  const other = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  const pc2 = await other.newPage();
  await pc2.goto(wesley(`/exam-hall?room=${ROOM}`));
  await enrol(pc2);
  await pc2.getByLabel("Matric number").fill("WU/ODL/24/0153");
  await pc2.getByLabel("Slip code").fill("K7Q-2MX");
  await pc2.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(pc2.getByRole("heading", { name: "Question 1" })).toBeVisible();
  await expect(pc2.getByText(/Your 10 answers are on this computer now/)).toBeVisible();
  for (let n = 1; n <= 10; n++) await expect(pc2.getByRole("button", { name: `Question ${n}, answered` })).toBeVisible();
  await expect(pc2.getByRole("button", { name: "Question 11, not answered" })).toBeVisible();
  await expect(pc2.getByText(/10 of \d+ answered/).first()).toBeVisible();
  await shot(pc2, "09-hall-another-computer");

  // five more answers on the new computer
  await pc2.getByRole("button", { name: /^Question 11,/ }).click();
  for (let i = 0; i < 5; i++) {
    await answerCurrent(pc2, 1);
    await next(pc2);
  }
  await expect(pc2.getByText("All answers saved")).toBeVisible({ timeout: 15_000 });
  seen = await call(pc2, "GET", "/dev/cbt/mock/attempt?matric=WU/ODL/24/0153");
  expect(seen.stored).toEqual(Array.from({ length: 15 }, (_, i) => i + 1));
  expect([...seen.received].sort((x, y) => x - y)).toEqual(Array.from({ length: 15 }, (_, i) => i + 1));
  expect(seen.duplicates).toBe(0);
  expect(seen.ackedThrough).toBe(15);
  expect(Object.keys(seen.answers).length).toBe(15);
  await other.close();
});

// Flags follow her too: "flag for review" is a numbered change sent to the server like an answer, so another computer shows the
// same flags, a flagged question with no answer included, and a flag never counts as an answer.
test("exam hall: flags for review follow her to another computer", async ({ page, browser }) => {
  test.setTimeout(120_000);
  await page.goto(wesley(`/exam-hall?room=${ROOM}`));
  await call(page, "POST", "/dev/cbt/mock/hall-ready");
  await page.reload();
  await enrol(page);
  await page.getByLabel("Matric number").fill("WU/ODL/24/0153");
  await page.getByLabel("Slip code").fill("K7Q-2MX");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Question 1" })).toBeVisible();
  const flagButton = page.getByRole("button", { name: /Flag for review|Unflag/ });

  // Q1 answered + flagged; Q2 answered, flagged then unflagged; Q3 flagged, not answered; Q4 answered + flagged
  await answerCurrent(page, 0);
  await flagButton.click();
  await expect(page.getByText("Flagged for review")).toBeVisible();
  await next(page);
  await answerCurrent(page, 1);
  await flagButton.click();
  await expect(flagButton).toHaveAttribute("aria-pressed", "true");
  await flagButton.click();
  await expect(flagButton).toHaveAttribute("aria-pressed", "false");
  await next(page);
  await expect(page.getByRole("heading", { name: "Question 3" })).toBeVisible();
  await flagButton.click();
  await next(page);
  await answerCurrent(page, 2);
  await flagButton.click();
  await expect(page.getByRole("button", { name: "Question 4, answered, flagged", exact: true })).toBeVisible();
  await expect(page.getByText("All answers saved")).toBeVisible({ timeout: 15_000 });
  const seen: Seen = await call(page, "GET", "/dev/cbt/mock/attempt?matric=WU/ODL/24/0153");
  expect(seen.flagged).toHaveLength(3);
  expect(Object.keys(seen.answers).length).toBe(3);
  // 3 answers + 5 flag changes, every seq once
  expect(seen.stored).toEqual(Array.from({ length: 8 }, (_, i) => i + 1));
  expect(seen.duplicates).toBe(0);

  // another computer (a fresh browser): the sign-in brings the 3 flags back into the navigator
  const other = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  const pc2 = await other.newPage();
  await pc2.goto(wesley(`/exam-hall?room=${ROOM}`));
  await enrol(pc2);
  await pc2.getByLabel("Matric number").fill("WU/ODL/24/0153");
  await pc2.getByLabel("Slip code").fill("K7Q-2MX");
  await pc2.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(pc2.getByRole("heading", { name: "Question 1" })).toBeVisible();
  await expect(pc2.getByRole("button", { name: "Question 1, answered, flagged", exact: true })).toBeVisible();
  await expect(pc2.getByRole("button", { name: "Question 2, answered", exact: true })).toBeVisible();
  await expect(pc2.getByRole("button", { name: "Question 3, not answered, flagged", exact: true })).toBeVisible();
  await expect(pc2.getByRole("button", { name: "Question 4, answered, flagged", exact: true })).toBeVisible();
  await expect(pc2.getByRole("button", { name: /, flagged$/ })).toHaveCount(3);
  await expect(pc2.getByText("Flagged for review")).toBeVisible();
  await shot(pc2, "10-hall-flags-another-computer");

  // unflag Q1 on the new computer: it carries on the numbering and the server agrees
  await pc2.getByRole("button", { name: "Unflag" }).click();
  await expect(pc2.getByRole("button", { name: "Question 1, answered", exact: true })).toBeVisible();
  await expect(pc2.getByText("All answers saved")).toBeVisible({ timeout: 15_000 });
  const after: Seen = await call(pc2, "GET", "/dev/cbt/mock/attempt?matric=WU/ODL/24/0153");
  expect(after.flagged).toHaveLength(2);
  expect(after.stored).toEqual(Array.from({ length: 9 }, (_, i) => i + 1));
  expect(Object.keys(after.answers).length).toBe(3);
  await other.close();
});

test("exam hall: the keyboard still works after an option is chosen with the mouse (→ moves on, it does not change the answer)", async ({ page }) => {
  await page.goto(wesley(`/exam-hall?room=${ROOM}`));
  await call(page, "POST", "/dev/cbt/mock/hall-ready");
  await page.reload();
  await enrol(page);
  await page.getByLabel("Matric number").fill("WU/ODL/24/0153");
  await page.getByLabel("Slip code").fill("K7Q2MX");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Question 1" })).toBeVisible();
  await answerCurrent(page, 0); // the focus is now on the option's hidden radio
  await expect(page.locator("fieldset input:checked")).toHaveCount(1);
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("heading", { name: "Question 2" })).toBeVisible();
  await page.keyboard.press("ArrowLeft");
  await expect(page.getByRole("heading", { name: "Question 1" })).toBeVisible();
  await expect(page.locator("fieldset label").nth(0).locator("input")).toBeChecked();
  await answerCurrent(page, 1);
  await page.keyboard.press("c"); // a letter after a mouse choice picks that option
  await expect(page.locator("fieldset label").nth(2).locator("input")).toBeChecked();
});

// The hall link alone signs nobody in (owner decision of 30 Nov 2026): a computer that is not set up shows how to set it up; the
// sign-in API refuses it; a wrong code, the dev master code and a run-out code are refused with what to do; a good code sets it up.
test("exam hall: a computer that is not set up cannot sign in until the invigilator's setup code sets it up", async ({ page }) => {
  await page.goto(wesley(`/exam-hall?room=${ROOM}`));
  const ready = await call(page, "POST", "/dev/cbt/mock/hall-ready");
  await page.reload();
  await expect(page.getByRole("heading", { name: "This computer is not set up for this room" })).toBeVisible();
  await expect(page.getByText("Setting up needs the internet", { exact: false }).first()).toBeVisible();
  await shot(page, "20-hall-not-set-up");
  // the room key with her real slip code, straight to the API, from this computer: refused
  const refused = await call(page, "POST", "/cbt/hall/sign-in", { hallKey: ROOM, matricNumber: "WU/ODL/24/0153", slipCode: ready.slipCode });
  expect(refused.error).toBe("computer_not_set_up");
  expect(refused.message).toBe("This computer is not set up for this room. Ask the invigilator to set it up.");
  // the dev master code is not a setup code
  await page.getByLabel("Setup code").fill("159753");
  await page.getByRole("button", { name: "Set up this computer" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "That setup code is not right." })).toBeVisible();
  // a code that has run out (codes work for 10 minutes)
  const old = await call(page, "POST", `/dev/cbt/rooms/${ROOM}/setup-code`);
  await call(page, "PUT", "/dev/cbt/clock", { advanceMinutes: 11 });
  await page.getByLabel("Setup code").fill(old.code);
  await page.getByRole("button", { name: "Set up this computer" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "That setup code has run out" })).toBeVisible();
  await call(page, "DELETE", "/dev/cbt/clock");
  // a good code, typed in small letters, with the seat
  const good = await call(page, "POST", `/dev/cbt/rooms/${ROOM}/setup-code`);
  await expect(page.getByLabel("Setup code")).toHaveCSS("font-family", /mono/i);
  await page.getByLabel("Setup code").fill(String(good.code).toLowerCase());
  await page.getByLabel("Seat on this computer (optional)").fill("a14");
  await page.getByRole("button", { name: "Set up this computer" }).click();
  await expect(page.getByRole("heading", { name: "Sign in to your exam" })).toBeVisible();
  await expect(page.getByText(/This computer is set up for .* \(A-14\) until /)).toBeVisible();
  await expect(page.getByText(/Computer A-14 · set up until /)).toBeVisible();
  await shot(page, "21-hall-set-up");
  // set up here, it stays set up after a reload, and the sign-in works
  await page.reload();
  await expect(page.getByRole("heading", { name: "Sign in to your exam" })).toBeVisible();
  await page.getByLabel("Matric number").fill("WU/ODL/24/0153");
  await page.getByLabel("Slip code").fill("K7Q-2MX");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Question 1" })).toBeVisible();
});

// A computer removed during the exam (owner decision of 30 Nov 2026, docs/api-b5-cbt.md §5): what was saved there before the
// removal still reaches the server when it comes back online, anything typed after is refused, and her later answer on the new
// computer wins over the removed computer's older one (even though both used the same sequence numbers).
test("exam hall: a removed computer still sends what was saved before the removal, refuses what came after, and the later answer wins", async ({ page, browser, context }) => {
  test.setTimeout(120_000);
  await page.goto(wesley(`/exam-hall?room=${ROOM}`));
  await call(page, "POST", "/dev/cbt/mock/hall-ready");
  await page.reload();
  await enrol(page);
  await page.getByLabel("Matric number").fill("WU/ODL/24/0153");
  await page.getByLabel("Slip code").fill("K7Q-2MX");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Question 1" })).toBeVisible();
  for (let i = 0; i < 3; i++) {
    await answerCurrent(page, 0);
    await next(page);
  }
  await expect(page.getByText("All answers saved")).toBeVisible({ timeout: 15_000 });

  // the internet drops on this computer; questions 4 and 5 are saved here only
  await context.setOffline(true);
  await answerCurrent(page, 0);
  await next(page);
  await answerCurrent(page, 0);
  await next(page);
  await page.waitForTimeout(1200);
  // the invigilator removes this computer (it froze, she is moved)
  const other = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  const pc2 = await other.newPage();
  await pc2.goto(wesley(`/exam-hall?room=${ROOM}`));
  await call(pc2, "POST", "/dev/cbt/mock/remove-computer", { matric: "WU/ODL/24/0153" });
  // still offline, question 6 is typed here after the removal: it must not count
  await page.waitForTimeout(1200);
  await answerCurrent(page, 0);

  // she signs in on another computer and answers question 4 again, differently
  await enrol(pc2);
  await pc2.getByLabel("Matric number").fill("WU/ODL/24/0153");
  await pc2.getByLabel("Slip code").fill("K7Q-2MX");
  await pc2.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(pc2.getByRole("heading", { name: "Question 1" })).toBeVisible();
  await expect(pc2.getByText(/Your 3 answers are on this computer now/)).toBeVisible();
  let seen: Seen & { removed: { arrived: number; kept: number; laterAnswer: number; afterRemoval: number } } = await call(pc2, "GET", "/dev/cbt/mock/attempt?matric=WU/ODL/24/0153");
  const first3 = { ...seen.answers };
  expect(Object.keys(first3).length).toBe(3);
  await pc2.getByRole("button", { name: /^Question 4,/ }).click();
  await answerCurrent(pc2, 2);
  await expect(pc2.getByRole("button", { name: "Question 4, answered" })).toBeVisible();
  await expect
    .poll(async () => Object.keys(((await call(pc2, "GET", "/dev/cbt/mock/attempt?matric=WU/ODL/24/0153")) as Seen).answers).length, { timeout: 15_000 })
    .toBe(4);
  seen = await call(pc2, "GET", "/dev/cbt/mock/attempt?matric=WU/ODL/24/0153");
  const q4 = Object.keys(seen.answers).find((q) => !(q in first3))!;
  const later = seen.answers[q4];
  const before = { ...seen.answers };

  // the removed computer comes back online: it hears it was removed, sends what it saved before, and stops answering there
  await context.setOffline(false);
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(page.getByText(/The invigilator removed this computer from the room at /)).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText(/2 changes saved here before then were sent to the server: they carry on on the computer you move to\. 1 change made here after the removal was not accepted\./)).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("heading", { name: /^Question/ })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "This computer is not set up for this room" })).toBeVisible();
  await shot(page, "22-hall-removed-computer-sent");

  seen = await call(pc2, "GET", "/dev/cbt/mock/attempt?matric=WU/ODL/24/0153");
  // question 5 (saved before the removal) arrived; question 4 keeps her later answer from the new computer; question 6 refused
  expect(Object.keys(seen.answers).length).toBe(5);
  for (const [q, v] of Object.entries(before)) expect(seen.answers[q]).toEqual(v);
  expect(seen.answers[q4]).toEqual(later);
  expect(seen.removed).toEqual({ arrived: 3, kept: 2, laterAnswer: 1, afterRemoval: 1, otherRefused: 0 });
  // a duplicate send changes nothing and counts nothing twice
  await page.reload();
  await expect(page.getByRole("heading", { name: "This computer is not set up for this room" })).toBeVisible();
  await page.waitForTimeout(1500);
  seen = await call(pc2, "GET", "/dev/cbt/mock/attempt?matric=WU/ODL/24/0153");
  expect(seen.removed.arrived).toBe(3);
  expect(Object.keys(seen.answers).length).toBe(5);
  await other.close();
});
