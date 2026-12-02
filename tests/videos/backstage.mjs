// ODeL training videos · backstage: what happens off camera, before a take.
//
// A headless browser (never recorded) that signs people in on the demo university and calls its API as them, so each video
// starts from a working system (data seeded, people already signed in). A recorded take can reuse a signed-in browser
// session: `startVideo({ name, storageState: await backstage.state(person) })`.
//
// Staff sign in off camera through the dev Google stand-in and the dev code (ODEL_DEV_CODE in the environment; it is never
// typed in a recorded browser and never written in this file). Students sign in with matric number and password.

import { chromium } from "playwright";
import { DEMO, DEV_SERVER_IP, latestEmailHtml, latestEmailSubject } from "./kit.mjs";

const devCode = () => {
  const value = process.env.ODEL_DEV_CODE ?? "";
  if (!/^\d{6}$/.test(value)) throw new Error("Set ODEL_DEV_CODE (the dev code, used off camera only)");
  return value;
};

let browser = null;
const contexts = new Map(); // one signed-in browser context per person (key: email or matric number)

async function newContext(storageState) {
  if (!browser) {
    browser = await chromium.launch({
      args: [`--host-resolver-rules=MAP *.odel-dev.oyeksglobal.com ${DEV_SERVER_IP}, MAP odel-dev.oyeksglobal.com ${DEV_SERVER_IP}`],
    });
  }
  return browser.newContext({ viewport: { width: 1600, height: 900 }, locale: "en-GB", timezoneId: "Africa/Lagos", storageState });
}

/** Signs a staff member in off camera (Google stand-in, then the dev code; sets up two-step on a first sign-in). */
async function staffSignIn(email, role) {
  const context = await newContext();
  const page = await context.newPage();
  await page.goto(`${DEMO}/staff/sign-in`);
  await page.getByText("Continue with university Google account").click();
  await page.waitForURL(/auth\/dev\/google/);
  await page.waitForLoadState("load");
  await page.locator("button, #email").first().waitFor();
  const known = page.getByRole("button", { name: new RegExp(email.replace(/[.]/g, "\\."), "i") });
  if (await known.count()) await known.first().click();
  else {
    await page.fill("#email", email);
    await page.getByRole("button", { name: "Continue", exact: true }).click();
  }
  await page.waitForURL((url) => !url.pathname.includes("/auth/dev/google") && !url.pathname.startsWith("/api/"));
  await page.waitForLoadState("load");
  if (/sign-in\/(two-step|set-up)/.test(page.url())) {
    const codeBox = page.locator('input[inputmode="numeric"]').first();
    await codeBox.waitFor();
    await codeBox.click();
    await page.keyboard.type(devCode());
    if (page.url().includes("set-up")) {
      await page.getByRole("button", { name: "Turn on two-step sign-in" }).click();
      await page.getByRole("button", { name: /saved them/ }).click();
    } else {
      await page.getByRole("button", { name: "Verify" }).click();
    }
  }
  await page.waitForURL((url) => url.pathname.startsWith("/staff") && !url.pathname.startsWith("/staff/sign-in") || url.pathname.endsWith("/role"));
  if (page.url().includes("/role")) {
    const choice = role ? page.getByRole("button", { name: new RegExp(`Continue as.*${role}`, "i") }) : page.getByRole("button", { name: /Continue as/ });
    await choice.first().click();
    await page.waitForURL((url) => !url.pathname.includes("/role"));
  }
  if (role) {
    // Someone with several roles (a lecturer who is also head of department): make the asked role the active one.
    await page.evaluate(async (want) => {
      const session = await (await fetch("/api/v1/session")).json();
      const chosen = (session.roles ?? []).find((r) => new RegExp(want, "i").test(`${r.role} ${r.roleLabel}`));
      if (!chosen || chosen.id === session.activeRoleId) return;
      const xsrf = decodeURIComponent((document.cookie.match(/XSRF-TOKEN=([^;]+)/) ?? [])[1] ?? "");
      await fetch("/api/v1/me/active-role", { method: "POST", headers: { "Content-Type": "application/json", "X-XSRF-TOKEN": xsrf }, body: JSON.stringify({ roleAssignmentId: chosen.id }) });
    }, role);
  }
  await page.close();
  return context;
}

async function studentSignIn(matric, password) {
  const context = await newContext();
  const page = await context.newPage();
  await page.goto(`${DEMO}/sign-in`);
  await page.getByLabel("Matric number or email").fill(matric);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/sign-in"));
  await page.close();
  return context;
}

/** The signed-in context for a person: { email } for staff (optional `role` on the role chooser), { matric, password } for a student. */
export async function as(person) {
  const key = person.email ?? person.matric;
  if (!contexts.has(key)) {
    // The dev Google stand-in sometimes does not draw its page in time: a sign-in is tried up to three times.
    for (let attempt = 1; ; attempt++) {
      try {
        contexts.set(key, person.matric ? await studentSignIn(person.matric, person.password) : await staffSignIn(person.email, person.role));
        break;
      } catch (error) {
        if (attempt >= 3) throw error;
        console.log(`   (sign-in for ${person.email ?? person.matric} did not finish; trying again)`);
      }
    }
  }
  return contexts.get(key);
}

/** A copy of the person's signed-in browser session, for a recorded take. */
export async function state(person) {
  return (await as(person)).storageState();
}

/** Calls the university's API as the person (same origin, their cookies and CSRF header). Returns { status, body }. */
export async function api(person, method, path, body) {
  const context = await as(person);
  const page = context.pages()[0] ?? (await context.newPage());
  if (!page.url().startsWith(DEMO)) await page.goto(`${DEMO}/__backstage`).catch(() => {});
  return page.evaluate(async ([m, url, payload]) => {
    const xsrf = decodeURIComponent((document.cookie.match(/XSRF-TOKEN=([^;]+)/) ?? [])[1] ?? "");
    const response = await fetch(url, {
      method: m,
      headers: { "Content-Type": "application/json", "X-XSRF-TOKEN": xsrf },
      body: payload == null ? undefined : JSON.stringify(payload),
    });
    const text = await response.text();
    let parsed = text;
    try {
      parsed = JSON.parse(text);
    } catch {}
    return { status: response.status, body: parsed };
  }, [method, `/api/v1${path}`, body]);
}

/** Like api(), but throws unless the answer is 2xx. */
export async function must(person, method, path, body) {
  const result = await api(person, method, path, body);
  if (result.status >= 300) throw new Error(`${method} ${path}: ${result.status} ${JSON.stringify(result.body).slice(0, 400)}`);
  return result.body;
}

/** Forgets a person's session (e.g. after their roles change), so the next call signs in again. */
export async function forget(person) {
  const key = person.email ?? person.matric;
  await contexts.get(key)?.close().catch(() => {});
  contexts.delete(key);
}

export async function closeBackstage() {
  for (const context of contexts.values()) await context.close().catch(() => {});
  contexts.clear();
  await browser?.close();
  browser = null;
}

/**
 * Activates a student off camera the way a student does: the welcome email's link, the emailed code (read from the dev
 * email log), a password, the privacy notice, the details check. Afterwards `as({ matric, password })` signs them in.
 */
export async function activateStudent(student, password) {
  const html = latestEmailHtml(student.email, "activate");
  const link = (html.match(/https?:\/\/[^"'\s<>]+activate\?matric=[^"'\s<>]+/) ?? [])[0];
  if (!link) throw new Error(`no activation link for ${student.matric}`);
  const context = await newContext();
  const page = await context.newPage();
  await page.goto(link.replace(/&amp;/g, "&"));
  const before = latestEmailSubject(student.email, "activation code");
  await page.getByRole("button", { name: "Send my code" }).click();
  await page.getByRole("heading", { name: "Enter the 6-digit code" }).waitFor();
  let code = null;
  for (let i = 0; i < 30 && !code; i++) {
    const subject = latestEmailSubject(student.email, "activation code");
    if (subject && subject !== before) code = (subject.match(/\b(\d{6})\b/) ?? [])[1];
    if (!code) await page.waitForTimeout(2000);
  }
  if (!code) throw new Error(`no activation code for ${student.matric}`);
  await page.locator('input[inputmode="numeric"]').first().click();
  await page.keyboard.type(code);
  await page.getByRole("button", { name: "Verify" }).click();
  await page.getByRole("heading", { name: "Create a password" }).waitFor();
  await page.getByLabel("New password", { exact: true }).fill(password);
  await page.getByLabel("Confirm password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByLabel("I have read and accept the privacy notice").check();
  await page.getByRole("button", { name: "Accept and continue" }).click();
  await page.getByRole("heading", { name: "Check your details" }).waitFor();
  await page.getByRole("button", { name: "Save and go to my dashboard" }).click();
  await page.waitForURL((u) => !/activate|welcome/.test(u.pathname));
  await context.close();
}

/**
 * Pays a student's platform fee off camera the way the student does: Home's fee card, Pay, Debit card, Paystack's test
 * checkout (Success). Waits until the portal says Payment received. `shot(name, page)` (optional) takes screenshots.
 */
export async function payFee(student, password, shot = async () => {}) {
  // Cloudflare in front of Paystack's checkout stops a headless browser: payments run in a visible window of their own.
  const visible = await chromium.launch({
    headless: false,
    args: [`--host-resolver-rules=MAP *.odel-dev.oyeksglobal.com ${DEV_SERVER_IP}, MAP odel-dev.oyeksglobal.com ${DEV_SERVER_IP}`],
  });
  const context = await visible.newContext({ viewport: { width: 1600, height: 900 }, locale: "en-GB", timezoneId: "Africa/Lagos" });
  const page = await context.newPage();
  try {
    await page.goto(`${DEMO}/sign-in`);
    await page.getByLabel("Matric number or email").fill(student.matric);
    await page.getByLabel("Password", { exact: true }).fill(password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForURL((u) => !u.pathname.startsWith("/sign-in"));
    await page.goto(`${DEMO}/payments/pay`);
    await page.getByRole("radio", { name: /Debit card/ }).check();
    await shot("pay-page", page);
    await page.getByRole("button", { name: /^Pay ₦[\d,]+ by card$/ }).click();
    await page.waitForURL(/checkout\.paystack\.com/, { timeout: 30_000 });
    const frames = () => [page.mainFrame(), ...page.frames()];
    const find = async (selector) => {
      for (const f of frames()) {
        const l = f.locator(selector).first();
        if (await l.count().catch(() => 0)) return l;
      }
      return null;
    };
    for (let i = 0; i < 60 && !(await find('text="Success"')); i++) await page.waitForTimeout(1000);
    await shot("paystack", page);
    await (await find('text="Success"')).click();
    await page.waitForTimeout(800);
    await shot("paystack-success-chosen", page);
    await (await find('button:has-text("Pay NGN")')).click();
    await page.waitForURL(/\/payments\/return/, { timeout: 90_000 });
    await page.getByRole("heading", { name: "Payment received" }).waitFor({ timeout: 120_000 });
    await shot("received", page);
  } finally {
    await context.close();
    await visible.close();
  }
}
