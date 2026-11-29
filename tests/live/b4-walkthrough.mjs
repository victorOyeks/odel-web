// B4 (Live classes) end-to-end walkthrough on Wesley University on the hosted dev site, in one visible browser window, on real Google
// (Dr Funmi Bello's lecturer account is connected to the owner's Google account: real Meet rooms with open access, real Calendar events).
// Run (secrets only from the environment, never in this file; MEDIA is a folder with "CSC 201 office hour recording.mp4", a 20 s clip):
//   ODEL_E2E_PROVIDER_PASSWORD=… ODEL_E2E_PROVIDER_TOTP=… (Chuka Obi, for the dev email log) ODEL_E2E_STUDENT_PASSWORD=… (Adeola Okafor)
//   ODEL_DEV_DEFAULT_PASSWORD=… (Chidinma Suleiman) MEDIA=… bun tests/live/b4-walkthrough.mjs
//   ONLY=A,B   run just those groups (sign-in happens as needed); RUN=123 names this run; SLOW=ms between actions (default 600).
// Staff sign in through the dev Google stand-in, then the dev code (every code box on dev takes it); a first two-step set-up is never
// screenshotted. Groups:
//   A schedule (LC-01, LC-02b connected, LC-02 weekly with the live date count, LC-02c clash → Use …, LC-03; a single Meet class ~40 min
//     ahead for the Join window and a pasted Zoom link class ~10 min ahead for the CSV) · B the student before class (C-01, Home C-07,
//     C-02 Join off with countdown, bell, email) · O other roles (the ODeL admin schedules the move/cancel test series with the lecturer's
//     Google, sees attendance; the director reads only) · X move and cancel (LC-04, E-18, cancel E-17, put back LC-03d) · G refusals
//     (not registered, another lecturer, https, outside the semester, LC-02b not connected) · J the Join window (30-minute reminder,
//     Join turns on by itself, C-04, the Meet URL) · M phone size · Z the Zoom class after its end (CSV, LC-06b, E-19, the recording by hand,
//     LC-05, C-05, Home "You missed a class") · T the Meet class after its end (Meet CSV, names to check, correction, export, LC-07) ·
//     K clean up (cancel every test class still to come; the weekly "Weekly Q&A" stays for the owner).
// Not real on a personal Gmail and not automatable: joining a Meet as a person, Meet's participant report and recordings. Attendance
// comes from participant CSV uploads and the recording from a hand upload; the Meet URL is checked, never opened.
// Re-runnable: each group finds the classes it needs by title and only schedules what is missing.
import { chromium } from "playwright";
import { createHmac } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync } from "node:fs";
import { homedir, tmpdir } from "node:os";

const IP = "62.169.21.189";
const CONSOLE = "https://odel-console-dev.oyeksglobal.com";
const WESLEY = "https://wesley.odel-dev.oyeksglobal.com";
// The provider admin's authenticator secret and password are never in the repo: the dev email log needs his console session.
const CHUKA = { email: "chuka.obi@oyeksglobal.com", secret: process.env.ODEL_E2E_PROVIDER_TOTP ?? "", password: process.env.ODEL_E2E_PROVIDER_PASSWORD ?? "" };
if (!CHUKA.secret || !CHUKA.password) { console.error("Set ODEL_E2E_PROVIDER_TOTP and ODEL_E2E_PROVIDER_PASSWORD (Chuka Obi, for the dev email log)."); process.exit(2); }
const ADEOLA_PASSWORD = process.env.ODEL_E2E_STUDENT_PASSWORD ?? "";
if (!ADEOLA_PASSWORD) { console.error("Set ODEL_E2E_STUDENT_PASSWORD to Adeola Okafor's portal password."); process.exit(2); }
const ONLY = (process.env.ONLY ?? "").toUpperCase().split(",").map((x) => x.trim()).filter(Boolean);
/** Every code box on dev takes this code (the dev rule); real authenticator codes still work where a secret is known. */
const DEV_CODE = "159753";
// ---- two-step codes (RFC 6238), each used once ----
function b32(s) {
  const a = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"; let bits = 0, v = 0; const out = [];
  for (const c of s.replace(/\s|=/g, "").toUpperCase()) { v = (v << 5) | a.indexOf(c); bits += 5; if (bits >= 8) { out.push((v >>> (bits - 8)) & 255); bits -= 8; } }
  return Buffer.from(out);
}
function totp(secret, step) {
  const msg = Buffer.alloc(8); msg.writeBigUInt64BE(BigInt(step));
  const h = createHmac("sha1", b32(secret)).update(msg).digest(); const o = h[h.length - 1] & 15;
  return String(((h.readUInt32BE(o) & 0x7fffffff) % 1_000_000)).padStart(6, "0");
}
const used = new Set();
async function code(secret) {
  for (;;) {
    const now = Math.floor(Date.now() / 1000 / 30);
    for (const s of [now, now - 1]) { const c = totp(secret, s); if (!used.has(secret + c)) { used.add(secret + c); return c; } }
    await new Promise((r) => setTimeout(r, 3000));
  }
}

// ---- the dev email log (read with curl: this Mac's DNS cannot resolve the dev hosts). Only a signed-in platform admin may read it,
// so the script keeps its own console session for Chuka in a cookie jar (email and password, then his two-step code; the
// password goes to curl on stdin, never on the command line). ----
const MAIL_JAR = `${tmpdir()}/odel-walkthrough-mail-${process.pid}.jar`;
let mailSignedIn = false;
function curl(args) {
  return execFileSync("curl", ["-s", "--resolve", `odel-console-dev.oyeksglobal.com:443:${IP}`, "-b", MAIL_JAR, "-c", MAIL_JAR, ...args]).toString();
}
async function mailSignIn() {
  curl(["-o", "/dev/null", `${CONSOLE}/api/v1/public/context`]);
  const xsrf = (readFileSync(MAIL_JAR, "utf8").split("\n").find((l) => l.includes("\tXSRF-TOKEN\t")) ?? "").split("\t").pop();
  const signedIn = execFileSync("curl", ["-s", "--resolve", `odel-console-dev.oyeksglobal.com:443:${IP}`, "-b", MAIL_JAR, "-c", MAIL_JAR,
    "-o", "/dev/null", "-w", "%{http_code}", "-H", "Content-Type: application/json", "-H", `X-XSRF-TOKEN: ${xsrf}`, "--data-binary", "@-",
    `${CONSOLE}/api/v1/auth/console/sign-in`], { input: JSON.stringify({ email: CHUKA.email, password: CHUKA.password, returnTo: "/" }) }).toString();
  if (signedIn !== "200") throw new Error(`the dev email log sign-in failed at the password (${signedIn})`);
  const ok = curl(["-o", "/dev/null", "-w", "%{http_code}", "-H", "Content-Type: application/json", "-H", `X-XSRF-TOKEN: ${xsrf}`,
    "-d", JSON.stringify({ code: await code(CHUKA.secret), trust: false }), `${CONSOLE}/api/v1/auth/mfa/verify`]);
  if (ok !== "200") throw new Error(`the dev email log sign-in failed (${ok})`);
  mailSignedIn = true;
}
async function emails(to) {
  if (!mailSignedIn) await mailSignIn();
  let out = curl(["-w", "\n%{http_code}", `${CONSOLE}/api/v1/dev/emails?to=${encodeURIComponent(to)}`]);
  if (out.endsWith("\n401") || out.endsWith("\n403")) { mailSignedIn = false; await mailSignIn(); out = curl(["-w", "\n%{http_code}", `${CONSOLE}/api/v1/dev/emails?to=${encodeURIComponent(to)}`]); }
  const body = out.slice(0, out.lastIndexOf("\n"));
  return JSON.parse(body).sort((x, y) => Date.parse(y.created_at) - Date.parse(x.created_at));
}
const seenMail = new Set();
/** The newest email to `to` sent after `after` (ms) that matches `test` and was not used before; waits up to 60 seconds. */
async function waitEmail(to, after, test = () => true, { timeout = 60_000, settled = false } = {}) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    // settled: wait until the email job has decided (SENT / SKIPPED / FAILED), not while it is still QUEUED.
    const m = (await emails(to)).find((e) => Date.parse(e.created_at) >= after - 5000 && !seenMail.has(to + e.created_at) && test(e) && (!settled || e.status !== "QUEUED"));
    if (m) { seenMail.add(to + m.created_at); return m; }
    await new Promise((r) => setTimeout(r, 1500));
  }
  throw new Error(`no email to ${to} within ${timeout / 1000} seconds`);
}

// ---- reporting ----
let n = 0; const results = [];
// ---- API watcher: every /api call of every page, checked per step and summed up per group ----
// A step fails on an unexpected 4xx/5xx (negative steps, titled "Negative", allow 4xx; `allow` lists more), a write without the
// CSRF header, a code or password in a URL, an error body without {error, message}, or a response missing a contract field.
const SHAPES = [
  ["GET", /\/api\/v1\/live\/google$/, ["mode", "status", "message", "defaultMode", "canRecord"]],
  ["GET", /\/api\/v1\/live\/courses(\?|$)/, ["semester.label", "semester.endsOn", "items"]],
  ["POST", /\/api\/v1\/live\/classes\/preview$/, ["dates", "count", "buttonLabel", "clashes"]],
  ["POST", /\/api\/v1\/live\/classes$/, ["series.id", "series.mode", "series.linkStatus", "classes", "message"]],
  ["GET", /\/api\/v1\/live\/classes(\?|$)/, ["items", "counts.upcoming", "counts.past", "subtitle"]],
  ["GET", /\/api\/v1\/live\/classes\/[0-9a-f-]{36}$/, ["id", "number", "ofCount", "course.code", "title", "whenLabel", "mode", "modeLabel", "linkStatus", "status", "state", "stateLabel", "canEdit", "students", "reminders.dayBefore", "reminders.soon", "attendance.status", "recording.status"]],
  ["POST", /\/api\/v1\/live\/classes\/[0-9a-f-]{36}\/(move|cancel)$/, ["classes", "message"]],
  ["GET", /\/api\/v1\/live\/classes\/[0-9a-f-]{36}\/attendance(\?|$)/, ["status", "rule", "counts.all", "counts.present", "counts.absent", "counts.namesToCheck", "counts.late", "counts.changed", "items"]],
  ["GET", /\/api\/v1\/live\/classes\/[0-9a-f-]{36}\/attendance\/names$/, ["items"]],
  ["POST", /\/api\/v1\/live\/classes\/[0-9a-f-]{36}\/attendance\/csv$/, ["format", "rows", "participants", "matched", "namesToCheck", "message"]],
  ["POST", /\/api\/v1\/live\/classes\/[0-9a-f-]{36}\/attendance\/names\/match$/, ["matched", "message"]],
  ["GET", /\/api\/v1\/live\/attendance\/by-student(\?|$)/, ["classesHeld", "items"]],
  ["GET", /\/api\/v1\/live\/me\/classes(\?|$)/, ["from", "to", "weekLabel", "items"]],
  ["GET", /\/api\/v1\/live\/me\/classes\/[0-9a-f-]{36}$/, ["id", "course.code", "title", "lecturer", "whenLabel", "status", "state", "modeLabel", "joinOpensAt", "joinOpen", "joinLabel", "joinAs", "joinAdvice", "reminders"]],
  ["POST", /\/api\/v1\/live\/me\/classes\/[0-9a-f-]{36}\/join$/, ["url", "joinAs", "advice", "fallback"]],
  ["GET", /\/api\/v1\/live\/me\/recordings(\?|$)/, ["items"]],
  ];
function missing(body, keys) {
  const out = [];
  for (const k of keys) {
    let v = body; let skip = false;
    for (const part of k.split(".")) {
      if (Array.isArray(v) && /^\d+$/.test(part) && v.length === 0) { skip = true; break; }
      if (v == null || typeof v !== "object" || !(part in v)) { v = undefined; break; }
      v = v[part];
    }
    if (!skip && v === undefined) out.push(k);
  }
  return out;
}
let calls = []; const groupCalls = [];
function watch(ctx, who) {
  ctx.on("request", (req) => {
    const u = new URL(req.url());
    if (!u.hostname.endsWith("oyeksglobal.com") || !u.pathname.startsWith("/api/") || u.pathname.startsWith("/api/v1/dev/")) return;
    // (The sign-in handoff's one-time code, exchanged at once on a redirect like OAuth's, is the one allowed code in a URL.)
    if (u.pathname !== "/api/v1/auth/handoff" && /(^|[?&])(code|password|token|activationToken|resetToken)=/i.test(u.search)) calls.push({ who, problem: `a secret in the URL: ${u.pathname}${u.search}` });
    if (req.method() !== "GET" && ["fetch", "xhr"].includes(req.resourceType()) && !req.headers()["x-xsrf-token"]) calls.push({ who, problem: `${req.method()} ${u.pathname} has no CSRF header` });
  });
  ctx.on("response", (res) => {
    const req = res.request(); const u = new URL(res.url());
    if (!u.hostname.endsWith("oyeksglobal.com") || !u.pathname.startsWith("/api/") || u.pathname.startsWith("/api/v1/dev/")) return;
    const rec = { who, method: req.method(), path: u.pathname + u.search, status: res.status(), kind: req.resourceType() };
    calls.push(rec);
    if (!["fetch", "xhr"].includes(rec.kind)) return;
    rec.body = res.json().then((b) => {
      if (rec.status >= 400 && b && (typeof b.error !== "string" || typeof b.message !== "string")) rec.problem = `${rec.method} ${u.pathname} ${rec.status}: error body without {error, message}`;
      if (rec.status < 300) for (const [m, re, keys] of SHAPES) if ((m === "*" || m === rec.method) && re.test(u.pathname + u.search)) {
        const miss = missing(b, keys); if (miss.length) rec.problem = `${rec.method} ${u.pathname}: missing ${miss.join(", ")}`;
      }
    }).catch(() => {});
  });
}
// A body can stay pending forever when the page navigates away: wait at most 3 seconds.
async function settleCalls() { await Promise.race([Promise.all(calls.map((c) => c.body).filter(Boolean)), new Promise((r) => setTimeout(r, 3000))]); }
function apiProblems(title, allow) {
  const neg = /^Negative/.test(title);
  const out = [];
  for (const c of calls) {
    if (c.problem) out.push(c.problem);
    if (!c.status || c.status < 400) continue;
    const allowed = allow.includes(c.status) || allow.some((x) => x instanceof RegExp && x.test(`${c.status} ${c.method} ${c.path}`));
    if (c.status >= 500 && !allowed) { out.push(`${c.method} ${c.path} answered ${c.status}`); continue; }
    if (neg || allow.includes(c.status) || allow.some((x) => x instanceof RegExp && x.test(`${c.status} ${c.method} ${c.path}`))) continue;
    out.push(`${c.method} ${c.path} answered ${c.status}`);
  }
  const writes = calls.filter((c) => c.status && c.method !== "GET").map((c) => `${c.method} ${c.path}`);
  const dup = [...new Set(writes.filter((w, i) => writes.indexOf(w) !== i))];
  return { out: [...new Set(out)], dup };
}

// ---- checkpoint screenshots (viewport only), numbered in run order, in a fresh folder for this run ----
const SHOTS = `${homedir()}/Desktop/ODeL test screenshots/B4 end to end (${new Date().toISOString().slice(0, 10)})${ONLY.length ? ` - only ${ONLY.join(",")}` : ""}`;
rmSync(SHOTS, { recursive: true, force: true }); mkdirSync(SHOTS, { recursive: true });
let shots = 0;
let secretScreen = false; // a two-step set-up or backup-code screen is showing: no screenshot at all
async function shot(page, name) {
  if (secretScreen) return;
  shots += 1;
  const file = `${String(shots).padStart(3, "0")} ${name.replace(/[\/:*?"<>|]/g, "-").replace(/\s+/g, " ").slice(0, 90).trim()}.png`;
  await page.screenshot({ path: `${SHOTS}/${file}` }).catch(() => {});
}
/** Every screen and dialog: nothing scrolls sideways; an open dialog fits the window and its buttons are fully visible. */
async function layoutProblems(page) {
  return page.evaluate(() => {
    const out = [];
    const over = document.documentElement.scrollWidth - window.innerWidth;
    if (over > 0) out.push(`the page scrolls sideways by ${over}px`);
    const vis = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
    for (const d of [...document.querySelectorAll("dialog[open], [role=dialog]")].filter(vis)) {
      const r = d.getBoundingClientRect(); const name = (d.querySelector("h2,h1")?.textContent ?? "dialog").trim().slice(0, 50);
      // Text drawn on top of other text: every visible text run, compared with every other one in the dialog.
      const runs = [];
      const walker = document.createTreeWalker(d, NodeFilter.SHOW_TEXT);
      for (let t = walker.nextNode(); t; t = walker.nextNode()) {
        const text = t.textContent.trim(); const el = t.parentElement;
        if (!text || !el || el.closest("option, select, script, style")) continue;
        const range = document.createRange(); range.selectNodeContents(t);
        for (const tr of range.getClientRects()) {
          if (tr.width <= 2 || tr.height <= 2) continue; // screen-reader-only text
          let clipped = false;
          for (let a = el; a && a !== document.body; a = a.parentElement) {
            const cs = getComputedStyle(a);
            if (/(auto|hidden|scroll|clip)/.test(cs.overflow + cs.overflowY + cs.overflowX)) {
              const ar = a.getBoundingClientRect();
              if (tr.top < ar.top - 1 || tr.bottom > ar.bottom + 1 || tr.left < ar.left - 1 || tr.right > ar.right + 1) { clipped = true; break; }
            }
          }
          if (!clipped) runs.push({ text: text.slice(0, 40), el, r: tr });
        }
      }
      for (let i = 0; i < runs.length; i++) for (let j = i + 1; j < runs.length; j++) {
        const A = runs[i], B = runs[j];
        if (A.el === B.el) continue;
        const w = Math.min(A.r.right, B.r.right) - Math.max(A.r.left, B.r.left), h = Math.min(A.r.bottom, B.r.bottom) - Math.max(A.r.top, B.r.top);
        if (w > 3 && h > 3) { out.push(`in "${name}" the text "${A.text}" overlaps "${B.text}"`); i = runs.length; break; }
      }
      if (runs.some((x) => /^Loading/.test(x.text))) out.push(`LOADING in "${name}"`);
      if (r.top < -1 || r.bottom > window.innerHeight + 1 || r.left < -1 || r.right > window.innerWidth + 1) out.push(`"${name}" is ${Math.round(r.height)}px tall and does not fit the ${window.innerHeight}px window`);
      for (const btn of [...d.querySelectorAll("button, a[href]")].filter(vis)) {
        const b = btn.getBoundingClientRect(); const label = btn.textContent.trim().slice(0, 30);
        if (!label || btn.closest("[class*=overflow-y-auto], [class*=overflow-auto]")) continue; // inside a scrolling body: reachable by scrolling
        if (b.bottom > window.innerHeight + 1 || b.top < -1 || b.right > window.innerWidth + 1) out.push(`"${label}" in "${name}" is cut off`);
      }
    }
    return out;
  });
}

async function step(page, title, fn, { allow = [] } = {}) {
  n += 1; const id = String(n).padStart(3, "0");
  calls = [];
  try {
    let timer;
    await Promise.race([fn(), new Promise((_, rej) => { timer = setTimeout(() => rej(new Error("the step hung for 30 minutes")), 30 * 60_000); })]).finally(() => clearTimeout(timer));
    await page.waitForTimeout(1000); // let the person watching see the result
    let lay = await layoutProblems(page).catch(() => []);
    // A dialog may show "Loading…" for a moment; after 5 seconds it must have loaded.
    for (let t = 0; t < 5 && lay.some((x) => x.startsWith("LOADING")); t++) { await page.waitForTimeout(1000); lay = await layoutProblems(page).catch(() => []); }
    lay = lay.map((x) => (x.startsWith("LOADING") ? `"Loading…" still shows after 5 seconds ${x.slice(8)}` : x));
    if (lay.length) throw new Error(`Layout: ${lay.join(" | ")}`);
    await shot(page, title);
    await settleCalls();
    const { out, dup } = apiProblems(title, allow);
    groupCalls.push(...calls.filter((c) => c.status));
    if (dup.length) console.log(`      note: the same write sent twice in this step: ${dup.join("; ")}`);
    if (out.length) throw new Error(`API: ${out.join(" | ")}`);
    results.push({ id, title, ok: true });
    console.log(`  ✓ ${id} ${title}`);
  } catch (e) {
    groupCalls.push(...calls.filter((c) => c.status));
    const seen = await page.evaluate(() => ([...document.querySelectorAll("[role=dialog]")].filter((d) => d.getClientRects().length).pop()?.innerText ?? document.querySelector("main")?.innerText ?? document.body.innerText).replace(/\s+/g, " ").slice(0, 900)).catch(() => "");
    console.log(`      at ${page.url()}\n      page says: ${seen}`);
    await shot(page, `FAILED ${title}`);
    results.push({ id, title, ok: false, error: String(e.message).split("\n")[0] });
    console.log(`  ✗ ${id} ${title}\n      ${String(e.message).split("\n")[0]}`);
    throw e;
  }
}
function apiSummary() {
  if (!groupCalls.length) return;
  const by = {};
  for (const c of groupCalls) by[c.status] = (by[c.status] ?? 0) + 1;
  const errs = [...new Set(groupCalls.filter((c) => c.status >= 400).map((c) => `${c.status} ${c.method} ${c.path.split("?")[0]}`))];
  console.log(`    API: ${groupCalls.length} calls · ${Object.entries(by).map(([k, v]) => `${k}×${v}`).join(" ")}${errs.length ? ` · errors: ${errs.join("; ")}` : ""}`);
  groupCalls.length = 0;
}
async function group(letter, name, fn) {
  if (ONLY.length && !ONLY.includes(letter)) return;
  console.log(`\n${letter} · ${name}`);
  try { await fn(); } catch { console.log("    (rest of this group skipped)"); }
  apiSummary();
}

const browser = await chromium.launch({
  // Google Chrome itself: the bundled Chromium cannot play H.264/AAC, and the player must work in Chrome (hls.js).
  channel: "chrome", headless: false, slowMo: Number(process.env.SLOW ?? 600),
  // A 1440×900 window; the page gets what is left after the browser's own bars, so what you see is what is checked.
  args: ["--window-size=1440,900", `--host-resolver-rules=MAP odel-dev.oyeksglobal.com ${IP}, MAP odel-console-dev.oyeksglobal.com ${IP}, MAP *.odel-dev.oyeksglobal.com ${IP}`],
});
const desktop = { viewport: null, acceptDownloads: true };
// One window for the whole walkthrough: the console and the university keep their own cookies (per host), and people on the
// university's address take turns by signing out and in, as on a shared computer.
const ctx = await browser.newContext(desktop);
watch(ctx, "browser");
const p = await ctx.newPage();
p.setDefaultTimeout(30_000); p.setDefaultNavigationTimeout(45_000);
const s = p;
// A navigation that a sign-out redirect interrupts is tried once more.
{
  const goto = p.goto.bind(p);
  p.goto = async (url, opts) => {
    try { return await goto(url, opts); }
    catch (e) { if (!/ERR_ABORTED|interrupted by another navigation/.test(String(e))) throw e; await p.waitForTimeout(800); return goto(url, opts); }
  };
}
const base = await p.evaluate(() => ({ width: window.innerWidth, height: window.innerHeight }));
const desk = () => p.setViewportSize(base);
const phone = () => p.setViewportSize({ width: 390, height: 844 });

// ---- who is signed in on the university's address ----
let who = null;
async function leave() {
  if (!who) return;
  await p.goto(who.startsWith("student") ? `${UNI}/` : `${UNI}/staff`);
  await p.waitForLoadState("load"); await p.waitForTimeout(700);
  const btn = p.getByRole("button", { name: "Sign out" }).filter({ visible: true }).first();
  if (await btn.count()) {
    await btn.click(); await p.getByRole("dialog").getByRole("button", { name: "Sign out" }).click();
    await p.waitForURL(/sign-in/); await p.waitForLoadState("load"); await p.waitForTimeout(700);
  } else if (who.startsWith("student")) { // on a phone the student's Sign out is under More
    await p.goto(`${UNI}/more`); await p.getByRole("button", { name: "Sign out" }).first().click(); await p.getByRole("dialog").getByRole("button", { name: "Sign out" }).click(); await p.waitForURL(/sign-in/);
  }
  who = null;
}
async function staffIn(person) {
  if (who === person.key) return;
  await leave(); await desk();
  await p.goto(`${UNI}/staff/sign-in`); await google(p, person.pick);
  await p.waitForURL((u) => !u.pathname.startsWith("/api/"));
  if (/two-step/.test(p.url())) { await p.waitForLoadState("load"); await p.locator('input[inputmode="numeric"]').first().waitFor(); }
  if (/two-step/.test(p.url()) && (await p.getByText("1. Scan with your authenticator app").count())) { await setsUp(person); return; }
  if (/two-step/.test(p.url())) {
    await typeCode(p, person.secret ? await code(person.secret()) : DEV_CODE);
    if (person.trust) { const t = p.getByText("Trust this computer for 30 days"); if (await t.isVisible()) await t.click(); }
    await p.getByRole("button", { name: "Verify" }).click();
  }
  await p.waitForURL((u) => (u.pathname.startsWith("/staff") && !u.pathname.startsWith("/staff/sign-in")) || u.pathname.endsWith("/role"));
  if (p.url().includes("/role")) { await p.getByRole("button", { name: /Continue as/ }).first().click(); await p.waitForURL((u) => !u.pathname.startsWith("/staff/sign-in")); }
  who = person.key;
}

// ---- page helpers ----
async function typeCode(page, value) {
  await page.locator('input[inputmode="numeric"]').first().click();
  for (let i = 0; i < 6; i++) await page.keyboard.press("Backspace");
  await page.keyboard.type(value, { delay: 40 });
}
// Typed the way a person types (short values character by character); dates, files and long texts are filled at once.
{
  const proto = Object.getPrototypeOf(p.locator("body"));
  const fill = proto.fill;
  proto.fill = async function (value, opts) {
    const type = await this.evaluate((el) => (el.tagName === "TEXTAREA" ? "textarea" : el.type ?? "")).catch(() => "");
    if (value && value.length <= 60 && ["text", "email", "search", "password", "tel", "textarea", "number"].includes(type)) {
      await fill.call(this, "", opts);
      return this.pressSequentially(value, { delay: 40, ...(opts ?? {}) });
    }
    return fill.call(this, value, opts);
  };
}
async function google(page, who) {
  await page.getByText("Continue with university Google account").click();
  await page.waitForURL(/auth\/dev\/google/);
  if (who.includes("@")) { await page.fill("#email", who); await page.getByRole("button", { name: "Continue", exact: true }).click(); }
  else await page.getByRole("button", { name: new RegExp(who) }).click();
}
/**
 * A form dropdown (SelectField, InlineSelect: our own listbox, not the browser's popup): open the box and click the option
 * with this value, or whose text matches the RegExp. `label` is the field's label in `scope`, or the box itself.
 */
async function pickOption(scope, label, want, { exact = false } = {}) {
  const box = typeof label === "string" || label instanceof RegExp ? scope.getByLabel(label, { exact }) : label;
  await box.click();
  const list = box.page().getByRole("listbox");
  await (want instanceof RegExp ? list.getByRole("option", { name: want }) : list.locator(`[role="option"][data-value=${JSON.stringify(String(want))}]`)).first().click();
  await list.waitFor({ state: "hidden" });
}
/** Choose the option whose text matches (the box is the field's getByLabel). */
async function pick(box, re) {
  await pickOption(null, box, re);
}
/** A GET from inside the page (same origin, its cookies). */
const apiGet = (page, path) => page.evaluate(async (p) => { const r = await fetch(p); return { status: r.status, body: await r.json().catch(() => null) }; }, path);
async function noSideways(page) {
  await page.waitForLoadState("load"); await page.waitForTimeout(500);
  const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  if (over > 0) throw new Error(`the page scrolls sideways by ${over}px`);
}
const csvFile = (name, rows) => ({ name, mimeType: "text/csv", buffer: Buffer.from(rows.join("\n") + "\n") });

// ---- Wesley and the people of the story ----
const UNI = WESLEY;
const DOMAIN = "wesleyuni.edu.ng";
const NGOZI = { name: "Ngozi Adebayo", email: `ngozi.adebayo@${DOMAIN}` };
const ADMIN = { key: "admin", name: "Ngozi Adebayo", pick: NGOZI.email, trust: true };
const RUN = process.env.RUN ?? String(100 + (Math.floor(Date.now() / 60000) % 900));
// Adeola Okafor (registered for CSC 201) and Chidinma Suleiman (not paid, not registered: the refusals).
const STU = { key: "student:0153", matric: "WU/ODL/24/0153", first: "Adeola", surname: "Okafor", name: "Adeola Okafor", email: "adeola.okafor@wesley.test", password: ADEOLA_PASSWORD };
const CHI = { key: "student:0003", matric: "WU/ODL/24/0003", first: "Chidinma", surname: "Suleiman", name: "Chidinma Suleiman", email: "chidinma.suleiman3@wesley.test", password: process.env.ODEL_E2E_SECOND_STUDENT_PASSWORD ?? "" };
async function dialogOk(page, name) {
  await page.waitForTimeout(400);
  let lay = await layoutProblems(page).catch(() => []);
  for (let t = 0; t < 5 && lay.some((x) => x.startsWith("LOADING")); t++) { await page.waitForTimeout(1000); lay = await layoutProblems(page).catch(() => []); }
  lay = lay.map((x) => (x.startsWith("LOADING") ? `"Loading…" still shows after 5 seconds ${x.slice(8)}` : x));
  if (lay.length) throw new Error(`Layout: ${lay.join(" | ")}`);
  await shot(page, `Dialog - ${name}`);
}
/** Text of the main area, whitespace folded. */
const mainText = async (page = p) => (await page.locator("main").first().innerText().catch(() => "")).replace(/\s+/g, " ");
async function expectText(re, where = "main") {
  const t = where === "main" ? await mainText() : (await p.locator("body").innerText()).replace(/\s+/g, " ");
  if (!re.test(t)) throw new Error(`the page does not say ${re}: "${t.slice(0, 400)}"`);
}

// ---- the student ----
const pw = (label) => s.getByLabel(label, { exact: true });
async function studentSignIn(matric, password) {
  await s.getByLabel("Matric number or email").fill(matric); await pw("Password").fill(password); await s.getByRole("button", { name: "Sign in" }).click();
}
async function studentIn(stu = STU) {
  if (who === stu.key) return;
  await leave(); await s.goto(`${UNI}/sign-in`); await studentSignIn(stu.matric, stu.password);
  await s.waitForURL((u) => !u.pathname.startsWith("/sign-in")); await s.getByRole("heading", { name: /Your semester|Your courses appear/ }).first().waitFor();
  who = stu.key;
}
async function asStudent(stu = STU, title = `${stu.name} (${stu.matric}) signs in with matric number and password`) {
  if (who === stu.key) return;
  await step(s, title, async () => { await desk(); await studentIn(stu); });
}
const studentApi = (path) => apiGet(s, `/api/v1${path}`);
// ================================================================== B4 · people, titles, times
const BELLO = { key: "bello", name: "Dr Funmi Bello", email: `f.bello@${DOMAIN}`, pick: `f.bello@${DOMAIN}`, trust: false };
const OLA = { key: "ola", name: "Dr Kemi Ola", email: `k.ola@${DOMAIN}`, pick: `k.ola@${DOMAIN}`, trust: false };
const AKIN = { key: "director", name: "Prof. Olumide Akinwale", email: `o.akinwale@${DOMAIN}`, pick: `o.akinwale@${DOMAIN}`, trust: false };
CHI.password = process.env.ODEL_DEV_DEFAULT_PASSWORD ?? CHI.password;
/** First sign-in with two-step not set up yet: the set-up screen is never screenshotted and its secret is not kept (dev takes the dev code). */
async function setsUp(person) {
  secretScreen = true;
  try {
    await p.getByText("1. Scan with your authenticator app").waitFor();
    await typeCode(p, DEV_CODE); await p.getByRole("button", { name: "Turn on two-step sign-in" }).click();
    await p.getByRole("button", { name: /saved them/ }).click();
    await p.waitForURL((u) => u.pathname.startsWith("/staff") && !u.pathname.includes("sign-in") && !u.pathname.includes("two-step"));
  } catch (e) {
    await p.goto(`${UNI}/staff/sign-in`).catch(() => {}); secretScreen = false; throw e;
  }
  secretScreen = false;
  if (p.url().includes("/role")) { await p.getByRole("button", { name: /Continue as/ }).first().click(); await p.waitForURL((u) => !u.pathname.includes("/role")); }
  who = person.key;
}
async function asStaff(person) {
  if (who === person.key) return;
  await step(p, `${person.name} signs in: university Google (the dev stand-in), then the code`, () => staffIn(person));
}

const MEDIA = process.env.MEDIA ?? "";
if (!MEDIA) { console.error("Set MEDIA to the folder with \"CSC 201 office hour recording.mp4\" (a 20 s clip)."); process.exit(2); }
const CLIP = `${MEDIA}/CSC 201 office hour recording.mp4`;
const CLIP_TITLE = "CSC 201 office hour recording";

const KEEP = "Weekly Q&A"; // the one real-looking weekly class left in the owner's calendar
let keepMadeAt = 0; // when this run scheduled the Weekly Q&A (0: it was there from an earlier run)
const KEEP_NOTE = "Bring one question from this week's videos or exercises. We go through the hardest exercise together, then open questions.";
const JOIN_T = "Test – Join window check";
const ZOOM_T = "Test – Zoom office hour";
const SERIES_T = "Test – Move and cancel check";
const TEST_NOTE = "Test class from the live-class walkthrough. Please ignore it.";
const ZOOM_URL = "https://us06web.zoom.us/j/81234567890?pwd=TestOfficeHour1";

/** Lagos date and clock for an instant (Africa/Lagos is UTC+1, no summer time). */
const lagos = (ms = Date.now()) => { const d = new Date(ms + 3600_000).toISOString(); return { date: d.slice(0, 10), hhmm: d.slice(11, 16) }; };
/** The next 5-minute mark at least `min` minutes from now. */
const ahead = (min) => { const ms = Math.ceil((Date.now() + min * 60_000) / 300_000) * 300_000; return { ms, ...lagos(ms) }; };
const clock12 = (hhmm) => { const [h, m] = hhmm.split(":").map(Number); return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h >= 12 ? "pm" : "am"}`; };
const nextWeekday = (dow, from = lagos().date) => { for (let i = 1; i <= 7; i++) { const d = new Date(`${from}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + i); if (d.getUTCDay() === dow) return d.toISOString().slice(0, 10); } return null; };
const addDays = (date, n) => { const d = new Date(`${date}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const mondayOf = (date) => { const d = new Date(`${date}T12:00:00Z`); const k = (d.getUTCDay() + 6) % 7; return addDays(date, -k); };
const hhmmAt = (ms) => lagos(ms).hhmm;
const timeLabel = (ms, seconds = false) => { const [h, m] = hhmmAt(ms).split(":").map(Number); return `${h % 12 || 12}:${String(m).padStart(2, "0")}${seconds ? ":00" : ""} ${h >= 12 ? "PM" : "AM"}`; };

/** A JSON write from inside the page with its CSRF header (as the web app sends it). */
const apiSend = (page, method, path, body) => page.evaluate(async ([m, url, b]) => {
  const x = decodeURIComponent((document.cookie.match(/XSRF-TOKEN=([^;]+)/) ?? [])[1] ?? "");
  const r = await fetch(url, { method: m, headers: { "Content-Type": "application/json", "X-XSRF-TOKEN": x }, body: b == null ? undefined : JSON.stringify(b) });
  return { status: r.status, body: await r.json().catch(() => null) };
}, [method, `/api/v1${path}`, body]);
const LV = (path) => apiGet(p, `/api/v1/live${path}`);
async function staffClasses() {
  const up = (await LV("/classes?tab=upcoming")).body?.items ?? []; const past = (await LV("/classes?tab=past")).body?.items ?? [];
  return [...up, ...past];
}
const titled = async (title) => (await staffClasses()).filter((c) => c.title === title).sort((x, y) => x.startsAt.localeCompare(y.startsAt));
const classById = async (id) => (await LV(`/classes/${id}`)).body;
const stuClass = async (id) => (await studentApi(`/live/me/classes/${id}`)).body;
/** Waits while the person watching sees the page; moves the mouse now and then so no idle sign-out starts. */
async function idle(ms, label) {
  const end = Date.now() + ms; let k = 0;
  if (label) console.log(`      waiting ${Math.round(ms / 60000)} min: ${label}`);
  while (Date.now() < end) { await p.mouse.move(300 + (k % 5) * 40, 300 + (k % 3) * 30); k++; await p.waitForTimeout(Math.min(20_000, end - Date.now())); }
}
/** After a long wait the staff session may have ended (30 idle minutes): sign in again if the page went to sign-in. */
async function relogin(person) {
  await p.reload().catch(() => {}); await p.waitForLoadState("load");
  if (/sign-in/.test(p.url()) || (await apiGet(p, "/api/v1/live/google")).status === 401) { who = null; await asStaff(person); }
}
async function bellHas(re) {
  await s.goto(`${UNI}/`); const bell = s.getByRole("button", { name: /^Notifications/ }).filter({ visible: true }).first();
  for (let i = 0; i < 10 && !/unread/.test((await bell.getAttribute("aria-label")) ?? ""); i++) await s.waitForTimeout(500);
  console.log(`      bell: ${await bell.getAttribute("aria-label")}`);
  await bell.click(); const item = s.getByRole("link", { name: re }).first();
  // The bell lists the newest 20; older notices come with "Show older notifications" (a long test day leaves many).
  for (let i = 0; i < 10 && !(await item.isVisible().catch(() => false)); i++) {
    const older = s.getByRole("button", { name: "Show older notifications" });
    if (!(await older.isVisible().catch(() => false))) { await s.waitForTimeout(800); continue; }
    await older.click(); await s.waitForTimeout(900);
  }
  await item.scrollIntoViewIfNeeded().catch(() => {}); await item.waitFor({ timeout: 15_000 });
  return item;
}

// ---- the schedule sheet (LC-02)
const sheet = () => p.getByRole("dialog", { name: "Schedule a live class" });
async function openSchedule() {
  await p.goto(`${UNI}/staff/live-classes`); await p.getByRole("heading", { name: "Live classes" }).first().waitFor();
  await p.getByRole("button", { name: "Schedule a class" }).first().click(); await sheet().waitFor(); await p.waitForTimeout(500);
  return sheet();
}
async function setSwitch(dlg, label, on) {
  const sw = dlg.getByRole("switch", { name: new RegExp(label) });
  if ((await sw.isChecked()) !== on) await dlg.getByText(label, { exact: true }).click();
  if ((await sw.isChecked()) !== on) throw new Error(`the switch "${label}" did not turn ${on ? "on" : "off"}`);
}
async function fillSchedule(dlg, o) {
  if (o.course) await pick(dlg.getByLabel("Course"), o.course);
  await dlg.getByLabel("Title students will see").fill(o.title);
  await dlg.getByLabel("Date", { exact: true }).fill(o.date);
  await dlg.getByLabel("Starts", { exact: true }).fill(o.start);
  await pickOption(dlg, "Length", String(o.length), { exact: true });
  await setSwitch(dlg, "Repeat every week", !!o.until);
  if (o.until) await dlg.getByLabel("Until", { exact: true }).fill(o.until);
  if (o.note != null) await dlg.getByLabel("Note to students (optional)").fill(o.note);
  if (o.link != null) { await dlg.getByText("Paste a meeting link", { exact: true }).click(); await dlg.getByLabel("Meeting link", { exact: true }).fill(o.link); }
}
/** Submits the sheet and lands on the new class's page; returns the class id and the banner. */
async function submitSchedule(dlg, button) {
  await dlg.getByRole("button", { name: button }).click();
  await p.waitForURL(/\/staff\/live-classes\/[0-9a-f-]{36}\?done=/, { timeout: 60_000 });
  const id = p.url().match(/live-classes\/([0-9a-f-]{36})/)[1];
  const banner = decodeURIComponent(p.url().split("done=")[1]).replace(/\+/g, " ");
  await p.getByRole("heading", { level: 1 }).first().waitFor();
  return { id, banner };
}
const MEET_URL = /^https:\/\/meet\.google\.com\/[a-z]{3}-[a-z]{4}-[a-z]{3}$/;

// ---- participant lists (the CSVs a lecturer exports from Meet or Zoom after class), written for the class's real times
function meetCsv(c) {
  const S = Date.parse(c.startsAt), t = (min) => timeLabel(S + min * 60_000, true);
  return csvFile(`CSC 201 ${c.date} - Meet attendance.csv`, [
    "First name,Last name,Email,Duration,Time joined,Time exited",
    `Funmi,Bello,,1 hr 3 min,${t(-3)},${t(60)}`,
    `Adeola,Okafor 24/0153,,45 min,${t(-2)},${t(43)}`,
    `Tolu,Bankole 24/8501,,20 min,${t(5)},${t(25)}`,
    `Ese,(phone),,38 min,${t(4)},${t(42)}`,
    `Mummy's,phone,,25 min,${t(10)},${t(35)}`,
  ]);
}
function zoomCsv(c) {
  const S = Date.parse(c.startsAt);
  const d = (min) => { const x = lagos(S + min * 60_000); const [y, mo, da] = x.date.split("-"); return `${mo}/${da}/${y} ${timeLabel(S + min * 60_000, true)}`; };
  return csvFile(`zoom_participants_${c.date}.csv`, [
    "Name (Original Name),User Email,Join Time,Leave Time,Duration (Minutes),Guest",
    `Dr Funmi Bello,${BELLO.email},${d(-4)},${d(31)},35,No`,
    `Tolu Bankole 24/8501,,${d(0)},${d(18)},18,Yes`,
    `Tolu Bankole 24/8501,,${d(19)},${d(31)},12,Yes`,
    `Tolu Bankole 24/8501 (phone),,${d(10)},${d(15)},5,Yes`,
    `Eseosa Edet 24/0009,,${d(2)},${d(24)},22,Yes`,
    `Big Brother,,${d(3)},${d(30)},27,Yes`,
  ]);
}

const browserCtx = ctx;
await browserCtx.grantPermissions(["clipboard-read", "clipboard-write"], { origin: UNI }).catch(() => {});
p.on("framenavigated", (f) => { if (f === p.mainFrame() && process.env.NAVLOG) console.log(`      [nav] ${f.url()}`); });
const clipboard = () => p.evaluate(() => navigator.clipboard.readText()).catch(() => "");
const T = (path) => apiGet(p, `/api/v1${path}`);
/** A download from a link or button: its file name, size and bytes. */
async function download(page, locator) {
  const [d] = await Promise.all([page.waitForEvent("download", { timeout: 30_000 }), locator.click()]);
  const buf = readFileSync(await d.path());
  return { name: d.suggestedFilename(), size: buf.length, buf };
}

// ================================================================== A · Dr Bello schedules (LC-01, LC-02b, LC-02, LC-02c, LC-03)
await group("A", "Dr Funmi Bello: Live classes and her Google card; the weekly CSC 201 Q&A with the live date count; a clash → Use …; the class page; a Meet class and a Zoom class for later", async () => {
  await asStaff(BELLO);
  await step(p, "Live classes (LC-01): the menu, title, semester line, Upcoming / Past / Attendance by student; Google Meet card Connected (LC-02b)", async () => {
    await p.getByRole("link", { name: "Live classes" }).first().click(); await p.waitForURL(/\/staff\/live-classes$/);
    await p.getByRole("heading", { name: "Live classes" }).first().waitFor();
    const t = await mainText(); console.log(`      LC-01: ${t.slice(0, 420)}`);
    for (const re of [/2026\/2027 · 1st semester/, /Upcoming \(\d+\)/, /Past \(\d+\)/, /Attendance by student/, /Google Meet/, /Connected/, /Meet links are created in \S+@gmail\.com's Google Calendar/, /personal Gmail account, upload the recording by hand/]) if (!re.test(t)) throw new Error(`the page does not say ${re}`);
    const g = (await LV("/google")).body; if (g.status !== "CONNECTED" || g.mode !== "google") throw new Error(`Google is ${g.mode} ${g.status}`);
  });
  const sem = (await LV("/courses")).body.semester;
  const keepers = (await titled(KEEP)).filter((c) => c.status === "SCHEDULED" && c.state !== "ENDED");
  const firstThu = nextWeekday(4);
  const lastThu = (() => { let d = sem.endsOn; while (new Date(`${d}T12:00:00Z`).getUTCDay() !== 4) d = addDays(d, -1); return d; })();
  const weeks = Math.round((Date.parse(lastThu) - Date.parse(firstThu)) / (7 * 86400_000)) + 1;
  let keepId = keepers[0]?.id;
  if (!keepId) {
    await step(p, "Schedule a class: the side sheet (LC-02) fits, with Course \"CSC 201 · 3 students\", Lagos time, Repeat every week, Meeting, Tell students", async () => {
      const dlg = await openSchedule(); await dialogOk(p, "Schedule a live class (empty)");
      const t = (await dlg.innerText()).replace(/\s+/g, " ");
      for (const re of [/CSC 201 · \d+ students/, /Title students will see/, /Lagos time/, /Repeat every week/, /Google Meet · we create the link/, /Paste a meeting link/, /Tell students now by push and email/, /reminders go 1 day and 30 minutes before/]) if (!re.test(t)) throw new Error(`the sheet does not say ${re}`);
    });
    await step(p, `"${KEEP}", Thursday ${firstThu} 6:00 pm, 1 hour, weekly until ${sem.endsOn}: the dates are counted as she types (${weeks} classes)`, async () => {
      const dlg = sheet();
      await fillSchedule(dlg, { title: KEEP, date: firstThu, start: "18:00", length: 60, until: sem.endsOn, note: KEEP_NOTE });
      await dlg.getByRole("button", { name: `Schedule ${weeks} classes` }).waitFor({ timeout: 15_000 });
      const t = (await dlg.innerText()).replace(/\s+/g, " "); const line = t.match(/\d+ classes · 6:00 pm · first [^·]+ · last [A-Za-z]{3} \d+ [A-Za-z]{3}/)?.[0]; console.log(`      preview: ${line} | until hint: ${t.match(/\d+ \w{3} · \d+ classes/)?.[0]}`);
      if (!line) throw new Error("no summary of the dates");
      if (!new RegExp(`· ${weeks} classes`).test(t)) throw new Error("the Until hint does not count the classes");
      await dialogOk(p, "Schedule - weekly Q&A, dates counted");
      await setSwitch(dlg, "Repeat every week", false); await dlg.getByRole("button", { name: "Schedule class", exact: true }).waitFor({ timeout: 10_000 });
      await setSwitch(dlg, "Repeat every week", true); await dlg.getByLabel("Until", { exact: true }).fill(sem.endsOn);
      await dlg.getByRole("button", { name: `Schedule ${weeks} classes` }).waitFor({ timeout: 10_000 });
    });
    await step(p, `Schedule ${weeks} classes → the class page opens: "${weeks} classes scheduled · n students told"`, async () => {
      keepMadeAt = Date.now() - 60_000;
      const r = await submitSchedule(sheet(), `Schedule ${weeks} classes`); keepId = r.id; console.log(`      ${r.banner}`);
      if (!new RegExp(`^${weeks} classes scheduled · \\d+ students told$`).test(r.banner)) throw new Error(`the banner says "${r.banner}"`);
      await p.getByText(r.banner).first().waitFor();
    });
  }
  await step(p, `The class page (LC-03): Starts in …, Thu · 6:00–7:00 pm · Lagos time · weekly, class 1 of ${weeks}; the Meet link with Copy, open access, students told, reminders`, async () => {
    if (!p.url().includes(keepId)) await p.goto(`${UNI}/staff/live-classes/${keepId}`);
    await p.getByRole("heading", { name: `CSC 201 · ${KEEP}` }).waitFor();
    const c = await classById(keepId); const t = await mainText(); console.log(`      LC-03: ${t.slice(0, 700)}`);
    if (!MEET_URL.test(c.joinUrl ?? "")) throw new Error(`the Meet link is ${c.joinUrl}`);
    if (c.access !== "OPEN") throw new Error(`Google gave ${c.access} access, not OPEN`);
    for (const re of [/Starts in/, new RegExp(`Thu \\d+ \\w{3} · 6:00–7:00 pm · Lagos time · weekly, class 1 of ${weeks}`), /Open access: students join straight away/, /Press Record when you start/, /join as "Name 24\/0153"/, /Told .* · push and email/, /1 day before/, /30 minutes before/, /Queued/, /NOTE TO STUDENTS/]) if (!re.test(t)) throw new Error(`the page does not say ${re}`);
    for (const b of ["Edit", "Move", "Cancel class"]) await p.getByRole("button", { name: b, exact: true }).waitFor();
    await p.locator(`main a[href="${c.joinUrl}"]`).first().waitFor();
    await p.getByRole("button", { name: "Copy", exact: true }).first().click(); await p.getByText("Copied").first().waitFor();
    const clip = await clipboard(); console.log(`      copied: ${clip}`); if (clip && clip !== c.joinUrl) throw new Error(`Copy put "${clip}" on the clipboard`);
  });
  await step(p, "Clash (LC-02c): another class on the first Thursday at 6:00 pm → the amber box under the time names the Weekly Q&A and offers Use …; pressing it moves the time and the box goes; nothing saved", async () => {
    const dlg = await openSchedule();
    await fillSchedule(dlg, { title: "Test – clash check", date: firstThu, start: "18:00", length: 30 });
    const box = dlg.getByRole("alert").filter({ hasText: "This time clashes with another class" }); await box.waitFor({ timeout: 15_000 });
    const bt = (await box.innerText()).replace(/\s+/g, " "); console.log(`      clash: ${bt}`);
    if (!/This time clashes with another class/.test(bt) || !/CSC 201 · Weekly Q&A/.test(bt)) throw new Error("the box does not name the clash");
    await dialogOk(p, "Schedule - clash with the Weekly Q&A");
    const use = box.getByRole("button", { name: /^Use / }); const label = await use.innerText(); await use.click();
    await p.waitForTimeout(1500); const now = await dlg.getByLabel("Starts", { exact: true }).inputValue(); console.log(`      ${label.trim()} → Starts ${now}`);
    if (now === "18:00") throw new Error("the time did not change");
    if (await dlg.getByRole("alert").filter({ hasText: /clashes with/ }).count()) throw new Error("the clash box is still there after Use");
    await dlg.getByRole("button", { name: "Cancel", exact: true }).click(); await dlg.waitFor({ state: "detached" });
    if ((await titled("Test – clash check")).length) throw new Error("a clash-check class was saved");
  });
  // Two classes for the later groups (each only if none is still to come): a pasted Zoom link ~12 minutes ahead (30 min, for the
  // participant CSV and the hand-uploaded recording) and a Google Meet class after it (1 hour, for the 30-minute reminder and Join).
  const zoomOpen = (await titled(ZOOM_T)).find((c) => c.state !== "ENDED" && c.status === "SCHEDULED");
  const joinOpen = (await titled(JOIN_T)).find((c) => c.state !== "ENDED" && c.status === "SCHEDULED");
  if (!zoomOpen && !joinOpen) {
    const z = ahead(12);
    await step(p, `Negative - Paste a meeting link without https:// → "Paste the full meeting link, starting with https://"`, async () => {
      const dlg = await openSchedule();
      await fillSchedule(dlg, { title: ZOOM_T, date: z.date, start: z.hhmm, length: 30, note: TEST_NOTE, link: "us06web.zoom.us/j/81234567890" });
      await dlg.getByRole("button", { name: "Schedule class", exact: true }).click();
      await dlg.getByText(/Paste the full meeting link, starting with https:\/\//).first().waitFor(); await dialogOk(p, "Pasted link without https");
    }, { allow: [400] });
    await step(p, `A pasted Zoom link: the hint names the service; "${ZOOM_T}" today ${clock12(z.hhmm)}, 30 min → the class says "Zoom link pasted by Dr Funmi Bello"`, async () => {
      const dlg = sheet(); await dlg.getByLabel("Meeting link", { exact: true }).fill(ZOOM_URL);
      await dlg.getByText("Zoom link · students get it only inside the join window").waitFor();
      const r = await submitSchedule(dlg, "Schedule class"); console.log(`      ${r.banner}`);
      await expectText(/Zoom link pasted by Dr Funmi Bello/); await expectText(/upload the participant list \(CSV\)/);
    });
    const m = ahead(Math.max(40, (z.ms + 35 * 60_000 - Date.now()) / 60_000));
    await step(p, `A Google Meet class for the Join window: "${JOIN_T}" today ${clock12(m.hhmm)}, 1 hour: the day-before reminder is skipped with why, the 30-minute one queued`, async () => {
      const dlg = await openSchedule();
      await fillSchedule(dlg, { title: JOIN_T, date: m.date, start: m.hhmm, length: 60, note: TEST_NOTE });
      const r = await submitSchedule(dlg, "Schedule class"); console.log(`      ${r.banner}`);
      const c = await classById(r.id); console.log(`      reminders: ${c.reminders.dayBefore} (${c.reminders.dayBeforeNote}) · ${c.reminders.soon} at ${c.reminders.soonAt}`);
      if (c.reminders.dayBefore !== "SKIPPED" || !/less than 24 hours ahead/.test(c.reminders.dayBeforeNote ?? "")) throw new Error("the day-before reminder is not skipped with its reason");
      if (c.reminders.soon !== "DUE") throw new Error(`the 30-minute reminder is ${c.reminders.soon}`);
      if (!MEET_URL.test(c.joinUrl ?? "") || c.access !== "OPEN") throw new Error(`link ${c.joinUrl} access ${c.access}`);
      await expectText(/Skipped: the class was scheduled less than 24 hours ahead/);
    });
  }
});

// ================================================================== B · Adeola before the class (C-01, C-01b, C-07, C-02, bell, email)
await group("B", "Adeola before class: this week (C-01), all classes (C-01b), Home's next class (C-07), the class page with Join off and a countdown (C-02), the bell and the email", async () => {
  const t0 = Date.now() - 3 * 3600_000;
  await asStudent();
  await step(s, "Live classes (C-01 This week): the week with ‹ ›, today highlighted, today's classes with course, title and time", async () => {
    await s.getByRole("link", { name: "Live classes" }).filter({ visible: true }).first().click(); await s.waitForURL(/\/live-classes$/);
    await s.getByRole("heading", { name: "Live classes" }).first().waitFor();
    const t = await mainText(s); console.log(`      C-01: ${t.slice(0, 500)}`);
    for (const re of [/This week · /, /TODAY · /, /Join from here 10 minutes before the start/]) if (!re.test(t)) throw new Error(`the page does not say ${re}`);
    const today = (await studentApi("/live/me/classes")).body.items.filter((c) => c.date === lagos().date && c.status === "SCHEDULED");
    for (const c of today) await s.getByRole("link", { name: new RegExp(c.title.replace(/[–()&]/g, ".")) }).first().waitFor();
  });
  await step(s, `Next week › : the ${KEEP} on Thursday at 6:00 pm, and Today brings her back`, async () => {
    await s.getByRole("link", { name: "Next week" }).click(); await s.waitForURL(/from=/);
    await s.getByRole("listitem", { name: /^THU \d+$/ }).getByText(KEEP).waitFor();
    await s.getByRole("link", { name: "Today", exact: true }).click(); await s.waitForURL(/\/live-classes$/);
  });
  await step(s, "See all classes (C-01b): Upcoming, soonest first, each with Open", async () => {
    await s.getByRole("link", { name: /See all classes/ }).click(); await s.waitForURL(/tab=all/);
    const t = await mainText(s); console.log(`      C-01b: ${t.slice(0, 400)}`); if (!t.includes(KEEP)) throw new Error("the Weekly Q&A is not listed");
  });
  await step(s, "Home (C-07): the next live class card with its time and lecturer", async () => {
    await s.goto(`${UNI}/`); await s.getByText(/Next live class|Starting soon|Live now/).first().waitFor();
    const sum = (await studentApi("/live/me/summary")).body; console.log(`      summary: next=${sum.next?.title} ${sum.next?.whenLabel} · live=${sum.liveNow?.title ?? "-"} · missed=${sum.missed?.title ?? "-"}`);
    await s.getByText(`CSC 201 · ${(sum.liveNow ?? sum.next).title}`).first().waitFor();
  });
  // Not yet in its Join window: today's Meet test class, else the first Weekly Q&A.
  const join = (await studentApi(`/live/me/classes?from=${lagos().date}&to=${lagos().date}`)).body.items.find((c) => c.title === JOIN_T && c.state === "UPCOMING")
    ?? (await studentApi(`/live/me/classes?from=${nextWeekday(1)}&to=${addDays(nextWeekday(1), 6)}`)).body.items.find((c) => c.title === KEEP && c.state === "UPCOMING");
  if (join && join.state === "UPCOMING") {
    await step(s, `The class page (C-02): the day, title, course, lecturer, time in Lagos time, Google Meet; Join is off ("${join.joinLabel}") with a countdown; Good to know`, async () => {
      await s.goto(`${UNI}/live-classes/${join.id}`); await s.getByRole("heading", { name: join.title }).waitFor();
      const t = await mainText(s); console.log(`      C-02: ${t.slice(0, 800)}`);
      for (const re of [/SUNDAY|MONDAY|TUESDAY|WEDNESDAY|THURSDAY|FRIDAY|SATURDAY/, /CSC 201 · Data Structures · Dr Funmi Bello/, /\(1 hour\) · Lagos time/, /Google Meet/, /Join opens at \d+:\d\d (am|pm)/, /Starts in \d+ (min|hours?|days?)/, /Adeola Okafor 24\/0153/, /Stay 30 minutes or more/, /About 150 MB an hour/, /Reminders/, /The meeting does not open\?/]) if (!re.test(t)) throw new Error(`the page does not say ${re}`);
      if (await s.getByRole("button", { name: "Join class" }).count()) throw new Error("Join is on before the window");
      const html = await s.content(); const c = await stuClass(join.id); if (/meet\.google\.com\/[a-z]{3}-/.test(html) || "joinUrl" in c || "url" in c) throw new Error("the meeting link is on the page before the window");
    });
    await step(s, "Negative - Join before the window, straight to the API: 409 \"Join opens at …, 10 minutes before the class.\"", async () => {
      const r = await apiSend(s, "POST", `/live/me/classes/${join.id}/join`); console.log(`      ${r.status} ${r.body?.error}: ${r.body?.message}`);
      if (r.status !== 409 || r.body?.error !== "not_open_yet" || !/10 minutes before the class/.test(r.body?.message ?? "")) throw new Error(`answered ${r.status} ${JSON.stringify(r.body)}`);
    });
  }
  await step(s, "The Weekly Q&A as Adeola sees it: Join opens 10 minutes before, Dr Bello's note under FROM DR BELLO", async () => {
    const k = (await studentApi(`/live/me/classes?from=${nextWeekday(1)}&to=${addDays(nextWeekday(1), 6)}`)).body.items.find((c) => c.title === KEEP);
    await s.goto(`${UNI}/live-classes/${k.id}`); await s.getByRole("heading", { name: KEEP }).waitFor();
    await expectText(/FROM DR BELLO/); await expectText(/Join opens at 5:50 pm/); await s.getByText(KEEP_NOTE).waitFor();
  });
  await step(s, "Adeola's bell: \"New live class · CSC 201\" for the Weekly Q&A; choosing it opens the class page", async () => {
    const item = await bellHas(/New live class · CSC 201.*Weekly Q&A/); await shot(s, "Bell - new live class");
    await item.click(); await s.waitForURL(/\/live-classes\/[0-9a-f-]{36}/); await s.getByRole("heading", { name: KEEP }).waitFor();
  });
  // The email goes once, when the series is scheduled: look for it since this run made it, else anywhere in the log (an earlier run made it).
  await step(s, `The dev email log: "New live class: CSC 201 · Weekly Q&A, Thu …" with the dates and how to join${keepMadeAt ? "" : " (sent when an earlier run scheduled it)"}`, async () => {
    const m = await waitEmail(STU.email, keepMadeAt || 0, (e) => /^New live class: CSC 201 · Weekly Q&A/.test(e.subject ?? ""), { timeout: keepMadeAt ? 60_000 : 5_000 })
      .catch(async (e) => {
        if (keepMadeAt) throw e;
        // The log keeps an address's newest 20 emails only: then check this run's own "New live class" email the same way.
        console.log("      the Weekly Q&A email has left the log (newest 20 only); checking this run's newest \"New live class\" email instead");
        return waitEmail(STU.email, t0, (x) => /^New live class: CSC 201 · /.test(x.subject ?? ""), { timeout: 5_000 });
      });
    console.log(`      email: ${m.status} · ${m.subject}\n      ${m.body.replace(/\s+/g, " ").slice(0, 400)}`);
    if (m.status === "FAILED") throw new Error("the email failed");
    if ((/Weekly Q&A/.test(m.subject) && !/Weekly until/.test(m.body)) || !/24\/0153/.test(m.body) || !/\/live-classes\/[0-9a-f-]{36}/.test(m.body)) throw new Error("the email misses the series, the join name or the link");
  });
});

// ================================================================== O · other roles: the ODeL admin schedules with the lecturer's Google; the director reads only
const seriesDay = nextWeekday(2); // the next Tuesday
await group("O", "Mrs Ngozi Adebayo (ODeL admin) schedules a CSC 201 test series on Dr Bello's Google and sees attendance; Prof. Akinwale (director) reads only", async () => {
  await asStaff(ADMIN);
  await step(p, "Live classes as the ODeL admin: every course, \"Scheduling for a course\" instead of a Google card, Schedule a class", async () => {
    await p.goto(`${UNI}/staff/live-classes`); await p.getByRole("heading", { name: "Live classes" }).first().waitFor();
    const t = await mainText(); console.log(`      admin LC-01: ${t.slice(0, 400)}`);
    for (const re of [/Scheduling for a course/, /uses the course lecturer's connected Google account/, /Weekly Q&A/]) if (!re.test(t)) throw new Error(`the page does not say ${re}`);
    if (/Meet links are created in/.test(t)) throw new Error("the admin sees a Google card");
  });
  await step(p, "The admin's schedule sheet starts on Google Meet (the course lecturer's Google), with the hint \"Uses Dr Funmi Bello's connected Google account.\"", async () => {
    const dlg = await openSchedule(); await pick(dlg.getByLabel("Course"), /^CSC 201 /);
    if (!(await dlg.getByRole("radio", { name: /Google Meet · we create the link/ }).isChecked())) throw new Error("Google Meet is not chosen");
    if (await dlg.getByLabel("Meeting link", { exact: true }).count()) throw new Error("the pasted-link field shows");
    await dlg.getByText("Uses Dr Funmi Bello's connected Google account.").waitFor(); await dialogOk(p, "Admin schedule sheet - Meet by default");
    await dlg.getByRole("button", { name: "Cancel", exact: true }).click();
  });
  // The last run's clean-up cancelled its series: only a series still on counts.
  if (!(await titled(SERIES_T)).some((c) => c.status === "SCHEDULED" && c.state !== "ENDED")) {
    await step(p, `Ngozi schedules "${SERIES_T}" for CSC 201: Tuesday ${seriesDay} 4:00 pm, 30 min, weekly for 2 weeks; Google Meet "Uses Dr Funmi Bello's connected Google account."`, async () => {
      const dlg = await openSchedule();
      await fillSchedule(dlg, { course: /^CSC 201 /, title: SERIES_T, date: seriesDay, start: "16:00", length: 30, until: addDays(seriesDay, 7), note: TEST_NOTE });
      await dlg.getByText("Uses Dr Funmi Bello's connected Google account.").waitFor();
      await dlg.getByRole("button", { name: "Schedule 2 classes" }).waitFor({ timeout: 15_000 }); await dialogOk(p, "Admin schedules with the lecturer's Google");
      const r = await submitSchedule(dlg, "Schedule 2 classes"); console.log(`      ${r.banner}`);
      const c = await classById(r.id); if (!MEET_URL.test(c.joinUrl ?? "")) throw new Error(`no Meet link: ${c.linkStatus} ${c.linkError}`);
      console.log(`      ${c.modeLabel} · ${c.joinUrl} · access ${c.access}`);
    });
  }
  await step(p, "Ngozi opens a past class's attendance (LC-06): the rule line, the chips and the rows", async () => {
    const past = (await LV("/classes?tab=past")).body.items.find((c) => c.attendance?.status === "READY") ?? (await LV("/classes?tab=past")).body.items[0];
    if (!past) throw new Error("no past class");
    await p.goto(`${UNI}/staff/live-classes/${past.id}/attendance`); await p.getByRole("heading", { name: /^Attendance · CSC 201/ }).waitFor();
    const t = await mainText(); console.log(`      ${t.slice(0, 300)}`); if (!/Present = 30 minutes or more/.test(t)) throw new Error("no rule line");
  });
  await asStaff(AKIN);
  await step(p, "The director's Live classes: the list and the class page read only (no Schedule, no Edit / Move / Cancel)", async () => {
    await p.goto(`${UNI}/staff/live-classes`); await p.getByRole("heading", { name: "Live classes" }).first().waitFor();
    if (await p.getByRole("button", { name: "Schedule a class" }).count()) throw new Error("the director can schedule");
    const k = (await titled(KEEP)).find((c) => c.status === "SCHEDULED");
    await p.goto(`${UNI}/staff/live-classes/${k.id}`); await p.getByRole("heading", { name: `CSC 201 · ${KEEP}` }).waitFor();
    for (const b of ["Edit", "Move", "Cancel class"]) if (await p.getByRole("button", { name: b, exact: true }).count()) throw new Error(`the director sees ${b}`);
  });
  await step(p, "Negative - the director changes a class through the API: 403 \"You can view this class but not change it …\"", async () => {
    const k = (await titled(KEEP)).find((c) => c.status === "SCHEDULED");
    const r = await apiSend(p, "PATCH", `/live/classes/${k.id}`, { scope: "THIS", title: "Hacked", note: null, notifyStudents: false }); console.log(`      ${r.status} ${r.body?.error}: ${r.body?.message}`);
    if (r.status !== 403 || r.body?.error !== "read_only" || !/You can view this class but not change it/.test(r.body?.message ?? "")) throw new Error(`answered ${r.status} ${JSON.stringify(r.body)}`);
  });
});

// ================================================================== X · move and cancel (LC-04, LC-03c, E-18, LC-02d, cancel E-17, put back LC-03d)
await group("X", "Dr Bello moves the test class to another day (Adeola is told at once, C-01 and E-18 follow), edits the note, cancels the next with a message (E-17) and puts it back on (LC-03d)", async () => {
  const t0 = Date.now();
  await asStaff(BELLO);
  const onNow = async () => { const on = (await titled(SERIES_T)).filter((c) => c.status === "SCHEDULED" && c.state !== "ENDED"); return on.length ? (await titled(SERIES_T)).filter((c) => c.seriesId === on[on.length - 1].seriesId && c.state !== "ENDED") : []; };
  let ser = await onNow();
  if (ser.length < 2) {
    await step(p, `No test series yet: Dr Bello schedules "${SERIES_T}" (Tuesday ${seriesDay} 4:00 pm, 2 weeks)`, async () => {
      const dlg = await openSchedule(); await fillSchedule(dlg, { title: SERIES_T, date: seriesDay, start: "16:00", length: 30, until: addDays(seriesDay, 7), note: TEST_NOTE });
      await submitSchedule(dlg, "Schedule 2 classes");
    });
    ser = await onNow();
  }
  const [c1, c2] = ser;
  const toFri = new Date(`${c1.date}T12:00:00Z`).getUTCDay() !== 5;
  const target = toFri ? addDays(mondayOf(c1.date), 4) : addDays(mondayOf(c1.date), 3); // Friday (or back to Thursday on a re-run)
  const dayName = toFri ? "Friday" : "Thursday";
  const MOVE_MSG = `The faculty board meets on ${toFri ? "Tuesday" : "Friday"} afternoon, so this week's class moves to ${dayName}. Same Meet link.`;
  await step(p, `Move (LC-04): This class only → ${dayName} ${target} 4:00 pm with a message → "Class moved · n students told"; the page shows Moved from … (LC-03c)`, async () => {
    await p.goto(`${UNI}/staff/live-classes/${c1.id}`); await p.getByRole("button", { name: "Move", exact: true }).click();
    const dlg = p.getByRole("dialog", { name: "Move class" }); await dlg.waitFor();
    await dlg.getByText("This class only", { exact: true }).click();
    await dlg.getByText(/^This and the 1 later class \(2\)$/).waitFor();
    await dlg.getByLabel("New date").fill(target); await dlg.getByLabel("Message to students").fill(MOVE_MSG);
    await dialogOk(p, "Move class");
    await dlg.getByRole("button", { name: "Move and tell students" }).click(); await p.waitForURL(/done=/);
    const banner = decodeURIComponent(p.url().split("done=")[1]); console.log(`      ${banner}`); if (!/^Class moved · \d+ students told$/.test(banner)) throw new Error(banner);
    await expectText(/Moved from \w{3} \d+ \w{3} · 4:00 pm/); await p.getByText(MOVE_MSG).first().waitFor();
    const c = await classById(c1.id); if (c.date !== target) throw new Error(`the class is on ${c.date}`);
  });
  await asStudent();
  await step(s, `Adeola is told at once: the dev email "CSC 201 class moved to ${dayName.slice(0, 3)} …" and the bell item`, async () => {
    const m = await waitEmail(STU.email, t0, (e) => /^CSC 201 class moved to/.test(e.subject ?? "")); console.log(`      email: ${m.status} · ${m.subject}`);
    if (!m.subject.startsWith(`CSC 201 class moved to ${dayName.slice(0, 3)}`)) throw new Error(`the subject says ${m.subject}`);
    const item = await bellHas(/moved/i); await shot(s, "Bell - class moved"); console.log(`      bell item → ${await item.getAttribute("href")}`);
    await s.keyboard.press("Escape");
  });
  await step(s, `C-01 that week: the class sits on ${dayName.toUpperCase().slice(0, 3)} with "Moved"; the class page (E-18) says Moved from … to … with the message`, async () => {
    await s.goto(`${UNI}/live-classes?from=${mondayOf(target)}`);
    const day = s.getByRole("listitem", { name: new RegExp(`^${dayName.toUpperCase().slice(0, 3)} ${Number(target.slice(8))}`) });
    // An earlier run's cancelled class may sit on the same day: take the one marked Moved.
    const moved = day.getByRole("link", { name: new RegExp(SERIES_T.replace(/[–]/g, ".")) }).filter({ hasText: "Moved" }).first();
    await moved.waitFor(); await moved.click(); await s.waitForURL(/\/live-classes\/[0-9a-f-]{36}$/);
    await expectText(/Moved from \w{3} \d+ \w{3} · 4:00 pm to \w{3} \d+ \w{3} · 4:00–4:30 pm/); await expectText(/Your reminders follow the new time/); await s.getByText(MOVE_MSG).first().waitFor();
  });
  await asStaff(BELLO);
  await step(p, "Edit (LC-02d): the note for this and the later class, Tell students off → \"Saved\"", async () => {
    await p.goto(`${UNI}/staff/live-classes/${c1.id}`); await p.getByRole("button", { name: "Edit", exact: true }).click();
    const dlg = p.getByRole("dialog", { name: "Edit class" }); await dlg.waitFor();
    await dlg.getByText(/^This and the 1 later class \(2\)$/).click();
    await dlg.getByLabel("Note to students (optional)").fill(`${TEST_NOTE} (note edited)`); await dialogOk(p, "Edit class");
    await dlg.getByRole("button", { name: "Save", exact: true }).click(); await p.waitForURL(/done=/); await p.getByText("Saved").first().waitFor();
    if ((await classById(c2.id)).note !== `${TEST_NOTE} (note edited)`) throw new Error("the later class kept the old note");
  });
  const CANCEL_MSG = "I am at an external examiners' meeting. Watch the Week 5 recording instead; we will cover your questions next week.";
  if ((await classById(c2.id)).status === "CANCELLED") await step(p, "(A re-run: the second class is still cancelled from before: put it back on first)", async () => {
    await p.goto(`${UNI}/staff/live-classes/${c2.id}`); await p.getByRole("button", { name: "Put the class back on" }).click();
    await p.getByRole("dialog").getByRole("button", { name: "Put back on and tell students" }).click(); await p.waitForURL(/done=/);
  });
  await step(p, "Cancel class: no message → the button stays off; with a message → \"Class cancelled · n students told\"; the page: Cancelled by Dr Funmi Bello, the message, Reminders stopped (LC-03d)", async () => {
    await p.goto(`${UNI}/staff/live-classes/${c2.id}`); await p.getByRole("button", { name: "Cancel class", exact: true }).click();
    const dlg = p.getByRole("dialog", { name: "Cancel this class?" }); await dlg.waitFor();
    const go = dlg.getByRole("button", { name: "Cancel class and tell students" }); if (await go.isEnabled()) throw new Error("Cancel is on with no message");
    await dlg.getByLabel("Message to students").fill(CANCEL_MSG); await dialogOk(p, "Cancel this class");
    await go.click(); await p.waitForURL(/done=/);
    const banner = decodeURIComponent(p.url().split("done=")[1]); console.log(`      ${banner}`); if (!/^Class cancelled · \d+ students told$/.test(banner)) throw new Error(banner);
    await expectText(/Cancelled by Dr Funmi Bello · \d+ students told/); await expectText(/Reminders stopped/); await p.getByText(CANCEL_MSG).first().waitFor();
    await p.getByRole("button", { name: "Put the class back on" }).waitFor();
  });
  await asStudent();
  await step(s, "Adeola (E-17): the email \"Cancelled: CSC 201 class on …\"; the class page says This class is cancelled, by whom, the message, no Join; struck through in her week", async () => {
    const m = await waitEmail(STU.email, t0, (e) => /^Cancelled: CSC 201 class on/.test(e.subject ?? "")); console.log(`      email: ${m.status} · ${m.subject}`);
    await s.goto(`${UNI}/live-classes/${c2.id}`); await s.getByText("This class is cancelled").waitFor();
    await expectText(/Cancelled by Dr Funmi Bello on \w{3} \d+ \w{3}/); await s.getByText(CANCEL_MSG).first().waitFor();
    if (await s.getByRole("button", { name: "Join class" }).count()) throw new Error("Join on a cancelled class");
    await s.goto(`${UNI}/live-classes?from=${mondayOf(c2.date)}`);
    const day = s.getByRole("listitem", { name: new RegExp(`^TUE ${Number(c2.date.slice(8))}`) }); await day.locator(`a[href$="/live-classes/${c2.id}"]`).getByText("Cancelled").waitFor(); // this class (earlier runs leave cancelled ones on the same day)
  });
  await asStaff(BELLO);
  await step(p, "Put the class back on → \"Put the class back on?\" → \"The class is back on · students told\"", async () => {
    await p.goto(`${UNI}/staff/live-classes/${c2.id}`); await p.getByRole("button", { name: "Put the class back on" }).click();
    const dlg = p.getByRole("dialog", { name: "Put the class back on?" }); await dlg.waitFor(); await dialogOk(p, "Put the class back on");
    await dlg.getByRole("button", { name: "Put back on and tell students" }).click(); await p.waitForURL(/done=/);
    const banner = decodeURIComponent(p.url().split("done=")[1]); console.log(`      ${banner}`); if (!/back on/i.test(banner)) throw new Error(banner);
    const c = await classById(c2.id); if (c.status !== "SCHEDULED") throw new Error(`the class is ${c.status}`);
    const m = await waitEmail(STU.email, t0, (e) => /class is back on/.test(e.subject ?? "")); console.log(`      Adeola's email: ${m.subject}`);
  });
});

// ================================================================== G · refusals and edges
await group("G", "Refusals: Chidinma (not registered) cannot see or join CSC 201 classes; Dr Kemi Ola cannot touch CSC 201 and has no Google (LC-02b); title, https and semester checks", async () => {
  const k = await (async () => { await asStaff(BELLO); return (await titled(KEEP)).find((c) => c.status === "SCHEDULED"); })();
  await step(p, "Negative - the schedule sheet: no title, and a date after the semester ends, are refused under their fields", async () => {
    const sem = (await LV("/courses")).body.semester;
    const dlg = await openSchedule(); await fillSchedule(dlg, { title: "", date: addDays(sem.endsOn, 6), start: "10:00", length: 60 });
    await dlg.getByRole("button", { name: /^Schedule class/ }).click(); await p.waitForTimeout(1500);
    const t = (await dlg.innerText()).replace(/\s+/g, " "); console.log(`      says: ${t.match(/Give the class a title[^.]*\.|[^.]*semester[^.]*\./g)?.join(" | ")}`);
    if (!/Give the class a title/.test(t)) throw new Error("no title message");
    await dlg.getByLabel("Title students will see").fill("Test – after the semester"); await dlg.getByRole("button", { name: /^Schedule class/ }).click(); await p.waitForTimeout(1500);
    const t2 = (await dlg.innerText()).replace(/\s+/g, " "); const msg = t2.match(/[^.]*semester[^.]*\./)?.[0]; console.log(`      date: ${msg}`);
    if (!msg) throw new Error("no message about the semester");
    await dialogOk(p, "Schedule - refused title and date");
    await dlg.getByRole("button", { name: "Cancel", exact: true }).click();
    if ((await titled("Test – after the semester")).length) throw new Error("it was saved");
  }, { allow: [400] });
  await asStudent(CHI);
  await step(s, "Negative - Chidinma (not registered for CSC 201) opens the Weekly Q&A's address: \"You do not have access …\" with Go to registration; Join is refused", async () => {
    await s.goto(`${UNI}/live-classes/${k.id}`); await s.getByRole("link", { name: "Go to registration" }).waitFor();
    const t = await mainText(s); console.log(`      says: ${t.slice(0, 300)}`);
    const r = await apiSend(s, "POST", `/live/me/classes/${k.id}/join`); console.log(`      join: ${r.status} ${r.body?.error}: ${r.body?.message}`);
    if (r.status !== 403) throw new Error(`join answered ${r.status}`);
    await s.goto(`${UNI}/live-classes`); const t2 = await mainText(s); console.log(`      her Live classes: ${t2.slice(0, 300)}`);
    if (t2.includes(KEEP)) throw new Error("she sees the CSC 201 class");
  });
  await asStaff(OLA);
  await step(p, "Dr Kemi Ola's Live classes (LC-02b): Google Meet Not connected with Connect Google (not pressed: the dev rule)", async () => {
    await p.goto(`${UNI}/staff/live-classes`); await p.getByRole("heading", { name: "Live classes" }).first().waitFor();
    await p.getByText("Not connected").first().waitFor(); await p.getByRole("link", { name: "Connect Google" }).first().waitFor();
    if ((await mainText()).includes(KEEP)) throw new Error("she sees CSC 201's class");
  });
  await step(p, "Negative - she schedules a Meet class for ACC 201: \"Google is not connected\" with Connect Google and Paste a meeting link instead (which switches the sheet to a link)", async () => {
    const dlg = await openSchedule(); const d = ahead(60 * 24 * 3);
    await fillSchedule(dlg, { title: "Test – not connected", date: d.date, start: "10:00", length: 60 });
    await dlg.getByText("Google is not connected yet.").waitFor();
    await dlg.getByRole("button", { name: /^Schedule class/ }).click(); await dlg.getByText("Google is not connected", { exact: true }).waitFor();
    const t = (await dlg.innerText()).replace(/\s+/g, " "); console.log(`      says: ${t.match(/Google is not connected [^.]*\./)?.[0]}`);
    await dialogOk(p, "Schedule - Google not connected");
    await dlg.getByRole("button", { name: "Paste a meeting link instead" }).click(); await dlg.getByLabel("Meeting link", { exact: true }).waitFor();
    await dlg.getByRole("button", { name: "Cancel", exact: true }).click();
  }, { allow: [409] });
  await step(p, "Negative - Dr Ola opens the CSC 201 class's address: \"You do not teach CSC 201 this session …\"; a change through the API is refused the same way", async () => {
    await p.goto(`${UNI}/staff/live-classes/${k.id}`); await p.getByText(/You do not teach CSC 201 this session/).first().waitFor();
    const r = await apiSend(p, "POST", `/live/classes/${k.id}/cancel`, { scope: "THIS", message: "Not mine" }); console.log(`      cancel: ${r.status} ${r.body?.error}`);
    if (r.status !== 403 || r.body?.error !== "not_your_course") throw new Error(`answered ${r.status}`);
  });
});

// ================================================================== J · the Join window (30-minute reminder, C-03, C-04, LC-01c)
let joinCls = null;
await group("J", "The Join window: the 30-minute reminder goes out; Adeola stays on the class page until Join turns on by itself; Before you join (C-04) with her Meet name; the Meet URL", async () => {
  await asStaff(BELLO);
  joinCls = (await titled(JOIN_T)).find((c) => c.state !== "ENDED" && c.status === "SCHEDULED");
  if (!joinCls) {
    const m = ahead(15);
    await step(p, `No Meet test class to come: schedule "${JOIN_T}" today ${clock12(m.hhmm)} (1 hour)`, async () => {
      const dlg = await openSchedule(); await fillSchedule(dlg, { title: JOIN_T, date: m.date, start: m.hhmm, length: 60, note: TEST_NOTE });
      await submitSchedule(dlg, "Schedule class");
    });
    joinCls = (await titled(JOIN_T)).find((c) => c.state !== "ENDED" && c.status === "SCHEDULED");
  }
  const S = Date.parse(joinCls.startsAt);
  console.log(`      the class: ${joinCls.whenLabel} (${joinCls.id})`);
  if (joinCls.reminders.soon === "DUE") {
    if (Date.now() < S - 30 * 60_000) await idle(S - 30 * 60_000 - Date.now() + 75_000, "until the 30-minute reminder is due");
    await step(p, "30 minutes before: the class page shows the 30-minute reminder Sent; Adeola's email \"CSC 201 class starts in 30 min\" with the join name", async () => {
      let c; for (let i = 0; i < 24; i++) { c = await classById(joinCls.id); if (c.reminders.soon === "SENT") break; await p.waitForTimeout(5000); }
      console.log(`      reminders: ${c.reminders.soon} at ${c.reminders.soonAt}`); if (c.reminders.soon !== "SENT") throw new Error(`the 30-minute reminder is ${c.reminders.soon}`);
      await p.goto(`${UNI}/staff/live-classes/${joinCls.id}`); await p.getByRole("heading", { name: `CSC 201 · ${JOIN_T}` }).waitFor();
      const m = await waitEmail(STU.email, S - 32 * 60_000, (e) => /^CSC 201 class starts in 30 min/.test(e.subject ?? "")); console.log(`      email: ${m.status} · ${m.subject} · ${m.body.replace(/\s+/g, " ").slice(0, 200)}`);
      if (!/24\/0153/.test(m.body)) throw new Error("the reminder does not say the join name");
    });
  }
  await asStudent();
  await step(s, "Adeola opens the class before the window: Join is off, the countdown runs", async () => {
    await s.goto(`${UNI}/live-classes/${joinCls.id}`); await s.getByRole("heading", { name: JOIN_T }).waitFor();
    const c = await stuClass(joinCls.id); console.log(`      ${c.state} · ${c.joinLabel}`);
    if (c.state === "UPCOMING") { await s.getByText(/Join opens at \d+:\d\d (am|pm)/).first().waitFor(); await s.getByText(/^Starts in \d+ min/).first().waitFor(); }
  });
  if (Date.now() < S - 10 * 60_000) {
    await step(s, "She stays on the page: at 10 minutes before, Join class turns on by itself (no reload)", async () => {
      const url = s.url(); const end = S - 10 * 60_000 + 120_000; let k = 0;
      let moved = 0;
      while (Date.now() < end && !(s.url() === url && (await s.getByRole("button", { name: "Join class" }).count()))) {
        // Someone at the window may click away: note it and come back (the check is that Join turns on without a reload).
        if (s.url() !== url) { moved++; console.log(`      (the page went to ${s.url()}: back to the class)`); await s.goto(url); }
        await s.mouse.move(700 + (k++ % 5) * 30, 600); await s.waitForTimeout(10_000);
      }
      await s.getByRole("button", { name: "Join class" }).waitFor({ timeout: 5000 });
      if (moved) console.log(`      note: the page was moved away ${moved} time(s) while waiting`);
      console.log(`      Join on at ${lagos().hhmm} (start ${hhmmAt(S)}); countdown: ${await s.getByText(/^Starts in/).first().innerText().catch(() => "-")}`);
    });
  }
  await step(s, "Join class → Before you join (C-04): Join as Adeola Okafor 24/0153, Copy name, the advice; Open the meeting goes to the class's meet.google.com room", async () => {
    await s.getByRole("button", { name: "Join class" }).click(); const dlg = s.getByRole("dialog", { name: "Before you join" }); await dlg.waitFor();
    const t = (await dlg.innerText()).replace(/\s+/g, " "); console.log(`      C-04: ${t.slice(0, 500)}`);
    for (const re of [/Join as/, /Adeola Okafor 24\/0153/, /Stay 30 minutes or more/, /About 150 MB an hour/]) if (!re.test(t)) throw new Error(`the sheet does not say ${re}`);
    await dlg.getByRole("button", { name: "Copy name" }).click(); await dlg.getByText("Copied").waitFor();
    const clip = await clipboard(); console.log(`      copied: "${clip}"`); if (clip && clip !== "Adeola Okafor 24/0153") throw new Error(`Copy name put "${clip}"`);
    const href = await dlg.getByRole("link", { name: "Open the meeting" }).getAttribute("href"); console.log(`      Open the meeting → ${href}`);
    if (!MEET_URL.test(href) || href !== joinCls.joinUrl) throw new Error(`the link is ${href}, the class has ${joinCls.joinUrl}`);
    await dlg.getByRole("button", { name: "The meeting does not open?" }).click(); await dlg.getByRole("button", { name: "Copy link" }).waitFor();
    await dialogOk(s, "Before you join - the meeting does not open");
    await dlg.getByRole("button", { name: "Close", exact: true }).last().click();
  });
  await step(s, "Home (C-07) while the window is open: the card says Starting soon (or Live now) with Join class", async () => {
    await s.goto(`${UNI}/`); await s.getByText(/Starting soon|Live now/).first().waitFor(); await s.getByRole("button", { name: "Join class" }).first().waitFor();
  });
  await asStaff(BELLO);
  await step(p, "Dr Bello's list (LC-01c): the class shows Starts in … with Start; the class page has Start class in Meet (not pressed: no one joins Meet here)", async () => {
    await p.goto(`${UNI}/staff/live-classes`); await p.getByRole("button", { name: /^(Start|Open Meet again)$/ }).first().waitFor();
    await p.goto(`${UNI}/staff/live-classes/${joinCls.id}`); await p.getByRole("button", { name: /Start class in Meet|Open the meeting again/ }).first().waitFor();
  });
});

// ================================================================== M · phone size (390 × 844): Live classes, a class, the Join sheet, Recordings
await group("M", "Adeola's live classes on a 390 px phone: the week (only days with classes), the class page, the Join sheet, Recordings", async () => {
  await asStudent(); await phone();
  try {
    await step(s, "Phone: Classes in the bottom bar → this week shows only the days with classes", async () => {
      await s.goto(`${UNI}/`); await s.getByRole("link", { name: "Classes", exact: true }).first().click(); await s.waitForURL(/\/live-classes$/); await noSideways(s);
    });
    const open = (await studentApi("/live/me/classes")).body.items.concat((await studentApi(`/live/me/classes?from=${lagos().date}&to=${addDays(lagos().date, 1)}`)).body.items)
      .find((c) => c.state === "JOIN_OPEN" || c.state === "LIVE") ?? (await studentApi(`/live/me/classes?from=${nextWeekday(1)}&to=${addDays(nextWeekday(1), 6)}`)).body.items.find((c) => c.title === KEEP);
    await step(s, `Phone: the class page (${open.title})`, async () => { await s.goto(`${UNI}/live-classes/${open.id}`); await s.getByRole("heading", { name: open.title }).waitFor(); await noSideways(s); });
    if (open.state === "JOIN_OPEN" || open.state === "LIVE") await step(s, "Phone: the Join sheet fits, Copy name and Open the meeting visible", async () => {
      await s.getByRole("button", { name: "Join class" }).click(); await s.getByRole("dialog", { name: "Before you join" }).waitFor(); await dialogOk(s, "Phone - Before you join");
      await s.keyboard.press("Escape");
    });
    await step(s, "Phone: Recordings", async () => { await s.goto(`${UNI}/live-classes?tab=recordings`); await s.getByRole("heading", { name: "Live classes" }).first().waitFor(); await noSideways(s); });
  } finally { await desk(); }
});

// ================================================================== Z · the Zoom class after its end: CSV, names to check, E-19, the recording by hand, C-05, Home missed class
await group("Z", "The pasted-link Zoom class after it ends: the Zoom participant CSV (rows add up, names to check), E-19, the recording uploaded by hand to week 5 and attached (LC-05), C-05 and the player, Home \"You missed a class\"", async () => {
  const t0 = Date.now();
  await asStaff(BELLO);
  const z = (await titled(ZOOM_T)).filter((c) => c.status === "SCHEDULED").pop();
  if (!z) throw new Error("no Zoom test class");
  { if (Date.now() < Date.parse(z.endsAt) + 30_000) await idle(Date.parse(z.endsAt) + 30_000 - Date.now(), "until the Zoom class has ended"); await relogin(BELLO); }
  await step(p, "The ended Zoom class (LC-03): Attendance says to upload the participant list; Recording says to upload it", async () => {
    await p.goto(`${UNI}/staff/live-classes/${z.id}`); await p.getByRole("heading", { name: `CSC 201 · ${ZOOM_T}` }).waitFor();
    const t = await mainText(); console.log(`      LC-03 ended: ${t.slice(0, 700)}`);
    await p.getByRole("link", { name: "Upload the participant list" }).waitFor();
  });
  if ((await LV(`/classes/${z.id}/attendance`)).body.status !== "READY") await step(p, "Attendance → Upload participant list: the formats we read; the Zoom CSV → \"n people read from the Zoom report · n matched · 1 name to check\"", async () => {
    await p.getByRole("link", { name: "Upload the participant list" }).click(); await p.waitForURL(/\/attendance$/);
    await p.getByText("This class used a pasted link").first().waitFor();
    await p.getByRole("button", { name: "Upload participant list" }).click(); const dlg = p.getByRole("dialog", { name: "Upload the participant list" }); await dlg.waitFor();
    for (const f of ["Microsoft Teams", "Zoom", "Google Meet", "A plain sheet"]) await dlg.getByText(f, { exact: true }).waitFor();
    await dlg.locator('input[type="file"]').setInputFiles(zoomCsv(z)); await dialogOk(p, "Upload the participant list - Zoom CSV chosen");
    await dlg.getByRole("button", { name: "Upload and match" }).click();
    const ok = dlg.getByText(/people read from the Zoom report/); await ok.waitFor({ timeout: 30_000 }); console.log(`      ${await ok.innerText()}`);
    await dialogOk(p, "Zoom CSV read"); await dlg.getByRole("button", { name: "Done" }).click();
  });
  await step(p, "Names to check: \"Big Brother\" → Not a student (set aside); Tolu present at 30 min (three joins, overlaps once), Eseosa absent at 22, Adeola absent; the lecturer is set aside as host", async () => {
    await p.goto(`${UNI}/staff/live-classes/${z.id}/attendance`); await p.getByRole("heading", { name: /^Attendance · CSC 201/ }).waitFor();
    const names = (await LV(`/classes/${z.id}/attendance/names`)).body.items; console.log(`      names: ${names.map((x) => `${x.name} ${x.minutes} min ${x.state}`).join(" · ")}`);
    if (names.some((x) => /Bello/.test(x.name) && x.state === "UNMATCHED")) throw new Error("the lecturer is a name to check");
    if (names.some((x) => x.name === "Big Brother" && x.state === "UNMATCHED")) {
      const row = p.getByRole("listitem").filter({ hasText: "\"Big Brother\"" }); await row.getByRole("button", { name: "Not a student" }).click();
      await p.getByText("\"Big Brother\" set aside as not a student").waitFor();
    }
    const a = (await LV(`/classes/${z.id}/attendance`)).body; const by = Object.fromEntries(a.items.map((x) => [x.fullName, x]));
    console.log(`      rows: ${a.items.map((x) => `${x.fullName} ${x.minutes} ${x.status}`).join(" · ")} · source ${a.source}`);
    if (by["Tolu Bankole"]?.status !== "PRESENT" || by["Tolu Bankole"].minutes !== 31) console.log(`      note: Tolu has ${by["Tolu Bankole"]?.minutes} min`);
    if (by["Tolu Bankole"]?.status !== "PRESENT") throw new Error("Tolu is not present");
    if (by["Eseosa Edet"]?.status !== "ABSENT" || by["Eseosa Edet"].minutes !== 22) throw new Error(`Eseosa: ${JSON.stringify(by["Eseosa Edet"])}`);
    if (by["Adeola Okafor"]?.status !== "ABSENT") throw new Error("Adeola is not absent");
    await p.reload(); await expectText(/Absent · 22 min in class|22 min/);
  });
  // The recording: a short clip uploaded to CSC 201 week 5 the normal way (D3, real Bunny), then attached to the class.
  const off = (await T("/content/courses")).body.items.find((x) => x.course.code === "CSC 201").offeringId;
  const w5 = (await T(`/content/offerings/${off}/weeks`)).body.items.find((w) => w.title === "Hashing");
  let vid = (await T(`/content/weeks/${w5.id}`)).body.items.find((x) => x.title === CLIP_TITLE);
  const att = (await classById(z.id)).recording;
  if (!vid && !["PUBLISHED", "PREPARING", "HIDDEN"].includes(att.status)) await step(p, `Week ${w5.number} → Upload files: the 20-second office-hour recording to Bunny ("Uploaded · preparing for low data")`, async () => {
    await p.goto(`${UNI}/staff/teaching/${off}/content?week=${w5.id}`); await p.getByRole("heading", { name: `Week ${w5.number} · Hashing` }).waitFor();
    await p.getByRole("button", { name: "Upload files" }).click(); const pan = p.getByRole("dialog", { name: `Upload to Week ${w5.number}` }); await pan.waitFor();
    await pan.locator('input[type="file"]').setInputFiles(CLIP);
    await pan.getByText(/Uploaded · preparing for low data/).waitFor({ timeout: 120_000 }); await dialogOk(p, "Recording uploaded to week 5");
    await pan.getByRole("button", { name: "Done" }).click();
    vid = (await T(`/content/weeks/${w5.id}`)).body.items.find((x) => x.title === CLIP_TITLE);
  });
  if (!["PUBLISHED", "PREPARING", "HIDDEN"].includes((await classById(z.id)).recording.status)) await step(p, "The class → Upload the recording: the class's week is picked; \"Or attach a video already in this week\" → the clip → Attach → Recording attached", async () => {
    await p.goto(`${UNI}/staff/live-classes/${z.id}`); await p.getByRole("button", { name: "Upload the recording" }).click();
    const dlg = p.getByRole("dialog", { name: "Upload the recording" }); await dlg.waitFor(); await dlg.getByLabel("Course week").waitFor();
    const wk = await dlg.getByLabel("Course week").innerText(); console.log(`      week picked: ${wk}`);
    if (!/Week 5 · Hashing/.test(wk)) throw new Error(`the week picked is ${wk}`);
    await dlg.getByText(CLIP_TITLE, { exact: true }).click(); await dialogOk(p, "Upload the recording - attach the clip");
    await dlg.getByRole("button", { name: "Attach", exact: true }).click(); await dlg.waitFor({ state: "detached", timeout: 30_000 });
    const t = await mainText(); console.log(`      after: ${t.match(/Recording[^]*?(Week \d+[^·]*)/)?.[0]?.slice(0, 200)}`);
  });
  await step(p, "The recording card (LC-05): Being prepared → On the course page · Week 5 with View on course page and Hide from students", async () => {
    let c; for (let i = 0; i < 60; i++) { c = await classById(z.id); if (c.recording.status === "PUBLISHED") break; await p.waitForTimeout(5000); }
    console.log(`      recording: ${c.recording.status} · ${c.recording.statusLabel} · week ${c.recording.weekNumber}`);
    if (c.recording.status !== "PUBLISHED") throw new Error(`the recording is ${c.recording.status}`);
    await p.goto(`${UNI}/staff/live-classes/${z.id}`); await p.getByRole("link", { name: "View on course page" }).waitFor(); await p.getByRole("button", { name: "Hide from students" }).waitFor();
    const line = (await mainText()).match(/Week \d+ · [^·]+ · [\d.]+ (KB|MB)/)?.[0]; console.log(`      ${line}`); if (!line || /· 0 min ·/.test(line)) throw new Error(`the recording line says "${line}"`);
  });
  await asStudent();
  await step(s, "Adeola (E-19): the ended Zoom class: Ended at …, This class has ended, she did not join (absent), Watch the recording · Week 5", async () => {
    await s.goto(`${UNI}/live-classes/${z.id}`); await s.getByText("This class has ended").waitFor();
    const t = await mainText(s); console.log(`      E-19: ${t.slice(0, 500)}`);
    await s.getByText(/Ended at \d+:\d\d (am|pm)/).first().waitFor(); await expectText(/under 30 minutes counts as absent/);
    await s.getByRole("link", { name: /Watch the recording · Week 5/ }).waitFor();
    const r = await apiSend(s, "POST", `/live/me/classes/${z.id}/join`); console.log(`      join after the end: ${r.status} ${r.body?.message}`); if (r.status !== 409 || r.body?.error !== "class_ended") throw new Error(`answered ${r.status}`);
  }, { allow: [409] });
  await step(s, "Recordings (C-05): the class's card with CSC 201 · date · minutes and Week 5 · size at 360p; it opens the course player and plays", async () => {
    await s.goto(`${UNI}/live-classes?tab=recordings`); const card = s.getByRole("link", { name: new RegExp(ZOOM_T.replace(/[–]/g, ".")) }).first(); await card.waitFor();
    const t = (await card.innerText()).replace(/\s+/g, " "); console.log(`      C-05: ${t}`); if (!/Week 5/.test(t) || !/at 360p/.test(t)) throw new Error("the card misses the week or the size");
    await card.click(); await s.waitForURL(/\/courses\/[0-9a-f-]{36}\/items\/[0-9a-f-]{36}/);
    await s.getByRole("group", { name: "Video or audio" }).waitFor({ timeout: 30_000 });
    // "Play at 360p" the first time; "Resume at 0:0x" or "Watch again" when she played the clip in an earlier run.
    const play = s.getByRole("button", { name: /^(Play at|Resume at|Watch again)/ }).first(); await play.waitFor({ timeout: 15_000 });
    const from = Number((await play.innerText()).match(/Resume at (\d+):(\d\d)/)?.slice(1).reduce((a, b) => a * 60 + Number(b), 0) ?? 0);
    await play.click();
    const end = Date.now() + 60_000; let st; for (;;) { st = await s.evaluate(() => { const m = document.querySelector("main video, main audio"); return m ? { t: m.currentTime, paused: m.paused } : null; }); if (st && st.t > Math.min(from + 2, 18)) break; if (Date.now() > end) throw new Error(`the recording did not play (${JSON.stringify(st)})`); await s.waitForTimeout(700); }
    console.log(`      playing at ${st.t.toFixed(1)} s`); await shot(s, "The recording playing in the course player");
    const pause = s.getByRole("button", { name: /^Pause/ }).first(); if (await pause.count()) await pause.click();
  });
  await step(s, "Home (C-07): \"You missed a class\" for the Zoom office hour with Watch the recording", async () => {
    await s.goto(`${UNI}/`); await s.getByText("You missed a class").waitFor();
    const sum = (await studentApi("/live/me/summary")).body; console.log(`      missed: ${sum.missed?.title} · ${sum.missed?.attendance?.label}`);
    if (sum.missed?.title !== ZOOM_T) throw new Error(`the missed class is ${sum.missed?.title}`);
    await s.getByRole("link", { name: "Watch the recording" }).waitFor();
  });
  await step(s, "The dev email log: \"Recording ready: CSC 201 · Test – Zoom office hour\"", async () => {
    const m = await waitEmail(STU.email, t0 - 3600_000, (e) => (e.subject ?? "").startsWith(`Recording ready: CSC 201 · ${ZOOM_T}`)); console.log(`      email: ${m.status} · ${m.subject}`);
  });
});

// ================================================================== T · the Meet class after its end: Meet CSV, names to check, a correction, export, LC-07
await group("T", "The Google Meet class after it ends (Gmail gives no report): the Meet attendance CSV, names to check matched and set aside, a correction with a reason, Export CSV, attendance by student", async () => {
  await asStaff(BELLO);
  const m = (await titled(JOIN_T)).filter((c) => c.status === "SCHEDULED" && (Date.parse(c.endsAt) < Date.now() + 3 * 3600_000)).pop();
  if (!m) throw new Error("no Meet test class");
  { if (Date.now() < Date.parse(m.endsAt) + 30_000) await idle(Date.parse(m.endsAt) + 30_000 - Date.now(), "until the Meet class has ended"); await relogin(BELLO); }
  if ((await LV(`/classes/${m.id}/attendance`)).body.source !== "CSV") await step(p, "Attendance → Upload participant list → the Meet CSV → \"… read from the Meet report · 2 matched · 2 names to check\"", async () => {
    await p.goto(`${UNI}/staff/live-classes/${m.id}`); await p.getByRole("heading", { name: `CSC 201 · ${JOIN_T}` }).waitFor();
    const t = await mainText(); console.log(`      LC-03 ended: ${t.slice(0, 600)}`);
    await p.goto(`${UNI}/staff/live-classes/${m.id}/attendance`); await p.getByRole("button", { name: "Upload participant list" }).click();
    const dlg = p.getByRole("dialog", { name: "Upload the participant list" }); await dlg.waitFor();
    await dlg.locator('input[type="file"]').setInputFiles(meetCsv(m)); await dlg.getByRole("button", { name: "Upload and match" }).click();
    const ok = dlg.getByText(/people read from the/); await ok.waitFor({ timeout: 30_000 }); const msg = await ok.innerText(); console.log(`      ${msg}`);
    if (!/Meet report · 2 matched · 2 names to check/.test(msg)) throw new Error(msg);
    await dialogOk(p, "Meet CSV read"); await dlg.getByRole("button", { name: "Done" }).click();
  });
  await step(p, "Names to check (LC-06b): \"Ese (phone)\" → This is Eseosa Edet → Save 1 match → \"1 student matched\"; \"Mummy's phone\" → Not a student", async () => {
    await p.goto(`${UNI}/staff/live-classes/${m.id}/attendance`); await p.getByRole("heading", { name: /^Attendance · CSC 201/ }).waitFor();
    const names = (await LV(`/classes/${m.id}/attendance/names`)).body.items; console.log(`      names: ${names.map((x) => `${x.name} ${x.minutes} min ${x.state}`).join(" · ")}`);
    await shot(p, "Names to check");
    if (names.some((x) => x.name === "Ese (phone)" && x.state === "UNMATCHED")) {
      const row = p.getByRole("listitem").filter({ hasText: "\"Ese (phone)\"" }); await pick(row.getByLabel("This is"), /Eseosa Edet/);
      await p.getByRole("button", { name: "Save 1 match" }).click(); await p.getByText("1 student matched").waitFor();
    }
    if (names.some((x) => x.name === "Mummy's phone" && x.state === "UNMATCHED")) {
      const row = p.getByRole("listitem").filter({ hasText: "\"Mummy's phone\"" }); await row.getByRole("button", { name: "Not a student" }).click();
      await p.getByText("\"Mummy's phone\" set aside as not a student").waitFor();
    }
  });
  await step(p, "The rows: Adeola present 45 min, Eseosa present 38 min (matched), Tolu \"Absent\" at 20 min; chips with counts; live search by matric", async () => {
    await p.reload(); const a = (await LV(`/classes/${m.id}/attendance`)).body; const by = Object.fromEntries(a.items.map((x) => [x.fullName, x]));
    console.log(`      ${a.items.map((x) => `${x.fullName} ${x.minutes} ${x.status}${x.late ? " late" : ""}`).join(" · ")} · counts ${JSON.stringify(a.counts)}`);
    if (by["Adeola Okafor"]?.status !== "PRESENT" || by["Adeola Okafor"].minutes !== 45) throw new Error(`Adeola ${JSON.stringify(by["Adeola Okafor"])}`);
    if (by["Eseosa Edet"]?.status !== "PRESENT" || by["Eseosa Edet"].minutes !== 38) throw new Error(`Eseosa ${JSON.stringify(by["Eseosa Edet"])}`);
    if (by["Tolu Bankole"]?.minutes !== 20 || (by["Tolu Bankole"].status !== "ABSENT" && !by["Tolu Bankole"].changed)) throw new Error(`Tolu ${JSON.stringify(by["Tolu Bankole"])}`);
    for (const re of [/All \d+/, /Present \d+/, /Absent \d+/, /Late \d+/, /Changed \d+/]) await p.getByRole("link", { name: re }).first().waitFor();
    await p.getByPlaceholder("Name or matric number").fill("0153"); await p.waitForURL(/q=0153/); await p.getByText("WU/ODL/24/0153").first().waitFor();
    if (await p.getByText("WU/ODL/24/8501").count()) throw new Error("the search did not narrow the list");
  });
  await step(p, "Change (LC-06c): Tolu Bankole → Present with a reason → \"Changed by Dr Funmi Bello: …\" (LC-06d); the Changed count goes up", async () => {
    await p.goto(`${UNI}/staff/live-classes/${m.id}/attendance`);
    const a0 = (await LV(`/classes/${m.id}/attendance`)).body;
    if (!a0.items.find((x) => x.fullName === "Tolu Bankole").changed) {
      const row = p.getByRole("row").filter({ hasText: "Tolu Bankole" }).or(p.getByRole("listitem").filter({ hasText: "Tolu Bankole" })).first();
      await row.getByRole("button", { name: "Change" }).click(); const dlg = p.getByRole("dialog", { name: "Change Tolu Bankole's attendance" }); await dlg.waitFor();
      const save = dlg.getByRole("button", { name: "Save change" }); if (await save.isEnabled()) throw new Error("Save is on with no reason");
      await dlg.getByLabel("Reason").fill("Lost the connection in Akure for 25 minutes; the study centre confirmed the full class.");
      await dialogOk(p, "Change attendance"); await save.click(); await dlg.waitFor({ state: "detached" });
    }
    await p.getByText(/Changed by Dr Funmi Bello: Lost the connection/).first().waitFor();
    const a = (await LV(`/classes/${m.id}/attendance`)).body; console.log(`      counts ${JSON.stringify(a.counts)}`); if (a.counts.changed < 1) throw new Error("no change counted");
  });
  await step(p, "Export CSV: student, matric_number, centre, joined, left, minutes, status, late, changed_by, reason", async () => {
    const d = await download(p, p.getByRole("link", { name: "Export CSV" })); const text = d.buf.toString("utf8"); console.log(`      ${d.name} (${d.size} B):\n        ${text.trim().split("\n").join("\n        ")}`);
    if (!text.startsWith("student,matric_number,centre,joined,left,minutes,status,late,changed_by,reason")) throw new Error("the header is wrong");
    if (!/Adeola Okafor,WU\/ODL\/24\/0153,.*,45,present/i.test(text)) throw new Error("Adeola's row is wrong");
    if (!/Tolu Bankole.*Dr Funmi Bello/.test(text)) throw new Error("the change is not in the export");
  });
  await step(p, "Attendance by student (LC-07): live search; Adeola \"n of m · %\"", async () => {
    await p.goto(`${UNI}/staff/live-classes?tab=attendance`); await p.getByRole("table", { name: "Attendance by student" }).or(p.getByText("Attendance by student").first()).first().waitFor();
    const by = (await LV("/attendance/by-student")).body; console.log(`      held ${by.classesHeld}: ${by.items.map((x) => `${x.fullName} ${x.label}${x.flag ? " (under 50%)" : ""}`).join(" · ")}`);
    await p.getByPlaceholder("Name or matric number").fill("Okafor"); await p.waitForURL(/q=Okafor/); await p.getByText(/Adeola Okafor/).first().waitFor();
  });
  await asStudent();
  await step(s, "Adeola (E-19): the ended Meet class says You attended for 45 minutes", async () => {
    await s.goto(`${UNI}/live-classes/${m.id}`); await s.getByText("This class has ended").waitFor(); await expectText(/You attended for 45 minutes/);
  });
});

// ================================================================== P · My profile's requests (compact list, Show all 10 at a time) and the office's paging
await group("P", "Adeola's My profile: waiting requests on top, the 3 most recent decided ones, Show all requests (n) 10 at a time; the office's Profile requests 25 a page; a record's Changes 10 at a time", async () => {
  await asStudent();
  const all = (await studentApi("/student-profile/requests?size=100")).body;
  console.log(`      requests: ${all.counts.all} (waiting ${all.counts.pending}, decided ${all.counts.done})`);
  await step(s, `My profile: "My requests to the ODeL office" shows the ${all.counts.pending} waiting and only 3 decided, then Show all requests (${all.counts.all})`, async () => {
    await s.goto(`${UNI}/profile`); const sec = s.locator("section").filter({ has: s.getByRole("heading", { name: "My requests to the ODeL office" }) });
    await sec.scrollIntoViewIfNeeded(); await sec.getByRole("heading").first().waitFor();
    const n = await sec.getByRole("listitem").count(); const want = all.counts.pending + Math.min(3, all.counts.done);
    console.log(`      listed: ${n} (want ${want})`); if (n !== want) throw new Error(`${n} requests listed, expected ${want}`);
    const firstWaiting = all.counts.pending ? await sec.getByRole("listitem").first().innerText() : ""; if (all.counts.pending && !/Waiting/.test(firstWaiting)) throw new Error("a waiting request is not on top");
    if (all.counts.all > want) await sec.getByRole("button", { name: `Show all requests (${all.counts.all})` }).waitFor();
    await sec.getByRole("heading").first().evaluate((el) => el.scrollIntoView({ block: "start" })); await s.waitForTimeout(600);
  });
  if (all.counts.all > all.counts.pending + 3) await step(s, `Show all requests → the first 10, newest first; Show more until all ${all.counts.all}; Show fewer goes back`, async () => {
    const sec = s.locator("section").filter({ has: s.getByRole("heading", { name: "My requests to the ODeL office" }) });
    await sec.getByRole("button", { name: /^Show all requests/ }).click(); await sec.getByText(/^Showing \d+ of \d+, newest first$/).waitFor();
    let n = await sec.getByRole("listitem").count(); console.log(`      after Show all: ${n}`); if (n !== Math.min(10, all.counts.all)) throw new Error(`${n} shown`);
    await shot(s, "My requests - first 10");
    while (await sec.getByRole("button", { name: /^Show \d+ more$/ }).count()) { await sec.getByRole("button", { name: /^Show \d+ more$/ }).click(); await s.waitForTimeout(1500); }
    n = await sec.getByRole("listitem").count(); console.log(`      all: ${n}`); if (n !== all.counts.all) throw new Error(`${n} of ${all.counts.all}`);
    await sec.getByRole("button", { name: "Show fewer" }).click(); await sec.getByRole("button", { name: /^Show all requests/ }).waitFor();
  });
  await asStaff(ADMIN);
  await step(p, "Profile requests (office): 25 a page with the Waiting / Corrections / Photos counts; Everything pages with Next; search keeps working", async () => {
    await p.goto(`${UNI}/staff/students/profile-requests?status=ALL`); await p.getByRole("heading", { name: "Profile requests" }).first().waitFor();
    const r = (await apiGet(p, "/api/v1/students/profile-requests?status=ALL&size=25")).body; console.log(`      total ${r.total}, page size ${r.size}, counts ${JSON.stringify(r.counts)}`);
    if (r.total > 25) { await p.getByText(/Showing 1–25 of \d+ requests/).waitFor(); await p.getByRole("link", { name: /Next/ }).click(); await p.waitForURL(/page=1/); await p.getByText(/Showing 26–/).waitFor(); }
    else await expectText(/Waiting/);
    await p.getByLabel("Search requests").fill("Okaf"); await p.waitForURL(/q=Okaf/); if (/page=1/.test(p.url())) throw new Error("the search kept the page number");
  });
  await step(p, "Students → Adeola's record → Changes: 10 at a time with Show more", async () => {
    await p.goto(`${UNI}/staff/students?q=${encodeURIComponent(STU.matric)}`); await p.getByRole("button", { name: /Adeola Okafor/ }).first().click();
    const sheet = p.getByRole("dialog", { name: /Adeola Okafor/ }); await sheet.getByText("Changes").first().waitFor(); await p.waitForTimeout(1500);
    const more = sheet.getByRole("button", { name: /^Show \d+ more$/ }); const has = await more.count(); console.log(`      Show more: ${has ? await more.innerText() : "none (10 or fewer changes)"}`);
    if (has) { await more.scrollIntoViewIfNeeded(); await shot(p, "Record - Changes 10 at a time"); await more.click(); await p.waitForTimeout(1500); }
  });
});

// ================================================================== K · clean up the owner's calendar: every test class still to come is cancelled; the Weekly Q&A stays
await group("K", "Clean up: cancel every test class still to come (students are told); the weekly \"CSC 201 · Weekly Q&A\" stays in the owner's calendar", async () => {
  await asStaff(BELLO);
  const left = (await staffClasses()).filter((c) => c.title.startsWith("Test –") && c.status === "SCHEDULED" && c.state !== "ENDED" && c.state !== "LIVE");
  const seen = new Set();
  for (const c of left) {
    if (seen.has(c.seriesId)) continue; seen.add(c.seriesId);
    const rest = left.filter((x) => x.seriesId === c.seriesId);
    await step(p, `Cancel "${c.title}" (${rest.length === 1 ? c.whenLabel : `${rest.length} classes from ${c.whenLabel}`})`, async () => {
      await p.goto(`${UNI}/staff/live-classes/${c.id}`); await p.getByRole("button", { name: "Cancel class", exact: true }).click();
      const dlg = p.getByRole("dialog", { name: /^Cancel (this class|\d+ classes)\?$/ }); await dlg.waitFor();
      if (rest.length > 1) await dlg.getByText(/^This and the \d+ later class/).click();
      await dlg.getByLabel("Message to students").fill("This was a test class for the live-class checks. Nothing to attend.");
      await dlg.getByRole("button", { name: /^Cancel (class|\d+ classes) and tell students$/ }).click(); await p.waitForURL(/done=/);
    });
  }
  await step(p, `What stays: "CSC 201 · ${KEEP}", every Thursday 6:00 pm until the semester ends`, async () => {
    const k = (await titled(KEEP)).filter((c) => c.status === "SCHEDULED"); console.log(`      ${k.length} classes: ${k[0]?.whenLabel} … ${k[k.length - 1]?.whenLabel} · ${k[0]?.joinUrl}`);
    const still = (await staffClasses()).filter((c) => c.title.startsWith("Test –") && c.status === "SCHEDULED" && c.state !== "ENDED"); if (still.length) throw new Error(`still on: ${still.map((x) => x.title).join(", ")}`);
    await p.goto(`${UNI}/staff/live-classes`); await p.getByText(KEEP).first().waitFor();
  });
});

// ================================================================== end of groups

await browser.close();
const passed = results.filter((r) => r.ok).length;
console.log(`\nRun ${RUN}. ${passed} of ${results.length} steps passed.`);
process.exit(passed === results.length ? 0 : 1);
