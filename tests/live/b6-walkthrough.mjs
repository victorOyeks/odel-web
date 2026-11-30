// B6 (Results) end-to-end walkthrough on Wesley University on the hosted dev site, in one visible browser window.
// Run (secrets only from the environment, never in this file):
//   ODEL_E2E_PROVIDER_PASSWORD=… ODEL_E2E_PROVIDER_TOTP=… (Chuka Obi, for the dev email log) ODEL_E2E_STUDENT_PASSWORD=… (Adeola Okafor)
//   ODEL_DEV_DEFAULT_PASSWORD=… (other students) bun tests/live/b6-walkthrough.mjs
//   ONLY=S,L   run just those groups (sign-in happens as needed); RUN=123 names this run; SLOW=ms between actions (default 600).
// Groups follow QA script 07 (docs/qa/07-b6-results.md):
//   S setup (QA 0: the HOD, dean, Registry and management accounts, Staffing, the approval order, earlier results)
//   L Dr Bello's CSC 201 sheet and the CSC 209 test sheet (QA 1, 2) · G Dr Ige's GST 201 paper-score sheet (QA 1, 2 as far as it differs)
//   R the HOD returns CSC 201, she fixes it and resubmits (QA 3) · A approvals to Senate, Senate not approving the test sheet (QA 4, 9.3)
//   P publish: holds, a schedule cancelled, now (QA 5) · Y the portal (QA 7) · T the students and the statement check (QA 6)
//   C a change after publishing, a declined one, Senate notes it (QA 8) · X the test sheet: returns from the dean and the director,
//   then a scheduled publication (QA 9.1, 9.2, 5.3) · W audit trail and other roles (QA 10) · M phone and tablet (QA 11) · K clean up
// Staff sign in through the dev Google stand-in, then the dev code; a first two-step set-up is never screenshotted.
// Re-runnable where it can be: each group looks at where the sheets are and only does what is still to do.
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
const ID = "[0-9a-f-]{36}";
const SHAPES = [
  ["GET", /\/api\/v1\/results\/sheets(\?|$)/, ["items"]],
  ["GET", new RegExp(`/api/v1/results/sheets/${ID}$`), ["id", "course.code", "status", "statusLabel", "caSource", "weights.ca", "weights.exam", "rows", "stats.students", "stats.label", "timeline", "can.edit"]],
  ["POST", new RegExp(`/api/v1/results/sheets/${ID}/ca/check$`), ["id", "rows", "ready", "needFixing", "missingStudents", "message"]],
  ["GET", /\/api\/v1\/results\/approvals(\?|$)/, ["step", "stepLabel", "groups", "changes", "counts.sheets", "counts.changes"]],
  ["POST", /\/api\/v1\/results\/approvals\/approve$/, ["approved", "notYetHere", "message"]],
  ["GET", /\/api\/v1\/results\/senate(\?|$)/, ["waiting", "decisions", "changesToNote"]],
  ["GET", /\/api\/v1\/results\/senate\/waiting(\?|$)/, ["sheets", "students", "summary", "faculties"]],
  ["GET", /\/api\/v1\/results\/publish(\?|$)/, ["sheets.approved", "sheets.total", "students.release", "students.held", "holds.conduct", "holds.university", "published", "note", "canPublish"]],
  ["GET", /\/api\/v1\/results\/holds\/students\?/, ["items"]],
  ["GET", /\/api\/v1\/results\/sync(\?|$)/, ["items", "withheld"]],
  ["GET", new RegExp(`/api/v1/results/sync/batches/${ID}(\\?|$)`), ["batch.records", "batch.accepted", "batch.rejected", "records"]],
  ["GET", /\/api\/v1\/results\/changes(\?|$)/, ["items"]],
  ["GET", /\/api\/v1\/results\/audit(\?|$)/, ["items", "page", "size", "total", "filters"]],
  ["GET", /\/api\/v1\/results\/broadsheet(\?|$)/, ["courses", "students", "cards.students"]],
  ["GET", /\/api\/v1\/results\/me$/, ["current", "cgpa", "notices"]],
  ["GET", new RegExp(`/api/v1/results/me/semesters/${ID}$`), ["semester", "courses", "units", "gpa", "cgpa", "standing", "carryOvers", "changes"]],
  ["GET", /\/api\/v1\/results\/me\/history$/, ["items", "unitsCounted"]],
  ["GET", /\/api\/v1\/results\/me\/progress$/, ["level", "unitsPassed", "carryOvers", "graduation.status"]],
  ["GET", /\/api\/v1\/public\/results\/verify\//, ["valid", "current", "semester", "gpa", "cgpa", "message"]],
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
const SHOTS = `${homedir()}/Desktop/ODeL test screenshots/B6 end to end (${new Date().toISOString().slice(0, 10)})${ONLY.length ? ` - only ${ONLY.join(",")}` : ""}`;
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
  await leave().catch(() => {}); await desk();
  // A sign-in left half-way (stopped at the code) is dropped: start from a clean browser, as a new person would.
  if (/two-step|set-up/.test(p.url()) || who) await ctx.clearCookies();
  who = null;
  await p.goto(`${UNI}/staff/sign-in`); await google(p, person.pick);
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

// ================================================================== B6 · people, names, helpers
const ROLE = (key, name, local, extra = {}) => ({ key, name, email: `${local}@${DOMAIN}`, pick: `${local}@${DOMAIN}`, trust: false, ...extra });
const BELLO = ROLE("bello", "Dr Funmi Bello", "f.bello");
const IGE = ROLE("ige", "Dr Grace Ige", "g.ige");
const HOD = ROLE("hod", "Prof. Kehinde Adeyemi", "k.adeyemi");
const DEAN = ROLE("dean", "Prof. Aisha Lawal", "a.lawal");
const DIRECTOR = ROLE("director", "Prof. Olumide Akinwale", "o.akinwale");
const REG = ROLE("registry", "Mr Femi Adewale", "f.adewale");
const MGMT = ROLE("management", "Mrs Yetunde Balogun", "y.balogun");
const DEFAULT_PW = process.env.ODEL_DEV_DEFAULT_PASSWORD ?? "";
const TOLU = { key: "student:8501", matric: "WU/ODL/24/8501", first: "Tolu", name: "Tolu Bankole", email: "tolu.bankole501@wesley.test", password: DEFAULT_PW };
const ESE = { key: "student:0009", matric: "WU/ODL/24/0009", first: "Eseosa", name: "Eseosa Edet", email: "eseosa.edet9@wesley.test", password: DEFAULT_PW };
const SEM = "2026/2027 · 1st semester";
const TEST = "CSC 209"; // the test sheet (its exam is the B5 "Test – short exam"): Senate's "not approved", the returns from the dean and the director, the scheduled publication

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
/** A small valid one-page PDF (evidence for a change request). */
function pdf(lines) {
  const text = lines.map((l, i) => `BT /F1 12 Tf 60 ${760 - i * 20} Td (${l.replace(/[()\\]/g, "")}) Tj ET`).join("\n");
  const objs = ["<< /Type /Catalog /Pages 2 0 R >>", "<< /Type /Pages /Kids [3 0 R] /Count 1 >>", "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>", `<< /Length ${text.length} >>\nstream\n${text}\nendstream`, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"];
  let out = "%PDF-1.4\n"; const offs = [];
  objs.forEach((o, i) => { offs.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const x = out.length; out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offs.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF\n`;
  return Buffer.from(out);
}
/** The sheets the signed-in person sees (RS-01), and one by course code. */
async function sheetList() { return body("/results/sheets"); }
async function sheetOf(code) { return (await sheetList()).items.find((s) => s.course.code === code) ?? null; }
async function sheetFull(code) { const s = await sheetOf(code); return s ? body(`/results/sheets/${s.id}`) : null; }
const rowOf = (sh, who) => sh.rows.find((r) => r.matricNumber === who.matric);
async function openSheet(code) {
  const s = await sheetOf(code); if (!s) throw new Error(`no ${code} sheet for this person`);
  await p.goto(`${UNI}/staff/results/sheets/${s.id}`); await p.getByRole("heading", { name: new RegExp(code) }).first().waitFor();
  return s;
}
const vis = (label) => p.getByLabel(label, { exact: true }).filter({ visible: true }).first();
async function typeScore(label, value) { const b = vis(label); await b.fill(String(value)); await b.press("Enter"); await p.waitForTimeout(1500); }
async function semesterId() { return (await sheetList()).semester?.id; }
/** Approve one sheet at my step from its page (RS-08b). */
async function approveOne(code) {
  await openSheet(code);
  await p.getByRole("button", { name: `Approve ${code}` }).click(); await dialogOk(p, `Approve ${code}`);
  const before = (await sheetOf(code)).statusLabel;
  await p.getByRole("dialog").getByRole("button", { name: "Approve", exact: true }).click();
  await until(`${code} to move on from "${before}"`, async () => (await sheetOf(code)).statusLabel !== before);
  console.log(`      ${code}: ${before} → ${(await sheetOf(code)).statusLabel}`);
}
/** Approve every sheet at my step in this group from the inbox (RS-09e / RS-12 / RS-13), with the confirm. */
async function approveGroup(label, re) {
  await p.goto(`${UNI}/staff/results`); const btn = p.getByRole("button", { name: `Approve ${label}` }).first(); await btn.click();
  const dlg = p.getByRole("dialog", { name: `Approve ${label}?` }); await dlg.waitFor(); await dialogOk(p, `Approve ${label}`);
  const go = dlg.getByRole("button", { name: "Approve", exact: true }); if (!(await go.isDisabled())) throw new Error("Approve is on before the box is ticked");
  await dlg.getByText("I have looked at the sheets and the flags").click(); await go.click();
  await p.getByText(re).first().waitFor(); console.log(`      ${(await p.getByText(re).first().innerText()).trim()}`);
}
/** Dr Bello resubmits a returned sheet with her answer (RS-06c). */
async function resubmit(code, answer) {
  await openSheet(code);
  await p.getByRole("button", { name: "Preview and resubmit" }).click(); const dlg = p.getByRole("dialog", { name: `Resubmit ${code}?` }); await dlg.waitFor();
  await dlg.getByLabel(/Your answer to/).fill(answer); await dlg.getByText(/The scores are final/).click(); await dialogOk(p, `Resubmit ${code}`);
  await dlg.getByRole("button", { name: "Resubmit", exact: true }).click(); await p.getByText(/^Resubmitted · /).first().waitFor();
}
/** Return from the inbox (one sheet in the group: "Return…"). */
async function returnFromInbox(code, comment) {
  await p.goto(`${UNI}/staff/results`);
  const sec = p.locator("section").filter({ has: p.getByRole("link", { name: new RegExp(code) }) }).first();
  await sec.getByRole("button", { name: /^Return/ }).first().click(); const dlg = p.getByRole("dialog").last(); await dlg.waitFor();
  const box = dlg.getByRole("checkbox", { name: new RegExp(code) }); if (await box.count()) await box.check();
  await dlg.getByLabel(/What needs fixing/).fill(comment); await dialogOk(p, `Return ${code}`);
  await dlg.getByRole("button", { name: /^Return/ }).click(); await dlg.waitFor({ state: "hidden" });
  await until(`${code} to be returned`, async () => { await sleep(500); return true; });
}
/** Lagos clock "HH:MM" `min` minutes ahead (rounded up to a minute). */
const lagosAhead = (min) => { const d = new Date(Math.ceil((Date.now() + min * 60_000) / 60_000) * 60_000 + 3600_000).toISOString(); return { date: d.slice(0, 10), hhmm: d.slice(11, 16) }; };
const gp = (x) => (x == null ? "—" : Number(x).toFixed(2));
async function devPortal(unknownCourses) { const r = await apiSend(p, "PUT", "/dev/results/portal", { unknownCourses }); console.log(`      dev portal list: ${JSON.stringify(r.body)}`); if (r.status >= 300) throw new Error(`dev portal answered ${r.status}`); }

// ================================================================== S · setup (QA 0)
await group("S", "Setup (QA 0): the HOD, dean, Registry and management accounts; CSC 209's lecturer for the test sheet; the approval order; Adeola's earlier results", async () => {
  await asStaff(ADMIN);
  const dlg = p.getByRole("dialog", { name: "Invite a staff member" });
  for (const [pp, role, scopeLabel, option, label] of [
    [HOD, "Head of Department", "Department", /Computer Science/, /Head of Department.*Computer Science/],
    [DEAN, "Dean", "Faculty", /Faculty of Science/, /Dean.*Faculty of Science/],
    [REG, "Registry", null, null, /Registry/],
    [MGMT, "Management (read-only)", null, null, /University management/],
  ]) {
    await step(p, `${pp.name} is on People & roles as ${role} (invited if missing); the person sheet reads the role and scope`, async () => {
      if (!(await people(pp.email)).some((x) => x.email.toLowerCase() === pp.email)) {
        await p.goto(`${UNI}/staff/people`); await p.getByRole("button", { name: "Invite staff" }).first().click(); await dialogOk(p, "Invite a staff member");
        await dlg.getByLabel("Full name").fill(pp.name); await dlg.getByLabel("Work email").fill(pp.email);
        await dlg.getByRole("button", { name: role, exact: true }).click(); await p.waitForTimeout(500);
        if (scopeLabel) await pick(dlg.getByLabel(scopeLabel, { exact: true }), option);
        await shot(p, `Invite ${role}`);
        await dlg.getByRole("button", { name: "Send invite" }).click(); await p.getByText(`Invited ${pp.name}.`).waitFor();
      }
      await p.goto(`${UNI}/staff/people?search=${encodeURIComponent(pp.email)}`); await p.getByRole("button", { name: pp.name }).first().click();
      const sh = p.getByRole("dialog", { name: pp.name }); await sh.getByText("ROLES", { exact: false }).first().waitFor(); await p.waitForTimeout(800);
      const txt = (await sh.innerText()).replace(/\s+/g, " "); if (!label.test(txt)) throw new Error(`the sheet does not read ${label}: ${txt.slice(0, 300)}`);
    });
    await p.keyboard.press("Escape");
  }
  await step(p, `Staffing → ${TEST}: Dr Funmi Bello lectures it this session (the test sheet)`, async () => {
    const row = (await body("/academic/staffing")).courses.find((c) => c.course.code === TEST);
    await p.goto(`${UNI}/staff/academic-setup/staffing`);
    if (row.lecturer?.fullName === BELLO.name) return;
    await p.getByRole("button", { name: new RegExp(`(Assign|Edit) staff for ${TEST}$`) }).click();
    const panel = p.getByRole("dialog", { name: new RegExp(`Who teaches ${TEST}`) }); await panel.waitFor();
    await pick(panel.getByLabel("Lecturer", { exact: true }), new RegExp(BELLO.name));
    const notify = panel.getByLabel("Email them that they have been assigned"); if (await notify.isChecked()) await notify.uncheck();
    await panel.getByRole("button", { name: "Save", exact: true }).click(); await panel.waitFor({ state: "hidden" });
    const after = (await body("/academic/staffing")).courses.find((c) => c.course.code === TEST);
    if (after.lecturer?.fullName !== BELLO.name) throw new Error(`lecturer is ${after.lecturer?.fullName}`);
  });
  await step(p, "Results → Approval order: untick Faculty board and save (or the in-progress refusal), then put the four steps back", async () => {
    await p.goto(`${UNI}/staff/results/settings`); const fb = p.getByRole("checkbox", { name: /Faculty board/ }); await fb.waitFor();
    if (!(await fb.isChecked())) throw new Error("Faculty board is not in the order");
    await fb.uncheck(); await p.getByRole("button", { name: "Save the order" }).click();
    const saved = p.getByText(/^Saved · Head of Department → ODeL director → Senate$/); const refused = p.getByText(/sheets? (is|are) being approved\. Change the order/);
    await saved.or(refused).first().waitFor(); await shot(p, "Approval order without the faculty board");
    if (await saved.isVisible()) {
      await p.getByRole("checkbox", { name: /Faculty board/ }).check(); await p.getByRole("button", { name: "Save the order" }).click();
      await p.getByText(/^Saved · Head of Department → Faculty board → ODeL director → Senate$/).waitFor();
    } else console.log(`      refused: ${await refused.first().innerText()}`);
    const s = await body("/results/settings"); if (s.steps.map((x) => x.kind).join(",") !== "HOD,FACULTY_BOARD,DIRECTOR,SENATE") throw new Error(`order is ${s.steps.map((x) => x.kind)}`);
  }, { allow: [409] });
  await step(p, "Academic setup → Grading rules: the 5-point default, coursework 30 + exam 70", async () => {
    await p.goto(`${UNI}/staff/academic-setup/grading`); await p.getByRole("heading", { name: "Grading rules" }).first().waitFor();
    const ca = await p.getByLabel("Coursework (CA)").inputValue(); const ex = await p.getByLabel("Exam", { exact: true }).inputValue();
    if (ca !== "30" || ex !== "70") throw new Error(`weights ${ca}/${ex}`);
  });
  await step(p, "Adeola's earlier semesters (2025/2026, 100 level) from the university's records, through the earlier-results import (ODeL admin; no screen in B6)", async () => {
    const rows = [];
    const H = (sem, list) => list.forEach(([c, t, u, g, pt, tot]) => rows.push({ matricNumber: STU.matric, session: "2025/2026", semester: sem, courseCode: c, courseTitle: t, units: u, grade: g, point: pt, total: tot }));
    H(1, [["CSC 101", "Introduction to Computer Science", 3, "A", 5, 74], ["MTH 101", "Elementary Mathematics I", 3, "A", 5, 71], ["PHY 101", "General Physics I", 3, "B", 4, 63], ["CHM 101", "General Chemistry I", 3, "B", 4, 61], ["GST 101", "Use of English I", 2, "C", 3, 55], ["GST 103", "Nigerian Peoples and Culture", 2, "D", 2, 47], ["CSC 103", "Introduction to Programming", 2, "D", 2, 46]]);
    H(2, [["CSC 102", "Introduction to Problem Solving", 3, "A", 5, 72], ["MTH 102", "Elementary Mathematics II", 3, "B", 4, 65], ["PHY 102", "General Physics II", 3, "B", 4, 62], ["STA 102", "Introductory Statistics", 3, "C", 3, 54], ["GST 102", "Use of English II", 2, "C", 3, 52], ["CSC 104", "Computer Applications", 2, "D", 2, 48], ["CSC 106", "Introduction to the Internet", 2, "D", 2, 45]]);
    const r = await apiSend(p, "POST", "/results/history/imports", { rows }); console.log(`      import: ${r.status} ${JSON.stringify(r.body)}`);
    if (r.status >= 300 || r.body.problems?.length) throw new Error(`import answered ${r.status}`);
  });
});

// ================================================================== L · Dr Bello's CSC 201 sheet and the CSC 209 test sheet (QA 1, 2)
await group("L", "Dr Bello's CSC 201 score sheet (RS-01 … RS-05): exam from B5 read-only, coursework uploaded with a row report and typed, missing scores decided, submit and the lock; the CSC 209 test sheet", async () => {
  await asStaff(BELLO);
  await step(p, "RS-01 · Results → My result sheets: CSC 201 and CSC 209 with students, coursework in, exam in · missing, status; the search narrows as she types", async () => {
    await p.goto(`${UNI}/staff/results`); await p.getByRole("heading", { name: "My result sheets" }).waitFor();
    for (const c of ["CSC 201", TEST]) await p.getByRole("link", { name: new RegExp(`${c} ·`) }).first().waitFor();
    const l = await sheetList(); console.log(`      ${l.semester?.label}: ${l.items.map((s) => `${s.course.code} ${s.statusLabel} ${s.students} students · CA ${s.caIn} · exam ${s.examIn} · missing ${s.missing}`).join(" | ")}`);
    await p.getByRole("searchbox", { name: "Search result sheets" }).fill("Web");
    await until("the list to narrow", async () => !(await p.getByRole("link", { name: /CSC 201 ·/ }).filter({ visible: true }).count()), { timeout: 10_000 });
    await p.getByRole("link", { name: /CSC 209 ·/ }).first().waitFor(); await shot(p, "Search narrows to CSC 209");
    await p.getByRole("searchbox", { name: "Search result sheets" }).fill("");
  });
  const s201 = await sheetOf("CSC 201");
  if (!s201) throw new Error("Dr Bello has no CSC 201 sheet");
  if (s201.status !== "DRAFT") console.log(`      CSC 201 is ${s201.statusLabel}: the sheet steps that need a draft are skipped`);
  // Re-runs: a draft left part-done by an earlier run is put back to fresh (no coursework, no decisions) through the same row API.
  for (const code of ["CSC 201", TEST]) {
    const sh = (await sheetOf(code))?.status === "DRAFT" ? await sheetFull(code) : null;
    for (const r of sh?.rows ?? []) if (r.ca != null || r.decision || r.examSource === "TYPED") await apiSend(p, "PUT", `/results/sheets/${sh.id}/rows/${r.studentId}`, { ca: null, decision: null, ...(r.examSource === "TYPED" ? { exam: null } : {}) });
  }
  if (s201.status === "DRAFT") {
    await step(p, "RS-02 · Open CSC 201: coursework out of 30 + exam out of 70; cards; Adeola's exam (32, from the CBT marking) has no box, only a lock; the missing scores are listed", async () => {
      await openSheet("CSC 201"); await expectText(/coursework out of 30 \+ exam out of 70/);
      for (const c of ["Students", "Graded", "Missing", "Pass rate"]) await p.getByText(c, { exact: true }).first().waitFor();
      if (await p.getByLabel(`Exam for ${STU.name}`, { exact: true }).count()) throw new Error("Adeola's CBT exam score has a box");
      await p.getByRole("heading", { name: /^Missing scores \(\d+\)$/ }).waitFor();
      const sh = await sheetFull("CSC 201"); console.log(`      rows: ${sh.rows.map((r) => `${r.fullName} CA ${r.ca ?? "—"} exam ${r.exam ?? "—"} (${r.examSource}/${r.examStatus}) ${r.grade ?? "Pending"} ${r.flag ?? ""}`).join(" | ")}`);
      if (rowOf(sh, STU).examSource !== "EXAM" || rowOf(sh, STU).exam !== 32) throw new Error("Adeola's exam is not the CBT's 32");
      for (const x of [ESE, TOLU]) if (rowOf(sh, x).grade || !/absent from the exam/i.test(rowOf(sh, x).flag ?? "")) throw new Error(`${x.name}: ${rowOf(sh, x).grade} ${rowOf(sh, x).flag}`);
    });
    await step(p, "Negative · typing over the CBT exam score is refused: 409 exam_from_cbt (the screen offers no box; the API says why)", async () => {
      const r = await apiSend(p, "PUT", `/results/sheets/${s201.id}/rows/${rowOf(await sheetFull("CSC 201"), STU).studentId}`, { exam: 60 });
      console.log(`      ${r.status} ${r.body?.error}: ${r.body?.message}`);
      if (r.status !== 409 || r.body?.error !== "exam_from_cbt") throw new Error(`answered ${r.status} ${r.body?.error}`);
    });
    await step(p, "Coursework template downloads matric_number,full_name,ca with every student", async () => {
      const t = await fetchHead(p, `/api/v1/results/sheets/${s201.id}/ca/template.csv`); console.log(`      ${t.head.trim().split("\n").join(" | ")}`);
      if (t.status !== 200 || !/^matric_number,full_name,ca/.test(t.head) || !t.head.includes(STU.matric) || !t.head.includes(TOLU.matric)) throw new Error("not the template");
    });
    await step(p, "Upload coursework → Check the file: 1 ready · 2 need fixing · 1 student not in the file; the rows to fix say why; nothing changed yet; Add 1 score", async () => {
      await p.getByRole("button", { name: "Upload coursework" }).click(); const dlg = p.getByRole("dialog", { name: /Upload coursework/ }); await dlg.waitFor();
      await dlg.locator('input[type="file"]').setInputFiles(csvFile("csc201-coursework.csv", ["matric_number,full_name,ca", `${STU.matric},Adeola Okafor,24`, `${ESE.matric},Eseosa Edet,35`, "WU/ODL/24/9999,Bayo Ogunleye,20"]));
      await dlg.getByRole("button", { name: "Check the file" }).click();
      await dlg.getByText(/1 ready · 2 need fixing · 1 student not in the file/).waitFor(); await dlg.getByRole("heading", { name: "Rows to fix (2)" }).waitFor();
      console.log(`      ${(await dlg.locator("ul").first().innerText()).replace(/\s+/g, " ")}`);
      await dlg.getByText(/above 30/).waitFor(); await dlg.getByText(/9999/).first().waitFor();
      await dialogOk(p, "Coursework row report");
      if (rowOf(await sheetFull("CSC 201"), STU).ca != null) throw new Error("Adeola's coursework changed before Add");
      await dlg.getByRole("button", { name: "Add 1 score" }).click(); await p.getByText("Coursework added for 1 student; 2 rows left out").waitFor();
      if (rowOf(await sheetFull("CSC 201"), STU).ca !== 24) throw new Error("Adeola's coursework is not 24");
    });
    await step(p, "Type Tolu's coursework 31 → red: Coursework is out of 30 … (halves allowed); 17.5 saves when she leaves the box", async () => {
      const box = vis(`Coursework for ${TOLU.name}`); await box.fill("31"); await p.getByText("Coursework is out of 30: enter 0 to 30 (halves allowed).").first().waitFor(); await shot(p, "Coursework 31 refused");
      await box.fill("17.5"); await box.press("Tab"); await until("17.5 to save", async () => rowOf(await sheetFull("CSC 201"), TOLU).ca === 17.5, { timeout: 15_000 });
    });
    await step(p, "Negative · RS-04 with something undecided: Preview and submit → tick → Submit → n students have something missing … Enter the score or choose Absent or Incomplete", async () => {
      await p.getByRole("button", { name: "Preview and submit" }).click(); const dlg = p.getByRole("dialog", { name: "Submit CSC 201?" }); await dlg.waitFor();
      await dlg.getByText(/The scores are final/).click(); await dlg.getByRole("button", { name: "Submit", exact: true }).click();
      await dlg.getByText(/students? (has|have) something missing/).waitFor(); console.log(`      ${(await dlg.getByText(/something missing/).first().innerText()).trim()}`);
      await dialogOk(p, "Submit refused"); await dlg.getByRole("button", { name: "Keep editing" }).click();
    });
    await step(p, "Eseosa's coursework 15; Decide for Eseosa → three choices; Absent without a reason shows Total 15 → grade F; Save → Eseosa marked absent: 0 for the missing exam", async () => {
      await typeScore(`Coursework for ${ESE.name}`, 15);
      await p.getByRole("button", { name: "Decide for Eseosa" }).click(); const dlg = p.getByRole("dialog").last(); await dlg.waitFor();
      for (const t of ["Enter the exam score", "Absent with an approved reason: Incomplete (I)", "Absent without a reason: 0 for the exam"]) await dlg.getByText(t, { exact: true }).waitFor();
      await dlg.getByText("Absent without a reason: 0 for the exam", { exact: true }).click(); await dlg.getByText("Total 15 → grade F").waitFor(); await dialogOk(p, "Decide for Eseosa");
      await dlg.getByRole("button", { name: "Save", exact: true }).click(); await p.getByText("Eseosa marked absent: 0 for the missing exam").waitFor();
    });
    await step(p, "Decide for Tolu → Absent with an approved reason: Incomplete (I) → Tolu marked Incomplete (I): not counted in GPA", async () => {
      await p.getByRole("button", { name: "Decide for Tolu" }).click(); const dlg = p.getByRole("dialog").last(); await dlg.waitFor();
      await dlg.getByText("Absent with an approved reason: Incomplete (I)", { exact: true }).click(); await dlg.getByRole("button", { name: "Save", exact: true }).click();
      await p.getByText("Tolu marked Incomplete (I): not counted in GPA").waitFor();
    });
    await step(p, "Search the sheet (Bankole) and tick Only rows with something missing", async () => {
      const q = p.getByPlaceholder("Name, matric number or centre"); await q.fill("Bankole"); await p.getByText("Showing 1–1 of 1 students").waitFor(); await shot(p, "Sheet search Bankole");
      await q.fill(""); await p.getByText("Only rows with something missing").click(); await p.getByText(/Showing 1–2 of 2 students/).waitFor(); await shot(p, "Only rows with something missing");
      await p.getByText("Only rows with something missing").click();
    });
    await step(p, "RS-03 / RS-04 · Preview and submit: graded, missing, pass rate, average, the spread and each decision; Submit stays off until ticked → Submitted · with the HOD. The sheet is locked.", async () => {
      await p.getByRole("button", { name: "Preview and submit" }).click(); const dlg = p.getByRole("dialog", { name: "Submit CSC 201?" }); await dlg.waitFor();
      await dlg.getByText("Eseosa Edet: absent (0 for the missing part)").waitFor(); await dlg.getByText("Tolu Bankole: Incomplete (I)").waitFor();
      const go = dlg.getByRole("button", { name: "Submit", exact: true }); if (!(await go.isDisabled())) throw new Error("Submit is on before the box is ticked");
      await dialogOk(p, "Preview CSC 201");
      const t0 = Date.now(); await dlg.getByText(/The scores are final/).click(); await go.click();
      await p.getByText("Submitted · with the HOD. The sheet is locked.").waitFor();
      await p.getByText(/With the HOD · the sheet is locked/).first().waitFor(); await p.getByText(/^Submitted by Dr Funmi Bello · /).first().waitFor();
      if (await p.getByLabel(`Coursework for ${STU.name}`).count()) throw new Error("the boxes are still there");
      const m = await waitEmail(HOD.email, t0, (e) => /Results waiting for you: CSC 201/.test(e.subject), { settled: true }).catch(() => null);
      console.log(`      Prof. Adeyemi: ${m ? `"${m.subject}" (${m.status})` : "no email"}`); if (!m) throw new Error("the HOD was not emailed");
    });
    await step(p, "Negative · the locked sheet refuses a typed score: 409 sheet_locked (… Ask for a score change)", async () => {
      const r = await apiSend(p, "PUT", `/results/sheets/${s201.id}/rows/${rowOf(await sheetFull("CSC 201"), STU).studentId}`, { ca: 25 });
      console.log(`      ${r.status} ${r.body?.error}: ${r.body?.message}`); if (r.status !== 409 || r.body?.error !== "sheet_locked") throw new Error(`answered ${r.status}`);
    });
  }
  const s209 = await sheetOf(TEST);
  if (s209?.status === "DRAFT") {
    await step(p, `${TEST} test sheet: coursework and exam typed (no final exam score in exam-service), Eseosa Incomplete; submit`, async () => {
      await openSheet(TEST);
      for (const [x, ca, ex] of [[STU, 10, 20], [TOLU, 20, 30]]) { await typeScore(`Coursework for ${x.name}`, ca); await typeScore(`Exam for ${x.name}`, ex); }
      await typeScore(`Coursework for ${ESE.name}`, 14);
      await p.getByRole("button", { name: "Decide for Eseosa" }).click(); const d = p.getByRole("dialog").last(); await d.getByText("Absent with an approved reason: Incomplete (I)", { exact: true }).click(); await d.getByRole("button", { name: "Save", exact: true }).click(); await p.getByText(/Eseosa marked Incomplete/).waitFor();
      const sh = await sheetFull(TEST); console.log(`      ${sh.rows.map((r) => `${r.fullName} ${r.ca}+${r.exam ?? "—"}(${r.examSource}) = ${r.total ?? "—"} ${r.grade ?? ""}`).join(" | ")}`);
      await p.getByRole("button", { name: "Preview and submit" }).click(); const dlg = p.getByRole("dialog", { name: `Submit ${TEST}?` }); await dlg.getByText(/The scores are final/).click();
      await dlg.getByRole("button", { name: "Submit", exact: true }).click(); await p.getByText("Submitted · with the HOD. The sheet is locked.").waitFor();
    });
  }
});

// ================================================================== G · Dr Ige's GST 201 paper-score sheet (as far as it differs)
await group("G", "Dr Ige's GST 201 sheet: the paper scores from B5 (marking completed first), coursework typed, the absentees decided, submit", async () => {
  await asStaff(IGE);
  const gst = (await body("/exam/exams")).items.find((e) => e.course.code === "GST 201");
  await step(p, "Marking → GST 201: Submit scores (marking complete), so the paper scores are final for the sheet", async () => {
    await p.goto(`${UNI}/staff/marking/${gst.id}`); const b = p.getByRole("button", { name: "Submit scores" });
    await b.or(p.getByText("Marking complete").first()).first().waitFor();
    if (await b.count() && !(await b.isDisabled())) { await b.click(); await dialogOk(p, "Submit GST 201 scores"); await p.getByRole("dialog").getByRole("button", { name: /Submit/ }).click(); }
    await p.getByText("Marking complete").first().waitFor();
  });
  const sh = await sheetOf("GST 201");
  if (sh?.status === "DRAFT") {
    await step(p, "GST 201 sheet: Adeola's paper exam (68) has a lock; the line under the title does not call a paper exam CBT; Eseosa and Tolu absent from the exam", async () => {
      await openSheet("GST 201");
      const full = await sheetFull("GST 201"); console.log(`      ${full.rows.map((r) => `${r.fullName} exam ${r.exam ?? "—"} (${r.examSource}/${r.examStatus}) ${r.flag ?? ""}`).join(" | ")}`);
      if (await p.getByLabel(`Exam for ${STU.name}`, { exact: true }).count()) throw new Error("Adeola's paper exam score has a box");
      const line = await mainText(); if (/exam from the CBT marking/.test(line)) throw new Error("the GST 201 paper exam is described as \"exam from the CBT marking\"");
    });
    await step(p, "Coursework typed (Adeola 25, Eseosa 12, Tolu 20); Eseosa Absent (0), Tolu Incomplete (I); submit", async () => {
      await openSheet("GST 201");
      for (const [x, ca] of [[STU, 25], [ESE, 12], [TOLU, 20]]) await typeScore(`Coursework for ${x.name}`, ca);
      for (const [x, t, msg] of [[ESE, "Absent without a reason: 0 for the exam", /Eseosa marked absent/], [TOLU, "Absent with an approved reason: Incomplete (I)", /Tolu marked Incomplete/]]) {
        await p.getByRole("button", { name: `Decide for ${x.first}` }).click(); const d = p.getByRole("dialog").last(); await d.getByText(t, { exact: true }).click(); await d.getByRole("button", { name: "Save", exact: true }).click(); await p.getByText(msg).waitFor();
      }
      await p.getByRole("button", { name: "Preview and submit" }).click(); const dlg = p.getByRole("dialog", { name: "Submit GST 201?" }); await dlg.getByText(/The scores are final/).click();
      await dlg.getByRole("button", { name: "Submit", exact: true }).click(); await p.getByText("Submitted · with the HOD. The sheet is locked.").waitFor();
    });
  } else console.log(`      GST 201 is ${sh?.statusLabel}`);
});

// ================================================================== R · the HOD returns CSC 201; she fixes it and resubmits (QA 3)
await group("R", "Prof. Adeyemi returns CSC 201 with a comment (RS-08 … RS-10); Dr Bello fixes Tolu's score (Changed since the return), answers and resubmits (RS-06 … RS-06c); the HOD sees what changed", async () => {
  await asStaff(HOD);
  await step(p, "RS-08 · Results → Results approvals · Head of Department: the cards and Department of Computer Science with its summary, course rows and flags", async () => {
    await p.goto(`${UNI}/staff/results`); await p.getByRole("heading", { name: /^Results approvals · Head of Department/ }).waitFor();
    if ((await body("/results/approvals")).groups.length) await p.getByRole("heading", { name: "Computer Science", exact: true }).waitFor(); else await p.getByRole("heading", { name: "Nothing waiting for you" }).waitFor(); // the contract example says "Department of Computer Science"; the group carries the department's name
    const ib = await body("/results/approvals"); console.log(`      ${ib.groups.map((g) => `${g.label}: ${g.summary} · ${g.sheets.map((s) => `${s.course.code} [${s.flags.join("; ")}]`).join(", ")}`).join(" | ")}`);
  });
  if ((await sheetOf("CSC 201"))?.status === "SUBMITTED" && !(await sheetFull("CSC 201")).timeline.some((e) => e.action === "RETURNED")) {
    await step(p, "Negative · RS-08b Review CSC 201 → Return… with no comment → Say what needs fixing (at least 5 characters).", async () => {
      await openSheet("CSC 201"); await p.getByText(/: your step\. Approve it, or return it to Dr Funmi Bello/).waitFor();
      await p.getByRole("button", { name: "Return…" }).click(); const dlg = p.getByRole("dialog", { name: /Return CSC 201 to Dr Funmi Bello/ }); await dlg.waitFor();
      await dlg.getByRole("button", { name: "Return CSC 201" }).click(); await dlg.getByText("Say what needs fixing (at least 5 characters).").waitFor(); await dialogOk(p, "Return with no comment");
    });
    await step(p, "RS-10 · the comment → Return CSC 201 → Returned to Dr Funmi Bello; she is emailed", async () => {
      const dlg = p.getByRole("dialog", { name: /Return CSC 201 to Dr Funmi Bello/ });
      await dlg.getByLabel(/What needs fixing/).fill("Tolu Bankole sat the make-up paper on 27 Nov and scored 44/70 (marked by hand). Enter it in place of Incomplete before resubmitting.");
      const t0 = Date.now(); await dlg.getByRole("button", { name: "Return CSC 201" }).click(); await p.getByText("Returned to Dr Funmi Bello").first().waitFor();
      const m = await waitEmail(BELLO.email, t0, (e) => /CSC 201 results returned to you/.test(e.subject), { settled: true }).catch(() => null); console.log(`      Dr Bello: ${m ? `"${m.subject}" (${m.status})` : "no email"}`); if (!m) throw new Error("Dr Bello was not emailed");
    });
  }
  await asStaff(BELLO);
  if ((await sheetOf("CSC 201"))?.status === "RETURNED") {
    await step(p, "RS-06 · Dr Bello: the red banner with his comment; the sheet is editable again; Tolu's exam 44 typed (allowed: the CBT has none) → Changed since the return, was … Incomplete → 62 B; a reload keeps it; Adeola's row has no marker", async () => {
      await openSheet("CSC 201"); await p.getByText(/^Returned by Prof\. Kehinde Adeyemi/).first().waitFor(); await p.getByText(/scored 44\/70/).first().waitFor();
      await typeScore(`Exam for ${TOLU.name}`, 44);
      await p.getByText("Changed since the return", { exact: true }).first().waitFor(); const was = await p.getByText(/^was CA /).first().innerText(); console.log(`      ${was}`);
      if (!/Incomplete → 62 B/.test(was)) throw new Error(`the change reads "${was}"`);
      await p.reload(); await p.getByText("Changed since the return", { exact: true }).first().waitFor();
      const sh = await sheetFull("CSC 201"); if (rowOf(sh, STU).changed || !rowOf(sh, TOLU).changed) throw new Error("the wrong rows are marked");
    });
    await step(p, "RS-06c · Preview and resubmit → her answer → tick → Resubmit → Resubmitted · with the HOD; the timeline keeps the return, his comment and her answer", async () => {
      await resubmit("CSC 201", "Tolu's make-up paper is now in (44/70).");
      await p.getByText(/^Returned by Prof\. Kehinde Adeyemi/).first().waitFor(); await p.getByText("Answer: Tolu's make-up paper is now in (44/70).").waitFor();
    });
  }
  await asStaff(HOD);
  if ((await sheetOf("CSC 201"))?.statusLabel === "With the HOD") await step(p, "The HOD's inbox flags CSC 201 Changed since the return: 1 student; Review shows the row's old and new values", async () => {
    await p.goto(`${UNI}/staff/results`); await p.getByText("Changed since the return: 1 student").first().waitFor();
    await openSheet("CSC 201"); await p.getByText("Changed since the return", { exact: true }).first().waitFor(); await p.getByText(/^was CA 17\.5/).first().waitFor();
  });
});

// ================================================================== A · approvals to Senate (QA 4, 9.3)
await group("A", "Approvals to Senate (RS-08b, RS-09, RS-12, RS-13, RS-17, RS-17b): the HOD approves CSC 201 and then the department, the broadsheet; the dean; the director; Senate approves two sheets and does not approve the test sheet", async () => {
  await asStaff(HOD);
  if ((await sheetOf("CSC 201"))?.statusLabel === "With the HOD") await step(p, "RS-08b · Review CSC 201 → Approve CSC 201 → With the faculty board", () => approveOne("CSC 201"));
  await step(p, "RS-09 · Broadsheet: Computer Science 200L, a column per course, units, GPA, CGPA (provisional), flags; cards; Export (CSV); search", async () => {
    await p.goto(`${UNI}/staff/results/broadsheet`); await p.getByRole("heading", { name: /^Broadsheet · Computer Science 200L/ }).waitFor();
    await p.getByText(/provisional until results are published/).first().waitFor();
    const ib = await body("/results/approvals"); const dep = ib.groups[0]?.department?.id ?? (await body("/results/sheets")).items[0]?.department?.id;
    const b = await body(`/results/broadsheet?semesterId=${ib.semester?.id}&departmentId=${dep}&level=200`); console.log(`      courses ${b.courses.map((c) => `${c.code} ${c.statusLabel}`).join(", ")} · ${b.students.map((s) => `${s.fullName} GPA ${s.gpa} CGPA ${s.cgpa} [${s.flags.join("; ")}]`).join(" | ")} · cards ${JSON.stringify(b.cards)}`);
    const csv = await fetchHead(p, `/api/v1/results/broadsheet.csv?semesterId=${ib.semester?.id}&departmentId=${dep}&level=200`); console.log(`      CSV ${csv.status} ${csv.head.split("\n")[0]}`); if (csv.status !== 200) throw new Error("no CSV");
    await p.getByRole("searchbox", { name: "Search students" }).fill("Okafor"); await until("the search", async () => !(await p.getByText(TOLU.name).filter({ visible: true }).count()), { timeout: 10_000 }); await shot(p, "Broadsheet search Okafor");
  });
  if ((await body("/results/approvals")).counts.sheets) await step(p, "RS-09e · Approve Computer Science: the confirm stays off until ticked → … course sheets approved · with the faculty board", () => approveGroup("Computer Science", /course sheets? approved · with the faculty board/));
  await asStaff(DEAN);
  await step(p, "RS-12a / RS-12 · Prof. Lawal (Dean): Results approvals · Faculty board; Summary lists the faculty's departments; the department's broadsheet is read only", async () => {
    await p.goto(`${UNI}/staff/results`); await p.getByRole("heading", { name: /^Results approvals · Faculty board/ }).waitFor();
    await p.goto(`${UNI}/staff/results/summary`); await p.getByRole("link", { name: "Department of Computer Science" }).waitFor(); await shot(p, "Dean summary");
    await p.getByRole("link", { name: "Department of Computer Science" }).click(); await p.getByRole("heading", { name: /^Broadsheet · Computer Science/ }).waitFor();
  });
  if ((await body("/results/approvals")).counts.sheets) await step(p, "RS-12 · Approve Computer Science with the confirm → … course sheets approved · with the ODeL director", () => approveGroup("Computer Science", /course sheets? approved · with the ODeL director/));
  await asStaff(DIRECTOR);
  await step(p, "RS-13a / RS-13 · Prof. Akinwale (director): Faculty of Science waiting; Summary shows a row per faculty", async () => {
    await p.goto(`${UNI}/staff/results`); await p.getByRole("heading", { name: /^Results approvals · ODeL director/ }).waitFor();
    await p.goto(`${UNI}/staff/results/summary`); await p.getByRole("link", { name: "Faculty of Science" }).first().waitFor(); await shot(p, "Director summary");
  });
  if ((await body("/results/approvals")).counts.sheets) await step(p, "RS-13 · Approve Faculty of Science with the confirm → … waiting for Senate", () => approveGroup("Faculty of Science", /approved · waiting for senate/i));
  await asStaff(REG);
  const waiting = await body("/results/senate/waiting");
  await step(p, "RS-17a · Mr Adewale (Registry): Results opens Senate approvals; the waiting sheets under Faculty of Science · Computer Science with lecturer, students, pass rate, waiting", async () => {
    await p.goto(`${UNI}/staff/results`); await p.getByRole("heading", { name: "Senate approvals" }).waitFor();
    console.log(`      ${waiting.summary}`);
    if (waiting.sheets) await p.getByRole("heading", { name: /^Faculty of Science · Computer Science/ }).waitFor();
  });
  if (waiting.sheets) {
    await step(p, "Negative · Record Senate approval with no minute reference → Enter Senate's minute reference …; a meeting date in the future → The meeting date cannot be in the future.", async () => {
      await p.getByRole("button", { name: "Record Senate approval" }).click(); await p.getByText(/Enter Senate's minute reference/).waitFor(); await shot(p, "No minute reference");
      await p.getByLabel("Senate minute reference").fill("SEN/2026/11/30");
      const fut = new Date(Date.now() + 3600_000 + 3 * 86400_000).toISOString().slice(0, 10);
      await p.getByLabel("Date of the Senate meeting").fill(fut); await p.getByRole("button", { name: "Record Senate approval" }).click();
      await p.getByText("The meeting date cannot be in the future.").waitFor();
      await p.getByLabel("Date of the Senate meeting").fill(new Date(Date.now() + 3600_000).toISOString().slice(0, 10));
    }, { allow: [400] });
    if (waiting.faculties.flatMap((f) => f.departments.flatMap((d) => d.sheets)).some((s) => s.course.code === TEST)) await step(p, `RS-17b · Not approved → Some of them → ${TEST} → minute, what Senate asked for → Record and return to the lecturers → 1 course sheet returned`, async () => {
      await p.getByText("Not approved", { exact: true }).click(); await p.getByText("Some of them", { exact: true }).click();
      await p.getByRole("checkbox", { name: new RegExp(`^${TEST}`) }).check();
      await p.getByLabel("Senate minute reference").fill("SEN/2026/11/30-B");
      await p.getByLabel("What Senate asked for", { exact: true }).fill("Confirm Tolu Bankole's CSC 209 coursework against the coursework register before Senate approves it.");
      await shot(p, "Senate not approved for CSC 209");
      await p.getByRole("button", { name: "Record and return to the lecturers" }).click(); await p.getByText("Recorded · 1 course sheet returned to the lecturers with Senate's comment").waitFor();
    });
    await step(p, "RS-17 · Approved → All waiting → SEN/2026/11/30 → Senate approval recorded · n course sheets ready to publish; the director is emailed", async () => {
      await p.getByText("Approved", { exact: true }).first().click(); await p.getByText(/^All \d+ waiting$/).click();
      await p.getByLabel("Senate minute reference").fill("SEN/2026/11/30");
      const t0 = Date.now(); await p.getByRole("button", { name: "Record Senate approval" }).click(); await p.getByText(/^Senate approval recorded · \d+ course sheets? ready to publish$/).waitFor();
      const m = await waitEmail(DIRECTOR.email, t0, () => true, { settled: true }).catch(() => null); console.log(`      director: ${m ? `"${m.subject}" (${m.status})` : "no email"}`);
    });
  }
});

// ================================================================== P · publish: holds, a schedule cancelled, now (QA 5)
await group("P", "Publish (RS-15 … RS-15h): released vs held, a conduct hold (never for fees), a schedule set and cancelled, publish now", async () => {
  await asStaff(DIRECTOR);
  const pv = await body("/results/publish");
  console.log(`      sheets ${JSON.stringify(pv.sheets)} students ${JSON.stringify(pv.students)} published ${pv.published.length}`);
  await step(p, "The test portal is told GST 201 is not on it yet (dev control), so this publication shows a rejected record", () => devPortal(["GST 201"]));
  await step(p, "RS-15 · Publish and holds: Course sheets approved, Released, Held, Students; the note that holds are never for fees; still in approval", async () => {
    await p.goto(`${UNI}/staff/results/publish`); await p.getByRole("heading", { name: /^Publish results · / }).waitFor();
    await expectText(/Held results are never for fees/); for (const c of ["Course sheets approved", "Released", "Held", "Students"]) await p.getByText(c, { exact: true }).first().waitFor();
  });
  const holds = (await body(`/results/holds?semesterId=${pv.semester.id}`)).items;
  if (!holds.some((h) => h.student.matricNumber === ESE.matric)) {
    await step(p, "RS-15g · Hold a student's results… → type Ed → Eseosa Edet → Exam conduct case not yet decided → the case → Hold results → Held · Eseosa Edet is told …", async () => {
      await p.getByRole("button", { name: "Hold a student's results…" }).click(); const dlg = p.getByRole("dialog", { name: "Hold a student's results" }); await dlg.waitFor();
      await dlg.getByRole("textbox", { name: "Student", exact: true }).fill("Edet"); await dlg.getByRole("button", { name: /Eseosa Edet/ }).click();
      await dlg.getByText("Exam conduct case not yet decided", { exact: true }).click(); await dlg.getByRole("textbox", { name: "The case" }).fill("CSC 201 CBT · phone found at the seat · with the misconduct panel");
      await dialogOk(p, "Hold Eseosa"); await dlg.getByRole("button", { name: "Hold results" }).click(); await p.getByText("Held · Eseosa Edet is told her results are held and why").waitFor();
      await p.getByRole("table", { name: "Held results" }).getByText("Eseosa Edet").waitFor();
    });
  }
  await step(p, "Negative · the API refuses a hold for fees: 400 no_fee_holds; the search shows Eseosa as Already held", async () => {
    const r = await apiSend(p, "POST", "/results/holds", { studentId: (await body(`/results/holds/students?q=Bankole&semesterId=${pv.semester.id}`)).items[0].id, semesterId: pv.semester.id, reason: "FEES", note: "Unpaid fees" });
    console.log(`      ${r.status} ${r.body?.error}: ${r.body?.message}`); if (r.status !== 400 || r.body?.error !== "no_fee_holds") throw new Error(`answered ${r.status} ${r.body?.error}`);
    const active = (await body(`/results/holds?semesterId=${pv.semester.id}`)).items.some((h) => h.student.matricNumber === ESE.matric && h.status === "ACTIVE");
    const hit = (await body(`/results/holds/students?q=Edet&semesterId=${pv.semester.id}`)).items[0]; if (hit?.held !== active) throw new Error(`Eseosa held ${hit?.held}, active hold ${active}`);
  });
  if ((await body("/results/publish")).canPublish) {
    await step(p, "RS-15c / RS-15d · At a set date and time → tomorrow 8:00 am → Schedule for … → the confirm → Schedule → Results will be published on … → Cancel schedule", async () => {
      await p.goto(`${UNI}/staff/results/publish`);
      await p.getByText("At a set date and time", { exact: true }).click(); await p.getByRole("button", { name: /^Schedule for / }).click();
      const dlg = p.getByRole("dialog").last(); await dlg.getByText(/I have checked/).click(); await dialogOk(p, "Schedule tomorrow 8 am");
      await dlg.getByRole("button", { name: "Schedule", exact: true }).click(); await p.getByText(/^Results will be published on .* 8:00 am$/).waitFor(); await shot(p, "Scheduled for tomorrow 8 am");
      await p.getByRole("button", { name: "Cancel schedule" }).click(); await p.getByText(/^Schedule cancelled\./).waitFor();
      if (await p.getByText(/Results will be published on/).count()) throw new Error("the page still says the results will be published on the cancelled date");
      await p.getByText("Now", { exact: true }).click(); await p.getByRole("button", { name: /^Publish to \d+ students$/ }).waitFor();
    });
    await step(p, "RS-15e · Now → Publish to n students → the confirm stays off until I have checked the 1 held students → Publish now → published; Adeola is emailed (E-32)", async () => {
      await p.getByRole("button", { name: /^Publish to \d+ students$/ }).click(); const dlg = p.getByRole("dialog", { name: "Publish now?" }); await dlg.waitFor();
      const go = dlg.getByRole("button", { name: "Publish now" }); if (!(await go.isDisabled())) throw new Error("Publish now is on before the box is ticked");
      await dlg.getByText(/I have checked the \d+ held students?/).click(); await dialogOk(p, "Publish now");
      const t0 = Date.now(); await go.click(); await dlg.waitFor({ state: "hidden" }); await p.waitForTimeout(1500);
      const banner = await mainText(); console.log(`      ${banner.match(/(Published[^.]*|[^.]*published ·[^.]*)/i)?.[0] ?? banner.slice(0, 200)}`);
      const v = await body("/results/publish"); console.log(`      published: ${v.published.map((x) => `${x.label} ${x.sheets} sheets ${x.released} released ${x.held} held`).join(" | ")}`);
      if (!v.published.length) throw new Error("nothing published");
      const m = await waitEmail(STU.email, t0, (e) => /results are out/.test(e.subject), { settled: true }).catch(() => null); console.log(`      Adeola: ${m ? `"${m.subject}" (${m.status})` : "no email"}`); if (!m) throw new Error("Adeola was not emailed");
    });
  }
});

// ================================================================== Y · the portal (QA 7)
await group("Y", "Portal sync (RS-16 … RS-16d): the batch with GST 201 rejected, the reason and details, the portal file, the fix, sync again, nothing to send", async () => {
  await asStaff(DIRECTOR);
  const sync = await body("/results/sync"); console.log(`      ${sync.items.map((b) => `${b.label} ${b.kind} ${b.records} records · ${b.accepted} accepted · ${b.rejected} rejected · ${b.pending} pending`).join(" | ")} · withheld ${sync.withheld}`);
  const pub = sync.items.find((b) => b.kind === "PUBLICATION");
  await step(p, "RS-16 · Portal sync: cards Records sent, Accepted, Rejected, Held back; a row per batch with its result", async () => {
    await p.goto(`${UNI}/staff/results/sync`); await p.getByRole("heading", { name: "University portal sync" }).waitFor();
    for (const c of ["Records sent", "Accepted", "Rejected", "Held back"]) await p.getByText(c, { exact: true }).first().waitFor();
  });
  if (pub?.rejected) {
    await step(p, "RS-16b / RS-16c · See why → Rejected (n) → Details: the reason (not on the portal), what was sent, every attempt, the fix", async () => {
      await p.getByRole("link", { name: "See why" }).first().click(); await p.getByRole("link", { name: /^Rejected \(\d+\)$/ }).click(); await p.waitForURL(/status=REJECTED/);
      await p.getByRole("button", { name: "Details" }).first().click(); const dlg = p.getByRole("dialog").last(); await dlg.getByText("What was sent").waitFor(); await dlg.getByText("Attempts").waitFor();
      console.log(`      ${(await dlg.innerText()).replace(/\s+/g, " ").slice(0, 400)}`); await dialogOk(p, "Rejected record details"); await p.keyboard.press("Escape");
    });
    await step(p, "Download portal file (CSV): one line per student and course", async () => {
      const f = await fetchHead(p, `/api/v1/results/sync/batches/${pub.id}/portal.csv`); console.log(`      ${f.head.trim().split("\n").join(" | ")}`);
      if (f.status !== 200 || !/^matric_number,full_name,session,semester,course_code/.test(f.head)) throw new Error("not the portal file");
    });
    await step(p, "The ICT unit adds GST 201 to the portal (dev control cleared) → Sync again → records accepted; Sync again → Nothing to send · all … accepted", async () => {
      await devPortal([]); await p.goto(`${UNI}/staff/results/sync/${pub.id}`);
      await p.getByRole("button", { name: "Sync again" }).click(); await p.getByText(/accepted/).first().waitFor(); console.log(`      ${await p.getByText(/records? accepted|accepted/).first().innerText()}`);
      await p.reload(); await p.getByRole("button", { name: "Sync again" }).click(); await p.getByText(/^Nothing to send · all \d+ accepted$/).waitFor();
    });
  } else await step(p, "(no rejected record in the publication batch: nothing to retry)", async () => { await devPortal([]); });
});

// ================================================================== T · the students and the statement check (QA 6)
await group("T", "The students (G-01 … G-04, E-33): Adeola's results, statement and check; Eseosa held for a conduct case, then released (probation, carry-overs); Tolu held at the university's request and released", async () => {
  await asStudent(STU);
  let code = null;
  await step(p, "Adeola · Home: Your 2026/2027 · 1st semester results are out · GPA … · CGPA …; the bell has it", async () => {
    await s.goto(`${UNI}/`); const card = s.getByRole("link", { name: /results are out|Result corrected/ }).first(); await card.waitFor(); const txt = (await card.innerText()).replace(/\s+/g, " "); console.log(`      ${txt}`);
    const me = (await studentApi("/results/me")).body; if (!txt.includes(`GPA ${gp(me.latest.gpa)} · CGPA ${gp(me.cgpa)}`)) throw new Error(`the Home card does not show today's GPA ${gp(me.latest.gpa)} / CGPA ${gp(me.cgpa)}`);
    const item = await bellHas(/results are out|Results published|corrected/); await item.scrollIntoViewIfNeeded(); await shot(s, "Bell results are out"); await s.keyboard.press("Escape");
  });
  await step(p, "G-02 · Results: cards GPA, CGPA, Units, Standing; a row per course with CA, exam, total, grade and point; the statement with its code", async () => {
    await s.goto(`${UNI}/results`); await s.getByText("Statement of result").first().waitFor();
    const me = (await studentApi("/results/me")).body; const sem = (await studentApi(`/results/me/semesters/${me.latest.semesterId}`)).body;
    console.log(`      GPA ${sem.gpa} CGPA ${sem.cgpa} ${sem.standing} · ${sem.courses.map((c) => `${c.code} ${c.ca}+${c.exam}=${c.total} ${c.grade} (${c.point})`).join(", ")} · carry-overs ${sem.carryOvers.join(",") || "none"} · statement ${sem.statement?.code} v${sem.statement?.version}`);
    code = sem.statement.code; await s.getByText(code).first().waitFor();
    for (const c of ["CSC 201", "GST 201"]) if (!sem.courses.some((x) => x.code === c)) throw new Error(`${c} is not in her results`);
  });
  await step(p, "G-02b · Download statement (PDF): a real PDF with her name and the verification code", async () => {
    const me = (await studentApi("/results/me")).body; const f = await fetchHead(s, `/api/v1/results/me/semesters/${me.latest.semesterId}/statement.pdf`);
    console.log(`      ${f.status} ${f.type} ${f.size} bytes`); if (f.status !== 200 || !f.head.startsWith("%PDF")) throw new Error("not a PDF");
  });
  await step(p, "G-03 · CGPA history: the two earlier semesters and this one; G-04 · Progress: units passed, carry-overs, graduation", async () => {
    await s.goto(`${UNI}/results/history`); await s.getByText(/2025\/2026 · 1st semester/).first().waitFor(); await shot(s, "CGPA history");
    const h = (await studentApi("/results/me/history")).body; console.log(`      ${h.items.map((x) => `${x.label} GPA ${x.gpa} CGPA ${x.cgpa} ${x.source}`).join(" | ")} · CGPA ${h.cgpa}`);
    await s.goto(`${UNI}/results/progress`); await s.getByRole("heading", { name: "Progress to graduation" }).waitFor(); await s.waitForTimeout(800);
    if (await s.getByText(/of — units/).count()) throw new Error("Progress reads \"of — units\" (no total set for the programme)");
    const pr = (await studentApi("/results/me/progress")).body; console.log(`      ${pr.unitsPassed} of ${pr.unitsRequired ?? "—"} units · ${pr.percent}% · ${pr.graduation?.status} ${pr.graduation?.message ?? ""}`);
  });
  await leave();
  await step(p, "Signed out · /verify-results with her code → This statement is genuine. (name, matric, semester, GPA, CGPA, date)", async () => {
    await s.goto(`${UNI}/verify-results`); await s.getByLabel("Verification code").fill(code); await s.getByLabel("Verification code").press("Enter");
    await s.getByText("This statement is genuine.").waitFor(); await expectText(/Adeola Okafor/, "body");
  });
  await step(p, "Negative · a wrong code → We could not find a statement with this code. Check the code on the statement.", async () => {
    await s.goto(`${UNI}/verify-results?code=ODR-2345-6789`); await s.getByText("We could not find a statement with this code. Check the code on the statement.").waitFor();
  }, { allow: [404] });
  // Re-runs: Eseosa's conduct hold (placed before publishing in P) was released by an earlier run: the director holds her again.
  await asStaff(DIRECTOR);
  { const sem = (await body("/results/publish")).semester.id; const active = (await body(`/results/holds?semesterId=${sem}`)).items.some((h) => h.student.matricNumber === ESE.matric && h.status === "ACTIVE");
    if (!active) await step(p, "(re-run) The director holds Eseosa's results again for the conduct case (after publishing: withdrawn from her view at once)", async () => {
      await p.goto(`${UNI}/staff/results/publish`); await p.getByRole("button", { name: "Hold a student's results…" }).click(); const dlg = p.getByRole("dialog", { name: "Hold a student's results" });
      await dlg.getByRole("textbox", { name: "Student", exact: true }).fill("Edet"); await dlg.getByRole("button", { name: /Eseosa Edet/ }).click();
      await dlg.getByText("Exam conduct case not yet decided", { exact: true }).click(); await dlg.getByRole("textbox", { name: "The case" }).fill("CSC 201 CBT · phone found at the seat · with the misconduct panel");
      await dlg.getByRole("button", { name: "Hold results" }).click(); await p.getByText("Held · Eseosa Edet is told her results are held and why").waitFor();
    }); }
  await asStudent(ESE);
  await step(p, "G-01c · Eseosa (held for a conduct case): Results held: exam conduct case, with what happens next; no results shown", async () => {
    await s.goto(`${UNI}/results`); await s.getByRole("heading", { name: "Results held: exam conduct case" }).waitFor();
  }, { allow: [403] });
  await asStaff(DIRECTOR);
  await step(p, "RS-15b · Release Eseosa's hold → she sees her results now and is emailed", async () => {
    await p.goto(`${UNI}/staff/results/publish`); const row = p.getByRole("row").filter({ hasText: ESE.name });
    await row.getByRole("button", { name: "Release" }).click(); const dlg = p.getByRole("dialog", { name: /Release Eseosa Edet's results/ }); await dialogOk(p, "Release Eseosa");
    await dlg.getByRole("button", { name: "Release", exact: true }).click(); await dlg.waitFor({ state: "hidden" }); await p.getByText(/Released earlier: .*Eseosa Edet/).waitFor();
  });
  await asStudent(ESE);
  await step(p, "E-33 · Eseosa: her results with GPA 0.00 (CSC 201 F, GST 201 F), Academic probation with what to do, carry-overs CSC 201 and GST 201", async () => {
    await s.goto(`${UNI}/results`); await s.getByText(/Carry-over: /).first().waitFor();
    const me = (await studentApi("/results/me")).body; console.log(`      ${me.standingLabel} · notices ${me.notices.map((n) => `${n.kind}: ${n.title}`).join(" | ")}`);
    if (me.standing !== "PROBATION") throw new Error(`standing ${me.standing}`);
  });
  await asStaff(DIRECTOR);
  const toluHeld = (await body(`/results/holds?semesterId=${(await body("/results/publish")).semester.id}`)).items.some((h) => h.student.matricNumber === TOLU.matric && h.status === "ACTIVE");
  if (!toluHeld) await step(p, "RS-15h · After publishing: hold Tolu at the university's request → Held · Tolu Bankole is told …", async () => {
    await p.goto(`${UNI}/staff/results/publish`); await p.getByRole("button", { name: "Hold a student's results…" }).click(); const dlg = p.getByRole("dialog", { name: "Hold a student's results" });
    await dlg.getByRole("textbox", { name: "Student", exact: true }).fill(TOLU.matric); await dlg.getByRole("button", { name: /Tolu Bankole/ }).click();
    await dlg.getByText("Held at the university's request", { exact: true }).click(); await dlg.getByRole("textbox", { name: "Who asked, and why" }).fill("The Registry: transcript of records from her previous institution not yet received");
    await dlg.getByRole("button", { name: "Hold results" }).click(); await p.getByText("Held · Tolu Bankole is told her results are held and why").waitFor();
  });
  await asStudent(TOLU);
  await step(p, "G-01b · Tolu: Held by the university, with what happens next (never about fees)", async () => {
    await s.goto(`${UNI}/results`); await s.getByRole("heading", { name: "Held by the university" }).waitFor(); await expectText(/results are never held for fees/);
  }, { allow: [403] });
  await asStaff(DIRECTOR);
  await step(p, "Release Tolu's hold", async () => {
    await p.goto(`${UNI}/staff/results/publish`); await p.getByRole("row").filter({ hasText: TOLU.name }).getByRole("button", { name: "Release" }).click();
    await p.getByRole("dialog", { name: /Release Tolu Bankole's results/ }).getByRole("button", { name: "Release", exact: true }).click(); await p.getByText(/Released earlier: .*Tolu Bankole/).waitFor();
  });
  await asStudent(TOLU);
  await step(p, "Tolu sees her results: CSC 201 62 B, GST 201 I · Incomplete (not counted in her GPA)", async () => {
    await s.goto(`${UNI}/results`); await s.getByText("Statement of result").first().waitFor();
    const me = (await studentApi("/results/me")).body; const sem = (await studentApi(`/results/me/semesters/${me.latest.semesterId}`)).body;
    console.log(`      ${sem.courses.map((c) => `${c.code} ${c.total ?? "—"} ${c.grade ?? ""}${c.amended ? " (corrected)" : ""}`).join(", ")} · GPA ${sem.gpa}`);
    if (sem.courses.find((c) => c.code === "GST 201")?.status === "INCOMPLETE") { await s.getByText("I · Incomplete").first().waitFor(); await expectText(/not counted in your GPA/); }
  });
});

// ================================================================== C · a change after publishing (QA 8)
await group("C", "A change after publishing (RS-07 … RS-11d, RS-17c, E-34): Dr Bello asks to change Adeola's CSC 201 coursework; the HOD approves, the director signs off; Adeola's GPA/CGPA change at once; a second request is declined; Senate notes the change", async () => {
  // Adeola's statement code before the change (it verifies as "replaced" afterwards).
  let oldCode = null;
  await asStudent(STU);
  { const me = (await studentApi("/results/me")).body; const sem = me.latest ? (await studentApi(`/results/me/semesters/${me.latest.semesterId}`)).body : null; oldCode = sem?.statement && !sem.statement.amended ? sem.statement.code : null; console.log(`      her statement now: ${sem?.statement?.code} v${sem?.statement?.version}`); }
  await asStaff(BELLO);
  const mine = (await body("/results/changes")).items;
  if (!mine.some((c) => c.student.matricNumber === STU.matric && c.course.code === "CSC 201")) {
    await step(p, "RS-07 · CSC 201 (Published · locked) → Request a change on Adeola's row → Coursework 28 (Total 56 C → 60 B), reason, evidence; a file over 5 MB is refused", async () => {
      await openSheet("CSC 201"); await p.getByText(/Published · the sheet is locked/).first().waitFor();
      await p.getByRole("row").filter({ hasText: STU.name }).getByRole("button", { name: "Request a change" }).click();
      const dlg = p.getByRole("dialog", { name: `Request a change · ${STU.name}` }); await dlg.waitFor();
      await dlg.getByText(/^Coursework \(now/).click(); await dlg.getByLabel(/^New coursework score/).fill("28"); await dlg.getByText("Total 56 C → 60 B").waitFor();
      await dlg.getByLabel("Why it changes").fill("Assignment 2 was marked out of 10 instead of 15; the corrected coursework is 28.");
      await dlg.getByLabel("Evidence").fill("Assignment 2 mark sheet, re-checked");
      await dlg.locator('input[type="file"]').setInputFiles({ name: "assignment-2-marks.pdf", mimeType: "application/pdf", buffer: Buffer.alloc(5 * 1024 * 1024 + 1000, 65) });
      await dlg.getByRole("button", { name: "Send to the HOD" }).click(); await dlg.getByText("The file is over 5 MB.").waitFor();
      await dialogOk(p, "Request a change");
    }, { allow: [400, 413] });
    await step(p, "With a small PDF attached → Send to the HOD → Sent to the HOD · Adeola Okafor CSC 201 56 C → 60 B", async () => {
      const dlg = p.getByRole("dialog", { name: `Request a change · ${STU.name}` });
      await dlg.locator('input[type="file"]').setInputFiles({ name: "assignment-2-marks.pdf", mimeType: "application/pdf", buffer: pdf(["CSC 201 Assignment 2 mark sheet", "Adeola Okafor WU/ODL/24/0153: 13/15 (was recorded 9/10)"]) });
      await dlg.getByRole("button", { name: "Send to the HOD" }).click(); await p.getByText(/^Sent to the HOD · Adeola Okafor CSC 201 56 C → 60 B/).waitFor();
    });
  }
  if ((await body("/results/changes")).items.some((c) => c.student.matricNumber === STU.matric && c.course.code === "CSC 201" && c.status.startsWith("WAITING"))) {
    await openSheet("CSC 201");
    await step(p, "Negative · a second request for Adeola while this one is open → A change for Adeola Okafor in CSC 201 is already waiting. Wait for its decision.", async () => {
      await p.getByRole("row").filter({ hasText: STU.name }).getByRole("button", { name: "Request a change" }).click(); const dlg = p.getByRole("dialog").last();
      await dlg.getByLabel(/^New exam score/).fill("40"); await dlg.getByLabel("Why it changes").fill("A second request while the first is open."); await dlg.getByLabel("Evidence").fill("None yet");
      await dlg.getByRole("button", { name: "Send to the HOD" }).click(); await dlg.getByText(/is already waiting\. Wait for its decision/).waitFor(); console.log(`      ${await dlg.getByText(/is already waiting/).innerText()}`);
      await dialogOk(p, "Second request refused"); await dlg.getByRole("button", { name: "Cancel" }).click();
    }, { allow: [409] });
  }
  if (!mine.some((c) => c.student.matricNumber === TOLU.matric && c.course.code === "CSC 201")) {
    await step(p, "A request for Tolu (exam 44 → 50) for the HOD to decline", async () => {
      await openSheet("CSC 201"); await p.getByRole("row").filter({ hasText: TOLU.name }).getByRole("button", { name: "Request a change" }).click(); const dlg = p.getByRole("dialog").last();
      await dlg.getByLabel(/^New exam score/).fill("50"); await dlg.getByLabel("Why it changes").fill("Tolu asked for her make-up paper to be re-marked."); await dlg.getByLabel("Evidence").fill("Her email of 28 Nov");
      await dlg.getByRole("button", { name: "Send to the HOD" }).click(); await p.getByText(/^Sent to the HOD · Tolu Bankole CSC 201/).waitFor();
    });
  }
  await step(p, "RS-07b · Change requests lists both, Waiting for the HOD", async () => {
    await p.goto(`${UNI}/staff/results/changes`); await p.getByRole("heading", { name: "My change requests" }).waitFor(); console.log(`      ${(await body("/results/changes")).items.map((c) => `${c.student.fullName} ${c.statusLabel}`).join(" | ")}`);
  });
  await asStaff(IGE);
  if (!(await body("/results/changes")).items.some((c) => c.student.matricNumber === TOLU.matric && c.course.code === "GST 201")) await step(p, "Dr Ige: Tolu's GST 201 Incomplete becomes a grade through a change request (she sat the make-up paper: exam 50)", async () => {
    await openSheet("GST 201"); await p.getByRole("row").filter({ hasText: TOLU.name }).getByRole("button", { name: "Request a change" }).click(); const dlg = p.getByRole("dialog").last();
    await dlg.getByLabel(/^New exam score/).fill("50"); await dlg.getByLabel("Why it changes").fill("Tolu Bankole sat the GST 201 make-up paper on 27 Nov (approved medical absence); it is marked 50/70.");
    await dlg.getByLabel("Evidence").fill("Make-up paper script, marked 28 Nov"); await dlg.getByRole("button", { name: "Send to the HOD" }).click(); await p.getByText(/^Sent to the HOD · Tolu Bankole GST 201/).waitFor();
    console.log(`      ${await p.getByText(/^Sent to the HOD · Tolu Bankole GST 201/).innerText()}`);
  });
  await asStaff(HOD);
  await step(p, "RS-11 · Prof. Adeyemi: the inbox shows score changes waiting → Change requests → Approve Adeola's → Approved · sent to the ODeL director to sign off", async () => {
    await p.goto(`${UNI}/staff/results`); if ((await body("/results/approvals")).counts.changes) await p.getByText(/score changes? waiting for you/).first().waitFor();
    await p.goto(`${UNI}/staff/results/changes?status=WAITING_HOD`); const card = p.getByRole("listitem").filter({ hasText: STU.name }).first();
    if (await card.count()) { await card.getByRole("button", { name: "Approve", exact: true }).click(); await dialogOk(p, "Approve the change"); await p.getByRole("dialog").getByRole("button", { name: "Approve", exact: true }).click(); await p.getByText("Approved · sent to the ODeL director to sign off").waitFor(); }
  });
  await step(p, "RS-11 · Approve Tolu's GST 201 change (Incomplete → a grade)", async () => {
    await p.goto(`${UNI}/staff/results/changes?status=WAITING_HOD`); const card = p.getByRole("listitem").filter({ hasText: TOLU.name }).filter({ hasText: "GST 201" }).first();
    if (!(await card.count())) return;
    await card.getByRole("button", { name: "Approve", exact: true }).click(); await p.getByRole("dialog").getByRole("button", { name: "Approve", exact: true }).click(); await p.getByText("Approved · sent to the ODeL director to sign off").waitFor();
  });
  await step(p, "RS-11c · Decline Tolu's with a reason → Declined · Dr Funmi Bello is told why", async () => {
    await p.goto(`${UNI}/staff/results/changes?status=WAITING_HOD`); const card = p.getByRole("listitem").filter({ hasText: TOLU.name }).filter({ hasText: "CSC 201" }).first();
    if (!(await card.count())) return;
    await card.getByRole("button", { name: "Decline…" }).click(); const dlg = p.getByRole("dialog", { name: "Decline this change?" });
    await dlg.getByLabel(/Why it is declined/).fill("The make-up paper was second-marked on 28 Nov; 44 stands."); await dialogOk(p, "Decline Tolu's change");
    await dlg.getByRole("button", { name: "Decline", exact: true }).click(); await p.getByText("Declined · Dr Funmi Bello is told why").waitFor();
  });
  await asStaff(DIRECTOR);
  await step(p, "RS-11b · The director: Change requests → Sign off → Sign off and apply → Applied · Adeola Okafor's GPA … → …, CGPA … → …", async () => {
    for (const who of [STU, TOLU]) {
      await p.goto(`${UNI}/staff/results/changes?status=WAITING_DIRECTOR`); const card = p.getByRole("listitem").filter({ hasText: who.name }).first();
      if (!(await card.count())) continue;
      const code = (await card.innerText()).match(/[A-Z]{3} \d{3}/)[0];
      await card.getByRole("button", { name: "Sign off", exact: true }).click(); await dialogOk(p, `Sign off ${who.first}'s change`);
      const t0 = Date.now(); await p.getByRole("dialog").getByRole("button", { name: "Sign off and apply" }).click();
      const msg = p.getByText(new RegExp(`^Applied · ${who.name}'s GPA`)); await msg.waitFor(); console.log(`      ${await msg.innerText()}`);
      const m = await waitEmail(who.email, t0, (e) => new RegExp(`${code} result was corrected`).test(e.subject), { settled: true }).catch(() => null); console.log(`      ${who.first}: ${m ? `"${m.subject}" (${m.status})` : "no email"}`); if (!m) throw new Error(`${who.first} was not emailed (E-34)`);
    }
  });
  await asStudent(STU);
  await step(p, "E-34 · Adeola: Result corrected; CSC 201 Corrected …; the new GPA and CGPA; Why a result was changed with the steps; an amended statement with a new code", async () => {
    await s.goto(`${UNI}/results`); await s.getByText("Why a result was changed").waitFor();
    const me = (await studentApi("/results/me")).body; const sem = (await studentApi(`/results/me/semesters/${me.latest.semesterId}`)).body;
    console.log(`      GPA ${sem.gpa} CGPA ${sem.cgpa} · statement ${sem.statement.code} v${sem.statement.version} amended ${sem.statement.amended} · ${sem.changes.map((c) => `${c.courseCode} ${c.old.total} ${c.old.grade} → ${c.new.total} ${c.new.grade}: ${c.steps.join(" / ")}`).join(" | ")}`);
    if (!sem.statement.amended) throw new Error("the statement is not amended");
    const ver = await apiGet(s, `/api/v1/public/results/verify/${encodeURIComponent(sem.statement.code)}`); if (!ver.body?.current) throw new Error("the new code is not current");
  });
  await step(p, "Her first code on /verify-results now says This statement was replaced by an amended one on …", async () => {
    const st = await apiGet(s, "/api/v1/results/me"); const sem = (await studentApi(`/results/me/semesters/${st.body.latest.semesterId}`)).body;
    if (!oldCode || oldCode === sem.statement.code) { console.log(`      (no earlier code known in this run; the current one is ${sem.statement.code})`); return; }
    await s.goto(`${UNI}/verify-results?code=${encodeURIComponent(oldCode)}`); await s.getByText(/replaced by an amended one/).waitFor();
  });
  await asStaff(BELLO);
  await step(p, "Dr Bello's Change requests: Adeola's Applied; Tolu's Declined by the HOD with the reason", async () => {
    await p.goto(`${UNI}/staff/results/changes`); await p.getByText(/Declined by Prof\. Kehinde Adeyemi \(HOD\): The make-up paper/).waitFor();
  });
  await asStaff(REG);
  await step(p, "RS-17c · Mr Adewale: Senate approvals → Changes for Senate to note (1) → SEN/2026/12/07 → Record that Senate noted it → 1 change noted by Senate", async () => {
    await p.goto(`${UNI}/staff/results/senate`); const h = p.getByRole("heading", { name: /^Changes for Senate to note \(\d+\)$/ });
    if (!(await h.count())) { console.log("      nothing to note"); return; }
    await p.locator("section").filter({ has: h }).getByLabel("Senate minute reference").fill("SEN/2026/12/07");
    await p.getByRole("button", { name: /^Record that Senate noted/ }).click(); await p.getByText(/^\d+ changes? noted by Senate$/).waitFor();
  });
});

// ================================================================== X · the test sheet: returns from the dean and the director, then a scheduled publication (QA 9.1, 9.2, 5.3)
await group("X", `The ${TEST} test sheet: back from Senate she fixes it; the dean returns it, then the director; each time it climbs again from the HOD; Senate approves; the director schedules its publication a few minutes ahead and it publishes on time; Adeola's carry-over`, async () => {
  const climb = async (upTo) => {
    await asStaff(HOD); await step(p, `HOD approves ${TEST} (it climbs again from the HOD)`, () => approveOne(TEST));
    if (upTo === "HOD") return;
    await asStaff(DEAN); await step(p, `Dean approves ${TEST}`, () => approveOne(TEST));
    if (upTo === "DEAN") return;
    await asStaff(DIRECTOR); await step(p, `Director approves ${TEST}`, () => approveOne(TEST));
  };
  const fix = async (title, answer, change) => {
    await asStaff(BELLO);
    await step(p, title, async () => {
      await openSheet(TEST); await p.getByText(/^Returned by /).first().waitFor(); console.log(`      ${(await p.getByText(/^Returned by /).first().innerText()).trim()}`);
      if (change) await typeScore(`Coursework for ${TOLU.name}`, change);
      await resubmit(TEST, answer);
    });
  };
  let st = (await (async () => { await asStaff(BELLO); return sheetOf(TEST); })())?.status;
  if (st === "RETURNED" && /Senate/.test(JSON.stringify((await sheetFull(TEST)).returned ?? {}))) {
    await fix(`RS-17b · Dr Bello: ${TEST} came back with "Senate: …"; she corrects Tolu's coursework (22) and resubmits with her answer`, "Checked against the coursework register: Tolu's coursework is 22, now corrected.", 22);
    await climb("HOD");
    await asStaff(DEAN);
    await step(p, `RS-12b · The dean returns ${TEST} from her inbox → back to the lecturer (Returned by the faculty board)`, async () => {
      await returnFromInbox(TEST, "Eseosa Edet's Incomplete needs the approved medical note attached to the file before the board can pass it.");
      const sh = await sheetOf(TEST); console.log(`      ${sh.statusLabel}`); if (sh.status !== "RETURNED") throw new Error(`status ${sh.status}`);
    });
    await fix(`Dr Bello answers the dean and resubmits ${TEST}`, "The medical note for Eseosa is now on her file (received 29 Nov).");
    await climb("DEAN");
    await asStaff(DIRECTOR);
    await step(p, `RS-13b · The director returns ${TEST} from his inbox → back to the lecturer`, async () => {
      await returnFromInbox(TEST, "Adeola Okafor's exam score of 20 was typed: confirm it against the marked script before this goes to Senate.");
      const sh = await sheetOf(TEST); console.log(`      ${sh.statusLabel}`); if (sh.status !== "RETURNED") throw new Error(`status ${sh.status}`);
    });
    await fix(`Dr Bello answers the director and resubmits ${TEST}`, "Checked against the marked script: 20 is right.");
    await climb("DIRECTOR");
  }
  await asStaff(REG);
  if ((await body("/results/senate/waiting")).sheets) await step(p, `RS-17 · Senate approves ${TEST} (SEN/2026/12/01)`, async () => {
    await p.goto(`${UNI}/staff/results/senate`); await p.getByText(/^All \d+ waiting$/).click(); await p.getByLabel("Senate minute reference").fill("SEN/2026/12/01");
    await p.getByRole("button", { name: "Record Senate approval" }).click(); await p.getByText(/^Senate approval recorded · 1 course sheet ready to publish$/).waitFor();
  });
  await asStaff(DIRECTOR);
  const pv = await body("/results/publish");
  if (pv.canPublish && !pv.scheduled) {
    const at = lagosAhead(6);
    await step(p, `RS-15c · At a set date and time → today ${at.hhmm} (Lagos) → Schedule → the banner says when`, async () => {
      await p.goto(`${UNI}/staff/results/publish`); await p.getByText("At a set date and time", { exact: true }).click();
      await p.getByLabel("Date", { exact: true }).fill(at.date); await p.getByLabel("Time (Lagos)").fill(at.hhmm);
      await p.getByRole("button", { name: /^Schedule for / }).click(); const dlg = p.getByRole("dialog").last(); await dlg.getByText(/I have checked/).click();
      await dlg.getByRole("button", { name: "Schedule", exact: true }).click(); await p.getByText(/^Results will be published on /).waitFor(); console.log(`      ${await p.getByText(/^Results will be published on /).innerText()}`);
    });
  }
  if ((await body("/results/publish")).scheduled) await step(p, "The scheduled publication goes out on time (the job runs every minute): the banner goes and the publication is listed", async () => {
    const before = (await body("/results/publish")).published.length;
    await until("the scheduled publication", async () => { await p.mouse.move(400, 300); return (await body("/results/publish")).published.length > before; }, { timeout: 12 * 60_000, every: 20_000 });
    await p.reload(); const v = await body("/results/publish"); console.log(`      ${v.published.map((x) => `${x.label} ${x.sheets} sheets ${x.released} released`).join(" | ")}`);
  });
  await asStudent(STU);
  await step(p, `Adeola: ${TEST} F is in her results with the carry-over banner (Carry-over: ${TEST}); Progress lists it`, async () => {
    await s.goto(`${UNI}/results`); await s.getByText(new RegExp(`Carry-over: .*${TEST}`)).first().waitFor();
    await s.goto(`${UNI}/results/progress`); await s.getByText(TEST).first().waitFor();
  });
  await asStaff(ADMIN);
  await step(p, `The registration carry-over: registration-service has ${TEST} open for Adeola with source RESULTS`, async () => {
    const st1 = ((await A(`/students?q=${encodeURIComponent(STU.matric)}`)).body.items ?? [])[0];
    const co = (await body(`/registration/carry-overs?studentId=${st1.id}`)).items; console.log(`      ${co.map((c) => `${c.code} ${c.source} ${c.status} from ${c.fromSession}`).join(" | ")}`);
    if (!co.some((c) => c.code === TEST && c.source === "RESULTS" && c.status === "OPEN")) throw new Error(`no open ${TEST} carry-over from results`);
    await p.goto(`${UNI}/staff/students/${st1.id}`); await p.waitForLoadState("load"); await p.waitForTimeout(1500);
  });
});

// ================================================================== V · re-checks: an Incomplete's change message; the first statement code replaced
await group("V", "Re-checks: a change request on an Incomplete row reads I → …; the first statement code now verifies as replaced", async () => {
  await asStaff(BELLO);
  const sh = await sheetFull(TEST);
  if (sh?.status === "PUBLISHED" && rowOf(sh, ESE).decision === "INCOMPLETE" && !(await body("/results/changes")).items.some((c) => c.student.matricNumber === ESE.matric && c.course.code === TEST)) {
    await step(p, `Dr Bello asks for Eseosa's ${TEST} Incomplete to become a grade → Sent to the HOD · Eseosa Edet ${TEST} I → …`, async () => {
      await openSheet(TEST); await p.getByRole("row").filter({ hasText: ESE.name }).getByRole("button", { name: "Request a change" }).click(); const dlg = p.getByRole("dialog").last();
      await dlg.getByLabel(/^New exam score/).fill("40"); await dlg.getByLabel("Why it changes").fill("Eseosa Edet sat the CSC 209 make-up test on 28 Nov (approved medical absence).");
      await dlg.getByLabel("Evidence").fill("Make-up test record, 28 Nov"); await dlg.getByRole("button", { name: "Send to the HOD" }).click();
      const m = p.getByText(/^Sent to the HOD · Eseosa Edet/); await m.waitFor(); const t = await m.innerText(); console.log(`      ${t}`);
      if (/undefined/.test(t) || !new RegExp(`${TEST} I → `).test(t)) throw new Error(`the message reads "${t}"`);
    });
    await asStaff(HOD);
    await step(p, "The HOD declines it (the test data stays as published)", async () => {
      await p.goto(`${UNI}/staff/results/changes?status=WAITING_HOD`); const card = p.getByRole("listitem").filter({ hasText: ESE.name }).first();
      await card.getByText(/I → /).first().waitFor();
      await card.getByRole("button", { name: "Decline…" }).click(); const dlg = p.getByRole("dialog", { name: "Decline this change?" });
      if (/undefined/.test(await dlg.innerText())) throw new Error("the dialog reads undefined");
      await dlg.getByLabel(/Why it is declined/).fill("Test request in the walkthrough: declined so the published result stands."); await dlg.getByRole("button", { name: "Decline", exact: true }).click();
      await p.getByText(/^Declined · Dr Funmi Bello is told why/).waitFor();
    });
  }
  if (process.env.OLD_CODE) await step(p, `Signed out · /verify-results with the first statement code → replaced by an amended one`, async () => {
    await leave(); await s.goto(`${UNI}/verify-results?code=${encodeURIComponent(process.env.OLD_CODE)}`); await s.getByText(/replaced by an amended one/).first().waitFor(); console.log(`      ${await s.getByText(/replaced by an amended one/).first().innerText()}`);
  });
});

// ================================================================== W · audit trail and other roles (QA 10)
await group("W", "Audit trail (RS-14) with filters; management reads only; another lecturer's sheet is refused; new weights refused once scores exist", async () => {
  await asStaff(DIRECTOR);
  await step(p, "RS-14 · Audit trail: every action newest first with who, when, what and old → new; the Course filter applies at once", async () => {
    await p.goto(`${UNI}/staff/results/audit`); await p.getByRole("heading", { name: /^Audit trail · results/ }).waitFor();
    const a = await body("/results/audit?size=50"); console.log(`      ${a.total} entries · ${[...new Set(a.items.map((x) => x.action))].join(", ")}`);
    const typed = a.items.find((x) => x.action === "RESULTS_CA_TYPED" && x.old && x.new); if (typed) console.log(`      e.g. ${typed.summary}: ${JSON.stringify(typed.old)} → ${JSON.stringify(typed.new)}`);
    await pickOption(p, p.getByRole("button", { name: /^Course/ }).first(), /CSC 201/); await p.waitForURL(/courseId=/); await p.waitForTimeout(1200); await shot(p, "Audit CSC 201");
  });
  const id201 = (await sheetOf("CSC 201")).id; // the director sees every sheet
  await asStaff(IGE);
  await step(p, "Negative · Dr Ige opens CSC 201's sheet by address → You do not lecture CSC 201 this session. Ask the ODeL office to name you on Staffing.", async () => {
    const id = id201;
    await p.goto(`${UNI}/staff/results/sheets/${id}`); await p.getByText(/You do not lecture CSC 201 this session/).first().waitFor();
  }, { allow: [403] });
  await asStaff(MGMT);
  await step(p, "Management (read only): sees the sheets and publishing; publish, hold and settings calls answer You can view this but not change it.", async () => {
    await p.goto(`${UNI}/staff/results`); await p.waitForURL(/\/staff\/results\/sheets/); await p.getByRole("link", { name: /CSC 201 ·/ }).first().waitFor();
    const sem = (await sheetList()).semester.id; const anyone = (await body(`/results/sheets`)).items[0];
    for (const [m, path, b] of [["POST", "/results/publish", { semesterId: sem, when: "NOW", confirm: true }], ["POST", "/results/holds", { studentId: "00000000-0000-0000-0000-000000000000", semesterId: sem, reason: "UNIVERSITY", note: "test" }], ["PUT", "/results/settings", { steps: ["HOD"] }]]) {
      const r = await apiSend(p, m, path, b); console.log(`      ${m} ${path}: ${r.status} ${r.body?.error}: ${r.body?.message}`);
      if (r.status !== 403) throw new Error(`${path} answered ${r.status}`);
    }
    void anyone;
    await p.goto(`${UNI}/staff/results/publish`); await p.getByRole("heading", { name: /^Publish results/ }).waitFor();
    if (await p.getByRole("button", { name: /^Publish to/ }).count()) throw new Error("management can press Publish");
  }, { allow: [403] });
  await asStaff(ADMIN);
  await step(p, "Negative · Grading rules: coursework 40 / exam 60 for this session → Scores are already entered for 2026/2027 … Change the weights from the next session", async () => {
    await p.goto(`${UNI}/staff/academic-setup/grading`); await p.getByLabel("Coursework (CA)").fill("40"); await p.getByLabel("Exam", { exact: true }).fill("60");
    await p.getByRole("button", { name: /^Save/ }).first().click(); await p.getByText(/Scores are already entered for 2026\/2027/).first().waitFor();
    const g = await body("/academic/grading"); const w = g.rules ?? g; console.log(`      weights now ${w.caWeight}/${w.examWeight}`);
    if (w.caWeight !== 30) throw new Error("the weights changed!");
  }, { allow: [409] });
});

// ================================================================== M · phone and tablet (QA 11)
await group("M", "Phone (390×844) and tablet (768×1024): staff results pages (cards, no sideways scroll, dialogs fit) and the student pages", async () => {
  await asStaff(BELLO);
  const id = (await sheetOf("CSC 201")).id;
  for (const [w, h] of [[390, 844], [768, 1024]]) {
    await p.setViewportSize({ width: w, height: h });
    for (const [path, name] of [["/staff/results", "My result sheets"], [`/staff/results/sheets/${id}`, "CSC 201 sheet"], ["/staff/results/changes", "Change requests"]]) await step(p, `${w}×${h} · Dr Bello · ${name}`, async () => { await p.goto(`${UNI}${path}`); await noSideways(p); });
    await step(p, `${w}×${h} · the Request a change sheet fits with its buttons`, async () => { await p.goto(`${UNI}/staff/results/sheets/${id}`); await p.getByRole("button", { name: "Request a change" }).filter({ visible: true }).first().click(); await dialogOk(p, `Request a change ${w}`); await p.keyboard.press("Escape"); });
  }
  await desk(); await asStaff(DIRECTOR);
  for (const [w, h] of [[390, 844], [768, 1024]]) {
    await p.setViewportSize({ width: w, height: h });
    for (const [path, name] of [["/staff/results", "Approvals"], ["/staff/results/summary", "Summary"], ["/staff/results/broadsheet", "Broadsheet"], ["/staff/results/publish", "Publish and holds"], ["/staff/results/sync", "Portal sync"], ["/staff/results/audit", "Audit trail"]])
      await step(p, `${w}×${h} · director · ${name}`, async () => { await p.goto(`${UNI}${path}`); await noSideways(p); });
    await step(p, `${w}×${h} · the Hold a student's results sheet fits`, async () => { await p.goto(`${UNI}/staff/results/publish`); await p.getByRole("button", { name: "Hold a student's results…" }).click(); await dialogOk(p, `Hold ${w}`); await p.keyboard.press("Escape"); });
  }
  await desk(); await asStaff(REG);
  for (const [w, h] of [[390, 844], [768, 1024]]) { await p.setViewportSize({ width: w, height: h }); await step(p, `${w}×${h} · Registry · Senate approvals`, async () => { await p.goto(`${UNI}/staff/results/senate`); await noSideways(p); }); }
  await desk(); await asStudent(STU);
  await phone();
  for (const [path, name] of [["/results", "Results"], ["/results/history", "CGPA history"], ["/results/progress", "Progress"], ["/", "Home"]]) await step(p, `390×844 · Adeola · ${name}: courses as cards, no sideways scroll`, async () => { await s.goto(`${UNI}${path}`); await noSideways(s); });
  await leave(); await phone();
  await step(p, "390×844 · /verify-results signed out", async () => { await s.goto(`${UNI}/verify-results`); await noSideways(s); });
  await desk();
});

// ================================================================== K · clean up
await group("K", "Clean up: the test portal's list is empty; what stays on Wesley", async () => {
  await asStaff(DIRECTOR);
  for (const h of (await body(`/results/holds?semesterId=${(await body("/results/publish")).semester.id}`)).items.filter((x) => x.status === "ACTIVE" && [ESE.matric, TOLU.matric].includes(x.student.matricNumber)))
    await step(p, `Release the walkthrough's hold on ${h.student.fullName} (a run stopped before its release)`, async () => {
      await p.goto(`${UNI}/staff/results/publish`); await p.getByRole("row").filter({ hasText: h.student.fullName }).getByRole("button", { name: "Release" }).click();
      await p.getByRole("dialog", { name: new RegExp(`Release ${h.student.fullName}'s results`) }).getByRole("button", { name: "Release", exact: true }).click(); await p.getByText(new RegExp(`Released earlier: .*${h.student.fullName}`)).waitFor();
    });
  await step(p, "The test portal knows every course again; no publication is left scheduled", async () => {
    await devPortal([]); const v = await body("/results/publish"); if (v.scheduled) throw new Error(`a publication is still scheduled for ${v.scheduled.label}`);
    console.log(`      published: ${v.published.map((x) => `${x.label} ${x.sheets} sheets`).join(" | ")} · holds ${JSON.stringify(v.holds)}`);
    const l = await sheetList(); console.log(`      ${l.items.map((x) => `${x.course.code} ${x.statusLabel}`).join(" | ")}`);
  });
});

// ================================================================== end of groups
await browser.close();
const passed = results.filter((r) => r.ok).length;
console.log(`\nRun ${RUN}. ${passed} of ${results.length} steps passed.`);
process.exit(passed === results.length ? 0 : 1);
