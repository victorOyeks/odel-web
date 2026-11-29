// B3 (Teach and learn, My profile) end-to-end walkthrough on Wesley University on the hosted dev site, in one visible browser window.
// Run (secrets only from the environment, never in this file; MEDIA is a folder with the lecture files named below):
//   ODEL_E2E_PROVIDER_PASSWORD=… ODEL_E2E_PROVIDER_TOTP=… ODEL_E2E_ADMIN_TOTP=… ODEL_E2E_STUDENT_PASSWORD=… ODEL_E2E_SECOND_STUDENT_PASSWORD=… (Chidinma Suleiman) MEDIA=… bun tests/live/b3-walkthrough.mjs
//   ONLY=L,S   run just those groups (sign-in happens as needed); RUN=123 names this run; SLOW=ms between actions (default 600).
// MEDIA holds "CSC 201 Week 5 - Hashing lecture.mp4" (about 2 minutes, a few MB), "CSC 201 Week 5 - Hashing.pptx",
// "CSC 201 Week 5 notes.pdf", "CSC 201 Week 5 exercises.docx", odel-bunny-check.mp4 (20 s), "Adeola passport photo.jpg" and
// "Adeola birth certificate.pdf". Videos go to the real Bunny Stream library: keep them short.
// Groups: L the lecturer builds week 5 (weeks, open dates, uploads resumed after a reload, slides to PDF, link, page, order,
// hide; later runs upload a 20 s clip to week 6 and delete it) · N announcement, bell, email · S the student learns (data cost,
// 360p, quality, audio only, speed, resume, Continue on Home, slides, notes, link, page, E-16, E-11, page weight) · P progress
// for the lecturer (T-07, T-07b, CSV) · E refusals (not registered, another lecturer) · F My profile and the ODeL office's
// review (the surname is corrected and then put back; the test photo is declined) · C console sign-in · M phone size.
// Two-step secrets of lecturers set up during the run stay in memory only; their set-up screens are never screenshotted.
// Runs in Google Chrome (channel "chrome"): Playwright's own Chromium cannot play H.264, and the player must work in Chrome.
// Re-runnable: each group finds what is already there and only builds what is missing.
import { chromium } from "playwright";
import { createHmac } from "node:crypto";
import { execFileSync } from "node:child_process";
import { inflateSync } from "node:zlib";
import { mkdirSync, readFileSync, rmSync } from "node:fs";
import { homedir, tmpdir } from "node:os";

const IP = "62.169.21.189";
const CONSOLE = "https://odel-console-dev.oyeksglobal.com";
const WESLEY = "https://wesley.odel-dev.oyeksglobal.com";
const BASE = "odel-dev.oyeksglobal.com";
// The provider admin's authenticator secret is never in the repo: pass it in ODEL_E2E_PROVIDER_TOTP.
// The console signs in with email and password, then the code: both secrets only from the environment.
const CHUKA = { email: "chuka.obi@oyeksglobal.com", secret: process.env.ODEL_E2E_PROVIDER_TOTP ?? "", password: process.env.ODEL_E2E_PROVIDER_PASSWORD ?? "" };
if (!CHUKA.secret) { console.error("Set ODEL_E2E_PROVIDER_TOTP to the provider admin's authenticator secret."); process.exit(2); }
if (!CHUKA.password) { console.error("Set ODEL_E2E_PROVIDER_PASSWORD to the provider admin's console password."); process.exit(2); }
const NGOZI_SECRET = process.env.ODEL_E2E_ADMIN_TOTP ?? "";
if (!NGOZI_SECRET) { console.error("Set ODEL_E2E_ADMIN_TOTP to Ngozi Adebayo's authenticator secret."); process.exit(2); }
const ADEOLA_PASSWORD = process.env.ODEL_E2E_STUDENT_PASSWORD ?? "";
if (!ADEOLA_PASSWORD) { console.error("Set ODEL_E2E_STUDENT_PASSWORD to Adeola Okafor's portal password."); process.exit(2); }
const ONLY = (process.env.ONLY ?? "").toUpperCase().split(",").map((x) => x.trim()).filter(Boolean);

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
/** The provider console in the browser: email and password, then the two-step page (W-03). */
async function consoleSignIn(page) {
  await page.getByLabel("Email").fill(CHUKA.email);
  await page.getByLabel("Password", { exact: true }).fill(CHUKA.password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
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
const codeIn = (e) => (e.body.match(/\b(\d{6})\b/) ?? [])[1];

// ---- reporting ----
let n = 0; const results = [];
// ---- API watcher: every /api call of every page, checked per step and summed up per group ----
// A step fails on an unexpected 4xx/5xx (negative steps, titled "Negative", allow 4xx; `allow` lists more), a write without the
// CSRF header, a code or password in a URL, an error body without {error, message}, or a response missing a contract field.
const SHAPES = [
  ["GET", /\/api\/v1\/content\/courses(\?|$)/, ["semester.label", "semesters", "items", "subtitle"]],
  ["GET", /\/api\/v1\/content\/offerings\/[0-9a-f-]{36}$/, ["id", "course.code", "semester.label", "canEdit", "weeks", "weeksReady", "students", "empty", "canCopy"]],
  ["GET", /\/api\/v1\/content\/offerings\/[0-9a-f-]{36}\/weeks$/, ["items"]],
  ["GET", /\/api\/v1\/content\/weeks\/[0-9a-f-]{36}$/, ["id", "number", "title", "open", "hidden", "items"]],
  ["POST", /\/api\/v1\/content\/weeks\/[0-9a-f-]{36}\/uploads$/, ["item.id", "item.status", "upload.protocol"]],
  ["POST", /\/api\/v1\/content\/items\/[0-9a-f-]{36}\/uploaded$/, ["id", "status", "statusLabel"]],
  ["GET", /\/api\/v1\/content\/offerings\/[0-9a-f-]{36}\/progress(\?|$)/, ["counts.all", "counts.inactive", "counts.behind", "counts.notStarted", "videos", "openWeeks", "items"]],
  ["GET", /\/api\/v1\/content\/offerings\/[0-9a-f-]{36}\/progress\/[0-9a-f-]{36}$/, ["studentId", "percent", "weeks", "videos"]],
  ["POST", /\/api\/v1\/content\/offerings\/[0-9a-f-]{36}\/announcements$/, ["id", "title", "body", "audience", "recipients", "postedLabel"]],
  ["GET", /\/api\/v1\/content\/me\/courses(\?|$)/, ["semester", "registered", "items"]],
  ["GET", /\/api\/v1\/content\/me\/offerings\/[0-9a-f-]{36}$/, ["id", "course.code", "progress.percent", "progress.label", "weeks", "announcements", "empty"]],
  ["GET", /\/api\/v1\/content\/me\/weeks\/[0-9a-f-]{36}$/, ["id", "number", "title", "itemsDone", "itemsTotal", "progressLabel", "items"]],
  ["GET", /\/api\/v1\/content\/me\/items\/[0-9a-f-]{36}$/, ["item.id", "item.kind", "item.dataCost", "week.id"]],
  ["GET", /\/api\/v1\/content\/me\/items\/[0-9a-f-]{36}\/playback$/, ["videoId", "durationSeconds", "defaultQuality", "qualities", "qualities.0.sizeLabel", "audio.url", "audio.sizeLabel", "speeds"]],
  ["POST", /\/api\/v1\/content\/me\/items\/[0-9a-f-]{36}\/progress$/, ["done", "percentWatched"]],
  ["GET", /\/api\/v1\/student-profile$/, ["matricNumber", "fullName", "surname", "programme.name", "centre.name", "readOnly"]],
  ["GET", /\/api\/v1\/me\/security$/, ["sessions.count", "sessions.summary"]],
  ["GET", /\/api\/v1\/students\/profile-requests(\?|$)/, ["items", "total", "counts.pending", "counts.corrections", "counts.photos"]],
  ["GET", /\/api\/v1\/students\/profile-requests\/[0-9a-f-]{36}$/, ["request.id", "request.status", "student.fullName"]],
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
const SHOTS = `${homedir()}/Desktop/ODeL test screenshots/B3 end to end (${new Date().toISOString().slice(0, 10)})${ONLY.length ? ` - only ${ONLY.join(",")}` : ""}`;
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
    await fn();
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
const c = p, a = p, s = p, b = p;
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
  if (/two-step/.test(p.url())) {
    await typeCode(p, await code(person.secret()));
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
const ADMIN = { key: "admin", pick: NGOZI.email, secret: () => NGOZI_SECRET, trust: true };
const RUN = process.env.RUN ?? String(100 + (Math.floor(Date.now() / 60000) % 900));
// Adeola Okafor (registered for CSC 201) and Chidinma Suleiman (not paid, not registered: the refusals).
const STU = { key: "student:0153", matric: "WU/ODL/24/0153", first: "Adeola", surname: "Okafor", name: "Adeola Okafor", email: "adeola.okafor@wesley.test", password: ADEOLA_PASSWORD };
const CHI = { key: "student:0003", matric: "WU/ODL/24/0003", first: "Chidinma", surname: "Suleiman", name: "Chidinma Suleiman", email: "chidinma.suleiman3@wesley.test", password: process.env.ODEL_E2E_SECOND_STUDENT_PASSWORD ?? "" };
const SEM1 = "2026/2027 · 1st semester";
const found = {};
const enc = encodeURIComponent;
const lagosDay = (offset = 0) => new Date(Date.now() + 3600_000 + offset * 86400_000).toISOString().slice(0, 10); // Africa/Lagos is UTC+1

async function consoleIn() {
  await desk(); await c.goto(CONSOLE);
  if (/sign-in/.test(c.url())) { // the console session may have ended after 30 idle minutes
    await consoleSignIn(c); await c.getByText("Enter your 6-digit code").waitFor();
    await typeCode(c, await code(CHUKA.secret)); await c.getByRole("button", { name: "Verify" }).click(); await c.getByText(/Wesley University/).first().waitFor();
  }
}
async function asAdmin() {
  if (who === "admin") return;
  await step(a, "Ngozi Adebayo (ODeL admin) signs in: Google, then her two-step code", () => staffIn(ADMIN));
}
const W = (path) => apiGet(a, `/api/v1${path}`);
async function onWesley() { if (!p.url().startsWith(UNI) || /sign-in/.test(p.url())) await p.goto(`${UNI}/staff`); }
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
async function noText(re) { const t = await mainText(); if (re.test(t)) throw new Error(`the page should not say ${re}: "${t.match(re)[0]}"`); }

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

/** A download from a link or button: its file name, size, and the first bytes. */
async function download(page, locator) {
  const [d] = await Promise.all([page.waitForEvent("download", { timeout: 30_000 }), locator.click()]);
  const path = await d.path(); const buf = readFileSync(path);
  return { name: d.suggestedFilename(), size: buf.length, head: buf.subarray(0, 5).toString(), buf };
}
/** The text drawn in a PDF: every content stream inflated, the strings of its Tj / TJ operators joined. */
function pdfText(buf) {
  const raw = buf.toString("latin1"); const out = [];
  for (const m of raw.matchAll(/stream\r?\n/g)) {
    const start = m.index + m[0].length; const end = raw.indexOf("endstream", start); if (end < 0) continue;
    let body = buf.subarray(start, end);
    try { body = inflateSync(body); } catch { /* not compressed */ }
    const t = body.toString("latin1");
    for (const x of t.matchAll(/\[((?:[^\]\\]|\\.)*)\]\s*TJ|\(((?:[^()\\]|\\.)*)\)\s*Tj/g)) {
      const src = x[1] !== undefined ? [...x[1].matchAll(/\(((?:[^()\\]|\\.)*)\)/g)].map((y) => y[1]).join("") : x[2];
      out.push(src.replace(/\\([()\\])/g, "$1"));
    }
  }
  return out.join(" ").replace(/\s+/g, " ");
}
// ---- B3: media files (outside the repo: MEDIA is a folder with the lecture files; nothing personal in them) ----
const MEDIA = process.env.MEDIA ?? "";
if (!MEDIA) { console.error("Set MEDIA to the folder with the lecture files (see the header)."); process.exit(2); }
const F = {
  video: `${MEDIA}/CSC 201 Week 5 - Hashing lecture.mp4`,
  slides: `${MEDIA}/CSC 201 Week 5 - Hashing.pptx`,
  notes: `${MEDIA}/CSC 201 Week 5 notes.pdf`,
  exercises: `${MEDIA}/CSC 201 Week 5 exercises.docx`,
  clip: `${MEDIA}/odel-bunny-check.mp4`,
  photo: `${MEDIA}/Adeola passport photo.jpg`,
  proof: `${MEDIA}/Adeola birth certificate.pdf`,
};
const zipFile = { name: "week5-code.zip", mimeType: "application/zip", buffer: Buffer.from("PK\u0005\u0006" + "\u0000".repeat(18), "latin1") };
const MIME = { pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation", pdf: "application/pdf", docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" };
const basename = (f) => f.split("/").pop();
const TODAY = lagosDay(0);
const nextMonday = () => { for (let i = 1; i <= 7; i++) { const d = lagosDay(i); if (new Date(`${d}T12:00:00Z`).getUTCDay() === 1) return d; } return lagosDay(7); };
const WEEK6_OPENS = nextMonday();
const LECTURE = "Lecture 5: Hashing";
const PAGE_TITLE = "How to prepare for Thursday's Q&A";
const LINK_TITLE = "Visualgo: hash tables";
const PAGE_BODY = "Before Thursday's live class:\n\nWatch Lecture 5 (about 2 minutes at 360p, or use Audio only to save data).\n\nTry Exercises 5.1 to 5.4 in the Week 5 notes and write down one question you want answered.\n\nThe class starts at 6 pm on Thursday. Join from the Live classes page.";
const EARLIER = [["Introduction to data structures"], ["Arrays and strings"], ["Linked lists I"], ["Linked lists II"]];

// ---- the lecturers: their two-step secrets come from their set-up screens at run time and live only in this run's memory ----
const BELLO = { key: "bello", name: "Dr Funmi Bello", email: `f.bello@${DOMAIN}`, pick: `f.bello@${DOMAIN}`, secret: () => secrets.bello, trust: false };
const OLA = { key: "ola", name: "Dr Kemi Ola", email: `k.ola@${DOMAIN}`, pick: `k.ola@${DOMAIN}`, secret: () => secrets.ola, trust: false };
const secrets = {};
/** First sign-in after a reset (or an invitation): the set-up screen. Never screenshotted; the secret is kept in memory only. */
async function setsUp(person) {
  await leave(); await desk(); await p.goto(`${UNI}/staff/sign-in`); await google(p, person.email);
  secretScreen = true;
  try {
    await p.getByText("1. Scan with your authenticator app").waitFor();
    secrets[person.key] = (await p.locator("p.font-mono").first().innerText()).replace(/\s/g, "");
    await typeCode(p, await code(secrets[person.key])); await p.getByRole("button", { name: "Turn on two-step sign-in" }).click();
    await p.getByRole("button", { name: /saved them/ }).click();
    await p.waitForURL((u) => u.pathname.startsWith("/staff") && !u.pathname.includes("sign-in") && !u.pathname.includes("two-step"));
  } catch (e) {
    // leave the set-up screen before the failure is reported, so neither a screenshot nor the log can hold the secret
    await p.goto(`${UNI}/staff/sign-in`).catch(() => {}); secretScreen = false; throw e;
  }
  secretScreen = false;
  if (p.url().includes("/role")) { await p.getByRole("button", { name: /Continue as/ }).first().click(); await p.waitForURL((u) => !u.pathname.includes("/role")); }
  who = person.key;
}
async function asLecturer(person) {
  if (who === person.key) return;
  if (secrets[person.key]) { await step(p, `${person.name} signs in: Google, then her two-step code`, () => staffIn(person)); return; }
  await asAdmin(); await onWesley();
  const row = (await W(`/people?search=${enc(person.email)}`)).body.items[0];
  if (!row) throw new Error(`${person.name} is not in People & roles`);
  if (row.twoStepSetUp) {
    await step(a, `People & roles: Ngozi resets ${person.name}'s two-step sign-in ("New phone"; the old secret was never kept)`, async () => {
      await a.goto(`${UNI}/staff/people?search=${enc(person.email)}`); await a.getByRole("button", { name: person.name }).first().click();
      const sheet = a.getByRole("dialog", { name: person.name }); await sheet.getByRole("button", { name: "Reset two-step sign-in" }).click();
      const dlg = a.getByRole("dialog", { name: new RegExp(`Reset ${person.name}’s two-step sign-in`) }); await dialogOk(a, `Reset ${person.name}'s two-step`);
      await dlg.getByLabel("Reason (kept in the audit log)").fill("New phone"); await dlg.getByRole("button", { name: "Reset two-step sign-in" }).click();
      await a.getByText(new RegExp(`Reset ${person.name}’s two-step sign-in`)).first().waitFor(); await a.keyboard.press("Escape");
    });
  }
  await step(p, `${person.name} signs in for the first time since: Google, then sets up two-step sign-in (no screenshot of the set-up screens)`, () => setsUp(person));
}

// ---- the CSC 201 offering, its weeks and items (read through the API of whoever is signed in) ----
const T = (path) => apiGet(p, `/api/v1${path}`);
async function csc201() {
  if (found.off) return found.off;
  const r = await T("/content/courses");
  const it = (r.body?.items ?? []).find((x) => x.course.code === "CSC 201");
  if (!it) throw new Error(`CSC 201 is not in /content/courses (${r.status})`);
  found.off = it.offeringId; return found.off;
}
async function weeksNow() { return (await T(`/content/offerings/${await csc201()}/weeks`)).body.items; }
async function weekNamed(title) { return (await weeksNow()).find((w) => w.title === title) ?? null; }
async function weekItems(id) { return (await T(`/content/weeks/${id}`)).body.items; }
const contentUrl = async (weekId) => `${UNI}/staff/teaching/${await csc201()}/content${weekId ? `?week=${weekId}` : ""}`;
const row = (title) => p.getByRole("listitem").filter({ has: p.getByText(title, { exact: true }) }).first();
async function itemMenu(title, action) {
  await p.getByRole("button", { name: `More for ${title}`, exact: true }).first().click();
  await p.getByRole("menuitem", { name: action }).click();
}
async function waitStatus(weekId, title, re, timeout = 240_000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    const it = (await weekItems(weekId)).find((x) => x.title === title);
    if (it && re.test(`${it.status} ${it.statusLabel} ${it.meta}`)) return it;
    if (it?.status === "FAILED") throw new Error(`${title} failed: ${it.failure?.message}`);
    await p.waitForTimeout(5000);
  }
  throw new Error(`${title} did not reach ${re} in ${timeout / 1000} s`);
}
let cdp = null;
async function net(cond) {
  if (!cdp) { cdp = await ctx.newCDPSession(p); await cdp.send("Network.enable"); }
  await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1, ...cond });
}
/** Bytes a page load moves with the cache off (what a student's first visit costs). */
async function pageWeight(url) {
  if (!cdp) { cdp = await ctx.newCDPSession(p); await cdp.send("Network.enable"); }
  const sizes = new Map(); const on = (e) => sizes.set(e.requestId, e.encodedDataLength);
  cdp.on("Network.loadingFinished", on); await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
  try { await p.goto(url); await p.waitForLoadState("networkidle").catch(() => {}); await p.waitForTimeout(1000); }
  finally { cdp.off("Network.loadingFinished", on); await cdp.send("Network.setCacheDisabled", { cacheDisabled: false }); }
  return Math.round([...sizes.values()].reduce((x, y) => x + y, 0) / 1024);
}
// Media requests (Bunny CDN, the audio file): none may start before she presses play.
let mediaCalls = [];
ctx.on("request", (req) => { const u = req.url(); if (/b-cdn\.net|mediadelivery\.net|\.m3u8|\.mp4|\.m4a|\/audio/.test(u) && !/\/_next\//.test(u)) mediaCalls.push(u); });
// TUS calls to the video host: where the host says an upload stands (Upload-Offset), to see a resume really resumes.
const tusLog = [];
ctx.on("response", async (res) => { if (!/tusupload/.test(res.url())) return; const h = await res.allHeaders().catch(() => ({})); tusLog.push(`${res.request().method()} ${res.status()} offset=${h["upload-offset"] ?? "-"} length=${h["upload-length"] ?? "-"}`); });
ctx.on("requestfailed", (req) => { if (/tusupload/.test(req.url())) tusLog.push(`${req.method()} failed: ${req.failure()?.errorText}`); });
// A page that is leaving while an upload runs asks first: the person says "Leave".
p.on("dialog", (d) => { if (d.type() === "beforeunload") d.accept().catch(() => {}); else d.dismiss().catch(() => {}); });
const mediaState = () => p.evaluate(() => { const m = document.querySelector("main video, main audio"); return m ? { tag: m.tagName, t: m.currentTime, paused: m.paused, rate: m.playbackRate, src: m.currentSrc } : null; });
async function playUntil(seconds, timeout = 120_000) {
  const end = Date.now() + timeout;
  for (;;) { const m = await mediaState(); if (m && m.t >= seconds) return m; if (Date.now() > end) throw new Error(`the player did not reach ${seconds} s (at ${m?.t?.toFixed(1)})`); await p.waitForTimeout(700); }
}

// ================================================================== L · the lecturer builds week 5 (T-01 … T-04b)
await group("L", "Dr Funmi Bello builds CSC 201 week 5 \"Hashing\": weeks and dates, uploads to Bunny (resumed after a reload), slides to PDF, link, text page, order, hide", async () => {
  await asLecturer(BELLO);
  await step(p, "My courses (T-01): only the courses Dr Bello lectures this semester, CSC 201 with its students and readiness", async () => {
    await p.goto(`${UNI}/staff/teaching`); await p.getByRole("heading", { name: "My courses" }).first().waitFor();
    const t = await mainText(); console.log(`      T-01: ${t.slice(0, 260)}`);
    if (!/2026\/2027 · 1st semester/.test(t)) throw new Error("no semester subtitle");
    const r = (await T("/content/courses")).body;
    if (r.items.some((x) => x.course.code !== "CSC 201" && x.myRole !== "LECTURER" && x.myRole !== "FACILITATOR")) throw new Error(`a course she does not teach: ${r.items.map((x) => x.course.code)}`);
    await csc201(); await p.getByText("CSC 201", { exact: true }).first().waitFor();
  });
  let w5 = await weekNamed("Hashing");
  if (!(await weeksNow()).length) {
    await step(p, "CSC 201 is empty (T-02b): Set up course → the overview says students see nothing yet", async () => {
      await p.getByRole("link", { name: "Set up course" }).first().click(); await p.waitForURL(/\/staff\/teaching\/[0-9a-f-]{36}$/);
      const t = await mainText(); console.log(`      T-02b: ${t.slice(0, 300)}`);
    });
    await step(p, "Content tab → Add week with no title: \"Give the week a title, like “Hashing”.\" (Negative)", async () => {
      await p.goto(await contentUrl()); await p.getByRole("button", { name: "Add week" }).first().click();
      const dlg = p.getByRole("dialog", { name: "Add week" }); await dialogOk(p, "Add week");
      await dlg.getByRole("button", { name: "Add week" }).click(); await dlg.getByText("Give the week a title, like “Hashing”.").waitFor();
      await p.keyboard.press("Escape");
    });
  }
  {
    const have = (await weeksNow()).map((w) => w.title);
    for (const [title] of EARLIER) if (!have.includes(title)) await step(p, `Add Week ${EARLIER.findIndex((x) => x[0] === title) + 1} · ${title} (no open date yet)`, async () => {
      await p.getByRole("button", { name: "Add week" }).first().click(); const dlg = p.getByRole("dialog", { name: "Add week" });
      await dlg.getByLabel("Title").fill(title); await dlg.getByRole("button", { name: "Add week" }).click(); await dlg.waitFor({ state: "detached" });
      await p.getByText(/Week \d+ added/).first().waitFor();
    });
    if (!have.includes("Hashing")) await step(p, `Add Week 5 · Hashing opening today (${TODAY}) with a note to students`, async () => {
      await p.getByRole("button", { name: "Add week" }).first().click(); const dlg = p.getByRole("dialog", { name: "Add week" });
      await dlg.getByLabel("Title").fill("Hashing"); await dlg.getByLabel("Opens to students on").fill(TODAY);
      await dlg.getByLabel("Note to students (optional)").fill("Watch Lecture 5 before Thursday's live class. The slides and notes are small PDFs.");
      await dialogOk(p, "Add week 5 Hashing");
      await dlg.getByRole("button", { name: "Add week" }).click(); await dlg.waitFor({ state: "detached" });
      const t = await mainText(); if (!/Week 5 added · opens/.test(t)) throw new Error(`the toast: ${t.slice(0, 200)}`);
    });
    if (!have.includes("Stacks and queues")) await step(p, `Add Week 6 · Stacks and queues opening next Monday (${WEEK6_OPENS}): the list says when it opens, in amber`, async () => {
      await p.getByRole("button", { name: "Add week" }).first().click(); const dlg = p.getByRole("dialog", { name: "Add week" });
      await dlg.getByLabel("Title").fill("Stacks and queues"); await dlg.getByLabel("Opens to students on").fill(WEEK6_OPENS);
      await dlg.getByRole("button", { name: "Add week" }).click(); await dlg.waitFor({ state: "detached" });
      await p.getByRole("navigation", { name: "Weeks" }).getByText(/Stacks and queues/).waitFor({ timeout: 10_000 });
      const nav = (await p.getByRole("navigation", { name: "Weeks" }).innerText()).replace(/\s+/g, " "); console.log(`      weeks: ${nav}`);
      if (!/Stacks and queues Empty · opens Mon \d+ \w{3}/.test(nav)) throw new Error("week 6 does not say when it opens");
    });
    if ((await weeksNow()).some((w) => w.number <= 4 && !w.opensOn)) await step(p, "Set open dates (T-06b): week 1 on Mon 26 Oct, then every 7 days, only weeks with no date", async () => {
      await p.goto(`${UNI}/staff/teaching/${await csc201()}`); await p.getByRole("button", { name: "Set open dates" }).click();
      const dlg = p.getByRole("dialog", { name: "Set open dates" }); await dlg.getByLabel("Week 1 opens on").fill("2026-10-26"); await dialogOk(p, "Set open dates");
      await dlg.getByRole("button", { name: "Set dates" }).click(); await dlg.waitFor({ state: "detached" });
      const ws = await weeksNow(); console.log(`      dates: ${ws.map((w) => `${w.number}:${w.opensOn}`).join(" ")}`);
      const want = { 1: "2026-10-26", 2: "2026-11-02", 3: "2026-11-09", 4: "2026-11-16", 5: TODAY, 6: WEEK6_OPENS };
      for (const w of ws) if (want[w.number] && w.opensOn !== want[w.number]) throw new Error(`week ${w.number} opens ${w.opensOn}, expected ${want[w.number]}`);
    });
    w5 = await weekNamed("Hashing");
  }
  if (!w5) throw new Error("no week Hashing");
  if (w5.number !== 5) console.log(`      note: Hashing is week ${w5.number}`);
  const w6 = await weekNamed("Stacks and queues");
  const items = await weekItems(w5.id);
  const hasVideo = items.some((x) => x.kind === "VIDEO");
  const upPanel = p.getByRole("dialog", { name: `Upload to Week ${w5.number}` });
  if (!hasVideo) {
    await step(p, "Week 5 → Upload files: the lecture video, on a slow connection (about 40 KB/s up)", async () => {
      await p.goto(await contentUrl(w5.id)); await p.getByRole("heading", { name: `Week ${w5.number} · Hashing` }).waitFor();
      await p.getByRole("button", { name: "Upload files" }).click(); await upPanel.waitFor(); await dialogOk(p, "Upload to Week 5 (empty)");
      await net({ uploadThroughput: 40 * 1024 });
      await upPanel.locator('input[type="file"]').setInputFiles(F.video);
      await upPanel.getByText(/MB of [\d.]+ MB · \d+%/).waitFor({ timeout: 60_000 });
      for (let i = 0; i < 60; i++) { const t = await upPanel.innerText(); const m = t.match(/· (\d+)%/); if (m && Number(m[1]) >= 25) break; await p.waitForTimeout(1000); }
      const line = (await upPanel.innerText()).match(/[\d.]+ (?:KB|MB) of [\d.]+ MB · \d+%/)?.[0]; console.log(`      progress: ${line}`);
    });
    await step(p, "She reloads the page in the middle (as if the tab closed): the item stays Uploading", async () => {
      await p.reload(); await p.getByRole("heading", { name: `Week ${w5.number} · Hashing` }).waitFor();
      const it = (await weekItems(w5.id)).find((x) => x.kind === "VIDEO"); if (!it || it.status !== "UPLOADING") throw new Error(`the video is ${it?.status}`);
      await row(it.title).getByText("Uploading").filter({ visible: true }).first().waitFor();
    });
  }
  if (!hasVideo || items.find((x) => x.kind === "VIDEO").status === "UPLOADING") {
    let resumedAt = null;
    await step(p, "⋮ → Resume upload (choose the file) → the same file carries on from where it stopped, not from zero", async () => {
      if (!p.url().includes(`week=${w5.id}`)) { await p.goto(await contentUrl(w5.id)); await p.getByRole("heading", { name: `Week ${w5.number} · Hashing` }).waitFor(); }
      await net({ uploadThroughput: 300 * 1024 });
      const it = (await weekItems(w5.id)).find((x) => x.kind === "VIDEO");
      const [chooser] = await Promise.all([p.waitForEvent("filechooser"), itemMenu(it.title, "Resume upload (choose the file)")]);
      await chooser.setFiles(F.video); await upPanel.waitFor();
      // the first reading that is not 0% ("0 B of … · 0%" shows while the TUS client asks the host where it stopped)
      for (let i = 0; i < 80 && resumedAt === null; i++) { const m = (await upPanel.innerText()).match(/· (\d+)%/); if (m && Number(m[1]) > 0) resumedAt = Number(m[1]); else await p.waitForTimeout(150); }
      console.log(`      first progress after resuming: ${resumedAt}%`);
      await upPanel.getByText("Uploaded · preparing for low data (about 20 minutes)").waitFor({ timeout: 120_000 });
      await net({});
      if (resumedAt !== null && resumedAt < 10) throw new Error(`the upload started again from ${resumedAt}%`);
    });
  }
  const needDocs = !items.some((x) => x.kind === "SLIDES");
  if (needDocs) {
    await step(p, "Upload the slides (.pptx), the notes (.pdf), the exercises (.docx) and a .zip together: the .zip is refused in plain words", async () => {
      if (!(await upPanel.isVisible())) { await p.goto(await contentUrl(w5.id)); await p.getByRole("button", { name: "Upload files" }).click(); await upPanel.waitFor(); }
      await upPanel.locator('input[type="file"]').setInputFiles([F.slides, F.notes, F.exercises, zipFile].map((f) => (typeof f === "string" ? { name: basename(f), mimeType: MIME[f.split(".").pop()], buffer: readFileSync(f) } : f)));
      await upPanel.getByText("week5-code.zip: we cannot use this file. Upload a video, audio, PDF, PowerPoint or Word file.").waitFor();
      await upPanel.getByText("Uploaded · converting to a compressed PDF").first().waitFor({ timeout: 60_000 });
      await upPanel.getByText(/^Ready · /).first().waitFor({ timeout: 60_000 });
      await dialogOk(p, "Upload panel - slides converting, PDF ready, zip refused");
      const t = (await upPanel.innerText()).replace(/\s+/g, " "); console.log(`      panel: ${t.slice(0, 500)}`);
      await upPanel.getByRole("button", { name: "Done" }).click();
    });
  }
  await step(p, "The list re-checks itself: the video goes Preparing for low data → Ready with its qualities; the slides and notes Converted", async () => {
    await p.goto(await contentUrl(w5.id));
    const all = await weekItems(w5.id); const v = all.find((x) => x.kind === "VIDEO");
    if (v.status !== "READY") await row(v.title).getByText(/Preparing for low data|Processing/).filter({ visible: true }).first().waitFor({ timeout: 30_000 }).catch(() => {});
    await shot(p, "Week 5 items - video preparing");
    const ready = await waitStatus(w5.id, v.title, /^READY/, 300_000); console.log(`      video: ${ready.statusLabel} · ${ready.meta}`);
    for (const k of ["SLIDES", "NOTES"]) { const d = all.find((x) => x.kind === k); if (d) { const r = await waitStatus(w5.id, d.title, /^(READY|KEPT_ORIGINAL)/, 240_000); console.log(`      ${k}: ${r.statusLabel} · ${r.meta}`); if (r.status !== "READY") throw new Error(`${k} was not converted: ${r.statusLabel}`); } }
    await p.reload(); await row(ready.title).getByText("Ready").filter({ visible: true }).first().waitFor({ timeout: 30_000 });
    if (!/240p\/360p\/480p/.test(ready.meta)) throw new Error(`the video meta: ${ready.meta}`);
  });
  const now = await weekItems(w5.id);
  const vid = now.find((x) => x.kind === "VIDEO");
  if (vid.title !== LECTURE) await step(p, `Rename the video (T-03e) "${vid.title}" → "${LECTURE}"`, async () => {
    await itemMenu(vid.title, "Rename"); const dlg = p.getByRole("dialog", { name: "Rename" }); await dialogOk(p, "Rename");
    await dlg.getByLabel("Title students see").fill(LECTURE); await dlg.getByRole("button", { name: "Save" }).click(); await p.getByText("Renamed").first().waitFor();
  });
  const LECTURE2 = "Lecture 5b: Collisions";
  const second = now.filter((x) => x.kind === "VIDEO")[1];
  if (second && second.title !== LECTURE2) await step(p, `Rename the second lecture "${second.title}" → "${LECTURE2}"; it stays renamed`, async () => {
    await itemMenu(second.title, "Rename"); const dlg = p.getByRole("dialog", { name: "Rename" });
    await dlg.getByLabel("Title students see").fill(LECTURE2); await dlg.getByRole("button", { name: "Save" }).click(); await p.getByText("Renamed").first().waitFor();
    await p.waitForTimeout(5000); const x = (await weekItems(w5.id)).find((y) => y.id === second.id); if (x.title !== LECTURE2) throw new Error(`the title is "${x.title}"`);
  });
  if (now.filter((x) => x.kind === "VIDEO").length < 2) await step(p, `A second short lecture "${LECTURE2}" (about 2 minutes, to Bunny) → Ready, renamed`, async () => {
    await p.getByRole("button", { name: "Upload files" }).click(); await upPanel.waitFor();
    await upPanel.locator('input[type="file"]').setInputFiles({ name: "CSC 201 Week 5 - Collisions lecture.mp4", mimeType: "video/mp4", buffer: readFileSync(F.video) });
    await upPanel.getByText("Uploaded · preparing for low data (about 20 minutes)").waitFor({ timeout: 120_000 }); await upPanel.getByRole("button", { name: "Done" }).click();
    const it = (await weekItems(w5.id)).find((x) => x.kind === "VIDEO" && /Collisions/.test(x.title)); await waitStatus(w5.id, it.title, /^READY/, 300_000);
    await p.reload(); await itemMenu(it.title, "Rename"); const dlg = p.getByRole("dialog", { name: "Rename" });
    await dlg.getByLabel("Title students see").fill(LECTURE2); await dlg.getByRole("button", { name: "Save" }).click(); await p.getByText("Renamed").first().waitFor();
  });
  if (!now.some((x) => x.kind === "LINK")) {
    await step(p, "Add link without https:// → \"Paste the full address, starting with https://\" (Negative)", async () => {
      await p.getByRole("button", { name: "Add link" }).click(); const dlg = p.getByRole("dialog", { name: "Add a link" }); await dialogOk(p, "Add a link");
      await dlg.getByLabel("Title").fill(LINK_TITLE); await dlg.getByLabel("Web address").fill("visualgo.net/en/hashtable");
      await dlg.getByRole("button", { name: "Add link" }).click(); await dlg.getByText(/Paste the full (web )?address, starting with https:\/\//).waitFor();
    }, { allow: [400] });
    await step(p, `Add link "${LINK_TITLE}" with a note, students warned it uses data`, async () => {
      const dlg = p.getByRole("dialog", { name: "Add a link" });
      await dlg.getByLabel("Web address").fill("https://visualgo.net/en/hashtable");
      await dlg.getByLabel("Why students should open it (optional)").fill("Step through linear probing and chaining before the live class.");
      await dlg.getByRole("button", { name: "Add link" }).click(); await dlg.waitFor({ state: "detached" }); await p.getByText("Link added").first().waitFor();
      const it = (await weekItems(w5.id)).find((x) => x.kind === "LINK"); console.log(`      link: ${it.meta}`);
      if (!/visualgo\.net/.test(it.meta)) throw new Error(`the link meta: ${it.meta}`);
    });
  }
  if (!now.some((x) => x.kind === "PAGE")) await step(p, `Add text page "${PAGE_TITLE}" → Published, about a minute's read`, async () => {
    await p.getByRole("button", { name: "Add text page" }).click(); const dlg = p.getByRole("dialog", { name: "Add a text page" });
    await dlg.getByLabel("Title").fill(PAGE_TITLE); await dlg.getByLabel("Text").fill(PAGE_BODY); await dialogOk(p, "Add a text page");
    await dlg.getByRole("button", { name: "Add page" }).click(); await dlg.waitFor({ state: "detached" }); await p.getByText("Page added").first().waitFor();
    await row(PAGE_TITLE).getByText("Published").filter({ visible: true }).first().waitFor();
  });
  await step(p, `Reorder with ↑ (T-03): move "${PAGE_TITLE}" up one; after a reload the order is kept`, async () => {
    await p.goto(await contentUrl(w5.id)); const before = (await weekItems(w5.id)).map((x) => x.title);
    const i = before.indexOf(PAGE_TITLE); if (i < 1) throw new Error(`the page is at ${i}`);
    await p.getByRole("button", { name: `Move ${PAGE_TITLE} up` }).click();
    await p.waitForTimeout(1500); await p.reload(); await p.getByRole("heading", { name: `Week ${w5.number} · Hashing` }).waitFor();
    const after = (await weekItems(w5.id)).map((x) => x.title); console.log(`      order: ${after.join(" | ")}`);
    if (after.indexOf(PAGE_TITLE) !== i - 1) throw new Error("the order was not kept");
    const shown = await p.getByRole("list", { name: `Week ${w5.number} items` }).locator(":scope > li p.text-label").allInnerTexts();
    if (shown.join("|") !== after.join("|")) throw new Error(`the screen shows ${shown.join(" | ")}`);
    // put it back after the link, so the page is the last thing of the week
    await p.getByRole("button", { name: `Move ${PAGE_TITLE} down` }).click(); await p.waitForTimeout(1500);
  });
  await step(p, `Hide "${LINK_TITLE}" from students (T-03k): Hidden chip; then Show to students`, async () => {
    await p.reload(); await itemMenu(LINK_TITLE, "Hide from students"); await p.getByText("Hidden from students").first().waitFor();
    await row(LINK_TITLE).getByText("Hidden", { exact: true }).filter({ visible: true }).first().waitFor(); await shot(p, "Link hidden from students");
    await itemMenu(LINK_TITLE, "Show to students"); await p.getByText("Visible to students").first().waitFor();
  });
  await step(p, "Week 5 as Dr Bello sees it: every item Ready, Converted or Published, with its size and kind", async () => {
    await p.reload(); const its = await weekItems(w5.id); console.log(`      week 5: ${its.map((x) => `${x.kind} "${x.title}" ${x.statusLabel} · ${x.meta}`).join(" || ")}`);
    if (its.some((x) => !["READY"].includes(x.status) || x.hidden)) throw new Error("an item is not ready or hidden");
  });
  await step(p, "Settings (T-08): the form and a live \"What students see\" preview side by side; an objective typed shows in the preview", async () => {
    await p.goto(`${UNI}/staff/teaching/${await csc201()}/settings`); await p.getByRole("heading", { name: "What students see" }).waitFor();
    const obj = "Explain how a hash table handles collisions";
    const first = p.getByLabel("Objective 1", { exact: true }); if ((await first.inputValue()) !== obj) await first.fill(obj);
    await p.getByRole("region", { name: "What students see" }).getByText(obj).waitFor();
    const [f, v] = await Promise.all([p.locator("main form").first().boundingBox(), p.getByRole("region", { name: "What students see" }).boundingBox()]);
    const tabs = await p.getByRole("navigation", { name: "Course" }).boundingBox();
    console.log(`      form x=${Math.round(f.x)} w=${Math.round(f.width)}; preview x=${Math.round(v.x)} w=${Math.round(v.width)}; tabs right ${Math.round(tabs.x + tabs.width)}`);
    if (Math.abs(v.y - f.y) > 4 || Math.abs(v.x + v.width - (tabs.x + tabs.width)) > 4) throw new Error("the preview is not beside the form, filling the width of the tabs");
    await p.getByRole("button", { name: "Save changes" }).click(); await p.getByText("Saved. Students see it under About.").waitFor();
  });
  await step(p, "Settings on a 390 px phone: the preview stacks under the form, nothing runs off the side", async () => {
    await phone(); await p.reload(); await p.getByRole("heading", { name: "What students see" }).waitFor(); await noSideways(p);
    const [f, v] = await Promise.all([p.locator("main form").first().boundingBox(), p.getByRole("region", { name: "What students see" }).boundingBox()]);
    if (v.y < f.y + f.height) throw new Error("the preview is not under the form");
    await p.getByText("Objectives (up to 8)").scrollIntoViewIfNeeded(); await shot(p, "Phone - course settings objectives");
    await desk();
  });
  // Every later run: a fresh short upload to week 6 (Bunny, Ready) and its deletion (T-03f), so regressions upload for real.
  if (hasVideo && w6) {
    const pan = p.getByRole("dialog", { name: `Upload to Week ${w6.number}` });
    const clipRow = () => p.getByRole("list", { name: `Week ${w6.number} items` }).getByRole("listitem").first();
    const left = await weekItems(w6.id);
    if (left.length) await step(p, `Week 6: delete what an earlier run left (${left.map((x) => x.title).join(", ")})`, async () => {
      await p.goto(await contentUrl(w6.id));
      for (const x of left) { await itemMenu(x.title, "Delete"); await p.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click(); await p.getByText(/Deleted “/).first().waitFor(); await p.waitForTimeout(1000); }
    });
    await step(p, "Week 6: upload a 20-second clip on a slow line: with the panel open only the panel shows the progress (one loader)", async () => {
      await p.goto(await contentUrl(w6.id)); await p.getByRole("button", { name: "Upload files" }).click(); await pan.waitFor();
      await net({ uploadThroughput: 12 * 1024 }); tusLog.length = 0;
      await pan.locator('input[type="file"]').setInputFiles(F.clip);
      await pan.getByText(/(KB|MB) of [\d.]+ (KB|MB) · \d+%/).waitFor({ timeout: 60_000 }); await clipRow().waitFor();
      const inPanel = await pan.getByText(/ of [\d.]+ (KB|MB) · \d+%/).count(); const onRow = await clipRow().getByRole("progressbar").count();
      const rowText = (await clipRow().innerText()).replace(/\s+/g, " "); console.log(`      panel loaders ${inPanel}, row bars ${onRow}; row: ${rowText}`);
      if (onRow || / of [\d.]+ (KB|MB) · \d+%/.test(rowText)) throw new Error("the row behind the panel shows a second loader");
      if (!/Uploading/.test(rowText)) throw new Error("the row does not say Uploading");
    });
    await step(p, "Close the panel (Done): now the row shows the bar and percentage, so the upload stays visible", async () => {
      await pan.getByRole("button", { name: "Done" }).click(); await pan.waitFor({ state: "hidden" });
      await clipRow().getByRole("progressbar").waitFor(); await p.getByText(/Keep this page open/).waitFor();
    });
    await step(p, "She reloads the page mid-upload (as if the tab closed), once the host has a first part: the clip stays Uploading", async () => {
      for (let i = 0; i < 90 && !tusLog.some((x) => /^PATCH 204/.test(x)); i++) await p.waitForTimeout(1000);
      if (!tusLog.some((x) => /^PATCH 204/.test(x))) throw new Error(`the host confirmed no part: ${tusLog.join(" · ")}`);
      await p.reload(); await p.getByRole("heading", { name: `Week ${w6.number} · Stacks and queues` }).waitFor();
      await clipRow().getByText("Uploading").filter({ visible: true }).first().waitFor();
    });
    await step(p, "⋮ → Resume upload (choose the file) → it carries on from where it stopped, not from zero; then Ready", async () => {
      await net({ uploadThroughput: 60 * 1024 });
      const it = (await weekItems(w6.id)).find((x) => x.kind === "VIDEO");
      const [chooser] = await Promise.all([p.waitForEvent("filechooser"), itemMenu(it.title, "Resume upload (choose the file)")]);
      await chooser.setFiles(F.clip); await pan.waitFor();
      tusLog.length = 0;
      let at = null; for (let i = 0; i < 80 && at === null; i++) { const m = (await pan.innerText()).match(/· (\d+)%/); if (m && Number(m[1]) > 0) at = Number(m[1]); else await p.waitForTimeout(150); }
      console.log(`      first progress after resuming: ${at}%; the video host: ${tusLog.join(" · ")}`);
      await pan.getByText("Uploaded · preparing for low data (about 20 minutes)").waitFor({ timeout: 120_000 }); await net({});
      await shot(p, "Clip uploaded after resuming");
      if (at !== null && at < 10) throw new Error(`the upload started again from ${at}%`);
      await pan.getByRole("button", { name: "Done" }).click();
      await waitStatus(w6.id, it.title, /^READY/, 300_000);
    });
    await step(p, "Rename the clip the moment it is Ready; a minute later (after the audio-only file is made) the new title has stuck", async () => {
      await p.reload(); const it = (await weekItems(w6.id)).find((x) => x.kind === "VIDEO");
      await itemMenu(it.title, "Rename"); const dlg = p.getByRole("dialog", { name: "Rename" });
      await dlg.getByLabel("Title students see").fill("Stacks demo (short clip)"); await dlg.getByRole("button", { name: "Save" }).click(); await p.getByText("Renamed").first().waitFor();
      for (let i = 0; i < 18; i++) { await p.waitForTimeout(5000); const x = (await weekItems(w6.id)).find((y) => y.id === it.id); if (x.title !== "Stacks demo (short clip)") throw new Error(`the title went back to "${x.title}" after ${(i + 1) * 5} s`); }
    });
    await step(p, "Delete the clip (T-03f): \"Delete Week 6 …? Students lose access.\" → deleted", async () => {
      await p.goto(await contentUrl(w6.id)); const it = (await weekItems(w6.id)).find((x) => x.kind === "VIDEO");
      await itemMenu(it.title, "Delete"); const dlg = p.getByRole("alertdialog"); await dialogOk(p, "Delete the clip");
      await dlg.getByText(/Students lose access/).waitFor(); await dlg.getByRole("button", { name: "Delete" }).click(); await p.getByText(/Deleted “/).first().waitFor();
      if ((await weekItems(w6.id)).some((x) => x.id === it.id)) throw new Error("still there");
    });
  }
});

// ================================================================== N · announcement (T-05) and the student's bell and email
await group("N", "Announcement \"Week 5 is up\" to all CSC 201 students (T-05); Adeola gets the bell item and the email", async () => {
  await asLecturer(BELLO);
  const off = await csc201();
  const all = (await T(`/content/offerings/${off}/announcements`)).body.items;
  const first = !all.some((x) => /^Week 5 is up/.test(x.title));
  const title = first ? "Week 5 is up; live class on Thursday" : `Reminder (run ${RUN}): live class on Thursday at 6 pm`;
  await step(p, "Announcements → Send with no title: \"Give the announcement a title.\" (Negative)", async () => {
    await p.goto(`${UNI}/staff/teaching/${off}/announcements`); await p.getByRole("heading", { name: "New announcement" }).waitFor();
    await p.getByRole("button", { name: /^Send/ }).click(); await p.getByText(/Give the announcement a title/).waitFor();
  }, { allow: [400] });
  let t0 = 0;
  await step(p, first ? `Send "${title}" to All students, also by email → "Sent to n students"` : `Send "${title}" to Students I choose: Adeola (live search), also by email`, async () => {
    if (!first) { await p.getByLabel("Students I choose").check(); await p.getByLabel("Find students").fill("Okafor"); await p.getByLabel("Adeola Okafor").check(); }
    await p.getByLabel("Title").fill(title);
    await p.getByLabel("Message").fill("Week 5 (Hashing) is open: Lecture 5, the slides and the notes. Watch the lecture before Thursday's live class at 6 pm and try Exercises 5.1 to 5.4.");
    await shot(p, "Announcement ready to send");
    t0 = Date.now(); await p.getByRole("button", { name: /^Send to \d+ students?/ }).click(); await p.getByText(/^Sent to \d+ students?/).first().waitFor();
    await p.getByRole("heading", { name: /^Sent \(\d+\)/ }).waitFor(); await p.getByText(title).first().waitFor();
  });
  await step(p, "The dev email log: Adeola's announcement email arrived (template content.announcement)", async () => {
    const m = await waitEmail(STU.email, t0, (e) => (e.subject ?? "").includes(title.slice(0, 20)) || (e.body ?? "").includes(title.slice(0, 20)), { settled: true });
    console.log(`      email: ${m.status} · ${m.subject}`); if (m.status === "FAILED") throw new Error("the email failed");
  });
  await asStudent();
  await step(s, "Adeola's bell: the unread dot; open it → the announcement is there; choosing it opens CSC 201", async () => {
    await s.goto(`${UNI}/`); const bell = s.getByRole("button", { name: /^Notifications/ }).filter({ visible: true }).first();
    for (let i = 0; i < 10 && !/unread/.test((await bell.getAttribute("aria-label")) ?? ""); i++) await s.waitForTimeout(500);
    const label = await bell.getAttribute("aria-label"); console.log(`      bell: ${label}`); if (!/unread/.test(label)) throw new Error("no unread count on the bell");
    await bell.click(); const item = s.getByRole("link", { name: new RegExp(title.slice(0, 20).replace(/[()]/g, ".")) }).first();
    await item.waitFor({ timeout: 10_000 }); await shot(s, "Adeola's bell with the announcement");
    const href = await item.getAttribute("href"); console.log(`      bell item → ${href}`);
    await item.click(); await s.waitForURL(/\/courses\/.*tab=announcements/); await s.getByRole("heading", { name: /CSC 201 · Data Structures/ }).waitFor(); await s.getByText(title).first().waitFor();
  });
  await step(s, "CSC 201 → Announcements tab lists it", async () => {
    await s.goto(`${UNI}/courses/${off}?tab=announcements`); await s.getByText(title).first().waitFor();
  });
});

// ================================================================== S · the student learns (L-03 … L-09b, Home "Continue")
await group("S", "Adeola learns: My courses → CSC 201 → week 5; data cost first; 360p, quality, audio only, speed, stop; resume; slides, notes, link, page", async () => {
  await asStudent();
  const mine = (await studentApi("/content/me/courses")).body;
  const c = mine.items.find((x) => x.course.code === "CSC 201"); if (!c) throw new Error("CSC 201 is not in her courses");
  const off = c.offeringId; const base = `${UNI}/courses/${off}`;
  const o = (await studentApi(`/content/me/offerings/${off}`)).body;
  const w5 = o.weeks.find((w) => w.title === "Hashing"); const w6 = o.weeks.find((w) => w.title === "Stacks and queues");
  const wk = (await studentApi(`/content/me/weeks/${w5.id}`)).body;
  const it = (k) => wk.items.find((x) => x.kind === k);
  await step(s, "My courses (L-03): a card per registered course; CSC 201 with Dr Bello, progress and \"Now: Week 5 · Hashing\"; empty ones say so", async () => {
    await s.getByRole("link", { name: "My courses" }).first().click(); await s.waitForURL(/\/courses$/);
    const card = s.getByRole("link", { name: /CSC 201/ }).first(); const t = (await card.innerText()).replace(/\s+/g, " "); console.log(`      card: ${t}`);
    for (const re of [/Dr Funmi Bello/, /weeks done/, /Now: Week 5 · Hashing/]) if (!re.test(t)) throw new Error(`the card does not say ${re}`);
    await expectText(/Nothing added yet/); await expectText(/2026\/2027 · 1st semester/);
  });
  const kb1 = await pageWeight(base); const kb2 = await pageWeight(`${base}/weeks/${w5.id}`);
  console.log(`      page weight with the cache off: course page ${kb1} KB, week page ${kb2} KB`);
  await step(s, "Course page (L-04): title, lecturer · units · semester, course progress; weeks done/in progress, week 6 locked with its date", async () => {
    await s.goto(base); await s.getByRole("heading", { name: /CSC 201 · Data Structures/ }).waitFor();
    await expectText(/Dr Funmi Bello · 3 units · 2026\/2027 · 1st semester/);
    const weeks = (await s.getByRole("list", { name: "Weeks" }).innerText()).replace(/\s+/g, " "); console.log(`      weeks: ${weeks}`);
    if (!/Stacks and queues Opens Mon \d+ \w{3} Locked/.test(weeks)) throw new Error("week 6 does not show its date and the lock");
  });
  await step(s, `Week 5 (L-05): Dr Bello's note, the items in her order, each with its data cost before it opens (${kb2} KB for this page)`, async () => {
    await s.getByRole("link", { name: /Week 5: Hashing/ }).click(); await s.getByRole("heading", { name: "Week 5 · Hashing" }).waitFor();
    await expectText(/Note from Dr Funmi Bello/i);
    const list = s.getByRole("list", { name: "Week 5 materials" });
    const titles = await list.locator("li .text-label-lg").allInnerTexts(); console.log(`      items: ${titles.join(" | ")}`);
    if (titles.join("|") !== wk.items.map((x) => x.title).join("|")) throw new Error("not in Dr Bello's order");
    const t = (await list.innerText()).replace(/\s+/g, " "); console.log(`      costs: ${t.slice(0, 500)}`);
    for (const x of wk.items) if (!x.dataCost) throw new Error(`${x.title} has no data cost`);
    for (const x of wk.items.filter((y) => ["PDF", "SLIDES", "NOTES"].includes(y.kind))) {
      const r = (await list.locator("li").filter({ hasText: x.title }).first().innerText()).replace(/\s+/g, " ");
      if (/play_circle|slideshow|play_arrow/.test(r)) throw new Error(`${x.title} (${x.kind}) shows a play icon`);
    }
    if (wk.items.some((x) => x.kind === "VIDEO" && !x.progress?.done) && !/≈ [\d.]+ (MB|KB)/.test(t)) throw new Error("the video's size is not shown"); // a Done video shows Done instead
    if (kb1 > 500 || kb2 > 500) throw new Error(`a page is over 500 KB: course ${kb1} KB, week ${kb2} KB`);
  });
  // the lecture she has not finished (Lecture 5 was watched to the end in an earlier run: it shows Done)
  const v = wk.items.find((x) => x.kind === "VIDEO" && !x.progress?.done) ?? it("VIDEO");
  const LEC = v.title;
  let pb = null;
  await step(s, "The lecture (L-06): nothing loads before play; \"Plays at 360p: about … MB\", Play at 360p, Audio only with its size; quality menu with sizes", async () => {
    mediaCalls = [];
    await s.getByRole("link", { name: new RegExp(LEC.replace(/[()]/g, ".")) }).first().click(); await s.getByRole("heading", { name: LEC }).waitFor();
    pb = (await studentApi(`/content/me/items/${v.id}/playback`)).body;
    console.log(`      playback: default ${pb.defaultQuality}, ${pb.qualities.map((q) => `${q.quality} ${q.sizeLabel}`).join(", ")}, audio ${pb.audio?.kind} ${pb.audio?.sizeLabel}, resumeAt ${pb.resumeAt}`);
    await s.getByText(/Plays at 360p: about [\d.]+ (MB|KB) for the whole lecture/).waitFor();
    await s.getByRole("button", { name: pb.finished ? "Watch again" : pb.resumeAt ? /^Resume at / : "Play at 360p" }).waitFor();
    await s.getByRole("button", { name: /^Audio only · / }).first().waitFor();
    await s.getByRole("group", { name: "Video or audio" }).waitFor(); await expectText(/Uses about [\d.]+ MB a minute\. Audio only would use [\d.]+ (KB|MB) \(saves about \d+%\)\./);
    await s.getByRole("button", { name: /^Quality: 360p · / }).click(); const menu = s.getByRole("menu", { name: "Quality" }); await menu.waitFor();
    const chips = (await menu.innerText()).replace(/\s+/g, " "); console.log(`      quality menu: ${chips}`); await shot(s, "Quality menu open");
    for (const re of [/Auto changes with your connection/, /240p · [\d.]+ MB about/, /360p · [\d.]+ MB \(recommended\)/, /480p · [\d.]+ MB/]) if (!re.test(chips)) throw new Error(`the menu has no ${re}`);
    if ((await menu.getByRole("menuitemradio", { name: /360p/ }).getAttribute("aria-checked")) !== "true") throw new Error("360p is not ticked");
    const box = await menu.boundingBox(); const vh = await s.evaluate(() => innerHeight); if (box.y < 0 || box.y + box.height > vh) throw new Error("the menu runs off the window");
    await s.keyboard.press("Escape"); await menu.waitFor({ state: "detached" });
    await s.waitForTimeout(1500);
    if (mediaCalls.length) throw new Error(`media loaded before play: ${mediaCalls.slice(0, 3).join(", ")}`);
  });
  await step(s, "Play at 360p in Chrome (hls.js): the lecture plays", async () => {
    await s.getByRole("button", { name: /^(Play at 360p|Resume at |Watch again)/ }).click();
    let start = pb.resumeAt ?? 0; await playUntil(start + 2);
    if (start > 30) { // an earlier run watched this far: she goes back to revise from the start (no new watched time, so the lecture stays unfinished)
      await s.getByLabel("Position").fill("5"); await s.waitForTimeout(1500); start = (await mediaState()).t; console.log(`      back to ${start.toFixed(1)} s`);
    }
    await playUntil(start + 6);
    const m = await mediaState(); console.log(`      playing: ${m.tag} at ${m.t.toFixed(1)} s, ${m.src.slice(0, 60)}…`);
    if (m.paused) throw new Error("paused");
    if (/^\s*$/.test(m.src)) throw new Error("no source");
  });
  await step(s, "Switch to 240p while it plays: it carries on at the same place", async () => {
    const before = (await mediaState()).t; await s.getByRole("button", { name: /^Quality: / }).click(); await s.getByRole("menuitemradio", { name: /^240p/ }).click(); await s.waitForTimeout(3000);
    const m = await playUntil(before + 1); console.log(`      240p: from ${before.toFixed(1)} → ${m.t.toFixed(1)}`);
    if (m.t < before - 3) throw new Error(`it went back to ${m.t}`);
    await s.getByRole("button", { name: /^Quality: 240p · / }).waitFor();
  });
  await step(s, "Audio only: the picture goes, \"Audio only\" shows, the sound carries on from the same place", async () => {
    const before = (await mediaState()).t; await s.getByRole("group", { name: "Video or audio" }).getByRole("button", { name: "Audio only" }).click(); await s.waitForTimeout(3000);
    await s.getByText("Audio only", { exact: true }).first().waitFor(); await expectText(/Listening · [\d.]+ (KB|MB) · about [\d.]+ MB a minute/);
    if (await s.getByRole("button", { name: /^Quality:/ }).count()) throw new Error("the quality button shows in audio mode");
    const m = await playUntil(before + 1); console.log(`      audio: ${m.tag} from ${before.toFixed(1)} → ${m.t.toFixed(1)} (${m.src.slice(0, 50)}…)`);
    if (m.t < before - 3) throw new Error(`it went back to ${m.t}`);
    if (await s.locator("main video:visible").count()) throw new Error("the picture still shows");
  });
  await step(s, "Back to 360p, speed 1.5x: the playback rate changes", async () => {
    await s.getByRole("group", { name: "Video or audio" }).getByRole("button", { name: "Video" }).click(); await s.waitForTimeout(1500);
    await s.getByRole("button", { name: /^Quality: / }).click(); await s.getByRole("menuitemradio", { name: /^360p/ }).click(); await s.waitForTimeout(2500);
    await pickOption(s, "Speed", "1.5"); await s.waitForTimeout(2000);
    const m = await mediaState(); if (m.rate !== 1.5) throw new Error(`rate ${m.rate}`);
  });
  // (her place, Continue and Resume on a lecture she has not finished; group V covers them with fresh clips once both lectures are done)
  if (!v.progress?.done) {
  let stoppedAt = 0;
  await step(s, "She watches on to about 0:45 and pauses (the place is saved)", async () => {
    await playUntil(45); await pickOption(s, "Speed", "1"); await s.getByRole("button", { name: "Pause" }).click(); await s.waitForTimeout(2500);
    stoppedAt = Math.floor((await mediaState()).t); console.log(`      paused at ${stoppedAt} s`);
  });
  await step(s, "She leaves for Home: \"Continue where you stopped · CSC 201\" with the lecture", async () => {
    await s.goto(`${UNI}/`); const card = s.getByRole("link", { name: /Continue where you stopped · CSC 201/ }); await card.waitFor();
    const t = (await card.innerText()).replace(/\s+/g, " "); console.log(`      continue: ${t}`); if (!t.includes(LEC)) throw new Error("not the lecture");
  });
  await step(s, "Continue → the player says \"We saved your place at 0:4x\" and offers Resume at that time; it resumes there", async () => {
    await s.getByRole("link", { name: /Continue where you stopped/ }).click(); await s.getByRole("heading", { name: LEC }).waitFor();
    const b = s.getByRole("button", { name: /^Resume at \d+:\d\d/ }); await b.waitFor(); const label = await b.innerText(); console.log(`      ${label}`);
    const [mm, ss] = label.match(/(\d+):(\d\d)/).slice(1).map(Number); if (Math.abs(mm * 60 + ss - stoppedAt) > 6) throw new Error(`resume at ${mm}:${ss}, stopped at ${stoppedAt}`);
    await s.getByText(/We saved your place at \d+:\d\d/).waitFor();
    await b.click(); const m = await playUntil(stoppedAt + 1); if (m.t < stoppedAt - 6) throw new Error(`started at ${m.t}`);
    // back over what she has seen: no new watched time, and her place stays before the end
    await s.getByRole("button", { name: "Pause" }).click(); await s.waitForTimeout(1500);
  });
  }
  const docs = wk.items.filter((x) => ["SLIDES", "PDF", "NOTES"].includes(x.kind));
  for (const d of docs) await step(s, `${d.title} (L-09): name, PDF · size${d.kind === "SLIDES" ? " · turned into a PDF" : ""} first; Show it on this page → shown, counts as done`, async () => {
    await s.goto(`${base}/items/${d.id}`); await s.getByRole("heading", { name: d.title }).waitFor();
    const t = await mainText(); console.log(`      ${d.kind}: ${t.slice(0, 220)}`);
    if (!/PDF · [\d.]+ (KB|MB)/.test(t)) throw new Error("no PDF size");
    if (d.kind !== "PDF" && !/turned into a PDF/.test(t)) throw new Error("not said to be converted");
    if (/\b1 pages\b/.test(t)) throw new Error("it says 1 pages");
    await s.getByRole("button", { name: "Show it on this page" }).click(); await s.locator("main iframe").waitFor(); await s.waitForTimeout(2500);
    const src = await s.locator("main iframe").getAttribute("src");
    const xfo = await s.evaluate(async (u) => (await fetch(u, { method: "GET" })).headers.get("x-frame-options"), src); console.log(`      inline PDF: X-Frame-Options ${xfo ?? "none"}`);
    if (/deny/i.test(xfo ?? "")) throw new Error("the file is sent with X-Frame-Options DENY: the browser refuses to show it inline");
    if (s.frames().some((f) => f.url().startsWith("chrome-error:"))) throw new Error("the inline PDF frame shows a browser error (refused to connect)");
    await shot(s, `${d.title} - shown inline`);
    await s.getByText("Done", { exact: true }).first().waitFor();
  });
  const lk = it("LINK");
  if (lk) await step(s, `${lk.title} (L-05b): the site, Dr Bello's note, "This leaves the portal and uses your mobile data.", Open link (new tab)`, async () => {
    await s.goto(`${base}/items/${lk.id}`); await s.getByRole("heading", { name: lk.title }).waitFor();
    await expectText(/This leaves the portal and uses your mobile data\./); await expectText(/visualgo\.net/);
    const open = s.getByRole("link", { name: "Open link" });
    if ((await open.getAttribute("target")) !== "_blank" || !/^https:\/\/visualgo\.net/.test(await open.getAttribute("href"))) throw new Error("the link does not open visualgo.net in a new tab");
    const tab = s.waitForEvent("popup", { timeout: 15_000 }).catch(() => null); await open.click(); const t = await tab;
    if (t) { await t.waitForTimeout(1500); await t.close(); await s.bringToFront(); } else console.log("      (no new tab reported by the browser)");
    await s.waitForTimeout(1000); const w = (await studentApi(`/content/me/items/${lk.id}`)).body; if (!w.item.progress?.done) throw new Error("opening the link did not count as done");
  });
  const pg = it("PAGE");
  if (pg) await step(s, `${pg.title} (L-09b): the text, then Mark as done and continue → back to the week, which counts it Done`, async () => {
    await s.goto(`${base}/items/${pg.id}`); await s.getByRole("heading", { name: pg.title }).waitFor(); await expectText(/Before Thursday's live class/);
    await s.getByRole("button", { name: /Mark as done and continue|Continue/ }).click(); await s.waitForURL(/\/weeks\/|\/items\//);
  });
  await step(s, "Week 5 now: the slides, notes, link and page Done, the lecture part-watched; This week shows the new count", async () => {
    await s.goto(`${base}/weeks/${w5.id}`); await s.getByRole("heading", { name: "Week 5 · Hashing" }).waitFor();
    const w = (await studentApi(`/content/me/weeks/${w5.id}`)).body; console.log(`      ${w.progressLabel}: ${w.items.map((x) => `${x.title}=${x.progress?.done ? "done" : (x.progress?.percentWatched ?? 0) + "%"}`).join(", ")}`);
    if (w.itemsDone < w.itemsTotal - 1 - w.items.filter((x) => x.kind === "VIDEO" && !x.progress?.done).length + 1) throw new Error(`only ${w.progressLabel}`);
    await s.getByText(w.progressLabel).first().waitFor();
    const lec = w.items.find((x) => x.id === v.id); if (!lec.progress?.done && !lec.progress?.positionSeconds) throw new Error("the lecture has no saved place");
  });
  await step(s, "Closed week 6 (E-16): \"Opens Mon …\" page, \"Come back then.\" and Go to Week 5", async () => {
    await s.goto(`${base}/weeks/${w6.id}`); await s.getByRole("heading", { name: /^Opens Mon \d+ \w{3}/ }).waitFor();
    await expectText(/Week 6 opens Mon \d+ \w{3}\. Come back then\./); await s.getByRole("link", { name: "Go to Week 5" }).waitFor();
  }, { allow: [409] });
  const empty = mine.items.find((x) => x.empty);
  if (empty) await step(s, `An empty course (E-11): ${empty.course.code} says "Nothing here yet" and who will add it`, async () => {
    await s.goto(`${UNI}/courses/${empty.offeringId}`); await s.getByRole("heading", { name: "Nothing here yet" }).waitFor(); const t = await mainText(); console.log(`      E-11: ${t.slice(0, 200)}`);
  });
});

// ================================================================== V · the end of a video: Done at once, Watch again, one measure
// Dr Bello adds three 20-second clips to week 5 (Bunny); Adeola plays one to the end at 1x, one at 2x, and on the third she
// plays a few seconds and leaves (resume), then jumps to the end (not Done, Watch again). Dr Bello deletes the clips after.
const CLIPS = ["Quick check A (1x)", "Quick check B (2x)", "Quick check C (resume)"];
await group("V", "End of a video (owner's report): Done in the player and on the week at once, Watch again from 0:00, resume, seeking is not watching", async () => {
  await asLecturer(BELLO);
  const w5 = await weekNamed("Hashing");
  await step(p, "Dr Bello uploads three 20-second clips to week 5 (straight to Bunny) → all Ready", async () => {
    await p.goto(await contentUrl(w5.id)); const pan = p.getByRole("dialog", { name: `Upload to Week ${w5.number}` });
    for (const x of await weekItems(w5.id)) if (/^Quick check/i.test(x.title)) { await itemMenu(x.title, "Delete"); await p.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click(); await p.getByText(/Deleted “/).first().waitFor(); await p.waitForTimeout(800); }
    await p.getByRole("button", { name: "Upload files" }).click(); await pan.waitFor();
    await pan.locator('input[type="file"]').setInputFiles(CLIPS.map((t, i) => ({ name: `quick-check-${"abc"[i]}.mp4`, mimeType: "video/mp4", buffer: readFileSync(F.clip) })));
    await p.waitForFunction(() => (document.body.innerText.match(/Uploaded · preparing for low data/g) ?? []).length >= 3, null, { timeout: 180_000 });
    await pan.getByRole("button", { name: "Done" }).click();
    const its = (await weekItems(w5.id)).filter((x) => /^Quick check [abc]$/i.test(x.title));
    if (its.length !== 3) throw new Error(`expected 3 new clips, found ${its.map((x) => x.title).join(", ")}`);
    for (const [i, it] of its.entries()) {
      await waitStatus(w5.id, it.title, /^READY/, 300_000);
      await p.reload(); await itemMenu(it.title, "Rename"); const dlg = p.getByRole("dialog", { name: "Rename" });
      await dlg.getByLabel("Title students see").fill(CLIPS[i]); await dlg.getByRole("button", { name: "Save" }).click(); await p.getByText("Renamed").first().waitFor();
    }
  });
  await asStudent();
  const c0 = (await studentApi("/content/me/courses")).body.items.find((x) => x.course.code === "CSC 201");
  const base = `${UNI}/courses/${c0.offeringId}`;
  const wk = () => studentApi(`/content/me/weeks/${w5.id}`).then((r) => r.body);
  const clip = async (t) => (await wk()).items.find((x) => x.title === t);
  async function playToEnd(title, speed) {
    const it = await clip(title);
    await s.goto(`${base}/weeks/${w5.id}`); await s.getByRole("link", { name: new RegExp(title.replace(/[()]/g, ".")) }).click(); await s.getByRole("heading", { name: title }).waitFor();
    await s.getByRole("button", { name: /^Play at 360p/ }).click(); await playUntil(1);
    if (speed !== 1) await pickOption(s, "Speed", String(speed));
    await s.waitForFunction(() => { const m = document.querySelector("main video"); return m && m.ended; }, null, { timeout: 60_000 });
    await s.getByText("Done ✓").first().waitFor({ timeout: 10_000 }); await shot(s, `${title} - Done in the player`);
    await s.getByRole("link", { name: `Week ${(await wk()).number}` }).first().click(); await s.getByRole("heading", { name: /^Week \d+ · Hashing/ }).waitFor();
    const row = s.getByRole("list", { name: /materials/ }).locator("li").filter({ hasText: title });
    await row.getByText("Done", { exact: true }).waitFor({ timeout: 10_000 });
    const api = await clip(title); console.log(`      ${title}: ${api.progress.percentWatched}% · done ${api.progress.done} · finished ${api.progress.finished}`);
    if (!api.progress.done || api.progress.percentWatched < 90) throw new Error(`not done: ${api.progress.percentWatched}%`);
    return it;
  }
  await step(s, `"${CLIPS[0]}" played to the end at 1x: "Done ✓" in the player at once; back on the week (no reload) it says Done`, () => playToEnd(CLIPS[0], 1));
  await step(s, `Open it again: "Watch again" from 0:00, no "We saved your place" banner`, async () => {
    await s.getByRole("link", { name: new RegExp(CLIPS[0].replace(/[()]/g, ".")) }).click();
    await s.getByRole("button", { name: "Watch again" }).waitFor(); await noText(/We saved your place/);
    const pb = (await studentApi(`/content/me/items/${(await clip(CLIPS[0])).id}/playback`)).body; if (pb.resumeAt !== 0 || !pb.finished) throw new Error(`resumeAt ${pb.resumeAt}, finished ${pb.finished}`);
  });
  await step(s, `"${CLIPS[1]}" played to the end at 2x: Done too, bar full`, () => playToEnd(CLIPS[1], 2));
  const third = await clip(CLIPS[2]);
  await step(s, `"${CLIPS[2]}": she plays about 6 seconds, pauses and goes back to the week; the row says how much she watched (one measure)`, async () => {
    await s.goto(`${base}/items/${third.id}`); await s.getByRole("button", { name: /^Play at 360p/ }).click(); await playUntil(6);
    await s.getByRole("button", { name: "Pause" }).click(); await s.waitForTimeout(1500);
    await s.getByRole("link", { name: `Week ${(await wk()).number}` }).first().click(); await s.getByRole("heading", { name: /^Week \d+ · Hashing/ }).waitFor();
    const row = (await s.getByRole("list", { name: /materials/ }).locator("li").filter({ hasText: CLIPS[2] }).innerText()).replace(/\s+/g, " "); console.log(`      row: ${row}`);
    if (!/\d+ s of 20 s watched/.test(row)) throw new Error(`the row: ${row}`);
  });
  await step(s, `Home: "Continue where you stopped" offers "${CLIPS[2]}"`, async () => {
    await s.goto(`${UNI}/`); const card = s.getByRole("link", { name: /Continue where you stopped/ }); await card.waitFor();
    const t = (await card.innerText()).replace(/\s+/g, " "); console.log(`      continue: ${t}`); if (!t.includes(CLIPS[2])) throw new Error("not the half-watched clip");
  });
  await step(s, "Continue → \"Resume at 0:0x\" with \"We saved your place\"", async () => {
    await s.getByRole("link", { name: /Continue where you stopped/ }).click(); await s.getByRole("button", { name: /^Resume at 0:0\d/ }).waitFor(); await s.getByText(/We saved your place at 0:0\d/).waitFor();
  });
  await step(s, "Negative - she drags to the end and lets it finish: not Done (seeking is not watching); next time it offers Watch again, and Continue does not", async () => {
    await s.getByRole("button", { name: /^Resume at/ }).click(); await playUntil(7);
    await s.getByLabel("Position").fill("18"); await s.waitForFunction(() => { const m = document.querySelector("main video"); return m && m.ended; }, null, { timeout: 30_000 }); await s.waitForTimeout(2500);
    const api = await clip(CLIPS[2]); console.log(`      after seeking: ${api.progress.percentWatched}% · done ${api.progress.done}`);
    if (api.progress.done) throw new Error("seeking to the end counted as watched");
    await s.reload(); await s.getByRole("button", { name: "Watch again" }).waitFor();
    await s.goto(`${UNI}/`); await s.getByRole("heading", { name: /Your semester/ }).first().waitFor(); await s.waitForTimeout(1000);
    const cont = await s.getByRole("link", { name: /Continue where you stopped/ }).innerText().catch(() => ""); if (cont.includes(CLIPS[2])) throw new Error("Continue still offers the clip she reached the end of");
  });
  await asLecturer(BELLO);
  await step(p, "Dr Bello removes the three test clips from week 5", async () => {
    await p.goto(await contentUrl(w5.id));
    for (const t of CLIPS) { await itemMenu(t, "Delete"); await p.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click(); await p.getByText(/Deleted “/).first().waitFor(); await p.waitForTimeout(800); }
  });
});

// ================================================================== P · the lecturer sees progress (T-07, T-07b, CSV)
await group("P", "Dr Bello sees the class's progress (T-07): Adeola's %, videos, minutes, last active; her detail (T-07b); CSV", async () => {
  await asLecturer(BELLO);
  const off = await csc201(); const base = `${UNI}/staff/teaching/${off}/students`;
  await step(p, "Students tab: chips with counts, live search \"Okafor\" (no button), Adeola's row", async () => {
    await p.goto(base); await p.getByRole("link", { name: /Inactive 14\+ days/ }).waitFor();
    await p.getByRole("searchbox", { name: "Search students" }).fill("Okafor"); await p.waitForURL(/q=Okafor/);
    const r = (await p.getByRole("row").filter({ hasText: STU.matric }).first().innerText()).replace(/\s+/g, " "); console.log(`      row: ${r}`);
    if (!/\d+%/.test(r) || !/of \d+/.test(r) || /Never/.test(r)) throw new Error(`the row: ${r}`);
    const pr = (await T(`/content/offerings/${off}/progress?q=Okafor`)).body.items.find((x) => x.matricNumber === STU.matric);
    console.log(`      API: ${pr.percent}% · ${pr.videosLabel} · ${pr.minutesWatched} min · ${pr.lastActiveLabel} · ${pr.statusLabel}`);
    if (!pr.minutesWatched && pr.minutesWatched !== 0) throw new Error("no minutes");
  });
  await step(p, "Details (T-07b): her weeks (n of m, Done) and the lecture's minutes and %", async () => {
    await p.getByRole("button", { name: `Details for ${STU.name}` }).click(); const sh = p.getByRole("dialog", { name: STU.name }); await sh.getByText("Videos").waitFor();
    await sh.getByText(LECTURE).waitFor(); await dialogOk(p, "Adeola's progress");
    const t = (await sh.innerText()).replace(/\s+/g, " "); console.log(`      T-07b: ${t.slice(0, 400)}`);
    if (!/of \d+ min watched · \d+%/.test(t)) throw new Error("no watched label and % for the lecture");
    await p.keyboard.press("Escape");
  });
  await step(p, "Export: the CSV has the columns and Adeola's row", async () => {
    const d = await download(p, p.getByRole("link", { name: "Export" }));
    const lines = d.buf.toString("utf8").trim().split(/\r?\n/); console.log(`      ${d.name}: ${lines[0]} | ${lines.find((l) => l.includes(STU.matric))}`);
    if (!/^student,matric_number,centre,percent,weeks_done,videos_watched,minutes_watched,last_active,status/.test(lines[0])) throw new Error("the header");
    if (!lines.some((l) => l.includes(STU.matric))) throw new Error("no Adeola");
  });
});

// ================================================================== E · refusals and edges
await group("E", "Refusals: Chidinma (not registered) cannot open CSC 201 or get a playback link; another lecturer cannot open or change CSC 201", async () => {
  // what Adeola can see, read as her: the ids to try
  await asStudent();
  const c = (await studentApi("/content/me/courses")).body.items.find((x) => x.course.code === "CSC 201");
  const w5 = (await studentApi(`/content/me/offerings/${c.offeringId}`)).body.weeks.find((w) => w.title === "Hashing");
  const v = (await studentApi(`/content/me/weeks/${w5.id}`)).body.items.find((x) => x.kind === "VIDEO");
  await asStudent(CHI);
  await step(s, "Chidinma: My courses says \"Register your courses first\" with Go to registration", async () => {
    await s.goto(`${UNI}/courses`); await s.getByRole("heading", { name: "Register your courses first" }).waitFor(); await s.getByRole("link", { name: "Go to registration" }).waitFor();
  });
  await step(s, "Negative - Chidinma opens CSC 201's address: \"You are not registered for this course\" (403), never the content", async () => {
    await s.goto(`${UNI}/courses/${c.offeringId}`); await s.getByRole("heading", { name: "You are not registered for this course" }).waitFor(); await expectText(/not registered for CSC 201/);
  });
  await step(s, "Negative - Chidinma opens the lecture's address and asks for its playback link: 403 not_registered both times", async () => {
    await s.goto(`${UNI}/courses/${c.offeringId}/items/${v.id}`); await s.getByRole("heading", { name: "You are not registered for this course" }).waitFor();
    const r = await studentApi(`/content/me/items/${v.id}/playback`); console.log(`      playback: ${r.status} ${r.body?.error}`);
    if (r.status !== 403 || r.body?.error !== "not_registered") throw new Error(`playback answered ${r.status}`);
  });
  await asLecturer(OLA);
  await step(p, "Dr Kemi Ola (another lecturer): My courses lists only her own courses, not CSC 201", async () => {
    await p.goto(`${UNI}/staff/teaching`); await p.getByRole("heading", { name: "My courses" }).first().waitFor();
    const r = (await T("/content/courses")).body; console.log(`      her courses: ${r.items.map((x) => x.course.code).join(", ")}`);
    if (r.items.some((x) => x.course.code === "CSC 201")) throw new Error("CSC 201 is in her list");
  });
  const off = found.off ?? c.offeringId;
  await step(p, "Negative - Dr Ola opens CSC 201 by its address: \"We could not find that\"; changing it through the API is refused", async () => {
    await p.goto(`${UNI}/staff/teaching/${off}/content`); await expectText(/could not find|not find/i);
    const w = await p.evaluate(async (id) => { const ck = () => decodeURIComponent((document.cookie.match(/(?:^|; )XSRF-TOKEN=([^;]*)/) ?? [])[1] ?? ""); if (!ck()) await fetch("/api/v1/public/context"); const t = ck(); const r = await fetch(`/api/v1/content/offerings/${id}/weeks`, { method: "POST", headers: { "content-type": "application/json", "x-xsrf-token": t }, body: JSON.stringify({ title: "Not mine" }) }); return { status: r.status, body: await r.json().catch(() => null) }; }, off);
    console.log(`      POST week: ${w.status} ${w.body?.error}: ${w.body?.message}`); if (w.status !== 403 && w.status !== 404) throw new Error(`answered ${w.status}`);
  });
});

// ================================================================== F · My profile (L-14 …) and the ODeL office's review
const PHONES = ["0816 555 2290", "0803 412 4417"];
await group("F", "Adeola's profile (L-14): phone, address, next of kin; surname correction with proof approved by Ngozi (and put back); photo waits for the office", async () => {
  await asStudent();
  const prof0 = (await studentApi("/student-profile")).body;
  const newPhone = prof0.phone === PHONES[0] ? PHONES[1] : PHONES[0];
  await step(s, "My profile (L-14): study record (Set by the university), personal details, contact and security", async () => {
    await s.getByRole("link", { name: "My profile" }).first().click(); await s.waitForURL(/\/profile/); await s.getByRole("heading", { name: "Study record" }).waitFor();
    const t = await mainText(); console.log(`      L-14: ${t.slice(0, 400)}`);
    for (const re of [/Set by the university/, /Request a correction/, /Contact and security/, /Signed in on/]) if (!re.test(t)) throw new Error(`no ${re}`);
  });
  const phoneDlg = s.getByRole("dialog", { name: "Change phone number" });
  await step(s, "Negative - Phone → Change: \"123\" → \"Enter a Nigerian mobile number, like 0803 412 4417.\"", async () => {
    await s.getByRole("button", { name: /Change\s+phone/ }).click(); await dialogOk(s, "Change phone number");
    await phoneDlg.getByLabel("New phone number").fill("123"); await phoneDlg.getByLabel("Your password").fill(STU.password);
    await phoneDlg.getByRole("button", { name: "Save number" }).click(); await phoneDlg.getByText(/Enter a Nigerian mobile number/).waitFor();
  });
  await step(s, "Negative - a wrong password: \"That password is not right. n tries left …\"; she stays on the dialog", async () => {
    await phoneDlg.getByLabel("New phone number").fill(newPhone); await phoneDlg.getByLabel("Your password").fill("NotMyPassword1");
    await phoneDlg.getByRole("button", { name: "Save number" }).click(); await phoneDlg.getByText(/That password is not right\. \d tries? left/).waitFor();
  });
  let t0 = 0;
  await step(s, `The right password → "Phone number saved" (${newPhone}); the email "Your contact details were changed" with the masked number arrives`, async () => {
    await phoneDlg.getByLabel("Your password").fill(STU.password); t0 = Date.now(); await phoneDlg.getByRole("button", { name: "Save number" }).click();
    await s.getByText("Phone number saved").first().waitFor();
    const m = await waitEmail(STU.email, t0, (e) => /contact details were changed/i.test(e.subject ?? "") && (e.body ?? "").includes(`Phone number: ${newPhone.slice(0, 4)} *** ${newPhone.slice(-4)}`)); console.log(`      email: ${m.subject} · ${(m.body ?? "").replace(/\s+/g, " ").slice(0, 160)}`);
  });
  const addr = prof0.address?.line === "14 Oyemekun Road" ? { line: "7 Allen Avenue", town: "Ikeja", state: "Lagos" } : { line: "14 Oyemekun Road", town: "Akure", state: "Ondo" };
  await step(s, `Home address: without a state → "Choose a state."; then ${addr.line}, ${addr.town}, ${addr.state} → saved`, async () => {
    await s.getByRole("button", { name: /(Add|Change)\s+home address/ }).click(); const dlg = s.getByRole("dialog", { name: "Home address" }); await dialogOk(s, "Home address");
    await dlg.getByLabel("House number and street").fill(addr.line); await dlg.getByLabel("Town or city").fill(addr.town); await pickOption(dlg, "State", "");
    await dlg.getByRole("button", { name: "Save address" }).click(); await dlg.getByText(/Choose (a|your) state\./).waitFor();
    await pickOption(dlg, "State", addr.state); await dlg.getByRole("button", { name: "Save address" }).click(); await s.getByText("Home address saved").first().waitFor();
    await s.getByText(`${addr.line}, ${addr.town}, ${addr.state}`).first().waitFor({ timeout: 10_000 });
  }, { allow: [400] });
  await step(s, "Next of kin: a bad phone → \"Enter a Nigerian mobile number …\"; then Mrs Chioma Okafor (Mother) → saved", async () => {
    await s.getByRole("button", { name: /(Add|Change)\s+next of kin/ }).click(); const dlg = s.getByRole("dialog", { name: "Next of kin" }); await dialogOk(s, "Next of kin");
    await dlg.getByLabel("Full name").fill("Mrs Chioma Okafor"); await dlg.getByLabel("Relationship").fill("Mother"); await dlg.getByLabel("Phone number").fill("12345");
    await dlg.getByRole("button", { name: "Save next of kin" }).click(); await dlg.getByText(/Enter a Nigerian mobile number/).waitFor();
    await dlg.getByLabel("Phone number").fill(prof0.nextOfKin?.phone === "0805 111 2233" ? "0806 222 3344" : "0805 111 2233"); await dlg.getByRole("button", { name: "Save next of kin" }).click(); await s.getByText("Next of kin saved").first().waitFor();
  }, { allow: [400] });
  await step(s, "Signed in on → Manage (L-14j): this browser listed with when she signed in", async () => {
    await s.getByRole("button", { name: /Manage\s+signed in on/ }).click(); const dlg = s.getByRole("dialog", { name: "Signed in on" }); await dialogOk(s, "Signed in on");
    const t = (await dlg.innerText()).replace(/\s+/g, " "); console.log(`      devices: ${t.slice(0, 300)}`); if (!/This browser|this browser/.test(t)) throw new Error("no this browser");
    await s.keyboard.press("Escape");
  });
  // the surname: Okafor → Okafur (approved), then back to Okafor (approved), so the record ends as it began
  const corr = s.getByRole("dialog", { name: "Ask for a correction" });
  async function askSurname(to, note, negatives) {
    await s.goto(`${UNI}/profile`); await s.getByRole("button", { name: /Request a correction/ }).first().click(); await corr.waitFor();
    await pickOption(corr, "What is wrong", "SURNAME"); await corr.getByLabel("Should be").fill(to); await corr.getByLabel("Anything else").fill(note);
    if (negatives) {
      await corr.getByRole("button", { name: "Send request" }).click(); await corr.getByText("Add a document that shows the right spelling (proof is required).").waitFor();
      await dialogOk(s, "Correction without proof");
    }
    await corr.locator('input[type="file"]').setInputFiles(F.proof); await corr.getByText("Uploaded", { exact: true }).waitFor();
    await dialogOk(s, `Correction - surname to ${to} with proof`);
    await corr.getByRole("button", { name: "Send request" }).click(); await s.getByText(/Request sent/).first().waitFor();
  }
  async function approveSurname(to) {
    await asAdmin();
    await step(a, `Profile requests (Ngozi): Waiting, Corrections, Photos cards; live search; the surname request → On record now / Should be ${to}, proof; Approve`, async () => {
      await a.goto(`${UNI}/staff/students/profile-requests`); await a.getByRole("heading", { name: "Profile requests" }).first().waitFor();
      await a.getByLabel("Search requests").fill("Okaf"); await a.waitForURL(/q=Okaf/);
      await a.getByRole("button", { name: new RegExp(`Surname spelling: .* → ${to}`) }).first().click();
      await a.getByText("On record now").first().waitFor(); await a.getByText("If you approve").first().waitFor(); await shot(a, `Profile request - surname to ${to}`);
      await a.getByRole("button", { name: "Approve" }).click(); await a.getByText(/^Approved\. .* record is updated/).first().waitFor();
    });
  }
  const pending0 = prof0.openRequests?.find((r) => r.field === "SURNAME");
  if (!pending0) await step(s, "Request a correction (L-14i): Surname spelling → Okafur; no proof refused; with the birth certificate PDF → Request sent", () => askSurname("Okafur", "My birth certificate says Okafur (test request: it is put back after).", true));
  await approveSurname(pending0?.requestedValue ?? "Okafur");
  await asStudent();
  await step(s, "Adeola sees the new surname on her profile (Adeola Okafur)", async () => {
    await s.goto(`${UNI}/profile`); await s.getByText(/Adeola Okafur/).first().waitFor();
    const st = (await studentApi("/student-profile")).body; if (st.surname !== "Okafur") throw new Error(`surname ${st.surname}`);
  });
  await step(s, "She asks to put it back (Okafur → Okafor) with the same proof", () => askSurname("Okafor", "Putting my surname back to Okafor after the test.", false));
  await approveSurname("Okafor");
  await asStudent();
  await step(s, "Her surname is Okafor again", async () => { const st = (await studentApi("/student-profile")).body; if (st.surname !== "Okafor") throw new Error(`surname ${st.surname}`); });
  await step(s, "Change photo (L-14h): the square preview, Send for approval → \"Photo sent · waiting for the ODeL office\"; the old photo stays", async () => {
    await s.goto(`${UNI}/profile`); await s.getByRole("button", { name: /Change( the waiting)? photo/ }).click(); const dlg = s.getByRole("dialog", { name: "Change photo" });
    await dlg.locator('input[type="file"]').setInputFiles(F.photo); await dlg.getByRole("img", { name: /cropped to a square/ }).waitFor(); await dialogOk(s, "Change photo - preview");
    await dlg.getByRole("button", { name: "Send for approval" }).click(); await s.getByText("Photo sent · waiting for the ODeL office").first().waitFor();
    await s.getByText("New photo waiting for the ODeL office").first().waitFor();
  });
  await asAdmin();
  await step(a, "Ngozi opens the photo request: current and new photo side by side; declines with a note (a test photo, not a face)", async () => {
    await a.goto(`${UNI}/staff/students/profile-requests?kind=PHOTO`); await a.getByRole("button", { name: /Adeola Okafor.*New photo|New photo/ }).first().click();
    await a.getByRole("button", { name: "Decline" }).waitFor(); await shot(a, "Photo request - side by side");
    await a.getByRole("button", { name: "Decline" }).click(); const dlg = a.getByRole("dialog", { name: /^Decline Adeola/ });
    await dlg.getByRole("button", { name: /Decline/ }).last().click(); await dlg.getByText(/Write a short note|5 to 500/).first().waitFor();
    await dlg.getByLabel("Note to the student (required)").fill("This is a test photo. Send a clear photo of your face, like a passport photo.");
    await dlg.getByRole("button", { name: /Decline/ }).last().click(); await a.getByText(/^Declined\. Adeola gets an email/).first().waitFor();
  }, { allow: [400] });
  await step(a, "Students → Adeola's record: Contact details from the student and the Changes list (phone, address, next of kin, surname)", async () => {
    await a.goto(`${UNI}/staff/students?q=${enc(STU.matric)}`); await a.getByRole("button", { name: /Adeola Okafor/ }).first().click();
    const sheet = a.getByRole("dialog", { name: /Adeola Okafor/ }); await sheet.getByText("Changes").first().waitFor(); await sheet.getByText(/Surname/).first().waitFor();
    const t = (await sheet.innerText()).replace(/\s+/g, " "); console.log(`      record: ${t.slice(0, 600)}`);
    for (const re of [/Phone/, /Home address|Address/, /Next of kin/]) if (!re.test(t)) throw new Error(`no ${re} in the record`);
  });
});

// ================================================================== C · console sign-in (email, password, two-step)
await group("C", "Provider console sign-in: a wrong password is refused in plain words; email + password + two-step code signs Chuka in", async () => {
  await desk();
  await step(c, "Negative - the console with a wrong password: a plain message, no hint which part was wrong", async () => {
    await c.goto(`${CONSOLE}/sign-in`); if (!/sign-in/.test(c.url())) { await c.goto(`${CONSOLE}/`); }
    if (!/sign-in/.test(c.url())) { console.log("      (already signed in: signing out first)"); await c.getByRole("button", { name: "Sign out" }).first().click(); await c.getByRole("dialog").getByRole("button", { name: "Sign out" }).click(); await c.waitForURL(/sign-in/); }
    await c.getByLabel("Email").fill(CHUKA.email); await c.getByLabel("Password", { exact: true }).fill("Wrong-password-1");
    await c.getByRole("button", { name: "Sign in", exact: true }).click(); await c.waitForTimeout(1500);
    const t = (await c.locator("body").innerText()).replace(/\s+/g, " "); console.log(`      says: ${t.match(/[^.]*(not right|did not match|wrong|incorrect)[^.]*\./i)?.[0]}`);
    if (!/not right|did not match|incorrect/i.test(t)) throw new Error("no wrong-password message");
  });
  await step(c, "Email + the right password → Enter your 6-digit code → Verify → the console home", async () => {
    await consoleSignIn(c); await c.getByText("Enter your 6-digit code").waitFor(); await typeCode(c, await code(CHUKA.secret)); await c.getByRole("button", { name: "Verify" }).click();
    await c.getByText(/Wesley University/).first().waitFor();
  });
});

// ================================================================== M · phone size (390 × 844), same window
await group("M", "Adeola's key screens on a 390 px phone: courses, week, player, a PDF item, profile", async () => {
  await asStudent(); await phone();
  const c0 = (await studentApi("/content/me/courses")).body.items.find((x) => x.course.code === "CSC 201");
  const base = `${UNI}/courses/${c0.offeringId}`;
  const w5 = (await studentApi(`/content/me/offerings/${c0.offeringId}`)).body.weeks.find((w) => w.title === "Hashing");
  const wk = (await studentApi(`/content/me/weeks/${w5.id}`)).body;
  const v = wk.items.find((x) => x.kind === "VIDEO"); const d = wk.items.find((x) => x.kind === "SLIDES") ?? wk.items.find((x) => x.kind === "PDF");
  await step(s, "Phone: Courses (bottom tab)", async () => { await s.goto(`${UNI}/`); await s.getByRole("link", { name: "Courses", exact: true }).first().click(); await s.waitForURL(/\/courses$/); await noSideways(s); });
  await step(s, "Phone: CSC 201", async () => { await s.goto(base); await s.getByRole("heading", { name: /CSC 201/ }).waitFor(); await noSideways(s); });
  await step(s, "Phone: Week 5 (data cost under each item)", async () => { await s.goto(`${base}/weeks/${w5.id}`); await s.getByText(/^Data: /).first().waitFor(); await noSideways(s); });
  await step(s, "Phone: the player (chips wrap, nothing cut off)", async () => {
    await s.goto(`${base}/items/${v.id}`); await s.getByRole("group", { name: "Video or audio" }).waitFor(); await noSideways(s);
    await s.getByRole("button", { name: /^Quality: / }).click(); const menu = s.getByRole("menu", { name: "Quality" }); await menu.waitFor(); await shot(s, "Phone - quality menu open");
    const box = await menu.boundingBox(); if (box.x < 0 || box.x + box.width > 390 || box.y < 0 || box.y + box.height > 844) throw new Error(`the menu does not fit: ${JSON.stringify(box)}`);
    await s.keyboard.press("Escape");
    const cut = await s.evaluate(() => [...document.querySelectorAll("main button")].filter((b) => { const r = b.getBoundingClientRect(); return r.width && (r.right > innerWidth + 1 || r.left < -1); }).map((b) => b.textContent.trim()));
    if (cut.length) throw new Error(`cut off: ${cut.join(", ")}`);
  });
  await step(s, `Phone: ${d.title} (PDF item)`, async () => { await s.goto(`${base}/items/${d.id}`); await s.getByRole("button", { name: "Show it on this page" }).waitFor(); await noSideways(s); });
  await step(s, "Phone: My profile", async () => { await s.goto(`${UNI}/profile`); await s.getByRole("heading", { name: "Study record" }).waitFor(); await noSideways(s); });
  await step(s, "Phone: the Change phone dialog fits, buttons visible", async () => { await s.getByRole("button", { name: /Change\s+phone/ }).click(); await s.getByRole("dialog", { name: "Change phone number" }).waitFor(); await dialogOk(s, "Phone - change phone"); await s.keyboard.press("Escape"); });
  await desk();
});

// ================================================================== end of groups

await browser.close();
const passed = results.filter((r) => r.ok).length;
console.log(`\nRun ${RUN}. ${passed} of ${results.length} steps passed.`);
process.exit(passed === results.length ? 0 : 1);
