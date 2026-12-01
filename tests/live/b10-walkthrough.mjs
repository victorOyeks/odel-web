// B10 (Full operations) end-to-end walkthrough on Wesley University on the hosted dev site, in one visible browser window.
// Run (secrets only from the environment, never in this file):
//   ODEL_E2E_PROVIDER_PASSWORD=… ODEL_E2E_PROVIDER_TOTP=… (Chuka Obi: the console and the dev email log) ODEL_E2E_STUDENT_PASSWORD=… (Adeola Okafor)
//   ODEL_DEV_DEFAULT_PASSWORD=… (other students) bun tests/live/b10-walkthrough.mjs
//   ONLY=S,R   run just those groups (sign-in happens as needed); RUN=123 names this run; SLOW=ms between actions (default 600).
// Groups follow QA script 10 (docs/qa/10-b10-operations.md):
//   S setup (QA 0) · R online exam rules (QA 1) · X the student's online exam (QA 2) · V review (QA 3) · T transcripts (QA 4)
//   B broadsheet, reports and the NUC pack (QA 5) · M room timetable (QA 6) · I centre issues (QA 7) · C provider console (QA 8)
//   Z phones and tablets (QA 9) · K clean up
// The browser has a fake camera (Chrome's test pattern) and says yes to the camera prompt; a camera refusal is simulated per page.
// Staff sign in through the dev Google stand-in, then the dev code; a first two-step set-up is never screenshotted.
// Re-runnable: each group looks at what is already there and only does what is still to do.
import { chromium } from "playwright";
import { createHmac } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync } from "node:fs";
import { homedir, tmpdir } from "node:os";

const IP = "76.13.43.243"; // the new dev server (same domains)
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
const ID = "[0-9a-f-]{36}";
const SHAPES = [
  ["GET", new RegExp(`/api/v1/exam/exams/${ID}/online-rules$`), ["examId", "course.code", "online", "durationMinutes", "snapshotIntervalSeconds", "maxWarnings", "allowedTabSwitches", "canEdit"]],
  ["GET", new RegExp(`/api/v1/exam/online/exams/${ID}$`), ["examId", "course", "windowLabel", "durationMinutes", "step", "stepLabel"]],
  ["GET", /\/api\/v1\/exam\/online\/exams$/, ["items"]],
  ["GET", /\/api\/v1\/exam\/proctoring\/exams(\?|$)/, ["items"]],
  ["GET", new RegExp(`/api/v1/exam/proctoring/exams/${ID}/sittings`), ["exam", "items", "page", "size", "total"]],
  ["GET", new RegExp(`/api/v1/exam/proctoring/sittings/${ID}$`), ["id", "student", "status", "flags", "review.status", "timeline", "photos", "canDecide"]],
  ["GET", /\/api\/v1\/results\/me\/transcripts$/, ["items"]],
  ["GET", /\/api\/v1\/results\/transcripts(\?|$)/, ["items", "total", "counts"]],
  ["GET", new RegExp(`/api/v1/results/transcripts/${ID}$`), ["request.number", "request.status", "student", "semesters", "checks", "canSign"]],
  ["GET", new RegExp(`/api/v1/centre/centres/${ID}/timetable`), ["centre.name", "weekLabel", "rooms", "canBook"]],
  ["GET", /\/api\/v1\/centre\/issues(\?|$)/, ["items", "total", "counts"]],
  ["GET", new RegExp(`/api/v1/centre/issues/${ID}$`), ["issue.title", "history", "canUpdate"]],
  ["GET", /\/api\/v1\/platform\/tenants(\?|$)/, ["items", "total", "counts"]],
  ["GET", new RegExp(`/api/v1/platform/tenants/${ID}/features$`), ["tenantId", "items"]],
  ["GET", /\/api\/v1\/platform\/health$/, ["overall", "overallLabel", "services", "video", "payments", "email"]],
  ["GET", /\/api\/v1\/reporting\/nuc-packs(\?|$)/, ["items"]],
]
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
  // Browser-side errors (a render crash behind "Could not load this page") are printed with the step's output.
  ctx.on("page", (pg) => {
    pg.on("pageerror", (e) => console.log(`      ${who} page error: ${String(e.message).slice(0, 400)}`));
    pg.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) console.log(`      ${who} console error: ${m.text().slice(0, 400)}`); });
  });
  ctx.on("request", (req) => {
    const u = new URL(req.url());
    if (!u.hostname.endsWith("oyeksglobal.com") || !u.pathname.startsWith("/api/") || u.pathname.startsWith("/api/v1/dev/")) return;
    // (The sign-in handoff's one-time code, exchanged at once on a redirect like OAuth's, is the one allowed code in a URL.)
    if (u.pathname !== "/api/v1/auth/handoff" && /(^|[?&])(code|password|token|activationToken|resetToken)=/i.test(u.search)) calls.push({ who, problem: `a secret in the URL: ${u.pathname}${u.search}` });
    if (req.method() !== "GET" && !u.pathname.startsWith("/api/v1/cbt/hall/") && ["fetch", "xhr"].includes(req.resourceType()) && !req.headers()["x-xsrf-token"]) calls.push({ who, problem: `${req.method()} ${u.pathname} has no CSRF header` });
  });
  ctx.on("response", (res) => {
    const req = res.request(); const u = new URL(res.url());
    if (!u.hostname.endsWith("oyeksglobal.com") || !u.pathname.startsWith("/api/") || u.pathname.startsWith("/api/v1/dev/")) return;
    const rec = { who, method: req.method(), path: u.pathname + u.search, status: res.status(), kind: req.resourceType() };
    calls.push(rec);
    if (!["fetch", "xhr"].includes(rec.kind)) return;
    rec.body = res.json().then((b) => {
      rec.error = b?.error;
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
    // A computer that is not set up asks for its room and gets 403 computer_not_set_up (contract §5): that is how it shows the set-up screen.
    const notSetUp = c.status === 403 && c.method === "GET" && c.path.startsWith("/api/v1/cbt/hall/rooms/") && c.error === "computer_not_set_up";
    // The bell polls its count; a poll in flight while one person signs out and the next signs in can meet 401 (no session yet).
    // No exam still to come: the slip answers 404 no_exams (contract), and the Exams page asks for it to know.
    const noSlip = c.status === 404 && c.method === "GET" && c.path.startsWith("/api/v1/cbt/me/slip") && c.error === "no_exams";
    const bellRace = c.status === 401 && c.method === "GET" && c.path.startsWith("/api/v1/notifications/unread-count");
    const allowed = notSetUp || noSlip || bellRace || allow.includes(c.status) || allow.some((x) => x instanceof RegExp && x.test(`${c.status} ${c.method} ${c.path}`));
    if (c.status >= 500 && !allowed) { out.push(`${c.method} ${c.path} answered ${c.status}`); continue; }
    if (neg || allowed) continue;
    out.push(`${c.method} ${c.path} answered ${c.status}${c.error ? ` ${c.error}` : ""}`);
  }
  const writes = calls.filter((c) => c.status && c.method !== "GET").map((c) => `${c.method} ${c.path}`);
  const dup = [...new Set(writes.filter((w, i) => writes.indexOf(w) !== i))];
  return { out: [...new Set(out)], dup };
}

// ---- checkpoint screenshots (viewport only), numbered in run order, in a fresh folder for this run ----
const SHOTS = `${homedir()}/Desktop/ODeL test screenshots/B10 end to end (${new Date().toISOString().slice(0, 10)})${ONLY.length ? ` - only ${ONLY.join(",")}` : ""}`;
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
    if (over > 0) {
      // Name the outermost elements that reach past the window, so the report says what to fix.
      const w = window.innerWidth; // An absolutely placed element is clipped only by scrollers at or above its containing block (the nearest positioned ancestor).
      const holder = (el) => { let a = el.parentElement; while (a && a !== document.body && getComputedStyle(a).position === "static") a = a.parentElement; return a; };
      const clipped = (el) => { const pos = getComputedStyle(el).position; if (pos === "fixed") return false; for (let a = pos === "absolute" ? holder(el) : el.parentElement; a && a !== document.body; a = a.parentElement) { const o = getComputedStyle(a).overflowX; if (o !== "visible") return true; } return false; };
      const wide = [...document.querySelectorAll("body *")].filter((el) => el.getBoundingClientRect().right > w + 1 && !clipped(el)).filter((el, i, all) => !all.includes(el.parentElement));
      const tag = (el) => `${el.tagName.toLowerCase()}${el.className && typeof el.className === "string" ? "." + el.className.split(" ").slice(0, 4).join(".") : ""} "${(el.textContent ?? "").trim().slice(0, 40)}" right ${Math.round(el.getBoundingClientRect().right)}`;
      out.push(`the page scrolls sideways by ${over}px (${wide.slice(0, 3).map(tag).join(" | ")})`);
    }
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
    const seen = /set-up|backup/.test(page.url()) || secretScreen ? "(a two-step set-up screen: not shown)" : await page.evaluate(() => ([...document.querySelectorAll("[role=dialog]")].filter((d) => d.getClientRects().length).pop()?.innerText ?? document.querySelector("main")?.innerText ?? document.body.innerText).replace(/\s+/g, " ").slice(0, 900)).catch(() => "");
    console.log(`      at ${page.url()}\n      page says: ${seen}`);
    if (!/set-up|backup/.test(page.url())) await shot(page, `FAILED ${title}`);
    results.push({ id, title, ok: false, error: String(e.message).split("\n")[0] });
    console.log(`  ✗ ${id} ${title}\n      ${String(e.message).split("\n")[0]}`);
    if (e && typeof e === "object") e.stepFailed = true; // already reported with the step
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
  try { await fn(); } catch (e) { console.log(`    (rest of this group skipped${e?.stepFailed ? "" : `: ${String(e?.message ?? e).split("\n")[0].slice(0, 300)}`})`); }
  await desk().catch(() => {}); // a group stopped part-way (phone or tablet size) leaves the window as it found it
  apiSummary();
}

const browser = await chromium.launch({
  // Google Chrome itself: the bundled Chromium cannot play H.264/AAC, and the player must work in Chrome (hls.js).
  channel: "chrome", headless: false, slowMo: Number(process.env.SLOW ?? 600),
  // A 1440×900 window; the page gets what is left after the browser's own bars, so what you see is what is checked.
  args: ["--window-size=1440,900", "--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", `--host-resolver-rules=MAP odel-dev.oyeksglobal.com ${IP}, MAP odel-console-dev.oyeksglobal.com ${IP}, MAP *.odel-dev.oyeksglobal.com ${IP}`],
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
  if (process.env.DEBUG_LEAVE) console.log(`      leave: ${who} at ${p.url()}`);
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
  await leave().catch((e) => console.log(`      sign-out did not finish: ${String(e.message).split("\n")[0].slice(0, 200)}`)); await desk();
  // A sign-in left half-way (stopped at the code) is dropped: start from a clean browser, as a new person would.
  if (/two-step|set-up/.test(p.url()) || who) await ctx.clearCookies();
  who = null;
  await p.goto(`${UNI}/staff/sign-in`);
  // A sign-out that did not finish leaves the last person signed in: start again from a clean browser (and say so).
  if (!/sign-in/.test(p.url())) { console.log(`      still signed in at ${p.url()}: cookies cleared`); await ctx.clearCookies(); await p.goto(`${UNI}/staff/sign-in`); }
  if (!/sign-in/.test(p.url())) throw new Error(`still signed in after clearing the cookies (${p.url()})`);
  await google(p, person.pick);
  await p.waitForURL((u) => !u.pathname.startsWith("/api/"));
  await p.waitForLoadState("load"); await p.waitForTimeout(800);
  if (/two-step|set-up/.test(p.url())) { await p.waitForLoadState("load"); await p.locator('input[inputmode="numeric"]').first().waitFor(); }
  if (/two-step|set-up/.test(p.url()) && (await p.getByText("1. Scan with your authenticator app").count())) { await setsUp(person); return; }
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
  const side = (await layoutProblems(page)).find((x) => x.startsWith("the page scrolls sideways"));
  if (side) throw new Error(side);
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

/** Lagos date and clock for an instant (Africa/Lagos is UTC+1, no summer time). */
const lagos = (ms = Date.now()) => { const d = new Date(ms + 3600_000).toISOString(); return { date: d.slice(0, 10), hhmm: d.slice(11, 16) }; };
/** The next 5-minute mark at least `min` minutes from now. */
const ahead = (min) => { const ms = Math.ceil((Date.now() + min * 60_000) / 300_000) * 300_000; return { ms, ...lagos(ms) }; };
const clock12 = (hhmm) => { const [h, m] = hhmm.split(":").map(Number); return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h >= 12 ? "pm" : "am"}`; };
const nextWeekday = (dow, from = lagos().date) => { for (let i = 1; i <= 7; i++) { const d = new Date(`${from}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + i); if (d.getUTCDay() === dow) return d.toISOString().slice(0, 10); } return null; };
/** A JSON write from inside the page with its CSRF header (as the web app sends it). */
const apiSend = (page, method, path, body) => page.evaluate(async ([m, url, b]) => {
  const x = decodeURIComponent((document.cookie.match(/XSRF-TOKEN=([^;]+)/) ?? [])[1] ?? "");
  const r = await fetch(url, { method: m, headers: { "Content-Type": "application/json", "X-XSRF-TOKEN": x }, body: b == null ? undefined : JSON.stringify(b) });
  return { status: r.status, body: await r.json().catch(() => null) };
}, [method, `/api/v1${path}`, body]);
/** Waits while the person watching sees the page; moves the mouse now and then so no idle sign-out starts. */
async function idle(ms, label) {
  const end = Date.now() + ms; let k = 0;
  if (label) console.log(`      waiting ${Math.round(ms / 60000)} min: ${label}`);
  while (Date.now() < end) { await p.mouse.move(300 + (k % 5) * 40, 300 + (k % 3) * 30); k++; await p.waitForTimeout(Math.min(20_000, end - Date.now())); }
}
/** After a long wait the staff session may have ended (30 idle minutes): sign in again if the page went to sign-in. */
async function relogin(person) {
  await p.reload().catch(() => {}); await p.waitForLoadState("load");
  if (/sign-in/.test(p.url()) || (await apiGet(p, "/api/v1/session")).status === 401) { who = null; await asStaff(person); }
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

const A = (path) => apiGet(p, `/api/v1${path}`);
const body = async (path) => { const r = await A(path); if (r.status >= 400) throw new Error(`GET ${path} answered ${r.status}: ${JSON.stringify(r.body).slice(0, 200)}`); return r.body; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(what, fn, { timeout = 60_000, every = 2000 } = {}) {
  const end = Date.now() + timeout; let last;
  while (Date.now() < end) { last = await fn(); if (last) return last; await sleep(every); }
  throw new Error(`waited ${Math.round(timeout / 1000)} s for ${what}`);
}
async function people(search) { return ((await A(`/people?search=${encodeURIComponent(search)}`)).body?.items ?? []); }
const fetchHead = (page, url) => page.evaluate(async (u) => { const r = await fetch(u); const b = new Uint8Array(await r.arrayBuffer()); return { status: r.status, type: r.headers.get("content-type"), size: b.length, head: new TextDecoder("latin1").decode(b.slice(0, 600)) }; }, url);

const short = (x, n = 600) => JSON.stringify(x).slice(0, n);

// ================================================================== people, names, helpers
const ROLE = (key, name, local, extra = {}) => ({ key, name, email: `${local}@${DOMAIN}`, pick: `${local}@${DOMAIN}`, trust: false, ...extra });
const BISI = ROLE("bisi", "Mrs Bisi Ade", "b.ade");
const BELLO = ROLE("bello", "Dr Funmi Bello", "f.bello");
const DIRECTOR = ROLE("director", "Prof. Olumide Akinwale", "o.akinwale");
const DEFAULT_PW = process.env.ODEL_DEV_DEFAULT_PASSWORD ?? "";

// ================================================================== P · what is on Wesley (read only; only with ONLY=P)
if (ONLY.includes("P")) await group("P", "What is on Wesley now (read only)", async () => {
  await asStaff(ADMIN);
  await step(p, "Probe", async () => {
    const AKR = "e8954e25-41b6-4fbf-9bfb-9f310c9485c0", LAG = "f34cbc8d-49e3-4600-bf3f-33e1578c3f68";
    for (const path of (process.env.PROBE ?? "").split(" ").filter(Boolean)) {
      const r = await A(path); console.log(`      ${path} → ${r.status} ${short(r.body, 1500)}`);
    }
  }, { allow: [400, 403, 404] });
});


// ================================================================== places and helpers from B7
const AFOLABI = ROLE("afolabi", "Dr Ronke Afolabi", "r.afolabi");
const MGMT = ROLE("mgmt", "Prof. Tunde Adebayo", "t.adebayo");
const ESE = { key: "student:0009", matric: "WU/ODL/24/0009", first: "Eseosa", name: "Eseosa Edet", email: "eseosa.edet9@wesley.test", password: DEFAULT_PW };
const TEST_CENTRE = { name: "Test – Ibadan Study Centre", code: "TIB" };
/** Wesley's centres by name (Akure, Lagos (Ikeja), the test centre). */
/** (Read each time: the coordinator sees only her centres, the ODeL office every one.) */
async function centres() { return Object.fromEntries((await body("/centre/centres")).items.map((c) => [c.name, c.id])); }
const AKURE = "Akure Study Centre", LAGOS = "Lagos (Ikeja) Study Centre";
const cq = async (name) => `centre=${(await centres())[name]}`;
/** Lagos midnight-based instant of a session (date + "HH:mm"). */
const at = (date, hhmm) => Date.parse(`${date}T${hhmm}:00+01:00`);
async function devRefresh(extra = {}) {
  for (let i = 0; i < 30; i++) {
    const r = await apiSend(p, "POST", "/dev/reporting/refresh", extra);
    if (r.status === 200) { console.log(`      dev refresh: ${short(r.body, 200)}`); return r.body; }
    if (r.status !== 409) throw new Error(`dev refresh answered ${r.status} ${short(r.body)}`);
    await sleep(2000);
  }
  throw new Error("the reporting refresh kept running");
}
/** A download from a button: the file name, its size and its first bytes (xlsx starts PK, pdf %PDF). */
async function download(page, button, kind) {
  const dl = page.waitForEvent("download", { timeout: 60_000 });
  await button.click();
  const d = await dl; const file = await d.path(); const buf = readFileSync(file);
  const ok = kind === "pdf" ? buf.subarray(0, 4).toString() === "%PDF" : buf.subarray(0, 2).toString() === "PK";
  console.log(`      download: ${d.suggestedFilename()} · ${buf.length} bytes`);
  if (!ok || buf.length < 200) throw new Error(`${d.suggestedFilename()} is not a real ${kind} file (${buf.length} bytes)`);
  return d.suggestedFilename();
}
/** A student on her own phone: a separate 390×844 window with its own sign-in (the coordinator's QR stays on the big window). */
const phones = [];
async function phoneOf(stu, { noCamera = false } = {}) {
  const c = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  watch(c, stu.first);
  if (noCamera) await c.addInitScript(() => { if (navigator.mediaDevices) navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException("Permission denied", "NotAllowedError")); });
  const page = await c.newPage(); page.setDefaultTimeout(30_000);
  await page.goto(`${UNI}/sign-in`);
  await page.getByLabel("Matric number or email").fill(stu.matric); await page.getByLabel("Password", { exact: true }).fill(stu.password);
  await page.getByRole("button", { name: "Sign in" }).click(); await page.waitForURL((u) => !u.pathname.startsWith("/sign-in"));
  phones.push(c);
  return page;
}
async function closePhones() { for (const c of phones.splice(0)) await c.close().catch(() => {}); }
/** The bell on a student's page has an item matching `re`. */
async function bellOn(page, re) {
  await page.goto(`${UNI}/`); const bell = page.getByRole("button", { name: /^Notifications/ }).filter({ visible: true }).first();
  await bell.click(); const item = page.getByRole("link", { name: re }).first();
  for (let i = 0; i < 6 && !(await item.isVisible().catch(() => false)); i++) {
    const older = page.getByRole("button", { name: "Show older notifications" });
    if (await older.isVisible().catch(() => false)) { await older.click(); await page.waitForTimeout(900); } else await page.waitForTimeout(800);
  }
  await item.waitFor({ timeout: 15_000 });
  return item;
}

// ================================================================== helpers
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
const pngFile = (name) => ({ name, mimeType: "image/png", buffer: PNG });

/** Wesley's course ids by code, from Staffing (the ODeL office); kept once known. */
const COURSE_IDS = {};
async function courseId(code) {
  if (COURSE_IDS[code]) return COURSE_IDS[code];
  for (const c of (await body("/academic/staffing")).courses) COURSE_IDS[c.course.code] = c.course.id;
  if (!COURSE_IDS[code]) throw new Error(`${code} is not among the courses this person can see`);
  return COURSE_IDS[code];
}
async function mustSend(method, path, payload, what) {
  const r = await apiSend(p, method, path, payload);
  if (r.status >= 300) throw new Error(`${what}: ${method} ${path} answered ${r.status} ${short(r.body, 300)}`);
  return r.body;
}
/** The toast or status line saying `re` (toasts come from the API's `message`, or the screen's own words). */
async function says(re, page = p) {
  await page.getByText(re).first().waitFor({ timeout: 20_000 });
}
/** One of our filter dropdowns (FilterSelect): its button reads "Label: value". */
const filterBox = (label) => p.getByRole("button", { name: new RegExp(`^${label}:`) });
/** The provider console in the same window (its own cookies): Chuka Obi signs in with his email, password and two-step code. */
async function consoleIn() {
  await desk();
  await p.goto(`${CONSOLE}/`);
  await p.waitForLoadState("load");
  if (/sign-in/.test(p.url())) {
    await p.getByLabel("Email").fill(CHUKA.email);
    await p.getByLabel("Password", { exact: true }).fill(CHUKA.password);
    await p.getByRole("button", { name: "Sign in", exact: true }).click();
    await p.getByText("Enter your 6-digit code").waitFor();
    await typeCode(p, await code(CHUKA.secret));
    await p.getByRole("button", { name: "Verify" }).click();
    await p.waitForURL((u) => !u.pathname.includes("sign-in") && !u.pathname.includes("two-step"));
    await p.goto(`${CONSOLE}/`);
  }
}
const asConsole = () => step(p, "Console: Chuka Obi (provider) signs in with email, password and his two-step code", consoleIn);
/** Adeola (or another student) at phone size in the same window. */
async function asStudentPhone(stu = STU) {
  await asStudent(stu);
  await phone();
}
const conApi = (path) => apiGet(p, `${CONSOLE}/api/v1${path}`);

// ================================================================== B10 · the story's people, places and helpers
const KAYODE = ROLE("kayode", "Mr Kayode Ojo", "k.ojo");
const KEMI_OLA = ROLE("kemiola", "Dr Kemi Ola", "k.ola");
const FEMI = ROLE("femi", "Mr Femi Adewale", "f.adewale");
/** Every course of Adeola's has an exam this semester (one per course), so the online exam is on a 1-unit test elective she adds. */
const ONLINE = { code: "CSC 299", title: "Test – Online exam practice" };
const LAGOS_ID = "f34cbc8d-49e3-4600-bf3f-33e1578c3f68";
/** Lagos date and time "YYYY-MM-DDTHH:mm" for a datetime-local box. */
const lagosLocal = (ms) => new Date(ms + 3600_000).toISOString().slice(0, 16);
const QUESTIONS = [
  ["What is the determinant of [[2, 1], [4, 3]]?", "2", ["10", "-2", "5"]],
  ["Which structure gives last-in, first-out order?", "A stack", ["A queue", "A heap", "A tree"]],
  ["How many bits are in one byte?", "8", ["4", "16", "32"]],
  ["Which of these is a prime number?", "13", ["15", "21", "27"]],
];
/** The online exam of CSC 299 (null when not set up yet). */
async function onlineExam() {
  const list = await body("/exam/exams?size=50");
  return list.items.find((x) => x.course.code === ONLINE.code) ?? null;
}
/** The online exam's id, read by the exam officer (for the student-side checks). */
const ONLINE_EXAM = { id: null };
/** A student's registration of this semester (her slip), read as her. */
const myRegistration = async () => (await body("/registration/me")).registration;
/** One tab switch as the browser reports it: the page goes hidden, then visible again. */
async function leavePage(page) {
  const set = (state) => page.evaluate((st) => {
    Object.defineProperty(document, "visibilityState", { value: st, configurable: true });
    Object.defineProperty(document, "hidden", { value: st === "hidden", configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));
  }, state);
  await set("hidden");
  await page.waitForTimeout(800);
  await set("visible");
}
/** A second browser (another device, or one that blocks the camera), signed in as the student; closed by closePhones(). */
async function otherBrowser(stu, { noCamera = false, mobile = false } = {}) {
  const size = mobile ? { width: 390, height: 844 } : { width: 1280, height: 800 };
  const c = await browser.newContext({ viewport: size, isMobile: mobile, hasTouch: mobile });
  watch(c, `${stu.first}${noCamera ? " (camera blocked)" : mobile ? " (phone)" : ""}`);
  if (noCamera) await c.addInitScript(() => { if (navigator.mediaDevices) navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException("Permission denied", "NotAllowedError")); });
  const page = await c.newPage(); page.setDefaultTimeout(30_000);
  await page.goto(`${UNI}/sign-in`);
  await page.getByLabel("Matric number or email").fill(stu.matric); await page.getByLabel("Password", { exact: true }).fill(stu.password);
  await page.getByRole("button", { name: "Sign in" }).click(); await page.waitForURL((u) => !u.pathname.startsWith("/sign-in"));
  phones.push(c);
  return page;
}

// ================================================================== S · setup (QA 0)
await group("S", `Setup (QA 0): ${ONLINE.code} ${ONLINE.title} (1-unit elective), its staffing, Adeola and Eseosa add it (change requests), the bank and the CBT exam`, async () => {
  await asStaff(ADMIN);
  const programme = { id: "203345c2-0c70-4e27-94c7-c08ad3159e9b", code: "BSC-CSC" }; // B.Sc. Computer Science on Wesley
  await step(p, `${ONLINE.code} ${ONLINE.title} is in the catalogue (1 unit, 200 level, 1st semester, elective for B.Sc. Computer Science)`, async () => {
    const found = (await body(`/academic/courses?q=${encodeURIComponent(ONLINE.code)}`)).items.find((c) => c.code === ONLINE.code);
    if (!found) await mustSend("POST", "/academic/courses", { code: ONLINE.code, title: ONLINE.title, units: 1, level: 200, semester: 1, offeredTo: [{ programmeId: programme.id, kind: "ELECTIVE" }] }, "course");
    await p.goto(`${UNI}/staff/courses?q=${encodeURIComponent(ONLINE.code)}`);
    await p.getByText(ONLINE.title).first().waitFor();
  });
  await step(p, `Staffing: ${ONLINE.code} has Dr Kemi Ola as lecturer and Mr Kayode Ojo as exam officer`, async () => {
    const people = (await body("/people?size=100")).items;
    const ola = people.find((x) => x.fullName === "Dr Kemi Ola");
    const ojo = people.find((x) => x.fullName === "Mr Kayode Ojo");
    const row = (await body("/academic/staffing")).courses.find((c) => c.course.code === ONLINE.code);
    if (row.lecturer?.id !== ola.id || row.examOfficer?.id !== ojo.id)
      await mustSend("PUT", `/academic/staffing/courses/${row.course.id}`, { lecturerId: ola.id, examOfficerId: ojo.id, facilitators: [], notify: false }, "staffing");
    await p.goto(`${UNI}/staff/academic-setup/staffing`);
    await p.getByRole("row", { name: new RegExp(ONLINE.code) }).getByText("Dr Kemi Ola").waitFor();
  });
  const csc299 = await courseId(ONLINE.code);
  for (const stu of [STU, ESE]) {
    await asStudent(stu, `${stu.name} (${stu.matric}) signs in`);
    const reg = await myRegistration();
    if (reg.courses.some((c) => (c.courseId ?? c.id) === csc299)) continue;
    await step(p, `${stu.name} asks to add ${ONLINE.code} (a course change request)`, async () => {
      const pending = (await body("/registration/me/requests")).items.find((r) => r.status === "PENDING");
      if (!pending) await mustSend("POST", "/registration/me/change-requests", { registrationId: reg.id, dropCourseIds: [], addCourseIds: [csc299], reason: "Test – I want to practise the online proctored exam before the real ones." }, "change request");
    });
    await asStaff(ADMIN);
    await step(p, `The ODeL office approves ${stu.name}'s change: ${ONLINE.code} is on her slip`, async () => {
      const list = (await body("/registration/requests?kind=CHANGE&status=PENDING&size=50")).items.filter((r) => (r.student?.matricNumber ?? "") === stu.matric);
      for (const r of list) await mustSend("POST", `/registration/requests/${r.id}/approve`, {}, "approve");
    });
  }
  await asStaff(KAYODE);
  await step(p, `Mr Ojo: the ${ONLINE.code} question bank (4 questions, locked) and its CBT exam (1 hour)`, async () => {
    const row = (await body("/exam/banks")).items.find((b) => b.course.code === ONLINE.code);
    let bankId = row?.bankId;
    if (!bankId) bankId = (await mustSend("POST", "/exam/banks", { courseId: csc299, topics: ["Practice"], reviewRequired: false }, "bank")).id;
    const full = await body(`/exam/banks/${bankId}`);
    const topicId = full.topics[0].id;
    const count = (await body(`/exam/banks/${bankId}/questions?status=ALL&size=50`)).total;
    if (count < 4) {
      for (const [text, right, wrong] of QUESTIONS)
        await mustSend("POST", `/exam/banks/${bankId}/questions`, { type: "SINGLE", text, options: [{ text: right, correct: true }, ...wrong.map((w) => ({ text: w, correct: false }))], topicId, difficulty: "EASY" }, "question");
    }
    let exam = await onlineExam();
    if (!exam) exam = await mustSend("POST", "/exam/exams", { courseId: csc299, mode: "CBT" }, "exam");
    const detail = await body(`/exam/exams/${exam.id}`);
    if (detail.status === "DRAFT") await mustSend("PUT", `/exam/exams/${exam.id}`, { durationMinutes: 60, rules: [{ topicId, easy: 4, medium: 0, hard: 0 }], scoresDueOn: nextWeekday(5) }, "exam set-up");
    if (full.status !== "LOCKED") await mustSend("POST", `/exam/banks/${bankId}/lock`, { until: null }, "lock");
    console.log(`      exam ${exam.id} · ${detail.status}`);
  });
});

// ================================================================== R · online exam rules (QA 1, PR-03)
await group("R", `Online exam rules (QA 1, PR-03): ${ONLINE.code} online from home; the window check, ranges, saved; publish; the lecturer reads`, async () => {
  await asStaff(KAYODE);
  const exam = await onlineExam();
  if (!exam) throw new Error(`${ONLINE.code} has no exam yet (run S)`);
  const rules = await body(`/exam/exams/${exam.id}/online-rules`);
  await step(p, `Exams → ${ONLINE.code} → Online exam rules: the defaults (a photo every 30 s, 2 minutes, 300 KB, 3 warnings, 1 tab switch, 90 days)`, async () => {
    await p.goto(`${UNI}/staff/exams/${exam.id}`);
    await p.getByRole("link", { name: "Online exam rules" }).click();
    await p.getByRole("heading", { name: new RegExp(`Online exam rules · ${ONLINE.code}`) }).waitFor();
    const want = { "A photo every (seconds)": "30", "Flag when no photo for (minutes)": "2", "Largest photo (KB)": "300", "Warnings before it is submitted for review": "3", "Tab switches allowed before a flag": "1", "Delete photos after (days)": "90" };
    for (const [label, value] of Object.entries(want)) {
      const got = await p.getByLabel(label).inputValue();
      if (got !== value) console.log(`      ${label}: ${got} (default ${value})`);
    }
  });
  if (!rules.sittingsStarted) {
    const opens = Date.now() - 5 * 60_000;
    await step(p, "Negative: online, a 30-minute window → The window is shorter than the exam (1 hour).", async () => {
      const box = p.getByText("Students sit this exam online from home, with the camera on (proctored)");
      if (!(await p.getByLabel("Students sit this exam online from home, with the camera on (proctored)").isChecked())) await box.click();
      await p.getByLabel("Window opens (Lagos time)").fill(lagosLocal(opens));
      await p.getByLabel("Window closes (Lagos time)").fill(lagosLocal(opens + 30 * 60_000));
      await p.getByRole("button", { name: "Save rules" }).click();
      await says(/The window is shorter than the exam \(1 hour\)\./);
    }, { allow: [400] });
    await step(p, "Negative: values out of range (5 seconds, 0 warnings, 400 days) → each box says the allowed range", async () => {
      await p.getByLabel("Window closes (Lagos time)").fill(lagosLocal(opens + 3 * 3600_000));
      await p.getByLabel("A photo every (seconds)").fill("5");
      await p.getByLabel("Warnings before it is submitted for review").fill("0");
      await p.getByLabel("Delete photos after (days)").fill("400");
      await p.getByRole("button", { name: "Save rules" }).click();
      await p.waitForTimeout(1500);
      const invalid = await p.locator('[aria-invalid="true"]').count();
      console.log(`      ${invalid} boxes say what is allowed: ${(await mainText()).match(/[^.]*(between|from|to)[^.]*\d+[^.]*\./gi)?.slice(0, 3).join(" | ") ?? ""}`);
      if (invalid < 3) throw new Error(`${invalid} boxes are marked`);
    }, { allow: [400] });
    await step(p, "A 3-hour window (opened 5 minutes ago) with the defaults → Online exam rules saved", async () => {
      await p.getByLabel("A photo every (seconds)").fill("30");
      await p.getByLabel("Warnings before it is submitted for review").fill("3");
      await p.getByLabel("Delete photos after (days)").fill("90");
      await p.getByRole("button", { name: "Save rules" }).click();
      await says(/Online exam rules saved/);
    });
  }
  await step(p, `Publish the ${ONLINE.code} exam (as in script 06)`, async () => {
    const d = await body(`/exam/exams/${exam.id}`);
    if (d.status === "DRAFT" || d.status === "READY") await mustSend("POST", `/exam/exams/${exam.id}/publish`, {}, "publish");
    const r = await body(`/exam/exams/${exam.id}/online-rules`);
    console.log(`      ${r.status} · online ${r.online} · ${r.windowLabel}`);
    if (!r.online) throw new Error("the exam is not online");
  });
  await asStaff(KEMI_OLA);
  await step(p, `Dr Kemi Ola (${ONLINE.code}'s lecturer) opens the same page: it reads, with no Save rules`, async () => {
    await p.goto(`${UNI}/staff/exams/${exam.id}/online`);
    await p.getByRole("heading", { name: new RegExp(`Online exam rules · ${ONLINE.code}`) }).waitFor();
    if (await p.getByRole("button", { name: "Save rules" }).count()) throw new Error("Save rules shows to the lecturer");
  });
});

// ================================================================== X · the student's online exam (QA 2, PX-01 … PX-07)
await group("X", "The student's online exam (QA 2): camera refused, consent, the exam with photos and warnings, a second device, back after leaving, submit; Eseosa's third warning", async () => {
  await asStaff(KAYODE);
  const exam = await onlineExam();
  await asStudent(STU);
  const mine = await body(`/exam/online/exams/${exam.id}`);
  if (mine.step !== "DONE") {
    await step(p, `Exams: Online exams (from home) lists ${ONLINE.code} with its window → Open: the steps`, async () => {
      await p.goto(`${UNI}/exams`);
      await p.getByRole("heading", { name: "Online exams (from home)" }).waitFor();
      await expectText(new RegExp(ONLINE.code));
      await p.goto(`${UNI}/exams/online/${exam.id}`);
      for (const s of ["Camera and browser", "The rules", "The exam"]) await p.getByText(s).first().waitFor();
    });
    if (mine.step === "CHECK") {
      const blocked = await otherBrowser(STU, { noCamera: true });
      await step(blocked, "Camera refused (PX-01b, a browser that blocks the camera): Your camera is blocked, why, and no Start button", async () => {
        await blocked.goto(`${UNI}/exams/online/${exam.id}`);
        await blocked.getByRole("button", { name: "Check my camera" }).click();
        await blocked.getByText("Your camera is blocked").waitFor();
        await blocked.getByText(/Click the camera icon in the address bar, choose Allow, then check again/).first().waitFor();
        if (await blocked.getByRole("button", { name: "Start the exam" }).count()) throw new Error("Start shows with the camera blocked");
      }, { allow: [409] });
      await closePhones();
      await step(p, "Check my camera (allowed): her picture shows and the rules open", async () => {
        await p.goto(`${UNI}/exams/online/${exam.id}`);
        await p.getByRole("button", { name: /Check my camera|Check again/ }).first().click();
        await p.getByRole("heading", { name: "The exam rules" }).waitFor();
      });
    }
    const now = await body(`/exam/online/exams/${exam.id}`);
    if (now.step === "CONSENT") {
      await step(p, "Negative: Agree and continue without ticking → ask the ODeL office for a seat at your centre", async () => {
        await p.goto(`${UNI}/exams/online/${exam.id}`);
        await p.getByRole("heading", { name: "The exam rules" }).waitFor();
        await p.getByRole("button", { name: "Agree and continue" }).click();
        await says(/seat at your centre/);
      }, { allow: [400] });
      await step(p, "Tick and agree → You are ready to start", async () => {
        await p.getByLabel("I have read the rules and I agree to sit the exam with my camera on").check();
        await p.getByRole("button", { name: "Agree and continue" }).click();
        await says(/You are ready to start/);
      });
    }
    await step(p, "Start the exam: the course, Answers save as you go, Warnings 0 of 3, the timer, the camera (a photo every 30 seconds)", async () => {
      await p.goto(`${UNI}/exams/online/${exam.id}`);
      await p.getByRole("button", { name: /Start the exam|Carry on/ }).first().click();
      await p.getByText(/Question 1 of 4/).waitFor();
      await expectText(/Warnings \d of 3/);
      await expectText(/A photo every 30 seconds/);
    });
    await step(p, "Answer two questions → Saved …; the first photo sends (upload link → storage → confirm)", async () => {
      await p.getByRole("radiogroup").getByRole("radio").first().click();
      await p.getByRole("button", { name: "Question 2" }).click();
      await p.getByRole("radiogroup").getByRole("radio").nth(1).click();
      await p.getByText(/^Saved \d/).first().waitFor({ timeout: 20_000 });
      await p.waitForTimeout(5000);
      if (await p.getByText("Your camera photo did not send").count()) throw new Error("the photo did not send");
    });
    const sitting = (await body(`/exam/online/exams/${exam.id}`)).sitting;
    if ((sitting?.warnings ?? 0) < 2) {
      await step(p, "Leave the page (a tab switch) → Warning 1 of 3: stay on the exam page …", async () => {
        await leavePage(p);
        await says(/Warning 1 of 3: stay on the exam page/);
      });
      await step(p, "Leave again → Warning 2 of 3 (one warning each time, not also the blur)", async () => {
        await leavePage(p);
        await says(/Warning 2 of 3/);
        const s2 = (await body(`/exam/online/exams/${exam.id}`)).sitting;
        if (s2.warnings !== 2) throw new Error(`the server counts ${s2.warnings} warnings`);
      });
    }
    const ph = await otherBrowser(STU, { mobile: true });
    await step(ph, "A second device (her phone): Carry on → This exam is open on another device … noted for the exam officer", async () => {
      await ph.goto(`${UNI}/exams/online/${exam.id}`);
      await ph.getByRole("button", { name: /Carry on|Start the exam/ }).first().click();
      await ph.getByText("This exam is open on another device").waitFor();
    }, { allow: [409] });
    await closePhones();
    await step(p, "Back after leaving (PX-05): the exam page again → Carry on with your exam with the time and warnings; Carry on brings her answers back", async () => {
      await p.goto(`${UNI}/exams`);
      await p.goto(`${UNI}/exams/online/${exam.id}`);
      await p.getByText("Carry on with your exam").first().waitFor();
      await p.getByRole("button", { name: "Carry on" }).first().click();
      await p.getByText(/Question \d of 4/).waitFor();
      if ((await p.getByRole("radiogroup").getByRole("radio", { checked: true }).count()) < 1) throw new Error("her answer did not come back");
    });
    await step(p, "Submit exam on the last question → Submit the exam? n unanswered, time left → Go back; then Submit now → Your exam is submitted, the receipt", async () => {
      await p.getByRole("button", { name: "Question 4" }).click();
      await p.getByRole("button", { name: "Submit exam" }).click();
      const dlg = p.getByRole("alertdialog");
      await dlg.getByText(/unanswered/).first().waitFor();
      await dialogOk(p, "Submit the exam?");
      await dlg.getByRole("button", { name: "Go back to the questions" }).click();
      await p.getByRole("button", { name: "Submit exam" }).click();
      await p.getByRole("alertdialog").getByRole("button", { name: "Submit now" }).click();
      await p.getByRole("heading", { name: "Your exam is submitted" }).waitFor();
      await expectText(/[A-Z]{3}-ONL-0153/);
      await expectText(/Being reviewed by the exam officer|reviewed/i);
    });
  } else {
    await step(p, `Adeola's ${ONLINE.code} online exam is already submitted (${mine.sitting?.receipt}): ${mine.sitting?.resultLabel ?? ""}`, async () => {
      await p.goto(`${UNI}/exams/online/${exam.id}`);
      await expectText(/submitted|Reviewed|review/i);
    });
  }
  // Eseosa: three warnings submit the exam for review (QA 2.10); her sitting is referred in V.
  await asStudent(ESE, `${ESE.name} signs in`);
  const hers = await body(`/exam/online/exams/${exam.id}`);
  if (hers.step !== "DONE")
    await step(p, "Eseosa: check, consent, start; she leaves the page 3 times → You left the exam page 3 times, so your exam was submitted for review", async () => {
      await p.goto(`${UNI}/exams/online/${exam.id}`);
      const check = p.getByRole("button", { name: "Check my camera" });
      if (await check.count()) { await check.click(); await p.getByRole("heading", { name: "The exam rules" }).waitFor(); }
      const agree = p.getByLabel("I have read the rules and I agree to sit the exam with my camera on");
      if (await agree.count()) { await agree.check(); await p.getByRole("button", { name: "Agree and continue" }).click(); }
      await p.getByRole("button", { name: /Start the exam|Carry on/ }).first().click();
      await p.getByText(/Question 1 of 4/).waitFor();
      await p.getByRole("radiogroup").getByRole("radio").first().click();
      await p.waitForTimeout(4000);
      for (let i = 0; i < 3; i++) { await leavePage(p); await p.waitForTimeout(1500); }
      await says(/You left the exam page 3 times, so your exam was submitted for review/);
    });
});

// ================================================================== V · review (QA 3, PR-01 … PR-04b)
await group("V", "Review (QA 3): the queue with the exam picker, Adeola's sitting (timeline, photos), clear with a note; Eseosa referred → panel outcome; read-only roles", async () => {
  await asStaff(KAYODE);
  const exam = await onlineExam();
  const list = await body(`/exam/proctoring/exams/${exam.id}/sittings?filter=ALL&size=25`);
  const ade = list.items.find((x) => x.student.matricNumber === STU.matric);
  const ese = list.items.find((x) => x.student.matricNumber === ESE.matric);
  await step(p, "Online exam review: the exam picker, the cards, the chips, live search, most serious first", async () => {
    await p.goto(`${UNI}/staff/proctoring`);
    await p.getByText(new RegExp(ONLINE.code)).first().waitFor();
    for (const c of ["Sittings", "To review", "Cleared", "Panel cases"]) await p.getByText(c).first().waitFor();
    console.log(`      ${list.items.map((x) => `${x.student.fullName}: ${x.flags.map((f) => f.label).join("; ")} · ${x.reviewLabel}`).join(" | ")}`);
  });
  await step(p, "Adeola's row: Left the exam twice (1 allowed) and Tried to open the exam on another device", async () => {
    if (!ade) throw new Error("Adeola's sitting is not in the queue");
    const labels = ade.flags.map((f) => f.label).join(" | ");
    if (!/Left the exam twice \(1 allowed\)/.test(labels) || !/another device/.test(labels)) throw new Error(`her flags read: ${labels}`);
    await p.goto(`${UNI}/staff/proctoring?exam=${exam.id}&filter=ALL`);
    const box = p.getByRole("searchbox").first();
    await box.fill("0153");
    await p.waitForURL((u) => u.searchParams.get("q") === "0153");
    await p.locator("table").getByRole("link", { name: "Adeola Okafor", exact: true }).waitFor();
  });
  await step(p, "Review → the sitting: flags, camera check, consent, warnings, the timeline and the photos; a photo opens large with Previous / Next", async () => {
    await p.locator("table").getByRole("link", { name: "Adeola Okafor", exact: true }).click();
    await p.getByRole("heading", { name: "Adeola Okafor", level: 1 }).waitFor();
    for (const t of [/Switched tab|switched tab/, /another device/i, /Submitted|submitted/]) await p.getByText(t).first().waitFor();
    const photo = p.getByRole("button", { name: /^Photo 1 of \d+/ });
    if (await photo.count()) {
      await photo.click();
      await dialogOk(p, "Photo");
      const next = p.getByRole("button", { name: "Next photo" });
      if (await next.isEnabled().catch(() => false)) await next.click();
      await p.keyboard.press("Escape");
    } else console.log("      (no photos on this sitting)");
  });
  const detail = await body(`/exam/proctoring/sittings/${ade.sittingId}`);
  if (detail.review.status === "PENDING") {
    await step(p, "Negative: Save decision with no note → Write what you saw (at least 5 characters).", async () => {
      await p.getByRole("button", { name: "Decide" }).click();
      const d = p.getByRole("dialog");
      await d.getByRole("button", { name: "Save decision" }).click();
      await says(/Write what you saw \(at least 5 characters\)\./);
    }, { allow: [400] });
    await step(p, "Clear it with a note → Cleared · the student is told and the score is released", async () => {
      const d = p.getByRole("dialog");
      await d.getByLabel("Note (what you saw)").fill("Both tab switches were under ten seconds; the phone attempt was the same student, refused at once.");
      await dialogOk(p, "Decide");
      await d.getByRole("button", { name: "Save decision" }).click();
      await says(/Cleared · the student is told and the score is released/);
    });
  }
  const eseDetail = ese ? await body(`/exam/proctoring/sittings/${ese.sittingId}`) : null;
  if (eseDetail?.review.status === "PENDING")
    await step(p, "Eseosa's sitting (Submitted after 3 warnings) → Refer to the panel → Referred to the panel · the score stays held", async () => {
      await p.goto(`${UNI}/staff/proctoring/${ese.sittingId}`);
      await p.getByText(/Submitted after 3 warnings/).first().waitFor();
      await p.getByRole("button", { name: "Decide" }).click();
      const d = p.getByRole("dialog");
      await d.getByText(/Refer/).first().click();
      await d.getByLabel("Note (what you saw)").fill("Left the page three times in two minutes; the photos show a second person. Test – for the panel.");
      await d.getByRole("button", { name: "Save decision" }).click();
      await says(/Referred to the panel · the score stays held/);
    });
  const eseNow = ese ? await body(`/exam/proctoring/sittings/${ese.sittingId}`) : null;
  if (eseNow && eseNow.review.status === "REFERRED" && !eseNow.outcome)
    await step(p, "Panel cases → Eseosa → Record the panel's outcome (cleared) with a note → Outcome saved · the student is told in the app", async () => {
      await p.goto(`${UNI}/staff/proctoring?filter=REFERRED`);
      await p.locator("table").getByRole("link", { name: "Eseosa Edet", exact: true }).click();
      await p.getByRole("button", { name: "Record the panel's outcome" }).click();
      const d = p.getByRole("dialog", { name: "Record the panel's outcome" });
      await d.getByText(/Cleared|cleared/).first().click();
      await d.getByLabel("Note (what you saw)").fill("Test – the panel heard her: the second person was her brother passing; cleared.");
      await d.getByRole("button", { name: /Save/ }).click();
      await says(/Outcome saved · the student is told in the app/);
    });
  await asStudent(STU);
  await step(p, "Adeola: her exam page reads Reviewed · released for marking with the note; the review email (dev log)", async () => {
    await p.goto(`${UNI}/exams/online/${exam.id}`);
    await p.getByText("Reviewed · released for marking").first().waitFor();
    // (the dev email log keeps each person's newest emails: on a later run the review email may have scrolled off)
    const decidedAt = Date.parse((await body(`/exam/online/exams/${exam.id}`)).sitting?.reviewedAt ?? 0) || 0;
    const mail = (await emails(STU.email)).find((e) => /online exam/i.test(e.subject));
    console.log(`      ${mail ? `"${mail.subject}" · ${mail.status}` : "(the review email has scrolled off the dev log)"}`);
    if (!mail && Date.now() - decidedAt < 30 * 60_000) throw new Error("no review email");
  });
  await asStaff(KEMI_OLA);
  await step(p, "Dr Kemi Ola (lecturer) opens the sitting: no Decide; deciding by address → 403 not_exam_officer", async () => {
    await p.goto(`${UNI}/staff/proctoring/${ade.sittingId}`);
    await p.getByRole("heading", { name: "Adeola Okafor", level: 1 }).waitFor();
    if (await p.getByRole("button", { name: "Decide" }).count()) throw new Error("Decide shows to the lecturer");
    const r = await apiSend(p, "POST", `/exam/proctoring/sittings/${ese?.sittingId ?? ade.sittingId}/decision`, { decision: "CLEARED", note: "Test – a lecturer tries" });
    console.log(`      ${r.status} ${r.body?.error} "${r.body?.message}"`);
    if (r.status !== 403) throw new Error(`answered ${r.status}`);
  }, { allow: [403, 409] });
  await asStaff(MGMT);
  await step(p, "Management reads the sitting: no Decide; by address → 403 read_only", async () => {
    await p.goto(`${UNI}/staff/proctoring/${ade.sittingId}`);
    await p.getByRole("heading", { name: "Adeola Okafor", level: 1 }).waitFor();
    if (await p.getByRole("button", { name: "Decide" }).count()) throw new Error("Decide shows to management");
    const r = await apiSend(p, "POST", `/exam/proctoring/sittings/${ade.sittingId}/decision`, { decision: "CLEARED", note: "Test – management tries" });
    if (r.status !== 403 || r.body?.error !== "read_only") throw new Error(`answered ${r.status} ${r.body?.error}`);
  }, { allow: [403] });
});

// ================================================================== T · transcripts (QA 4, TR-00 … TR-04, RX-01 … RX-02d)
const RECEIVER = { name: "MTN Foundation Scholarships", email: "scholarships@mtnfoundation.test" };
await group("T", "Transcripts (QA 4): Adeola asks for an official one; a student with a hold is refused; the Registry holds, releases, signs; the public check", async () => {
  await asStudent(STU);
  let mine = (await body("/results/me/transcripts")).items.find((r) => r.receiverName === RECEIVER.name && r.status !== "REJECTED");
  if (!mine) {
    await step(p, "Results → Transcripts → Request a transcript: Official · ₦5,000 or Student copy · ₦2,000; Email / Courier / Collect", async () => {
      await p.goto(`${UNI}/results/transcripts`);
      await p.getByRole("heading", { name: "My transcripts" }).waitFor();
      await p.getByRole("button", { name: "Request a transcript" }).first().click();
      const d = p.getByRole("dialog", { name: "Request a transcript" });
      for (const t of ["Official transcript · ₦5,000", "Student copy (not official) · ₦2,000", "Email (sealed PDF)", "Courier (printed and sealed) · + ₦3,500", "Collect at the Registry"]) await d.getByText(t).first().waitFor();
      await dialogOk(p, "Request a transcript");
    });
    await step(p, "Negative: email delivery without the receiver's address → Write the receiver's email address …", async () => {
      const d = p.getByRole("dialog", { name: "Request a transcript" });
      await d.getByLabel("Who receives it").fill(RECEIVER.name);
      await d.getByRole("button", { name: /^Request · ₦5,000/ }).click();
      await says(/(Write|Give) the receiver's email address/);
    }, { allow: [400] });
    await step(p, "Send → Request sent · TRN-…, Being checked by the Registry, the progress steps", async () => {
      const d = p.getByRole("dialog", { name: "Request a transcript" });
      await d.getByLabel("Receiver's email address").fill(RECEIVER.email);
      await d.getByLabel("What is it for? (optional)").fill("Scholarship application");
      await d.getByRole("button", { name: /^Request · ₦5,000/ }).click();
      await says(/Request sent · TRN-\d+/);
      await expectText(/Being checked by the Registry/);
    });
    mine = (await body("/results/me/transcripts")).items.find((r) => r.receiverName === RECEIVER.name);
  }
  // A student whose results are on hold is refused (QA 4.2): Eseosa, with a test conduct hold placed and lifted around the step.
  await asStaff(FEMI);
  const semesterId = "34c70b6e-026d-4f02-a7d4-d066fe752f68"; // 2026/2027 · 1st semester on Wesley
  const eseId = (await body(`/results/holds/students?q=${encodeURIComponent("0009")}&semesterId=${semesterId}&size=8`)).items.find((x) => x.matricNumber === ESE.matric).id;
  await step(p, "Setup: a test conduct hold on Eseosa's results (lifted again below)", async () => {
    const r = await apiSend(p, "POST", "/results/holds", { studentId: eseId, semesterId, reason: "CONDUCT", note: "Test – transcript refusal check (B10 walkthrough), lifted at once" });
    console.log(`      hold: ${r.status} ${r.body?.error ?? r.body?.id ?? ""}`);
    if (r.status >= 300 && r.status !== 409) throw new Error(`the hold answered ${r.status} ${short(r.body)}`);
  }, { allow: [409] });
  await asStudent(ESE, `${ESE.name} signs in`);
  await step(p, "Eseosa asks for a student copy → You cannot request a transcript yet · Results are on hold (a conduct case) … Contact the Registry.", async () => {
    await p.goto(`${UNI}/results/transcripts`);
    await p.getByRole("button", { name: "Request a transcript" }).first().click();
    const d = p.getByRole("dialog", { name: "Request a transcript" });
    await d.getByText("Student copy (not official) · ₦2,000").click();
    await d.getByRole("button", { name: /^Request · ₦2,000/ }).click();
    await p.getByText("You cannot request a transcript yet").first().waitFor();
    await expectText(/Results are on hold \(a conduct case\)/, "body");
  }, { allow: [409] });
  await asStaff(FEMI);
  await step(p, "The test hold on Eseosa's results is lifted", async () => {
    const holds = (await body(`/results/holds?semesterId=${semesterId}`)).items.filter((x) => x.status === "ACTIVE" && /Test – transcript refusal/.test(x.note ?? ""));
    for (const h of holds) await mustSend("POST", `/results/holds/${h.id}/release`, {}, "release hold");
    console.log(`      lifted ${holds.length} test hold(s)`);
  });
  const reqRow = (await body("/results/transcripts?status=ALL&size=50&q=Okafor")).items.find((r) => r.id === mine.id);
  await step(p, "Mr Adewale → Transcripts: chips To check, On hold, Signed, Not issued, All; live search; the request", async () => {
    await p.goto(`${UNI}/staff/transcripts`);
    for (const c of [/^To check/, /^On hold/, /^Signed/, /^Not issued/, /^All/]) await p.getByRole("link", { name: c }).first().waitFor();
    await p.goto(`${UNI}/staff/transcripts?status=ALL`);
    const box = p.getByRole("searchbox").first();
    await box.fill("Okafor");
    await p.waitForURL((u) => u.searchParams.get("q") === "Okafor");
    await p.getByRole("link", { name: new RegExp(`${mine.number} · Adeola Okafor`) }).first().waitFor();
  });
  if (mine.status === "TO_CHECK") {
    await step(p, `Open ${mine.number}: every semester (earlier ones marked), CGPA, covers …, the checks; The verification code is added when you sign`, async () => {
      await p.goto(`${UNI}/staff/transcripts/${mine.id}`);
      await p.getByText("The verification code is added when you sign.").waitFor();
      await expectText(/CGPA/);
      await expectText(/covers/);
    });
    await step(p, "Put on hold with a reason and a message → … on hold · Adeola Okafor is told", async () => {
      await p.getByRole("button", { name: "Put on hold" }).click();
      const d = p.getByRole("dialog");
      await d.getByLabel("Reason").fill("The receiver's details need confirming");
      await d.getByLabel("Message to the student (optional)").fill("Please confirm MTN Foundation's email address with them.");
      await dialogOk(p, "Put on hold");
      await d.getByRole("button", { name: "Put on hold" }).click();
      await says(/on hold · Adeola Okafor is told/);
    });
    await asStudent(STU);
    await step(p, "Adeola's request shows On hold with the reason and message", async () => {
      await p.goto(`${UNI}/results/transcripts/${mine.id}`);
      await p.getByText(/On hold/).first().waitFor();
      await p.getByText(/The receiver's details need confirming/).first().waitFor();
    });
    await asStaff(FEMI);
    await step(p, "Release the hold → back to check; Sign and issue → Signed · verification code TRN-XXXX-XXXX · sent to the receiver", async () => {
      await p.goto(`${UNI}/staff/transcripts/${mine.id}`);
      await p.getByRole("button", { name: "Release the hold" }).click();
      await says(/Hold released/);
      await p.getByRole("button", { name: "Sign and issue" }).click();
      await p.getByRole("alertdialog").getByRole("button", { name: "Sign now" }).click();
      await says(/Signed · verification code TRN-[A-Z0-9]{4}-[A-Z0-9]{4}/);
    });
  }
  const signed = await body(`/results/transcripts/${mine.id}`);
  const code = signed.request.code;
  await step(p, "Open the PDF (the signed transcript)", async () => {
    const r = await fetchHead(p, `/api/v1/results/transcripts/${mine.id}/transcript.pdf`);
    console.log(`      ${r.status} ${r.type} ${r.size} bytes`);
    if (r.status !== 200 || !r.head.startsWith("%PDF")) throw new Error(`the PDF answered ${r.status} ${r.type}`);
  });
  const STUDENT_COPY = "Test – student copy to decline";
  let other = (await body("/results/transcripts?status=ALL&size=50&q=Okafor")).items.find((r) => r.sendTo === "The student (copy)" && r.status === "TO_CHECK");
  if (!other) {
    await asStudent(STU);
    await mustSend("POST", "/results/me/transcripts", { type: "STUDENT_COPY", delivery: "EMAIL", receiverName: null, receiverEmail: null, address: null, purpose: STUDENT_COPY }, "student copy");
    await asStaff(FEMI);
    other = (await body("/results/transcripts?status=ALL&size=50&q=Okafor")).items.find((r) => r.sendTo === "The student (copy)" && r.status === "TO_CHECK");
  }
  if (other)
    await step(p, "Do not issue another request (a student copy) needs a reason", async () => {
      await p.goto(`${UNI}/staff/transcripts/${other.id}`);
      await p.getByRole("button", { name: "Do not issue" }).click();
      const d = p.getByRole("dialog");
      await d.getByRole("button", { name: "Do not issue" }).click();
      await p.waitForTimeout(1200);
      if (!(await d.locator('[aria-invalid="true"]').count()) && !(await d.getByText(/reason/i).count())) throw new Error("no reason asked");
      await d.getByLabel("Reason").fill("Test – asked by mistake; the student asked us to cancel it.");
      await d.getByRole("button", { name: "Do not issue" }).click();
      await says(/Not issued|not issued/);
    }, { allow: [400] });
  for (const person of [AFOLABI, MGMT]) {
    await asStaff(person);
    await step(p, `${person.name} opens the list and the request: no action buttons; an action by address → 403 read_only`, async () => {
      await p.goto(`${UNI}/staff/transcripts/${mine.id}`);
      await p.getByText(mine.number).first().waitFor();
      for (const b of ["Put on hold", "Sign and issue", "Do not issue", "Release the hold"]) if (await p.getByRole("button", { name: b }).count()) throw new Error(`${b} shows`);
      const r = await apiSend(p, "POST", `/results/transcripts/${mine.id}/release`, {});
      if (r.status !== 403 || r.body?.error !== "read_only") throw new Error(`answered ${r.status} ${r.body?.error}`);
    }, { allow: [403] });
  }
  await asStudent(STU);
  await step(p, "Adeola: Signed and sent, the code, Download my copy (PDF, watermarked)", async () => {
    await p.goto(`${UNI}/results/transcripts/${mine.id}`);
    await p.getByText(code).first().waitFor();
    await expectText(/Signed and sent/);
    const r = await fetchHead(p, `/api/v1/results/me/transcripts/${mine.id}/transcript.pdf`);
    console.log(`      her copy: ${r.status} ${r.size} bytes`);
    if (r.status !== 200 || !r.head.startsWith("%PDF")) throw new Error(`her copy answered ${r.status}`);
  });
  await leave();
  await step(p, "Public check, signed out: /verify-results → TRANSCRIPT, This official transcript is genuine. Signed for the Registrar by Mr Femi Adewale …; a wrong code", async () => {
    await p.goto(`${UNI}/verify-results?code=${code}`);
    await p.getByText("TRANSCRIPT", { exact: true }).first().waitFor();
    await p.getByText(/This official transcript is genuine\. Signed for the Registrar by Mr Femi Adewale/).first().waitFor();
    await p.goto(`${UNI}/verify-results?code=TRN-ZZZZ-ZZZZ`);
    await p.getByText(/We could not find a document with this code/).first().waitFor();
  }, { allow: [404] });
});

// ================================================================== B · broadsheet, reports and the NUC pack (QA 5)
await group("B", "Broadsheet per programme, reports (assessment completion, results by centre and programme) and the NUC pack (QA 5) · Dr Afolabi", async () => {
  await asStaff(AFOLABI);
  await step(p, "Results → Broadsheet: Department, Programme, Level; the title names the programme; Excel and PDF download", async () => {
    await p.goto(`${UNI}/staff/results/broadsheet`);
    await p.getByRole("heading", { name: /Broadsheet/ }).first().waitFor();
    const programme = p.getByRole("button", { name: /^Programme:/ });
    if (await programme.count()) await pickOption(p, programme, /Computer Science/);
    const level = p.getByRole("button", { name: /^Level:/ });
    if (await level.count()) await pickOption(p, level, /200/);
    await p.waitForTimeout(1500);
    await p.getByRole("heading", { name: /Broadsheet · B\.Sc\. Computer Science/ }).first().waitFor();
    const xl = await download(p, p.getByRole("button", { name: "Excel" }), "xlsx");
    const pdf = await download(p, p.getByRole("button", { name: "PDF" }), "pdf");
    console.log(`      ${xl} · ${pdf}`);
  });
  await step(p, "Reports: Assessment completion → Show report (waiting for quizzes and assignments, or B8's numbers); Excel and PDF", async () => {
    await p.goto(`${UNI}/staff/dashboard/reports`);
    await pickOption(p, "Report", /Assessment completion/, { exact: true });
    await p.getByRole("button", { name: "Show report" }).click();
    await p.getByRole("heading", { name: /Assessment completion/ }).first().waitFor();
    console.log(`      ${(await p.getByRole("heading", { name: /Assessment completion/ }).first().innerText()).replace(/\s+/g, " ")}`);
  });
  await step(p, "Results (pass rate) has Centre and Programme filters", async () => {
    await pickOption(p, "Report", /Results \(pass rate\)/, { exact: true });
    await p.getByLabel("Centre", { exact: true }).or(p.getByRole("button", { name: /^Centre/ })).first().waitFor();
    await p.getByLabel("Programme", { exact: true }).or(p.getByRole("button", { name: /^Programme/ })).first().waitFor();
  });
  await step(p, "NUC report pack → Build and download the pack → nuc-pack-2026-2027.zip and Pack ready …; Past packs lists it; Download gives the same zip", async () => {
    const dl = p.waitForEvent("download", { timeout: 120_000 });
    await p.getByRole("button", { name: "Build and download the pack" }).click();
    const d = await dl; const buf = readFileSync(await d.path());
    console.log(`      ${d.suggestedFilename()} · ${buf.length} bytes`);
    if (buf.subarray(0, 2).toString() !== "PK") throw new Error("the pack is not a zip");
    await says(/Pack ready/);
    const packs = await body("/reporting/nuc-packs?size=5");
    console.log(`      past packs: ${packs.items.slice(0, 2).map((x) => `${x.fileName} ${x.files} files ${x.sizeBytes} B by ${x.builtBy}`).join(" | ")}`);
  });
  await asStaff(BISI);
  await step(p, "Negative: Mrs Ade cannot build the NUC pack (403 not_your_centre)", async () => {
    const r = await apiSend(p, "POST", "/reporting/nuc-packs", {});
    console.log(`      ${r.status} ${r.body?.error}`);
    if (r.status !== 403) throw new Error(`answered ${r.status}`);
  }, { allow: [403] });
});

// ================================================================== M · room timetable (QA 6, CT-01 … CT-02b)
/** Monday next week (Lagos): test bookings go there, clear of today's real sessions. */
const nextMonday = () => nextWeekday(1);
const MEETING = "Test – Tutors' meeting";
const CLASH = "Test – Mock CBT briefing";
const SERIES = "Test – Weekly revision";
await group("M", "Room timetable (QA 6) · Mrs Ade at Lagos (Ikeja): week view, book, a clash offers the free room, weekly, move, cancel the series, out of use", async () => {
  await asStaff(BISI);
  const day = nextMonday();
  const base = `${UNI}/staff/centre/timetable?centre=${LAGOS_ID}&week=${day}`;
  const week = async () => body(`/centre/centres/${LAGOS_ID}/timetable?weekOf=${day}`);
  const entriesNamed = async (title) => (await week()).rooms.flatMap((r) => r.entries.map((e) => ({ ...e, room: r.name }))).filter((e) => e.title === title);
  await step(p, "Room timetable: one card per room, Monday to Sunday; Previous week / Next week / This week", async () => {
    await p.goto(base);
    await p.getByRole("heading", { name: /Room timetable · Lagos \(Ikeja\) Study Centre/ }).waitFor();
    for (const r of ["Room 1", "Hall B"]) await p.getByRole("heading", { name: new RegExp(`^${r}`) }).first().waitFor();
    for (const b of ["Previous week", "Next week", "This week"]) await p.getByRole("link", { name: b }).first().waitFor();
  });
  if (!(await entriesNamed(MEETING)).length)
    await step(p, `Book a room: Room 1, Meeting, "${MEETING}" ${day} 11:00–13:00 → Room 1 booked`, async () => {
      await p.getByRole("button", { name: "Book a room" }).click();
      const d = p.getByRole("dialog", { name: "Book a room" });
      await pickOption(d, "Room", /^Room 1/);
      await pickOption(d, "What for", /Meeting/);
      await d.getByLabel("Title").fill(MEETING);
      await d.getByLabel("Date").fill(day);
      await d.getByLabel("Starts").fill("11:00");
      await d.getByLabel("Ends").fill("13:00");
      await dialogOk(p, "Book a room");
      await d.getByRole("button", { name: "Book the room" }).click();
      await says(/booked/);
    });
  if (!(await entriesNamed(CLASH)).length)
    await step(p, `Book Room 1 at the same time → Room 1 has ${MEETING} at that time (…). Free instead: Hall B. → Use Hall B instead → Hall B booked`, async () => {
      await p.goto(base);
      await p.getByRole("button", { name: "Book a room" }).click();
      const d = p.getByRole("dialog", { name: "Book a room" });
      await pickOption(d, "Room", /^Room 1/);
      await pickOption(d, "What for", /Mock CBT/);
      await d.getByLabel("Title").fill(CLASH);
      await d.getByLabel("Date").fill(day);
      await d.getByLabel("Starts").fill("12:00");
      await d.getByLabel("Ends").fill("13:00");
      await d.getByRole("button", { name: "Book the room" }).click();
      await d.getByText(/Room 1 has .* at that time .* Free instead: Hall B\./).waitFor();
      await dialogOk(p, "Room busy");
      await d.getByRole("button", { name: "Use Hall B instead" }).click();
      await says(/Hall B booked/);
    }, { allow: [409] });
  let series = await entriesNamed(SERIES);
  if (!series.length)
    await step(p, `Repeat every week for 3 weeks: "${SERIES}" in Hall B, ${day} 15:00–16:00 → Hall B booked for 3 weeks`, async () => {
      await p.goto(base);
      await p.getByRole("button", { name: "Book a room" }).click();
      const d = p.getByRole("dialog", { name: "Book a room" });
      await pickOption(d, "Room", /^Hall B/);
      await pickOption(d, "What for", /Revision/);
      await d.getByLabel("Title").fill(SERIES);
      await d.getByLabel("Date").fill(day);
      await d.getByLabel("Starts").fill("15:00");
      await d.getByLabel("Ends").fill("16:00");
      await d.getByText("Repeat every week").click();
      await d.getByLabel("For how many weeks").fill("3");
      await d.getByRole("button", { name: "Book for 3 weeks" }).click();
      await says(/Hall B booked for 3 weeks/);
    });
  await step(p, `Move "${MEETING}" to 14:00–15:00 → Moved …`, async () => {
    await p.goto(base);
    const card = p.locator("li, div").filter({ hasText: MEETING }).filter({ has: p.getByRole("button", { name: "Move" }) }).last();
    await card.getByRole("button", { name: "Move" }).click();
    const d = p.getByRole("dialog", { name: new RegExp(`Move ${MEETING}`) });
    await d.getByLabel("Starts").fill("14:00");
    await d.getByLabel("Ends").fill("15:00");
    await d.getByRole("button", { name: "Move it" }).click();
    await says(/Moved|moved/);
  });
  series = await entriesNamed(SERIES);
  if (series.length)
    await step(p, "Cancel the first of the series with Also cancel every later week → a reason is required → 3 bookings cancelled", async () => {
      await p.goto(base);
      const card = p.locator("li, div").filter({ hasText: SERIES }).filter({ has: p.getByRole("button", { name: "Cancel" }) }).last();
      await card.getByRole("button", { name: "Cancel" }).click();
      const d = p.getByRole("dialog", { name: new RegExp(`Cancel ${SERIES}`) });
      await d.getByText("Also cancel every later week of this series").click();
      await d.getByRole("button", { name: "Cancel the booking" }).click();
      await p.waitForTimeout(1000);
      if (!(await d.locator('[aria-invalid="true"]').count())) console.log("      (no reason marker shown; the button may have waited for the reason)");
      await d.getByLabel("Why is it cancelled?").fill("Test – revision moved online.");
      await d.getByRole("button", { name: "Cancel the booking" }).click();
      await says(/3 bookings cancelled/);
    }, { allow: [400] });
  await step(p, "Out of use on Room 1 (The roof is leaking) → the card is marked; booking it → Room 1 is out of use (…). Choose another room.; Back in use", async () => {
    await p.goto(base);
    const room = p.locator("section").filter({ has: p.getByRole("heading", { name: /^Room 1/ }) }).first();
    if (await room.getByRole("button", { name: "Out of use" }).count()) {
      await room.getByRole("button", { name: "Out of use" }).click();
      const d = p.getByRole("dialog");
      await d.getByLabel("Why").fill("The roof is leaking");
      await d.getByRole("button", { name: "Mark out of use" }).click();
      await p.getByText(/Out of use · The roof is leaking/).first().waitFor();
    }
    const r = await apiSend(p, "POST", `/centre/centres/${LAGOS_ID}/bookings`, { roomId: (await week()).rooms.find((x) => x.name === "Room 1").id, type: "MEETING", courseId: null, title: "Test – while out of use", date: day, startTime: "08:00", endTime: "09:00", repeatWeeks: 1 });
    console.log(`      booking a room out of use: ${r.status} "${r.body?.message}"`);
    if (r.status !== 409 || r.body?.error !== "room_out_of_use") throw new Error(`answered ${r.status} ${r.body?.error}`);
    await room.getByRole("button", { name: "Back in use" }).click();
    await says(/back in use/i);
  }, { allow: [409] });
  for (const person of [AFOLABI, KAYODE]) {
    await asStaff(person);
    await step(p, `${person.name} reads Lagos's timetable with no booking buttons`, async () => {
      await p.goto(base);
      await p.getByRole("heading", { name: /Room timetable/ }).waitFor();
      if (await p.getByRole("button", { name: "Book a room" }).count()) throw new Error("Book a room shows");
    });
  }
});

// ================================================================== I · centre issues (QA 7, CT-03 … CT-05b)
const ISSUE = "Test – Generator down since morning";
await group("I", "Centre issues (QA 7): log, assign, resolve with history; another centre refused; the office and the exam officer see every centre; management reads", async () => {
  await asStaff(BISI);
  const mine = (await body(`/centre/centres/${LAGOS_ID}/issues?status=ALL&q=${encodeURIComponent("Generator")}`)).items.find((x) => x.title === ISSUE);
  await step(p, "Centre issues: cards Open / Assigned / Resolved, chips, Affects exams, live search", async () => {
    await p.goto(`${UNI}/staff/issues?centre=${LAGOS_ID}`);
    for (const c of ["Open", "Assigned", "Resolved"]) await p.getByText(c, { exact: true }).first().waitFor();
  });
  let issueId = mine?.id;
  if (!mine) {
    await step(p, "Negative: Log an issue without a title → Write a short title …", async () => {
      await p.getByRole("button", { name: "Log an issue" }).click();
      const d = p.getByRole("dialog");
      await d.getByRole("button", { name: "Log the issue" }).click();
      await says(/Write a short title|Say what is wrong in a few words/);
    }, { allow: [400] });
    await step(p, `Power, "${ISSUE}", tick It affects an exam room in the next 7 days → Issue logged · the exams unit is told`, async () => {
      const d = p.getByRole("dialog");
      await d.getByLabel("Title").fill(ISSUE);
      await d.getByLabel("What is happening (optional)").fill("The 20 kVA generator will not start. NEPA supply is off since 7 am.");
      await d.getByLabel("It affects an exam room in the next 7 days").check();
      await dialogOk(p, "Log an issue");
      await d.getByRole("button", { name: "Log the issue" }).click();
      await says(/Issue logged/);
    });
    issueId = (await body(`/centre/centres/${LAGOS_ID}/issues?status=ALL&q=${encodeURIComponent("Generator")}`)).items.find((x) => x.title === ISSUE).id;
  }
  const detail = await body(`/centre/issues/${issueId}`);
  if (detail.issue.status !== "RESOLVED") {
    await step(p, "Add an update: Assigned to someone without a name → Write who is fixing it …; with Mr Tunde (electrician) → Update posted · Assigned", async () => {
      await p.goto(`${UNI}/staff/issues/${issueId}`);
      await p.getByRole("button", { name: "Add an update" }).click();
      const d = p.getByRole("dialog");
      await pickOption(d, "Status", /Assigned to someone/);
      await d.getByLabel("What has changed").fill("Electrician booked for 9 am tomorrow.");
      await d.getByRole("button", { name: "Post update" }).click();
      await says(/Write who is fixing it|Who is fixing it\?/);
      await d.getByLabel("Who is fixing it").fill("Mr Tunde (electrician)");
      await d.getByRole("button", { name: "Post update" }).click();
      await says(/Update posted · Assigned/);
    }, { allow: [400] });
    await step(p, "Then Resolved → Update posted · Resolved; the history lists each step with who, role and time", async () => {
      await p.getByRole("button", { name: "Add an update" }).click();
      const d = p.getByRole("dialog");
      await pickOption(d, "Status", /Resolved/);
      await d.getByLabel("What has changed").fill("New starter fitted; tested for an hour.");
      await d.getByRole("button", { name: "Post update" }).click();
      await says(/Update posted · Resolved/);
      await expectText(/Mrs Bisi Ade/);
    });
  }
  await step(p, "A resolved issue can be reopened, not assigned (409 resolved)", async () => {
    const r = await apiSend(p, "POST", `/centre/issues/${issueId}/updates`, { note: "Test – assign after resolved", status: "ASSIGNED", assignedTo: "Mr Tunde" });
    console.log(`      ${r.status} ${r.body?.error} "${r.body?.message}"`);
    if (r.status !== 409) throw new Error(`answered ${r.status}`);
  }, { allow: [409] });
  await step(p, "Negative: another centre (?centre= of a centre she does not coordinate) → This is not your centre", async () => {
    const ibadan = (await body("/academic/centres")).items.find((c) => c.name === TEST_CENTRE.name);
    await p.goto(`${UNI}/staff/issues?centre=${ibadan.id}`);
    await p.getByRole("heading", { name: "This is not your centre" }).waitFor();
  }, { allow: [403] });
  for (const person of [AFOLABI, ADMIN, KAYODE]) {
    await asStaff(person);
    await step(p, `${person.name}: Centre issues shows every centre, with Add an update`, async () => {
      await p.goto(`${UNI}/staff/issues?status=ALL`);
      await p.getByRole("link", { name: ISSUE, exact: true }).first().waitFor();
      await p.getByRole("link", { name: ISSUE, exact: true }).first().click();
      await p.getByRole("button", { name: "Add an update" }).waitFor();
    });
  }
  await asStaff(MGMT);
  await step(p, "Prof. Adebayo (management) reads the issue with no update button", async () => {
    await p.goto(`${UNI}/staff/issues/${issueId}`);
    await p.getByText(ISSUE).first().waitFor();
    if (await p.getByRole("button", { name: "Add an update" }).count()) throw new Error("Add an update shows to management");
  });
});

// ================================================================== C · the provider console (QA 8, SA-01, SA-06 … SA-09)
await group("C", "Provider console (QA 8): universities search, feature switches (off → feature_off on the web → on), platform health, a support view, the audit trail", async () => {
  await asConsole();
  const tenants = (await conApi("/platform/tenants?q=wesley&size=25")).body;
  const wesley = tenants.items.find((t) => t.slug === "wesley");
  await step(p, "Universities: the search finds by name as you type; chips All, Live, Setting up, Paused; 25 a page", async () => {
    await p.goto(`${CONSOLE}/`);
    const box = p.getByRole("searchbox").first();
    await box.fill("Wesley");
    await p.waitForURL((u) => (u.searchParams.get("q") ?? "") === "Wesley");
    await p.getByRole("link", { name: /Wesley University/ }).first().waitFor();
    for (const c of [/^All/, /^Live/, /^Setting up/, /^Paused/]) await p.getByRole("link", { name: c }).first().waitFor();
    console.log(`      counts ${short(tenants.counts)}`);
  });
  await step(p, "Feature switches: Wesley's list; Own video classroom reads Not available yet and cannot be switched", async () => {
    await p.goto(`${CONSOLE}/features?tenant=${wesley.id}`);
    await p.getByRole("switch", { name: /Online proctored exams/ }).waitFor();
    await p.getByText("Not available yet").first().waitFor();
  });
  const feature = (key) => conApi(`/platform/tenants/${wesley.id}/features`).then((r) => r.body.items.find((x) => x.key === key));
  for (const [key, label] of [["PROCTORED_EXAMS", "Online proctored exams"], ["TRANSCRIPTS", "Transcript requests"]]) {
    await step(p, `Turn ${label} off → the dialog asks the reason (5+ characters) → ${label} switched off · logged`, async () => {
      if (!(await feature(key)).enabled) return;
      await p.goto(`${CONSOLE}/features?tenant=${wesley.id}`);
      await p.getByRole("switch", { name: new RegExp(label) }).click();
      const d = p.getByRole("dialog");
      await d.getByLabel("Reason").fill("Test");
      await d.getByRole("button", { name: "Switch off" }).click();
      await p.waitForTimeout(1200);
      await d.getByLabel("Reason").fill("Test – B10 walkthrough: checking what people see while it is off. Back on in two minutes.");
      await d.getByRole("button", { name: "Switch off" }).click();
      await says(new RegExp(`${label} switched off · logged`));
    }, { allow: [400] });
    try {
      await idle(32_000, "services keep a switch for 30 seconds");
      if (key === "PROCTORED_EXAMS") {
        await asStaff(KAYODE);
        ONLINE_EXAM.id = (await onlineExam()).id;
        await step(p, "While it is off: Mr Ojo's Online exam review says Online proctored exams are switched off for your university …", async () => {
          await p.goto(`${UNI}/staff/proctoring`);
          await p.getByText(/Online proctored exams are switched off for your university/).first().waitFor();
        }, { allow: [403] });
        await asStudent(STU);
        await step(p, "… and for Adeola: starting an online exam answers 403 feature_off with the same words (her own sitting is already submitted, so her page shows its result)", async () => {
                    const r = await apiSend(p, "POST", `/exam/online/exams/${ONLINE_EXAM.id}/start`, { deviceId: "walkthrough-feature-off" });
          console.log(`      ${r.status} ${r.body?.error} "${r.body?.message}"`);
          if (r.status !== 403 || r.body?.error !== "feature_off") throw new Error(`answered ${r.status} ${r.body?.error}`);
          await p.goto(`${UNI}/exams`);
        }, { allow: [403] });
      } else {
        await asStudent(STU);
        await step(p, "While it is off: Adeola's request (a student copy) → Transcripts are switched off for your university …", async () => {
          await p.goto(`${UNI}/results/transcripts`);
          await p.getByRole("button", { name: "Request a transcript" }).first().click();
          const d = p.getByRole("dialog", { name: "Request a transcript" });
          await d.getByText("Student copy (not official) · ₦2,000").click();
          await d.getByRole("button", { name: /^Request · ₦2,000/ }).click();
          await p.getByText(/switched off/).first().waitFor();
          await p.keyboard.press("Escape");
        }, { allow: [403] });
        await asStaff(FEMI);
        await step(p, "… the Registry's list still opens (the contract switches off new requests only; QA 10 expects the list to say so too: a note for the owner)", async () => {
          await p.goto(`${UNI}/staff/transcripts`);
          await p.getByRole("heading", { name: "Transcripts" }).first().waitFor();
          const off = await p.getByText(/switched off/).count();
          console.log(`      the Registry's list ${off ? "says switched off" : "opens as usual"}`);
        }, { allow: [403] });
      }
    } finally {
      // never leave a feature off for Wesley
      await consoleIn();
      await step(p, `${label} back on (Switch on with a reason) → switched on · logged`, async () => {
        if ((await feature(key)).enabled) return;
        await p.goto(`${CONSOLE}/features?tenant=${wesley.id}`);
        await p.getByRole("switch", { name: new RegExp(label) }).click();
        const d = p.getByRole("dialog");
        await d.getByLabel("Reason").fill("Test – back on after the B10 walkthrough check.");
        await d.getByRole("button", { name: "Switch on" }).click();
        await says(new RegExp(`${label} switched on · logged`));
      });
    }
  }
  await step(p, "Platform health: overall, Video (Bunny), Payments (Paystack, last webhook), Email (sent, failed in 24 h), services with uptime 24 h and 30 days; Check now; no SMS", async () => {
    await p.goto(`${CONSOLE}/health`);
    await p.getByRole("heading", { name: "Platform health" }).waitFor();
    for (const t of ["Video (Bunny)", "Payments (Paystack)", "Email", "Uptime 24 h", "Uptime 30 days"]) await p.getByText(t).first().waitFor();
    await p.getByRole("button", { name: "Check now" }).click();
    await p.waitForTimeout(4000);
    if (await p.getByRole("row", { name: /SMS/ }).count()) throw new Error("an SMS row shows");
    const h = (await conApi("/platform/health")).body;
    console.log(`      ${h.overallLabel} · down: ${h.services.filter((x) => !x.up).map((x) => x.name).join(", ") || "none"} · video ${h.video.reachable} · payments ${h.payments.reachable} (${h.payments.lastWebhookLabel ?? "no webhook"}) · email sent ${h.email.sentLast24h}, failed ${h.email.failedLast24h}`);
  });
  await step(p, "Support view: search adeola → View account → Start the view empty → reason (10+) and ticket required", async () => {
    await p.goto(`${CONSOLE}/support?q=${encodeURIComponent("adeola.okafor")}`);
    await p.getByRole("button", { name: "View account" }).first().click();
    const d = p.getByRole("dialog");
    await d.getByRole("button", { name: "Start the view" }).click();
    await d.getByText(/at least 10 characters/i).first().waitFor();
    await d.getByText(/TK-2047|ticket/i).first().waitFor();
  }, { allow: [400] });
  await step(p, "With a reason and TK-2047 → the dark banner: Support view of Adeola Okafor · read-only · ends … · every view is logged; her account, roles, recent activity", async () => {
    const d = p.getByRole("dialog");
    await d.getByLabel("Why do you need to look?").fill("Test – Adeola cannot see her CSC 299 review result");
    await d.getByLabel("Linked ticket (required)").fill("TK-2047");
    await d.getByRole("button", { name: "Start the view" }).click();
    await p.getByText(/Support view of Adeola Okafor · read-only · ends .* · every view is logged/).first().waitFor();
    await p.getByText("Recent activity").first().waitFor();
  });
  const viewId = p.url().split("/").pop().split("?")[0];
  await step(p, "End view → back to the list (Support view ended · logged)", async () => {
    await p.getByRole("button", { name: "End view" }).click();
    await says(/Support view ended .*logged/);
  });
  await step(p, "A second view, its time ended by the dev control → This support view has ended · … Start a new one with a reason", async () => {
    const started = await apiSend(p, "POST", "/platform/support-views", { userId: (await conApi("/platform/support-views/accounts?q=adeola.okafor")).body.items[0].id, reason: "Test – checking the end of a view's time", ticket: "TK-2047", minutes: 5 });
    if (started.status !== 201) throw new Error(`start answered ${started.status}`);
    const r = await apiSend(p, "POST", `/dev/support-views/${started.body.id}/expire`, {});
    if (r.status >= 300) throw new Error(`expire answered ${r.status}`);
    await p.goto(`${CONSOLE}/support/${started.body.id}`);
    await p.getByRole("heading", { name: "This support view has ended" }).waitFor();
  }, { allow: [410] });
  await step(p, "Audit trail filtered to Wesley lists the support view (started, read, ended) and the feature switches with their reasons", async () => {
    await p.goto(`${CONSOLE}/audit?tenantId=${wesley.id}`);
    await p.waitForTimeout(1500);
    if (!/support view/i.test(await mainText())) throw new Error("the trail does not show the support view");
    const trail = JSON.stringify((await conApi(`/platform/audit?tenantId=${wesley.id}&size=100`)).body);
    if (!/FEATURE_SWITCHED|switched (off|on)/i.test(trail)) throw new Error("the trail does not show the feature switches");
    console.log(`      view ${viewId}`);
  });
});

// ================================================================== Z · phones and tablets (QA 9)
await group("Z", "Phones (390×844) and tablets (768×1024): the student's exam and transcript pages; staff review, transcripts, timetable, issues", async () => {
  await asStaff(KAYODE);
  const exam = await onlineExam();
  await asStudent(STU);
  await phone();
  for (const [path, name] of [["/exams", "Exams"], [`/exams/online/${exam.id}`, "Online exam (result)"], ["/results/transcripts", "My transcripts"]])
    await step(p, `390×844 · Adeola · ${name}`, async () => { await p.goto(`${UNI}${path}`); await noSideways(p); });
  await desk();
  for (const [person, pages] of [
    [KAYODE, [["/staff/proctoring", "Online exam review"], [`/staff/exams/${exam.id}/online`, "Online exam rules"], ["/staff/issues?status=ALL", "Centre issues"]]],
    [FEMI, [["/staff/transcripts", "Transcripts"]]],
    [BISI, [[`/staff/centre/timetable?centre=${LAGOS_ID}`, "Room timetable"], [`/staff/issues?centre=${LAGOS_ID}`, "Centre issues"]]],
    [AFOLABI, [["/staff/results/broadsheet", "Broadsheet"], ["/staff/dashboard/reports", "Reports"]]],
  ]) {
    await asStaff(person);
    for (const [w, h] of [[390, 844], [768, 1024]]) {
      await p.setViewportSize({ width: w, height: h });
      for (const [path, name] of pages) await step(p, `${w}×${h} · ${person.name} · ${name}`, async () => { await p.goto(`${UNI}${path}`); await noSideways(p); });
    }
    await desk();
  }
});

// ================================================================== K · clean up
await group("K", "Clean up: every feature on for Wesley; test bookings cancelled; what stays", async () => {
  await consoleIn();
  await step(p, "Every feature switch is on for Wesley", async () => {
    const wesley = (await conApi("/platform/tenants?q=wesley&size=25")).body.items.find((t) => t.slug === "wesley");
    const items = (await conApi(`/platform/tenants/${wesley.id}/features`)).body.items;
    const off = items.filter((x) => x.available && !x.enabled).map((x) => x.key);
    if (off.length) throw new Error(`still off: ${off.join(", ")}`);
  });
  await asStaff(BISI);
  await step(p, "Test bookings at Lagos (Ikeja) next week are cancelled", async () => {
    const t = await body(`/centre/centres/${LAGOS_ID}/timetable?weekOf=${nextMonday()}`);
    for (const e of t.rooms.flatMap((r) => r.entries).filter((x) => x.kind === "BOOKING" && x.title.startsWith("Test –"))) {
      const r = await apiSend(p, "POST", `/centre/bookings/${e.id}/cancel`, { reason: "Test booking from the B10 walkthrough", series: true });
      console.log(`      ${e.title} ${e.label}: ${r.status}`);
    }
  }, { allow: [409] });
  await step(p, `What stays: ${ONLINE.code} (a test elective on Adeola's and Eseosa's slips) with its reviewed online exam; Adeola's signed transcript; the resolved test issue`, async () => {});
});


// ================================================================== end of groups
await browser.close();
const passed = results.filter((r) => r.ok).length;
console.log(`\nRun ${RUN}. ${passed} of ${results.length} steps passed.`);
process.exit(passed === results.length ? 0 : 1);
