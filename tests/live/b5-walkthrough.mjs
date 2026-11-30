// B5 (Exams and CBT) end-to-end walkthrough on Wesley University on the hosted dev site, in one visible browser window (plus the
// exam hall's own window: the centre computer, 1366×768, a separate browser context so it can go offline and be "another computer").
// Run (secrets only from the environment, never in this file):
//   ODEL_E2E_PROVIDER_PASSWORD=… ODEL_E2E_PROVIDER_TOTP=… (Chuka Obi, for the dev email log) ODEL_E2E_STUDENT_PASSWORD=… (Adeola Okafor)
//   ODEL_DEV_DEFAULT_PASSWORD=… (other students and new staff) bun tests/live/b5-walkthrough.mjs
//   ONLY=S,B   run just those groups (sign-in happens as needed); RUN=123 names this run; SLOW=ms between actions (default 600).
// Groups follow QA script 06 (docs/qa/06-b5-exams-and-cbt.md), sections 0–9:
//   S setup (Runs CBT, the Invigilator role, the exam officer, the invigilator, the GST 201 lecturer) · B question banks (XO-01 … XO-03d)
//   I import (XO-04, XO-04c) · E lock and set the exams (XO-02c, XO-05 … XO-06, the GST 201 paper exam) · T timetable (XO-07 … XO-08c)
//   C seats and slips (CO-01 … CO-03, X-01, X-03, E-22) · H exam day (CO-04 … CO-06b, X-10 … X-16b, E-25 … E-31, XO-10)
//   Q the short test exam: five minutes left and time up offline (E-27, E-28, X-16b, CO-06b) · R a second short test: time up offline
//   and the answers arriving afterwards (X-16b, CO-06b; its set-up through the API) · A absentees and a make-up (XO-09c)
//   M marking and paper scores (XO-09, LX-01 … LX-04e) · P phone and tablet sizes · K clean up (cancel or end every test sitting)
// Staff sign in through the dev Google stand-in, then the dev code; a first two-step set-up is never screenshotted.
// Slip codes are exam credentials (not covered by the dev code): they are read from the student's Exams page and kept in memory only.
// Re-runnable: each group finds what it needs by name and only creates what is missing.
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
let n = 0; const results = []; let A0 = 20; let HX = { code: "CSC 201", dur: 90, fresh: false }; let RC = "MTH 211"; // the exam day room group H runs (R follows its slot) let A0 = 20; // Adeola's answered count after the first answering step (group H)
// ---- API watcher: every /api call of every page, checked per step and summed up per group ----
// A step fails on an unexpected 4xx/5xx (negative steps, titled "Negative", allow 4xx; `allow` lists more), a write without the
// CSRF header, a code or password in a URL, an error body without {error, message}, or a response missing a contract field.
const ID = "[0-9a-f-]{36}";
const SHAPES = [
  ["GET", /\/api\/v1\/exam\/banks$/, ["items"]],
  ["GET", new RegExp(`/api/v1/exam/banks/${ID}$`), ["id", "course.code", "status", "version", "reviewRequired", "topics", "counts.all", "counts.awaitingReview", "subtitle", "can.add", "can.lock"]],
  ["GET", new RegExp(`/api/v1/exam/banks/${ID}/questions(\\?|$)`), ["items", "page", "size", "total", "counts.all"]],
  ["POST", new RegExp(`/api/v1/exam/banks/${ID}/imports$`), ["id", "status", "rowsInFile", "ready", "needFixing", "skipped", "rows", "message"]],
  ["GET", /\/api\/v1\/exam\/exams(\?|$)/, ["semester.label", "items", "courses"]],
  ["GET", new RegExp(`/api/v1/exam/exams/${ID}$`), ["id", "course.code", "mode", "status", "durationMinutes", "rules", "theory", "totals", "check.ok", "can.publish"]],
  ["GET", new RegExp(`/api/v1/exam/exams/${ID}/preview`), ["examId", "sample", "studentLabel", "sections", "questions"]],
  ["POST", /\/api\/v1\/cbt\/slots\/check$/, ["label", "candidates", "eligible", "notPaid", "centres", "withoutCbtCentre", "clashes", "clashCount", "problems", "ok"]],
  ["GET", new RegExp(`/api/v1/cbt/slots/${ID}$`), ["id", "status", "kind", "label", "candidates", "seated", "notEligible", "centres"]],
  ["GET", /\/api\/v1\/cbt\/centre\/slots(\?|$)/, ["items"]],
  ["GET", new RegExp(`/api/v1/cbt/slots/${ID}/centres/${ID}$`), ["slot", "centre", "candidates", "eligible", "notEligible", "rooms", "unseated", "seatsConfirmed"]],
  ["GET", /\/api\/v1\/cbt\/me\/timetable(\?|$)/, ["semester", "eligible", "items", "slip.available"]],
  ["GET", /\/api\/v1\/cbt\/hall\/rooms\//, ["centre", "room", "serverTime", "sitting", "message"]],
  ["POST", /\/api\/v1\/cbt\/hall\/sign-in$/, ["token", "attemptId", "candidate.fullName", "candidate.seat", "receiptCode", "resumed", "clock.status", "serverTime", "lastSeq", "nextSeq", "answers", "flagged"]],
  ["POST", /\/api\/v1\/cbt\/hall\/sync$/, ["acked", "ackedThrough", "missing", "serverTime", "clock.status", "state", "submitted"]],
  ["GET", new RegExp(`/api/v1/cbt/console/sittings/${ID}$`), ["id", "status", "hallLink", "clock", "tiles.expected", "tiles.writing", "tiles.offline", "seats", "freeSeats", "incidents", "canEdit"]],
  ["GET", new RegExp(`/api/v1/cbt/console/sittings/${ID}/report$`), ["expected", "sat", "submitted", "absent", "awaitingSync", "answersOnServer", "synced", "message"]],
  ["GET", /\/api\/v1\/exam\/marking(\?|$)/, ["semester", "cards", "items"]],
  ["GET", new RegExp(`/api/v1/exam/exams/${ID}/marking$`), ["exam", "scripts", "theory", "canComplete", "namesShown"]],
  ["GET", /\/api\/v1\/cbt\/exam-day(\?|$)/, ["tiles", "items"]],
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
const SHOTS = `${homedir()}/Desktop/ODeL test screenshots/B5 end to end (${new Date().toISOString().slice(0, 10)})${ONLY.length ? ` - only ${ONLY.join(",")}` : ""}`;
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
  await leave(); await desk();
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

// ================================================================== B5 · people, names, helpers
const KAYODE = { key: "kayode", name: "Mr Kayode Ojo", email: `k.ojo@${DOMAIN}`, pick: `k.ojo@${DOMAIN}`, trust: false };
const SEGUN = { key: "segun", name: "Mr Segun Adeyemi", email: `s.adeyemi@${DOMAIN}`, pick: `s.adeyemi@${DOMAIN}`, trust: false };
const IGE = { key: "ige", name: "Dr Grace Ige", email: `g.ige@${DOMAIN}`, pick: `g.ige@${DOMAIN}`, trust: false };
const ADE = { key: "ade", name: "Mrs Bisi Ade", email: `b.ade@${DOMAIN}`, pick: `b.ade@${DOMAIN}`, trust: false };
const BELLO = { key: "bello", name: "Dr Funmi Bello", email: `f.bello@${DOMAIN}`, pick: `f.bello@${DOMAIN}`, trust: false };
const DEFAULT_PW = process.env.ODEL_DEV_DEFAULT_PASSWORD ?? "";
CHI.password = DEFAULT_PW || CHI.password;
const TOLU = { key: "student:8501", matric: "WU/ODL/24/8501", first: "Tolu", name: "Tolu Bankole", email: "tolu.bankole501@wesley.test", password: DEFAULT_PW };
const ESE = { key: "student:0009", matric: "WU/ODL/24/0009", first: "Eseosa", name: "Eseosa Edet", email: "eseosa.edet9@wesley.test", password: DEFAULT_PW };
const TEST_EXAM = "Test – short exam";
const TOPICS = ["Arrays", "Linked lists", "Stacks and queues", "Trees"];
const LAGOS = "Lagos (Ikeja) Study Centre";
const AKURE = "Akure Study Centre";

const addDays = (date, n) => { const d = new Date(`${date}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const A = (path) => apiGet(p, `/api/v1${path}`);
const body = async (path) => { const r = await A(path); if (r.status >= 400) throw new Error(`GET ${path} answered ${r.status}: ${JSON.stringify(r.body).slice(0, 200)}`); return r.body; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(what, fn, { timeout = 60_000, every = 2000 } = {}) {
  const end = Date.now() + timeout; let last;
  while (Date.now() < end) { last = await fn(); if (last) return last; await sleep(every); }
  throw new Error(`waited ${Math.round(timeout / 1000)} s for ${what}`);
}
async function people(search) { return ((await A(`/people?search=${encodeURIComponent(search)}`)).body?.items ?? []); }
async function examOf(code) { const d = await body("/exam/exams"); return d.items.find((e) => e.course.code === code) ?? null; }
async function bankOf(code) { const d = await body("/exam/banks"); return d.items.find((b) => b.course.code === code) ?? null; }
async function slotsOf(code) { return ((await body("/cbt/slots")).items ?? []).filter((s) => s.course.code === code); }
const live = (s) => s.status !== "CANCELLED";
/** A small valid one-page PDF (the GST 201 question paper). */
function pdf(lines) {
  const text = lines.map((l, i) => `BT /F1 12 Tf 60 ${760 - i * 20} Td (${l.replace(/[()\\]/g, "")}) Tj ET`).join("\n");
  const objs = ["<< /Type /Catalog /Pages 2 0 R >>", "<< /Type /Pages /Kids [3 0 R] /Count 1 >>", "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>", `<< /Length ${text.length} >>\nstream\n${text}\nendstream`, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"];
  let out = "%PDF-1.4\n"; const offs = [];
  objs.forEach((o, i) => { offs.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const x = out.length; out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offs.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF\n`;
  return Buffer.from(out);
}
/** A file the page links to (PDF/CSV), fetched with the page's cookies: its type and first bytes. */
const fetchHead = (page, url) => page.evaluate(async (u) => { const r = await fetch(u); const b = new Uint8Array(await r.arrayBuffer()); return { status: r.status, type: r.headers.get("content-type"), size: b.length, head: new TextDecoder().decode(b.slice(0, 400)) }; }, url);

// ---- the exam hall: its own browser context (a centre computer), 1366×768; a fresh context is "another computer"
const halls = [];
async function hallComputer(label, { manual = false } = {}) {
  const c = await browser.newContext({ viewport: { width: 1366, height: 768 }, acceptDownloads: true });
  watch(c, label); const h = await c.newPage(); h.setDefaultTimeout(30_000); halls.push(c);
  // Hall computers (30 Nov 2026): a fresh context is a computer that is not set up; opening a hall link sets it up first with a
  // setup code (dev: /dev/cbt/rooms/{hallKey}/setup-code, as the console's "Set up a computer" gives it) and the seat in the link.
  const goto = h.goto.bind(h);
  h.goto = async (url, opts) => {
    const res = await goto(url, opts);
    const u = new URL(url, UNI); const room = u.searchParams.get("room");
    if (manual || u.pathname !== "/exam-hall" || !room) return res; // a manual computer is set up by hand, as the invigilator would
    const notSetUp = h.getByRole("heading", { name: "This computer is not set up for this room" });
    const ready = h.getByRole("heading", { name: /Sign in to your exam|Welcome back/ });
    await notSetUp.or(ready).first().waitFor();
    if (!(await notSetUp.isVisible())) return res;
    const code = await h.evaluate(async (k) => (await (await fetch(`/api/v1/dev/cbt/rooms/${encodeURIComponent(k)}/setup-code`, { method: "POST" })).json()).code, room);
    await h.getByLabel("Setup code").fill(code);
    await h.getByRole("button", { name: "Set up this computer" }).click();
    await ready.first().waitFor();
    return res;
  };
  return { c, h };
}
async function closeHalls() { for (const c of halls.splice(0)) await c.close().catch(() => {}); }
const hallUrl = (link, seat) => `${UNI}${link}${seat ? `&seat=${seat}` : ""}`;
async function hallSignIn(h, matric, code, { carryOn = false } = {}) {
  if (!carryOn) { await h.getByLabel("Matric number").fill(matric); }
  await h.getByLabel("Slip code").fill(code);
  await h.getByRole("button", { name: carryOn ? "Sign in and carry on" : "Sign in", exact: true }).click();
}
const hallText = async (h) => (await h.locator("body").innerText()).replace(/\s+/g, " ");
async function answeredCount(h) { const m = (await hallText(h)).match(/(\d+) of (\d+) answered/); return m ? [Number(m[1]), Number(m[2])] : [0, 0]; }
async function navCounts(h) {
  const cells = h.getByRole("complementary", { name: "Questions" }).getByRole("button", { name: /^Question \d+/ });
  const names = await cells.evaluateAll((els) => els.map((e) => e.getAttribute("aria-label")));
  return { answered: names.filter((n) => /, answered/.test(n)).length, flagged: names.filter((n) => /flagged/.test(n)).length, all: names.length };
}
/** Answers the question on screen: an option with the mouse (k-th), or a letter key; then moves on. */
async function answerHere(h, { key, k = 0 } = {}) {
  const theory = await h.locator("textarea").count();
  if (theory) { await h.locator("textarea").fill("Walk the structure once, keep pointers to the previous and next items, and relink as you go. Each item is visited once: O(n) time, O(1) extra space."); await h.locator("textarea").blur(); }
  else if (key) { await h.locator("fieldset label").first().focus().catch(() => {}); await h.keyboard.press(key); }
  else await h.locator("fieldset label").nth(k % Math.max(1, await h.locator("fieldset label").count())).click();
}
async function nextQ(h, viaKey = false) { if (viaKey) await h.keyboard.press("ArrowRight"); else await h.getByRole("button", { name: /^Next/ }).click(); }
const timeLeft = async (h) => { const t = (await h.getByLabel("Time left").innerText()).trim(); const parts = t.split(":").map(Number); return parts.length === 3 ? parts[0] * 3600 + parts[1] * 60 + parts[2] : parts[0] * 60 + parts[1]; };

/** The student's slip codes by course code, read from her Exams page (kept in memory only). */
async function slipCodes(stu) {
  await studentIn(stu); await s.goto(`${UNI}/exams`); await s.getByRole("heading", { name: "Exams", exact: true }).first().waitFor();
  const out = {};
  for (const li of await s.locator("main li").filter({ hasText: "Slip code" }).all()) {
    const t = (await li.innerText()).replace(/\s+/g, " "); const code = t.match(/\b([2-9A-Z]{3}-[2-9A-Z]{3})\b/); const course = t.match(/^([A-Z]{3} \d{3})/);
    if (code && course) out[course[1]] = code[1];
  }
  const tt = (await studentApi("/cbt/me/timetable")).body; const sl = (await studentApi("/cbt/me/slip")).body;
  console.log(`      ${stu.name}'s Exams: ${(tt?.items ?? []).map((i) => `${i.course.code} ${i.state}`).join(", ")} · slip rows: ${(sl?.rows ?? []).map((r) => `${typeof r.course === "string" ? r.course : r.course?.code} ${r.slipCode ? "code" : "no code"}`).join(", ")} · codes on the page: ${Object.keys(out).join(", ")}`);
  return out;
}
const codes = {}; // matric → { course → code }

// ---- the question bank CSV (60 rows: 52 objective by topic and difficulty, 3 more types, 3 theory, 2 bad on purpose)
function bankCsv() {
  const rows = ["type,topic,difficulty,marks,question,option_a,option_b,option_c,option_d,option_e,option_f,answer,marking_guide"];
  const facts = {
    Arrays: ["the index of the first element in a zero-based array", "the cost of reading the element at a known index", "what happens when a fixed-size array is full", "how a two-dimensional array is stored in row-major order", "the cost of inserting at the front of an array"],
    "Linked lists": ["what each node of a singly linked list holds", "the cost of inserting at the head", "how you find the middle node in one pass", "what a sentinel node saves", "how a doubly linked list deletes a node"],
    "Stacks and queues": ["the order a stack returns items in", "the order a queue returns items in", "what a circular buffer avoids", "which structure checks balanced brackets", "what a deque allows"],
    Trees: ["the number of children a binary tree node may have", "which traversal gives sorted order in a BST", "the height of a balanced tree of n nodes", "what an AVL rotation restores", "where the smallest key of a BST is"],
  };
  for (const t of TOPICS)
    for (const [d, k] of [["easy", 5], ["medium", 5], ["hard", 3]])
      for (let i = 0; i < k; i++) {
        const f = facts[t][(i + (d === "medium" ? 1 : d === "hard" ? 3 : 0)) % 5];
        rows.push(`single,${t},${d},1,"${t} (${d} ${i + 1}): which statement about ${f} is correct?",The first statement is correct,The second statement is correct,The third statement is correct,The fourth statement is correct,,,${"ABCD"[(i + 1) % 4]},`);
      }
  rows.push(`true/false,Arrays,easy,1,"An array's elements sit next to each other in memory.",,,,,,,True,`);
  rows.push(`multiple,Linked lists,medium,1,"Which of these operations are O(1) on a singly linked list with a head pointer? (choose two)",Insert at the head,Delete the head,Find the last node,Find the k-th node,,,A;B,`);
  rows.push(`single,Stacks and queues,hard,1,"Which pair of stacks gives a queue with amortised O(1) operations?",One for input and one for output,Two input stacks,Two output stacks,One stack is enough,,,A,`);
  rows.push(`theory,Linked lists,medium,15,"Explain how you would reverse a singly linked list in place. Give its time and space cost.",,,,,,,,"Three pointers (5); Relink each node (6); O(n) time and O(1) space (4)"`);
  rows.push(`theory,Stacks and queues,medium,15,"Show how a stack checks that the brackets in an expression are balanced.",,,,,,,,"Push opening brackets (5); Match on closing (5); Empty at the end (5)"`);
  rows.push(`theory,Trees,medium,15,"Insert 50, 30, 70, 20, 40 and 60 into an empty binary search tree. Draw the tree and explain each step.",,,,,,,,"Correct tree (8); Each step explained (7)"`);
  rows.push(`single,Tree,easy,1,"Which traversal visits the root before its children?",Inorder,Preorder,Postorder,Level order,,,B,`);
  rows.push(`single,Linked lists,easy,1,"What does removing the head of a singly linked list return?",The old head,The tail,Nothing,The length,,,,`);
  return rows;
}

// ================================================================== S · setup (QA 0)
await group("S", "Setup (QA 0): Runs CBT on Akure and Lagos; the Invigilator role in invites; the exam officer, the invigilator and the GST 201 lecturer; Staffing", async () => {
  await asStaff(ADMIN);
  for (const centre of [AKURE, LAGOS]) {
    await step(p, `Centres → ${centre}: Runs CBT is on with its computers; switch it off and on (saves at once)`, async () => {
      await p.goto(`${UNI}/staff/centres`); await p.getByRole("button", { name: centre, exact: true }).first().click();
      const dlg = p.getByRole("dialog", { name: centre }); const sw = dlg.getByRole("switch", { name: "Runs CBT" }); await sw.waitFor();
      if ((await sw.getAttribute("aria-checked")) !== "true") throw new Error(`${centre} does not run CBT`);
      await dlg.getByText(/Computer-based exams can be timetabled here · \d+ computers/).waitFor();
      if (centre === AKURE) {
        await sw.click(); await until("the switch to turn off", async () => (await sw.getAttribute("aria-checked")) === "false");
        await dlg.getByText(/Students here sit paper exams/).waitFor(); await shot(p, "Runs CBT switched off");
        if ((await body("/academic/centres")).items.find((c) => c.name === centre).runsCbt) throw new Error("off did not save");
        await sw.click(); await until("the switch to turn on", async () => (await sw.getAttribute("aria-checked")) === "true");
        if (!(await body("/academic/centres")).items.find((c) => c.name === centre).runsCbt) throw new Error("on did not save");
      }
      await dlg.getByText(/Computer-based exams can be timetabled here/).scrollIntoViewIfNeeded();
    });
    await p.keyboard.press("Escape");
  }
  const dlg = p.getByRole("dialog", { name: "Invite a staff member" });
  async function invite(pp, role, scopeLabel, option) {
    await p.goto(`${UNI}/staff/people`); await p.getByRole("button", { name: "Invite staff" }).first().click(); await dialogOk(p, "Invite a staff member");
    await dlg.getByLabel("Full name").fill(pp.name); await dlg.getByLabel("Work email").fill(pp.email);
    await dlg.getByRole("button", { name: role, exact: true }).click(); await p.waitForTimeout(500);
    await pick(dlg.getByLabel(scopeLabel, { exact: true }), option);
    await dlg.getByRole("button", { name: "Send invite" }).click(); await p.getByText(`Invited ${pp.name}.`).waitFor();
  }
  for (const [pp, role, scopeLabel, option, label] of [[KAYODE, "Exam officer", "Faculty", /Science/, /Exam officer/], [SEGUN, "Invigilator", "Study centre", /Lagos/, /Invigilator Lagos \(Ikeja\) Study Centre/], [IGE, "Lecturer", "Department", /Computer Science/, /Lecturer/]]) {
    await step(p, `${pp.name} is on People & roles as ${role} (invited if missing); the person sheet reads the role and scope`, async () => {
      if (!(await people(pp.email)).some((x) => x.email.toLowerCase() === pp.email)) {
        if (role === "Invigilator") { await p.goto(`${UNI}/staff/people`); await p.getByRole("button", { name: "Invite staff" }).first().click(); await dlg.getByRole("button", { name: "Invigilator", exact: true }).waitFor(); await shot(p, "Invite - the Invigilator role"); await p.keyboard.press("Escape"); }
        await invite(pp, role, scopeLabel, option);
      }
      await p.goto(`${UNI}/staff/people?search=${encodeURIComponent(pp.email)}`); await p.getByRole("button", { name: pp.name }).first().click();
      const sh = p.getByRole("dialog", { name: pp.name }); await sh.getByText("ROLES", { exact: false }).first().waitFor(); await p.waitForTimeout(800);
      const txt = (await sh.innerText()).replace(/\s+/g, " "); if (!label.test(txt)) throw new Error(`the sheet does not read ${label}`);
    });
    await p.keyboard.press("Escape");
  }
  // Staffing: Mr Ojo is exam officer for CSC 201, GST 201 and (for the short test exam) CSC 209; Dr Ige lectures GST 201.
  for (const [code, lecturer] of [["CSC 201", null], ["GST 201", IGE], ["CSC 209", null]]) {
    await step(p, `Staffing → ${code}: exam officer Mr Kayode Ojo${lecturer ? `, lecturer ${lecturer.name}` : ""}`, async () => {
      const row = (await body("/academic/staffing")).courses.find((c) => c.course.code === code);
      if (row.examOfficer?.fullName === KAYODE.name && (!lecturer || row.lecturer?.fullName === lecturer.name)) { await p.goto(`${UNI}/staff/academic-setup/staffing`); return; }
      await p.goto(`${UNI}/staff/academic-setup/staffing`); await p.getByRole("button", { name: new RegExp(`(Assign|Edit) staff for ${code}$`) }).click();
      const panel = p.getByRole("dialog", { name: new RegExp(`Who teaches ${code}`) }); await panel.waitFor();
      if (lecturer) await pick(panel.getByLabel("Lecturer", { exact: true }), new RegExp(lecturer.name));
      await pick(panel.getByLabel("Exam officer", { exact: true }), new RegExp(KAYODE.name));
      const notify = panel.getByLabel("Email them that they have been assigned"); if (await notify.isChecked()) await notify.uncheck();
      await panel.getByRole("button", { name: "Save", exact: true }).click(); await panel.waitFor({ state: "hidden" });
      const after = (await body("/academic/staffing")).courses.find((c) => c.course.code === code);
      if (after.examOfficer?.fullName !== KAYODE.name) throw new Error(`exam officer is ${after.examOfficer?.fullName}`);
    });
  }
});

// ================================================================== B · question banks (QA 1)
await group("B", "Question banks (XO-01 … XO-03d): create the CSC 201 bank, the four question types with their checks, Dr Bello drafts, return and approve", async () => {
  await asStaff(KAYODE);
  await step(p, "Mr Ojo's menu has Question banks, Exams, Exam timetable, Exam day, Marking; Question banks shows the four cards", async () => {
    await p.goto(`${UNI}/staff/question-banks`); await p.getByRole("heading", { name: "Question banks" }).first().waitFor();
    for (const m of ["Question banks", "Exams", "Exam timetable", "Exam day", "Marking"]) await p.getByRole("link", { name: m, exact: true }).first().waitFor();
    for (const c of ["Courses", "Questions", "Awaiting review", "Locked for exams"]) await p.getByText(c, { exact: true }).first().waitFor();
  });
  let bank = await bankOf("CSC 201");
  if (!bank?.bankId) await step(p, "Create a bank → CSC 201 with four topics, review on → CSC 201 question bank created", async () => {
    await p.getByRole("button", { name: "Create a bank" }).click(); const panel = p.getByRole("dialog", { name: "Create a question bank" }); await dialogOk(p, "Create a question bank");
    await pick(panel.getByLabel("Course", { exact: true }), /CSC 201/);
    await panel.getByLabel("Topics").fill(TOPICS.join("\n"));
    await panel.getByRole("button", { name: "Create bank" }).click(); await p.waitForURL(/question-banks\/[0-9a-f-]{36}/);
    await p.getByText(/question bank created/i).first().waitFor(); console.log(`      banner: ${await p.getByText(/question bank created/i).first().innerText()}`);
  });
  bank = await bankOf("CSC 201"); const bankId = bank.bankId;
  await step(p, "Negative - a second bank for CSC 201: CSC 201 already has a question bank. Open it from Question banks.", async () => {
    const r = await apiSend(p, "POST", "/exam/banks", { courseId: bank.course.id, topics: ["Arrays"], reviewRequired: true });
    if (r.status !== 409 || !/already has a question bank\. Open it from Question banks\./.test(r.body?.message)) throw new Error(`${r.status} ${r.body?.message}`);
  });
  const ed = () => p.getByRole("dialog", { name: "Add a question" });
  async function openAdd() { await p.goto(`${UNI}/staff/question-banks/${bankId}`); await p.getByRole("button", { name: "Add question" }).click(); await ed().waitFor(); }
  const mine = async (text) => ((await body(`/exam/banks/${bankId}/questions?q=${encodeURIComponent(text.slice(0, 30))}&size=50`)).items ?? []).some((q) => q.text === text);
  const Q1 = "Which statement about a singly linked list is true?";
  if (!(await mine(Q1))) await step(p, "Add question · single answer: none marked → Mark the correct answer.; then marked → awaiting review", async () => {
    await openAdd(); await ed().getByLabel("Question").fill(Q1);
    const opts = ["Each node points to the next node", "Each node points to the previous node", "It can be read backwards in O(1)", "It needs a fixed size"];
    for (const [i, o] of opts.entries()) await ed().getByLabel(`Option ${"ABCD"[i]}`, { exact: true }).fill(o);
    await pick(ed().getByLabel("Topic", { exact: true }), /^Linked lists$/);
    await ed().getByRole("button", { name: "Add question" }).click(); await ed().getByText("Mark the correct answer.").waitFor(); await dialogOk(p, "Single answer - no correct option");
    await ed().getByLabel("Option A is correct").check(); await ed().getByRole("button", { name: "Add question" }).click();
    await p.getByText(/Question \d+ added · awaiting review/).first().waitFor();
 
  }, { allow: [400] });
  const Q2 = "Which of these are linear data structures? (choose two)";
  if (!(await mine(Q2))) await step(p, "Add question · several answers: one tick → Mark at least two correct answers…; two ticks → saved", async () => {
    await openAdd(); await pick(ed().getByLabel("Type", { exact: true }), /Several answers/); await ed().getByLabel("Question").fill(Q2);
    for (const [i, o] of ["Stack", "Queue", "Binary tree", "Graph"].entries()) await ed().getByLabel(`Option ${"ABCD"[i]}`, { exact: true }).fill(o);
    await pick(ed().getByLabel("Topic", { exact: true }), /^Stacks and queues$/);
    await ed().getByLabel("Option A is correct").check(); await ed().getByRole("button", { name: "Add question" }).click();
    await ed().getByText("Mark at least two correct answers, or make it a single-answer question.").waitFor(); await dialogOk(p, "Several answers - one tick");
    await ed().getByLabel("Option B is correct").check(); await ed().getByRole("button", { name: "Add question" }).click(); await p.getByText(/added · awaiting review/).first().waitFor();
 
  }, { allow: [400] });
  const Q3 = "A queue removes items in the order they were added.";
  if (!(await mine(Q3))) await step(p, "Add question · true or false → saved", async () => {
    await openAdd(); await pick(ed().getByLabel("Type", { exact: true }), /True or false/); await ed().getByLabel("Question").fill(Q3);
    await pick(ed().getByLabel("Topic", { exact: true }), /^Stacks and queues$/); await ed().getByRole("button", { name: "Add question" }).click(); await p.getByText(/added · awaiting review/).first().waitFor();
 
  }, { allow: [400] });
  const Q4 = "Explain how a hash table handles collisions with separate chaining, and what happens to lookups as the load factor grows.";
  if (!(await mine(Q4))) await step(p, "Add question · theory, 15 marks: a guide adding up to 12 → The marking guide adds up to 12 but the question carries 15.; fixed → saved", async () => {
    await openAdd(); await pick(ed().getByLabel("Type", { exact: true }), /Theory/); await ed().getByLabel("Question").fill(Q4);
    await pick(ed().getByLabel("Topic", { exact: true }), /^Arrays$/); await pick(ed().getByLabel("Difficulty", { exact: true }), /Medium/);
    await ed().getByLabel("Marks", { exact: true }).fill("15");
    await ed().getByLabel("Point 1", { exact: true }).fill("Chains of entries per bucket"); await ed().getByLabel("Marks for point 1").fill("6");
    await ed().getByRole("button", { name: "Add a point" }).click(); await ed().getByLabel("Point 2", { exact: true }).fill("Lookups slow down with the load factor"); await ed().getByLabel("Marks for point 2").fill("6");
    await ed().getByRole("button", { name: "Add question" }).click(); await ed().getByText("The marking guide adds up to 12 but the question carries 15.").waitFor(); await dialogOk(p, "Theory - guide adds up to 12");
    await ed().getByLabel("Marks for point 2").fill("9"); await ed().getByRole("button", { name: "Add question" }).click(); await p.getByText(/added · awaiting review/).first().waitFor();
 
  }, { allow: [400] });
  await asStaff(BELLO);
  const QB = "In a circular queue of size n, how many items can it hold when one slot is kept empty?";
  await step(p, "Dr Bello (lecturer) opens the CSC 201 bank: Add question and Import, but no Approve, Lock or Settings; she drafts a question", async () => {
    await p.goto(`${UNI}/staff/question-banks/${bankId}`);
    await p.getByRole("button", { name: "Add question" }).or(p.getByText(/Nothing in the bank can change until it is unlocked/)).first().waitFor();
    for (const b of [/^Approve all/, /^Lock for exam$/, /^Settings$/]) if (await p.getByRole("button", { name: b }).count()) throw new Error(`the lecturer sees ${b}`);
    // Once the exam is set the bank is locked (group E): a later run sees it read-only, with no Add question
    if (await p.getByText(/Nothing in the bank can change until it is unlocked/).count()) {
      if (await p.getByRole("button", { name: "Add question" }).count()) throw new Error("Add question shows on a locked bank");
      console.log("      (the bank is locked for the exam: read-only for her, as designed)"); return;
    }
    if (!(await mine(QB))) {
      await p.getByRole("button", { name: "Add question" }).click(); await ed().waitFor(); await ed().getByLabel("Question").fill(QB);
      for (const [i, o] of ["n", "n - 1", "n + 1", "2n"].entries()) await ed().getByLabel(`Option ${"ABCD"[i]}`, { exact: true }).fill(o);
      await ed().getByLabel("Option B is correct").check(); await pick(ed().getByLabel("Topic", { exact: true }), /^Stacks and queues$/);
      await ed().getByRole("button", { name: "Add question" }).click(); await p.getByText(/added · awaiting review/).first().waitFor();
    }
  });
  await asStaff(KAYODE);
  await step(p, "Awaiting review (n) → open Dr Bello's question → Return to author with a comment → Returned; she is emailed", async () => {
    await p.goto(`${UNI}/staff/question-banks/${bankId}`); await p.getByRole("link", { name: /^Awaiting review \(\d+\)$/ }).click(); await p.waitForURL(/status=AWAITING_REVIEW/);
    const row = p.getByRole("link", { name: /circular queue of size n/ }).first();
    if (!(await row.count())) { console.log("      (Dr Bello's question was reviewed in an earlier run)"); return; }
    const t0 = Date.now(); await row.click(); const panel = p.getByRole("dialog", { name: /^Question \d+$/ }); await panel.getByText(QB).waitFor();
    await panel.getByRole("button", { name: "Return to author" }).click(); await panel.getByLabel("What should the author change?").fill("Option C is also true for some designs; reword it.");
    await panel.getByRole("button", { name: "Return with this comment" }).click(); await panel.getByText("Returned", { exact: true }).first().waitFor();
    await dialogOk(p, "Question returned");
    const m = await waitEmail(BELLO.email, t0, () => true, { settled: true }); console.log(`      Dr Bello's email: "${m.subject}" (${m.status})`);
  });
  await step(p, "Open another awaiting review → Approve → Question n approved with a link to the next one", async () => {
    await p.goto(`${UNI}/staff/question-banks/${bankId}?status=AWAITING_REVIEW`);
    const row = p.getByRole("table", { name: "Questions" }).getByRole("link").first();
    if (!(await row.count())) { console.log("      (nothing awaiting review)"); return; }
    await row.click(); const panel = p.getByRole("dialog", { name: /^Question \d+$/ }); await panel.getByRole("button", { name: "Approve", exact: true }).click();
    await panel.getByText(/Question \d+ approved/).waitFor(); await panel.getByText(/Next awaiting review: question \d+/).waitFor().catch(() => console.log("      (no next one)"));
  });
  await p.keyboard.press("Escape");
  await step(p, "Approve all n approves the rest", async () => {
    await p.goto(`${UNI}/staff/question-banks/${bankId}`); const all = p.getByRole("button", { name: /^Approve all \d+$/ });
    if (await all.count()) { await all.click(); await p.getByText(/\d+ questions? approved/).first().waitFor(); }
  });
  await step(p, "Filters and search narrow the list as you type: Theory only; a question number", async () => {
    await pickOption(p, p.getByRole("button", { name: /^Type:/ }), /^Theory$/); await p.waitForURL(/type=THEORY/); await p.getByText(/hash table handles collisions/).first().waitFor();
    await p.goto(`${UNI}/staff/question-banks/${bankId}`); const first = (await body(`/exam/banks/${bankId}/questions?size=5`)).items[0];
    const q = first.number >= 10 ? String(first.number) : "circular"; await p.getByPlaceholder("Words or question number").fill(q); await p.waitForURL(new RegExp(`q=${q}`)); await p.getByRole("table", { name: "Questions" }).getByRole("link").first().waitFor();
    const rows = await p.getByRole("table", { name: "Questions" }).getByRole("row").count(); console.log(`      search "${q}": ${rows - 1} row(s)`);
  });
  await step(p, "Settings: a topic with questions cannot be removed (the bin is greyed); the review switch is there", async () => {
    await p.goto(`${UNI}/staff/question-banks/${bankId}`); await p.getByRole("heading", { name: /CSC 201/ }).first().waitFor();
    if ((await bankOf("CSC 201")).status === "LOCKED") { // locked for the exam (group E): settings cannot change until it is unlocked
      if (await p.getByRole("button", { name: "Settings" }).count()) throw new Error("Settings shows on a locked bank");
      console.log("      (the bank is locked: no Settings until it is unlocked, as designed)"); return;
    }
    await p.getByRole("button", { name: "Settings" }).click();
    const panel = p.getByRole("dialog", { name: /Bank settings · CSC 201/ }); await panel.waitFor();
    if (!(await panel.getByRole("button", { name: "Remove Linked lists" }).isDisabled())) throw new Error("the bin is not greyed for a topic with questions");
    await panel.getByLabel("A second person reviews each question").waitFor(); await dialogOk(p, "Bank settings");
    await panel.getByRole("button", { name: "Cancel" }).click();
  });
});

// ================================================================== I · import (QA 2)
await group("I", "Import from a file (XO-04, XO-04c): the template, an .xls refused, 60 rows with 2 bad, one fixed and one skipped, 59 added and approved", async () => {
  await asStaff(KAYODE);
  const bank = await bankOf("CSC 201"); const bankId = bank.bankId;
  const has = (await body(`/exam/banks/${bankId}/questions?q=${encodeURIComponent("Arrays (easy 1)")}&size=5`)).total > 0;
  if (has) { console.log("      (the 60-row file was imported in an earlier run)"); }
  await step(p, "Import from a file → Download the template: CSV with the columns and two example rows", async () => {
    await p.goto(`${UNI}/staff/question-banks/${bankId}`);
    if ((await bankOf("CSC 201")).status === "LOCKED") { console.log("      (the bank is locked: import is checked on the open bank only)"); return; }
    await p.getByRole("link", { name: "Import from a file" }).click(); await p.waitForURL(/\/import$/);
    const t = await fetchHead(p, "/api/v1/exam/banks/template.csv"); const lines = t.head.trim().split("\n");
    console.log(`      template: ${lines[0]} (+${lines.length - 1} rows)`); if (!/^type,topic,difficulty,marks,question,option_a/.test(lines[0]) || lines.length < 3) throw new Error("the template is not as the contract says");
  });
  if (has || (await bankOf("CSC 201")).status === "LOCKED") return;
  await step(p, "Negative - an .xls file → Save the file as .xlsx or CSV and upload that.", async () => {
    await p.locator('input[type="file"]').setInputFiles({ name: "csc201-questions.xls", mimeType: "application/vnd.ms-excel", buffer: Buffer.from("old excel") });
    await p.getByRole("button", { name: "Check the file" }).click(); await p.getByText("Save the file as .xlsx or CSV and upload that.").waitFor();
  });
  await step(p, "Check the file (60 rows) → Rows in file 60 · Ready to add 58 · Need fixing 2 · Skipped 0, with the two problems", async () => {
    await p.locator('input[type="file"]').setInputFiles(csvFile("csc201-questions.csv", bankCsv()));
    await p.getByRole("button", { name: "Check the file" }).click(); await p.getByRole("heading", { name: "Rows to fix (2)" }).waitFor();
    const cards = await mainText(); for (const re of [/Rows in file 60/, /Ready to add 58/, /Need fixing 2/, /Skipped 0/]) if (!re.test(cards)) throw new Error(`the cards do not say ${re}`);
    await p.getByText("Topic “Tree” is not in this bank (did you mean “Trees”?)").waitFor(); await p.getByText("No correct answer selected").waitFor();
  });
  await step(p, "Fix row → choose Trees → Check the row again: it moves to ready; Skip the other", async () => {
    await p.getByRole("button", { name: /^Fix row \d+$/ }).first().click(); const panel = p.getByRole("dialog", { name: /^Fix row \d+$/ }); await dialogOk(p, "Fix row");
    await pick(panel.getByLabel("Topic", { exact: true }), /^Trees$/); await panel.getByRole("button", { name: "Check the row again" }).click();
    await p.getByRole("heading", { name: "Rows to fix (1)" }).waitFor(); await p.getByRole("button", { name: "Skip", exact: true }).first().click();
    await p.getByText("Every row is ready").waitFor();
  });
  await step(p, "Add 59 questions → 59 questions added · awaiting review; Approve all", async () => {
    await p.getByRole("button", { name: "Add 59 questions" }).click(); await p.getByText(/59 questions added/).first().waitFor();
    await p.getByRole("link", { name: "Open the questions awaiting review" }).click(); await p.waitForURL(/AWAITING_REVIEW/);
    await p.getByRole("button", { name: /^Approve all \d+$/ }).click(); await p.getByText(/questions? approved/).first().waitFor();
  });
});

// ================================================================== E · lock and set the exams (QA 3)
await group("E", "Lock and set the exam (XO-02c, XO-05 … XO-06): lock, CBT draw rules with the enough-questions check, two papers, publish; the GST 201 paper exam; the short CSC 209 test exam", async () => {
  await asStaff(KAYODE);
  const bank = await bankOf("CSC 201"); const bankId = bank.bankId;
  if (bank.status !== "LOCKED") await step(p, "Lock for exam → CSC 201 bank locked for the exam; the banner says nothing can change; Add, Import and Settings are gone", async () => {
    await p.goto(`${UNI}/staff/question-banks/${bankId}`); await p.getByRole("button", { name: "Lock for exam" }).click(); await dialogOk(p, "Lock the bank");
    await p.getByRole("dialog").getByRole("button", { name: "Lock bank" }).click(); await p.getByText(/CSC 201 bank locked for the exam/).first().waitFor();
    await p.getByText(/Nothing in the bank can change until it is unlocked/).waitFor();
    for (const b of ["Add question", "Settings"]) if (await p.getByRole("button", { name: b }).count()) throw new Error(`${b} is still there`);
  });
  await asStaff(BELLO);
  await step(p, "Negative - Dr Bello cannot add to the locked bank: The CSC 201 bank is locked for the exam. Ask the exam officer to unlock it.", async () => {
    await p.goto(`${UNI}/staff/question-banks/${bankId}`); await p.getByText(/Locked for exam by/).first().waitFor();
    if (await p.getByRole("button", { name: "Add question" }).count()) throw new Error("Add question shows on a locked bank");
    const topicId = (await body(`/exam/banks/${bankId}`)).topics[0].id;
    const r = await apiSend(p, "POST", `/exam/banks/${bankId}/questions`, { type: "TRUE_FALSE", text: "A late question.", topicId, difficulty: "EASY", marks: 1, options: [{ text: "True", correct: true }, { text: "False", correct: false }] });
    if (r.status !== 409 || r.body?.message !== "The CSC 201 bank is locked for the exam. Ask the exam officer to unlock it.") throw new Error(`${r.status} ${r.body?.message}`);
  });
  await asStaff(KAYODE);
  let exam = await examOf("CSC 201");
  if (!exam) await step(p, "Negative - Set an exam for a course without a bank (CSC 203): …has no question bank yet. Create it in Question banks first.", async () => {
    await p.goto(`${UNI}/staff/exams`); await p.getByRole("button", { name: "Set an exam" }).click(); const panel = p.getByRole("dialog", { name: "Set an exam" }); await dialogOk(p, "Set an exam");
    const opts = await (async () => { await panel.getByLabel("Course", { exact: true }).click(); const t = await p.getByRole("listbox").innerText(); await p.keyboard.press("Escape"); return t; })();
    if (!/CSC 203/.test(opts)) { console.log("      (CSC 203 is not one of Mr Ojo's courses: he is exam officer only where Staffing names him)"); await panel.getByRole("button", { name: "Cancel" }).click(); return; }
    await pick(panel.getByLabel("Course", { exact: true }), /CSC 203/); await panel.getByRole("button", { name: "Continue" }).click();
    await panel.getByText(/has no question bank yet\. Create it in Question banks first\./).waitFor(); await panel.getByRole("button", { name: "Cancel" }).click();
  });
  if (!exam) await step(p, "Exams → Set an exam → CSC 201 · CBT at centres → Continue: the exam page (draft)", async () => {
    await p.goto(`${UNI}/staff/exams`); await p.getByRole("button", { name: "Set an exam" }).click(); const panel = p.getByRole("dialog", { name: "Set an exam" });
    await pick(panel.getByLabel("Course", { exact: true }), /CSC 201/); await pick(panel.getByLabel("How students sit it", { exact: true }), /CBT at centres/);
    await panel.getByRole("button", { name: "Continue" }).click(); await p.waitForURL(/\/staff\/exams\/[0-9a-f-]{36}$/);
  });
  exam = await examOf("CSC 201");
  if (exam.status === "DRAFT") {
    await step(p, "Section A: the four topics, 4 easy · 4 medium · 2 hard each (the bank's counts in brackets); changes save by themselves", async () => {
      await p.goto(`${UNI}/staff/exams/${exam.id}`); await p.getByRole("heading", { name: /Section A/ }).waitFor();
      for (const t of TOPICS) { const add = p.getByRole("button", { name: new RegExp(`^${t} \\(\\d+\\)$`) }); if (await add.count()) await add.click(); }
      for (const t of TOPICS) for (const [k, v] of [["easy", "4"], ["medium", "4"], ["hard", "2"]]) await p.getByLabel(`${t} ${k}`, { exact: true }).fill(v);
      await p.getByRole("status").getByText("Saved", { exact: true }).waitFor({ timeout: 20_000 });
    });
    await step(p, "XO-05b: ask for more hard Trees questions than the bank has → the box turns red; Not enough questions · The bank has only n hard Trees questions…", async () => {
      await p.getByLabel("Trees hard", { exact: true }).fill("9"); await p.getByText("Not enough questions").waitFor();
      await p.getByText(/The bank has only \d+ hard Trees questions; lower the count or add questions\./).first().waitFor();
      await p.getByText("Not enough questions").scrollIntoViewIfNeeded(); await shot(p, "XO-05b not enough questions");
      await p.getByLabel("Trees hard", { exact: true }).fill("2"); await p.getByText("Enough questions for every rule").waitFor({ timeout: 20_000 });
    });
    await step(p, "Section B: tick the three theory questions, each student answers 2 of 3 → 40 objective per student + 2 of 3 theory · 70 marks", async () => {
      for (const q of ["reverse a singly linked list", "brackets in an expression are balanced", "Insert 50, 30, 70"]) { const c = p.getByLabel(new RegExp(q)); if (!(await c.isChecked())) await c.check(); }
      await pick(p.getByLabel("Each student answers", { exact: true }), /^2 of 3$/);
      await p.getByText("40 objective per student + 2 of 3 theory").waitFor(); await p.getByText("70 marks").waitFor();
      await p.getByRole("status").getByText("Saved", { exact: true }).waitFor({ timeout: 20_000 });
      const e = await body(`/exam/exams/${exam.id}`); console.log(`      ${e.totals.label} · check ok ${e.check.ok}`); if (!e.check.ok || e.totals.totalMarks !== 70) throw new Error(e.totals.label);
    });
  }
  await step(p, "Preview two papers → two samples side by side, the correct options shown, n of 40 objective questions the same in both", async () => {
    await p.goto(`${UNI}/staff/exams/${exam.id}/preview`); await p.getByRole("heading", { name: /^Sample paper 1 of/ }).waitFor();
    const sub = await mainText(); const m = sub.match(/(\d+) of 40 objective questions are the same in both/); console.log(`      ${m?.[0]}`); if (!m || Number(m[1]) >= 40) throw new Error("the two papers do not differ");
  });
  await step(p, "Draw another replaces one sample", async () => {
    await p.getByRole("link", { name: /Draw another/ }).nth(1).click(); await p.waitForURL(/b=3/); await p.getByRole("heading", { name: /^Sample paper 3 of/ }).waitFor();
  });
  if (exam.status === "DRAFT") await step(p, "Publish exam → confirm → CSC 201 exam published. Schedule its sittings on the exam calendar.", async () => {
    await p.goto(`${UNI}/staff/exams/${exam.id}`); await p.getByRole("button", { name: "Publish exam" }).click(); await dialogOk(p, "Publish the exam");
    await p.getByRole("dialog").getByRole("button", { name: "Publish", exact: true }).click();
    await p.getByText("CSC 201 exam published. Schedule its sittings on the exam calendar.").waitFor();
  });
  // GST 201: the paper exam (the question paper, out of 70, print time, scores due) → Dr Ige is emailed.
  let gst = await examOf("GST 201");
  if (!gst) await step(p, "GST 201: Set an exam → Paper at centres", async () => {
    await p.goto(`${UNI}/staff/exams`); await p.getByRole("button", { name: "Set an exam" }).click(); const panel = p.getByRole("dialog", { name: "Set an exam" });
    await pick(panel.getByLabel("Course", { exact: true }), /GST 201/); await pick(panel.getByLabel("How students sit it", { exact: true }), /Paper at centres/);
    await panel.getByRole("button", { name: "Continue" }).click(); await p.waitForURL(/\/staff\/exams\/[0-9a-f-]{36}$/);
  });
  gst = await examOf("GST 201");
  if (gst.status === "DRAFT") await step(p, "GST 201: upload the question paper (PDF), out of 70, centres may print from today, scores due; publish → Dr Ige is emailed that scores are due", async () => {
    await p.goto(`${UNI}/staff/exams/${gst.id}`); await p.getByRole("heading", { name: "Question paper" }).waitFor();
    await p.locator('input[type="file"]').setInputFiles({ name: "GST 201 First-semester exam paper.pdf", mimeType: "application/pdf", buffer: pdf(["Wesley University - GST 201 Nigerian Peoples and Culture", "First-semester examination 2026/2027", "Answer any FOUR questions. Time allowed: 2 hours.", "1. Describe three features of pre-colonial Yoruba government.", "2. Explain the role of the Aro confederacy in Igboland.", "3. Discuss the Sokoto Caliphate's system of emirates."]) });
    await p.getByText(/GST 201 First-semester exam paper\.pdf · \d+ KB/).waitFor();
    await p.getByLabel("Out of (marks)").fill("70"); await p.getByLabel("Scores due").fill(addDays(lagos().date, 9));
    await p.getByLabel("Centres may print from").fill(`${lagos().date}T06:30`); await p.getByText("Choose a print time from now.").waitFor({ timeout: 20_000 });
    await p.getByText("Not saved: check the fields marked in red").waitFor(); await shot(p, "GST 201 print time in the past");
    const pr = ahead(15); await p.getByLabel("Centres may print from").fill(`${pr.date}T${pr.hhmm}`);
    await p.getByRole("status").getByText("Saved", { exact: true }).waitFor({ timeout: 20_000 });
    const t0 = Date.now(); await p.getByRole("button", { name: "Publish exam" }).click(); await p.getByRole("dialog").getByRole("button", { name: "Publish", exact: true }).click();
    await p.getByText(/GST 201 exam published/).waitFor();
    const m = await waitEmail(IGE.email, t0, () => true, { settled: true }); console.log(`      Dr Ige's email: "${m.subject}" (${m.status})`);
 
  }, { allow: [400] });
  // CSC 209: the short test exam for five minutes left and time up offline (a small locked bank, 15 minutes).
  let tb = await bankOf("CSC 209");
  if (!tb?.bankId) await step(p, `CSC 209 (for the short test exam): create a bank and import 8 questions; approve all`, async () => {
    await p.goto(`${UNI}/staff/question-banks`); await p.getByRole("button", { name: "Create a bank" }).click(); const panel = p.getByRole("dialog", { name: "Create a question bank" });
    await pick(panel.getByLabel("Course", { exact: true }), /CSC 209/); await panel.getByLabel("Topics").fill("HTML and CSS");
    await panel.getByRole("button", { name: "Create bank" }).click(); await p.waitForURL(/question-banks\/[0-9a-f-]{36}/);
    const id = p.url().split("/question-banks/")[1].split("?")[0];
    const rows = ["type,topic,difficulty,marks,question,option_a,option_b,option_c,option_d,option_e,option_f,answer,marking_guide"];
    for (let i = 1; i <= 8; i++) rows.push(`single,HTML and CSS,easy,1,"Test question ${i}: which tag or rule is right for case ${i}?",The first one,The second one,The third one,The fourth one,,,${"ABCD"[i % 4]},`);
    await p.goto(`${UNI}/staff/question-banks/${id}/import`); await p.locator('input[type="file"]').setInputFiles(csvFile("csc209-test-questions.csv", rows));
    await p.getByRole("button", { name: "Check the file" }).click(); await p.getByRole("button", { name: "Add 8 questions" }).click(); await p.getByText(/8 questions added/).waitFor();
    await p.goto(`${UNI}/staff/question-banks/${id}`); await p.getByRole("button", { name: /^Approve all \d+$/ }).click(); await p.getByText(/questions approved/).first().waitFor();
  });
  tb = await bankOf("CSC 209");
  let te = await examOf("CSC 209");
  if (!te) await step(p, `CSC 209: Set an exam (CBT) titled "${TEST_EXAM}", 15 minutes, 5 easy questions`, async () => {
    await p.goto(`${UNI}/staff/exams`); await p.getByRole("button", { name: "Set an exam" }).click(); const panel = p.getByRole("dialog", { name: "Set an exam" });
    await pick(panel.getByLabel("Course", { exact: true }), /CSC 209/); await panel.getByRole("button", { name: "Continue" }).click(); await p.waitForURL(/\/staff\/exams\/[0-9a-f-]{36}$/);
    await p.getByLabel("Title", { exact: true }).fill(TEST_EXAM); await p.getByLabel("Duration (minutes)").fill("15");
    await p.getByRole("button", { name: /^HTML and CSS \(\d+\)$/ }).click(); await p.getByLabel("HTML and CSS easy", { exact: true }).fill("5");
    await p.getByRole("status").getByText("Saved", { exact: true }).waitFor({ timeout: 20_000 });
  });
  te = await examOf("CSC 209");
  if (te.status === "DRAFT" && tb.status !== "LOCKED") await step(p, "Negative - publishing with the bank unlocked: Lock the CSC 209 bank first, so its questions cannot change before the exam.", async () => {
    await p.goto(`${UNI}/staff/exams/${te.id}`); await p.getByRole("button", { name: "Publish exam" }).click(); await p.getByRole("dialog").getByRole("button", { name: "Publish", exact: true }).click();
    await p.getByText("Lock the CSC 209 bank first, so its questions cannot change before the exam.").first().waitFor();
  });
  if (te.status === "DRAFT") await step(p, "CSC 209: lock its bank, publish the short test exam", async () => {
    if ((await bankOf("CSC 209")).status !== "LOCKED") { await p.goto(`${UNI}/staff/question-banks/${tb.bankId}`); await p.getByRole("button", { name: "Lock for exam" }).click(); await p.getByRole("dialog").getByRole("button", { name: "Lock bank" }).click(); await p.getByText(/bank locked for the exam/).first().waitFor(); }
    await p.goto(`${UNI}/staff/exams/${te.id}`); await p.getByRole("button", { name: "Publish exam" }).click(); await p.getByRole("dialog").getByRole("button", { name: "Publish", exact: true }).click();
    await p.getByText(/CSC 209 exam published/).waitFor();
  });
  await step(p, "Exams lists CSC 201 (CBT, 40 + 3 theory, 1 hr 30 min), GST 201 (paper) and the CSC 209 test, all published", async () => {
    await p.goto(`${UNI}/staff/exams`); for (const c of ["CSC 201", "GST 201", "CSC 209"]) await p.getByRole("link", { name: new RegExp(c) }).first().waitFor();
    console.log(`      ${(await body("/exam/exams")).items.map((e) => `${e.course.code} ${e.modeLabel} ${e.questionsLabel} ${e.durationLabel} ${e.statusLabel}`).join(" · ")}`);
  });
});

// ================================================================== T · timetable (QA 4)
await group("T", "Timetable (XO-07 … XO-08c, B24): the CSC 209 test sitting today (Lagos), CSC 201 today with the live plan and a clash, publish and tell students; move and cancel a test sitting", async () => {
  await asStaff(KAYODE);
  const sheetT = () => p.getByRole("dialog", { name: "Schedule a sitting" });
  async function openSheet(code) {
    await p.goto(`${UNI}/staff/exam-timetable`); await p.getByRole("button", { name: "Schedule a sitting" }).click(); await sheetT().waitFor();
    await pick(sheetT().getByLabel("Exam", { exact: true }), new RegExp(`^${code} ·`));
  }
  async function when(t) { await sheetT().getByLabel("Date", { exact: true }).fill(t.date); await sheetT().getByLabel("Starts (Lagos time)").fill(t.hhmm); await p.waitForTimeout(1500); await sheetT().getByRole("heading", { name: "The plan" }).waitFor(); }
  let test = (await slotsOf("CSC 209")).filter(live).find((s) => s.date === lagos().date);
  if (!test) await step(p, "Schedule the CSC 209 test sitting today ~40 minutes ahead at Lagos (Ikeja) only: the plan fills in as she chooses; save; publish and tell students", async () => {
    const t = ahead(40); await openSheet("CSC 209"); await when(t);
    await sheetT().getByLabel("Every centre with students of this course").uncheck(); await sheetT().getByLabel(AKURE).uncheck(); await p.waitForTimeout(1500);
    await sheetT().getByText(/Lagos \(Ikeja\) Study Centre/).first().waitFor(); await sheetT().getByText(/Every candidate has a computer/).waitFor();
    await dialogOk(p, "Schedule the CSC 209 test sitting");
    await sheetT().getByRole("button", { name: "Save sitting" }).click(); await p.waitForURL(/exam-timetable\/[0-9a-f-]{36}/);
    await p.getByRole("button", { name: "Publish and tell students" }).click(); await p.getByText(/^Published · \d+ students? told/).first().waitFor();
  });
  test = (await slotsOf("CSC 209")).filter(live).find((s) => s.date === lagos().date);
  console.log(`      test sitting: ${test.label} · ${test.candidates} candidates`);
  let main = (await slotsOf("CSC 201")).filter(live).find((s) => s.kind === "REGULAR");
  if (!main) {
    const t = { ms: Date.parse(test.startsAt) + 30 * 60_000, ...lagos(Date.parse(test.startsAt) + 30 * 60_000) };
    await step(p, "XO-08b: CSC 201 at the same time as the CSC 209 test → n students have another exam at this time (carry-overs) with a special sitting time", async () => {
      await openSheet("CSC 201"); await when({ date: test.date, hhmm: test.startTime });
      await sheetT().getByText(/students? have another exam at this time/).waitFor({ timeout: 20_000 });
      const plan = (await apiSend(p, "POST", "/cbt/slots/check", { examId: (await body("/cbt/exams")).items.find((e) => e.course.code === "CSC 201").id, date: test.date, startTime: test.startTime, centreIds: null, centreMoves: [], kind: "REGULAR" })).body;
      console.log(`      clashes ${plan.clashCount}: ${plan.problems.join("; ")}`); await sheetT().getByText(/have another exam at this time/).scrollIntoViewIfNeeded(); await shot(p, "XO-08b clash");
    });
    await step(p, `Schedule CSC 201 today at ${t.hhmm} (after the test): per centre candidates and working computers, Fits; every candidate has a computer; save; publish → Published · n students told`, async () => {
      await when(t); await sheetT().getByText(/Every candidate has a computer and no one has two exams at once\./).waitFor({ timeout: 20_000 });
      await sheetT().getByText(AKURE).first().waitFor(); await sheetT().getByText(LAGOS).first().waitFor(); await dialogOk(p, "Schedule CSC 201");
      await sheetT().getByRole("button", { name: "Save sitting" }).click(); await p.waitForURL(/exam-timetable\/[0-9a-f-]{36}/); await p.getByText(/CSC 201 timetabled/).first().waitFor();
      await p.getByRole("button", { name: "Publish and tell students" }).click(); await p.getByText(/^Published · \d+ students? told/).first().waitFor();
      console.log(`      ${await p.getByText(/^Published ·/).first().innerText()}`);
    });
  }
  main = (await slotsOf("CSC 201")).filter(live).find((s) => s.kind === "REGULAR");
  console.log(`      CSC 201 sitting: ${main.label} · ${main.candidates} candidates · ${main.notEligible} not eligible`);
  await step(p, "Adeola is told: cbt.timetable_published in her email (seat to follow)", async () => {
    const all = await emails(STU.email); const m = all.find((e) => Date.parse(e.created_at) > Date.now() - 6 * 3600_000 && /CSC 201|exam/i.test(e.subject));
    console.log(`      ${m ? `"${m.subject}" (${m.status})` : "no exam email"}`); if (!m) throw new Error("no timetable email to Adeola");
  });
  // B24: move and cancel a test sitting. Every CSC 209 student is already booked in the test sitting (one booking per exam), so the
  // move-and-cancel check uses a GST 201 paper sitting tomorrow, cancelled at once.
  let extra = (await slotsOf("GST 201")).filter(live).find((s) => s.date !== lagos().date);
  if (!extra) await step(p, "A GST 201 paper test sitting tomorrow 10:00, published (to move and cancel)", async () => {
    await openSheet("GST 201"); await when({ date: addDays(lagos().date, 1), hhmm: "10:00" });
    await sheetT().getByText(/candidates ·/).first().waitFor({ timeout: 20_000 });
    await sheetT().getByRole("button", { name: "Save sitting" }).click(); await p.waitForURL(/exam-timetable\/[0-9a-f-]{36}/);
    await p.getByRole("button", { name: "Publish and tell students" }).click(); await p.getByText(/^Published ·/).first().waitFor();
  });
  extra = (await slotsOf("GST 201")).filter(live).find((s) => s.date !== lagos().date);
  await step(p, "Move the test sitting to 11:00 with a message → Moved · n students told", async () => {
    await p.goto(`${UNI}/staff/exam-timetable/${extra.id}`); await p.getByRole("button", { name: "Move", exact: true }).click(); const panel = p.getByRole("dialog", { name: "Move this sitting" });
    await panel.getByLabel("Starts").fill("11:00"); await panel.getByLabel("Message to students (optional)").fill("Test sitting from the exams walkthrough: please ignore it.");
    await dialogOk(p, "Move this sitting"); await panel.getByRole("button", { name: "Move and tell students" }).click(); await p.getByText(/^Moved .*\d+ students? told/).first().waitFor(); console.log(`      ${await p.getByText(/^Moved /).first().innerText()}`);
  });
  await step(p, "Cancel sitting → Cancel this sitting? (n students are told) → cancelled, struck through on the timetable", async () => {
    await p.getByRole("button", { name: "Cancel sitting" }).click(); await dialogOk(p, "Cancel this sitting");
    await p.getByRole("dialog").getByRole("button", { name: "Cancel sitting" }).click(); await p.waitForURL(/done=Sitting/); await p.getByText("Sitting cancelled").first().waitFor();
  });
  await step(p, "The exam timetable lists the sittings with candidates, seated and status", async () => {
    await p.goto(`${UNI}/staff/exam-timetable`); await p.getByRole("table", { name: "Sittings" }).waitFor(); await p.getByText(main.label).first().waitFor();
  });
});

// ================================================================== C · seats and slips (QA 5)
await group("C", "Seats and slips (CO-01 … CO-03, X-01, X-03, E-22): out-of-order seats, more candidates than computers, allocate, seat list, invigilators, the attendance sheet, confirm and send slips; Adeola's slip; Chidinma not eligible", async () => {
  const test = (await (async () => { await asStaff(ADE); return (await slotsOf("CSC 209")).filter(live).find((s) => s.date === lagos().date); })());
  const main = (await slotsOf("CSC 201")).filter(live).find((s) => s.kind === "REGULAR");
  const centres = (await body("/academic/centres")).items; const lag = centres.find((c) => c.name === LAGOS); const akr = centres.find((c) => c.name === AKURE);
  await step(p, "Mrs Ade → Exam seats: both her centres' sittings (Akure and Lagos (Ikeja)), with the centre switcher", async () => {
    await p.goto(`${UNI}/staff/exam-seats`); await p.getByRole("heading", { name: "Exam seats" }).first().waitFor();
    await p.getByRole("navigation", { name: "Your centres" }).waitFor();
    const tab = p.getByRole("table", { name: "Sittings at your centre" }); await tab.getByText(/Lagos \(Ikeja\)/).first().waitFor(); await tab.getByText(/^Akure$/).first().waitFor();
    await p.getByRole("navigation", { name: "Your centres" }).getByRole("link", { name: "Lagos (Ikeja)" }).click(); await p.waitForURL(/centreId=/);
    if (await p.getByRole("table", { name: "Sittings at your centre" }).getByText(/^Akure$/).count()) throw new Error("Akure rows still show under Lagos (Ikeja)");
  });
  const view = async (slotId, centreId) => body(`/cbt/slots/${slotId}/centres/${centreId}`);
  async function openSeats(slotId, centreId) { await p.goto(`${UNI}/staff/exam-seats/${slotId}/${centreId}`); await p.getByText("Working computers").first().waitFor(); }
  // CO-02b and XO-08c with Akure: Eseosa is Akure's only candidate; every computer out of order for a moment leaves him without a seat.
  const testAkr = (await body(`/cbt/centre/slots?centreId=${akr.id}`)).items.some((i) => i.slot.id === test.id) ? test : null;
  const coSlot = testAkr ?? main;
  let v = await view(coSlot.id, akr.id);
  if (!v.seatsConfirmed && v.unseated.length) {
    const akrRoom = (await body("/cbt/centres")).items.find((c) => c.name === AKURE).rooms[0];
    const all = Array.from({ length: akrRoom.computers }, (_, i) => `A-${String(i + 1).padStart(2, "0")}`);
    await step(p, "Out-of-order seats (Akure Room 1): A-99 → A-99 is not a seat in Room 1 (A-01 to A-30).", async () => {
      await openSeats(coSlot.id, akr.id); await p.getByRole("button", { name: "Out-of-order seats" }).first().click(); const panel = p.getByRole("dialog", { name: /^Out-of-order seats/ });
      await panel.getByLabel("Seats", { exact: true }).fill("A-99"); await panel.getByRole("button", { name: "Save", exact: true }).click();
      await panel.getByText(/A-99 is not a seat in .+ \(A-01 to A-\d+\)\./).waitFor(); await dialogOk(p, "Out-of-order seats - A-99");
      await panel.getByRole("button", { name: "Cancel" }).click();
    }, { allow: [400] });
    await step(p, `CO-02b: every Akure computer out of order for a moment → Allocate seats → Eseosa waits for a seat: n more candidates than working computers. Ask the exams unit for a second slot.`, async () => {
      const r = await apiSend(p, "PUT", `/cbt/rooms/${akrRoom.id}/out-of-order`, { seats: all, note: "Walkthrough: lab closed for a moment" }); if (r.status !== 200) throw new Error(`${r.status} ${r.body?.message}`);
      await openSeats(coSlot.id, akr.id); const al = p.getByRole("button", { name: /^Allocate seats \(\d+\)$/ });
      if (await al.count()) { await al.click(); await p.getByText(/without a seat: ask the exams unit for a second slot/).first().waitFor(); console.log(`      ${await p.getByText(/without a seat/).first().innerText()}`); await shot(p, "CO-02b allocate with no free computer"); }
      await p.reload(); await p.getByText(/more candidates? than working computers\. Ask the exams unit for a second slot\./).first().waitFor(); await p.getByRole("heading", { name: /Waiting for a seat \(1\)/ }).waitFor();
    });
    await asStaff(KAYODE);
    await step(p, "XO-08c: with no working computer at Akure, a plan for another exam there (the GST 201 paper exam) — short or not (not saved)", async () => {
      await p.goto(`${UNI}/staff/exam-timetable`); await p.getByRole("button", { name: "Schedule a sitting" }).click(); const sh = p.getByRole("dialog", { name: "Schedule a sitting" });
      await pick(sh.getByLabel("Exam", { exact: true }), /^GST 201 ·/);
      await sh.getByLabel("Date", { exact: true }).fill(addDays(lagos().date, 3)); await sh.getByLabel("Starts (Lagos time)").fill("09:00"); await sh.getByText(/candidates ·/).first().waitFor({ timeout: 20_000 }); await p.waitForTimeout(1500);
      const txt = (await sh.innerText()).replace(/\s+/g, " "); console.log(`      plan: ${txt.slice(txt.indexOf("The plan"), txt.indexOf("The plan") + 400)}`);
      if (await sh.getByText(/\d+ short/).count()) { await sh.getByText(/\d+ short/).first().scrollIntoViewIfNeeded(); await shot(p, "XO-08c more students than seats"); }
      else console.log("      (paper sittings use the room's seats, not its computers: no shortage to show with three candidates)");
      await sh.getByRole("button", { name: "Cancel" }).click();
    });
    await asStaff(ADE);
    await step(p, "Out-of-order seats → A-27 (Monitor broken) only; Allocate seats again → Eseosa seated", async () => {
      await openSeats(coSlot.id, akr.id); await p.getByRole("button", { name: "Out-of-order seats" }).first().click(); const panel = p.getByRole("dialog", { name: /^Out-of-order seats/ });
      await panel.getByLabel("Seats", { exact: true }).fill("A-27"); await panel.getByLabel("Note (optional)").fill("Monitor broken"); await panel.getByRole("button", { name: "Save", exact: true }).click(); await panel.waitFor({ state: "hidden" });
      await p.getByRole("button", { name: /^Allocate seats \(\d+\)$/ }).click(); await p.getByText(/seated in/).first().waitFor();
      v = await view(coSlot.id, akr.id); if (v.unseated.length) throw new Error(`${v.unseated.length} still unseated`);
    });
  }
  v = await view(test.id, lag.id);
  if (v.unseated.length) await step(p, "CSC 209 test · Lagos: Allocate seats", async () => { await openSeats(test.id, lag.id); await p.getByRole("button", { name: /^Allocate seats \(\d+\)$/ }).click(); await p.getByText(/seated in/).first().waitFor(); });
  v = await view(test.id, lag.id);
  const sit = v.rooms[0].sitting.id;
  const seatsNow = async () => (await body(`/cbt/sittings/${sit}/seats`)).items;
  if (!v.seatsConfirmed) {
    await step(p, "Negative - a seat already given cannot go out of order: … is given to Adeola Okafor for CSC 209. Move her first.", async () => {
      const given = (await seatsNow()).find((x) => x.candidate?.student.fullName === STU.name).seat;
      await openSeats(test.id, lag.id); await p.getByRole("button", { name: "Out-of-order seats" }).first().click(); const panel = p.getByRole("dialog", { name: /^Out-of-order seats/ });
      await panel.getByLabel("Seats", { exact: true }).fill(`A-25, ${given}`); await panel.getByRole("button", { name: "Save", exact: true }).click();
      await panel.getByText(/is given to Adeola Okafor.*Move (her|the candidate) first\./).waitFor(); await panel.getByRole("button", { name: "Cancel" }).click();
    });
    await step(p, "Seat list: change Tolu's seat to a taken seat → refused; to a free seat → changed", async () => {
      const list = await seatsNow(); const ad = list.find((x) => x.candidate?.student.fullName === STU.name).seat;
      await openSeats(test.id, lag.id); await p.getByRole("button", { name: "Seat list" }).first().click(); const panel = p.getByRole("dialog", { name: /^Seat list/ });
      await panel.getByRole("listitem").filter({ hasText: TOLU.name }).getByRole("button", { name: "Change" }).click();
      await panel.getByLabel("New seat").fill(ad); await panel.getByRole("button", { name: "Change seat" }).click(); await panel.getByRole("alert").or(panel.getByText(/taken|given to/i)).first().waitFor();
      console.log(`      taken seat: ${(await panel.innerText()).match(/[^\n]*(taken|given)[^\n]*/i)?.[0]}`); await dialogOk(p, "Seat taken");
      await panel.getByLabel("New seat").fill("A-03"); await panel.getByRole("button", { name: "Change seat" }).click(); await panel.getByRole("listitem").filter({ hasText: TOLU.name }).filter({ hasText: "A-03" }).waitFor();
      await panel.getByRole("button", { name: /Close/ }).first().click().catch(() => p.keyboard.press("Escape"));
    }, { allow: [409] });
  }
  for (const [slot, centre, label] of [[test, lag, "CSC 209 test · Lagos"], ...(testAkr ? [[test, akr, "CSC 209 test · Akure"]] : []), [main, lag, "CSC 201 · Lagos"], [main, akr, "CSC 201 · Akure"]]) {
    let w = await view(slot.id, centre.id);
    await step(p, `${label}: allocate seats, invigilators${centre === lag ? " (Mr Segun Adeyemi)" : ""}, attendance sheet PDF, Confirm seats and send slips → Seats confirmed · n slips sent`, async () => {
      await openSeats(slot.id, centre.id);
      if (w.unseated.length) { await p.getByRole("button", { name: /^Allocate seats \(\d+\)$/ }).click(); await p.getByText(/seated in/).first().waitFor(); w = await view(slot.id, centre.id); }
      if (centre === lag && !w.rooms[0].invigilators.some((i) => i.fullName === SEGUN.name)) {
        await p.getByRole("button", { name: "Invigilators" }).first().click(); const panel = p.getByRole("dialog", { name: "Invigilators for this room" });
        await panel.getByLabel(SEGUN.name).check(); await dialogOk(p, "Invigilators"); await panel.getByRole("button", { name: "Save invigilators" }).click(); await panel.waitFor({ state: "hidden" });
        await p.getByText(new RegExp(`Invigilators: .*${SEGUN.name}`)).waitFor();
      }
      const sheet = await fetchHead(p, `/api/v1/cbt/sittings/${w.rooms[0].sitting.id}/attendance-sheet.pdf`); console.log(`      attendance sheet: ${sheet.status} ${sheet.type} ${sheet.size} bytes`);
      if (sheet.status !== 200 || !sheet.head.startsWith("%PDF")) throw new Error("the attendance sheet is not a PDF");
      if (!w.seatsConfirmed) {
        await p.getByRole("button", { name: "Confirm seats and send slips" }).click(); await dialogOk(p, "Confirm seats and send slips");
        await p.getByRole("dialog").getByRole("button", { name: "Confirm and send" }).click(); await p.getByText(/Seats confirmed · \d+ slips? sent/).first().waitFor();
      }
    });
  }
  await step(p, "Adeola's email: cbt.seats_ready with her seat (the slip code is in it; not printed here)", async () => {
    const m = (await emails(STU.email)).find((e) => Date.parse(e.created_at) > Date.now() - 6 * 3600_000 && /seat|slip/i.test(e.subject));
    if (!m) throw new Error("no slip email"); console.log(`      "${m.subject}" (${m.status}) · has a slip code: ${/[2-9A-Z]{3}-[2-9A-Z]{3}/.test(m.body)}`);
  });
  await step(s, "Adeola → Exams: CSC 201 and the CSC 209 test with date, Lagos (Ikeja) Study Centre · room · seat, the slip code and Download slip (PDF)", async () => {
    codes[STU.matric] = await slipCodes(STU); console.log(`      slip codes read for: ${Object.keys(codes[STU.matric]).join(", ")}`);
    // A slip carries exams still to come; once sat, a row shows the receipt instead (a later run, after group H)
    const tt = (await studentApi("/cbt/me/timetable")).body.items; const row = (c) => tt.find((i) => i.course.code === c);
    const toCome = ["CSC 201", "CSC 209"].filter((c) => ["SEATED", "WRITING"].includes(row(c)?.state));
    for (const c of toCome) if (!codes[STU.matric][c]) throw new Error(`no ${c} slip code`);
    for (const c of ["CSC 201", "CSC 209"].filter((x) => !toCome.includes(x))) if (row(c)?.state !== "SUBMITTED" || !row(c).receiptCode) throw new Error(`${c}: ${row(c)?.state} with no slip code and no receipt`);
    await expectText(/Lagos \(Ikeja\) Study Centre · .+ · Seat A-\d+/);
    if (toCome.length) { const slip = await fetchHead(s, "/api/v1/cbt/me/slip.pdf"); console.log(`      slip PDF: ${slip.status} ${slip.size} bytes`); if (!slip.head.startsWith("%PDF")) throw new Error("the slip is not a PDF"); }
    else { await expectText(/CBT-[0-9A-Z]{4}-\d{4}/); console.log("      (both sat: receipts instead of slip codes; no slip to download, as designed)"); }
  });
  await step(s, "E-22 · Chidinma (not registered, fee not paid) → Exams: she cannot sit exams yet, with what to do", async () => {
    await studentIn(CHI); await s.goto(`${UNI}/exams`); await s.getByRole("heading", { name: "Exams", exact: true }).first().waitFor();
    const t = await mainText(s); console.log(`      Chidinma sees: ${t.slice(0, 400)}`);
    const tt = (await studentApi("/cbt/me/timetable")).body; console.log(`      timetable: eligible ${tt.eligible}, notice ${tt.notice}, ${tt.items.length} rows`);
    // She is not registered for any course (B2 lets nobody register before paying), so she has no exam booking at all: the page says
    // so and points her to registration. The "registered but not paid" form of E-22 needs a student who registered and then did not pay.
    if (!/cannot sit exams yet|Pay your/i.test(t)) { if (!/No exams on your timetable yet/.test(t)) throw new Error("neither a notice nor the empty state"); await s.getByRole("link", { name: "Check your registration" }).waitFor(); }
  });
});

// ================================================================== Q · the short test exam: E-27 five minutes left, E-28 / X-16b time up offline, CO-06b
await group("Q", `The CSC 209 test sitting (15 min) at Lagos: Adeola gets five minutes left and submits; Tolu answers, loses the internet and times up offline; the room ends with answers waiting; they arrive`, async () => {
  const test = await (async () => { await asStaff(SEGUN); return (await slotsOf("CSC 209")).filter(live).find((s) => s.date === lagos().date); })().catch(async () => { await asStaff(KAYODE); return (await slotsOf("CSC 209")).filter(live).find((s) => s.date === lagos().date); });
  if (!codes[STU.matric]) codes[STU.matric] = await slipCodes(STU);
  if (!codes[TOLU.matric]) await step(s, "Tolu Bankole (the second Lagos candidate) reads his slip codes on his Exams page", async () => { codes[TOLU.matric] = await slipCodes(TOLU); const st = ((await studentApi("/cbt/me/timetable")).body.items ?? []).find((i) => i.course.code === "CSC 209")?.state; if (!codes[TOLU.matric]["CSC 209"] && ["SEATED", "WRITING"].includes(st)) throw new Error("no CSC 209 slip code"); if (!codes[TOLU.matric]["CSC 209"]) console.log(`      (his CSC 209 test is ${st}: no slip code now)`); });
  await asStaff(SEGUN);
  const sittings = (await body("/cbt/console/sittings")).items; const sitT = sittings.find((x) => x.slot.course.code === "CSC 209" && x.status !== "ENDED") ?? sittings.find((x) => x.slot.course.code === "CSC 209");
  if (!sitT) throw new Error("no CSC 209 sitting on Mr Adeyemi's console");
  if (sitT.status === "ENDED") { console.log("      (the test sitting already ran)"); return; }
  const con = await body(`/cbt/console/sittings/${sitT.id}`);
  await step(p, "Mr Adeyemi → Exam day → the CSC 209 test room: the console with every seat and the hall link", async () => {
    await p.goto(`${UNI}/staff/exam-day`); await p.getByRole("link", { name: /CSC 209/ }).first().click(); await p.getByRole("heading", { name: "Hall link" }).waitFor();
  });
  const seatOf = (name) => con.seats.find((x) => x.fullName === name)?.seat;
  const A1 = await hallComputer("hall A"); const A2 = await hallComputer("hall B");
  await step(A1.h, "Hall computer 1 (1366×768) opens the hall link: course, centre and room, and the sign-in form", async () => {
    await A1.h.goto(hallUrl(con.hallLink, seatOf(STU.name))); await A1.h.getByRole("heading", { name: "Sign in to your exam" }).waitFor();
  });
  await step(A1.h, "Adeola signs in with her CSC 209 slip code → You are signed in · paper downloaded · Waiting for the invigilator to start…", async () => {
    await hallSignIn(A1.h, STU.matric, codes[STU.matric]["CSC 209"]); await A1.h.getByText("Waiting for the invigilator to start…").waitFor({ timeout: 30_000 });
  });
  await step(A2.h, "Hall computer 2: Tolu signs in", async () => {
    await A2.h.goto(hallUrl(con.hallLink, seatOf(TOLU.name))); await hallSignIn(A2.h, TOLU.matric, codes[TOLU.matric]["CSC 209"]); await A2.h.getByText("Waiting for the invigilator to start…").waitFor({ timeout: 30_000 });
  });
  { const w = Date.parse(test.startsAt) - 30 * 60_000 - Date.now(); if (w > 0) { await p.bringToFront(); await idle(w + 5000, "until the room may start (30 minutes before its time)"); } }
  await step(p, "Console → Start the exam → Start now; both halls show Question 1", async () => {
    await p.bringToFront(); await p.reload(); await p.getByRole("button", { name: "Start the exam" }).click(); await dialogOk(p, "Start the test exam");
    await p.getByRole("dialog").getByRole("button", { name: "Start now" }).click(); await p.getByText("Running").first().waitFor();
    await A1.h.getByRole("heading", { name: "Question 1" }).waitFor({ timeout: 30_000 }); await A2.h.getByRole("heading", { name: "Question 1" }).waitFor({ timeout: 30_000 });
  });
  await step(A2.h, "Tolu answers 3 questions, then his computer loses the internet and he answers 1 more (No internet. Keep going…)", async () => {
    await A2.h.bringToFront(); for (let i = 0; i < 3; i++) { await answerHere(A2.h, { k: i }); await nextQ(A2.h); }
    await A2.h.getByText("All answers saved").waitFor({ timeout: 20_000 }); await A2.c.setOffline(true); await answerHere(A2.h, { k: 1 });
    await A2.h.getByText(/No internet\./).waitFor({ timeout: 20_000 });
  });
  await step(A1.h, "Adeola answers all 5 and waits: E-27 · the hall turns amber with Five minutes left. Check your answers…", async () => {
    await A1.h.bringToFront(); for (let i = 0; i < 5; i++) { await answerHere(A1.h, { k: i }); if (i < 4) await nextQ(A1.h); }
    await A1.h.getByText("All answers saved").waitFor({ timeout: 20_000 });
    const left = await timeLeft(A1.h); console.log(`      ${left} s left; waiting for the last five minutes`);
    const end = Date.now() + (left - 290) * 1000; while (Date.now() < end) { await A1.h.mouse.move(400 + (Date.now() % 50), 400); await A1.h.waitForTimeout(Math.min(20_000, Math.max(0, end - Date.now()))); }
    await A1.h.getByText("Five minutes left. Check your answers: the exam submits by itself when the time is up.").waitFor({ timeout: 30_000 });
  });
  await step(A1.h, "Submit exam → the confirm (answered, flagged) → Submit exam → Exam submitted with the receipt code", async () => {
    await A1.h.getByRole("button", { name: "Submit exam" }).click(); await A1.h.getByRole("alertdialog").getByText("Submit your exam?").waitFor(); await shot(A1.h, "Submit confirm (test)");
    const t0 = Date.now(); await A1.h.getByRole("alertdialog").getByRole("button", { name: "Submit exam" }).click();
    await A1.h.getByRole("heading", { name: "Exam submitted" }).waitFor({ timeout: 30_000 }); await A1.h.getByText(/CBT-[0-9A-Z]{4}-\d{4}/).first().waitFor();
    const m = await waitEmail(STU.email, t0, (e) => /receipt|submitted/i.test(e.subject), { timeout: 90_000 }); console.log(`      receipt email: "${m.subject}" (${m.status})`);
  });
  await step(A2.h, "E-28 / X-16b · Tolu's time runs out offline: Time is up · There is no internet, so your last n changes are kept safely on this computer… with the receipt code", async () => {
    await A2.h.bringToFront();
    await A2.h.getByRole("heading", { name: "Time is up" }).waitFor({ timeout: 6 * 60_000 }); await A2.h.getByText(/There is no internet, so your last \d+ changes? (is|are) kept safely on this computer/).waitFor();
    await A2.h.getByText(/CBT-[0-9A-Z]{4}-\d{4}/).first().waitFor();
  });
  await step(p, "CO-06b · Console → End the exam → the report says answers are waiting from 1 seat", async () => {
    await p.bringToFront(); await p.reload(); await p.getByRole("button", { name: "End the exam" }).click(); await dialogOk(p, "End the exam");
    const dlg = p.getByRole("dialog"); await dlg.getByRole("textbox").fill("Time is up for the test sitting."); await dlg.getByRole("button", { name: "End the exam" }).click();
    await p.getByRole("heading", { name: "Session report" }).waitFor({ timeout: 30_000 }); await p.getByText(/[Aa]nswers? (is|are) waiting from 1 seat/).first().waitFor();
  });
  await step(A2.h, "Tolu's computer is back online → Exam submitted", async () => {
    await A2.h.bringToFront(); await A2.c.setOffline(false); await A2.h.getByRole("heading", { name: "Exam submitted" }).waitFor({ timeout: 60_000 });
  });
  await step(p, "The report turns to Every answer is on the server.", async () => {
    await p.bringToFront(); await until("the report to say every answer is on the server", async () => { await p.reload(); return p.getByText("Every answer is on the server.").isVisible({ timeout: 8000 }).catch(() => false); }, { timeout: 90_000, every: 5000 });
    const r = await body(`/cbt/console/sittings/${sitT.id}/report`); console.log(`      ${r.sat} of ${r.expected} sat · ${r.submitted} submitted · ${r.answersOnServer} answers on the server`);
  });
  await closeHalls();
});


// ---- a fresh test sitting today (once the day's main rooms have ended, H and R run on these), set up through the API
const DAY_EXAM = "Test – exam day";
async function testSitting({ code, title, minutes, objective, theory, startAt, centres }) {
  await asStaff(ADMIN);
  const crs = (await body("/academic/staffing")).courses.find((c) => c.course.code === code);
  if (crs.examOfficer?.fullName !== KAYODE.name) await step(p, `Setup: Mr Ojo is ${code}'s exam officer (for the test)`, async () => {
    const kid = (await people(KAYODE.email))[0].id;
    const r = await apiSend(p, "PUT", `/academic/staffing/courses/${crs.course.id}`, { sessionId: null, lecturerId: crs.lecturer?.id ?? null, facilitators: (crs.facilitators ?? []).map((f) => ({ centreId: f.centreId, userId: f.user.id })), examOfficerId: kid, notify: false });
    if (r.status !== 200) throw new Error(`${r.status} ${r.body?.message}`);
  });
  await asStaff(KAYODE);
  let ex = await examOf(code);
  if (!ex || ex.status === "DRAFT") await step(p, `Setup: the ${code} "${title}" (${objective} objective${theory ? ` + ${theory} theory, answer 2` : ""}, ${minutes} minutes), published`, async () => {
    let b = await bankOf(code);
    if (!b.bankId) { const r = await apiSend(p, "POST", "/exam/banks", { courseId: crs.course.id, topics: ["Walkthrough"], reviewRequired: false }); if (r.status !== 201) throw new Error(`bank ${r.status} ${r.body?.message}`); b = await bankOf(code); }
    const bank = await body(`/exam/banks/${b.bankId}`); const topicId = bank.topics[0].id; const theoryIds = [];
    for (let i = bank.counts.approved + 1; i <= objective; i++) {
      const r = await apiSend(p, "POST", `/exam/banks/${b.bankId}/questions`, { type: "SINGLE", text: `Test question ${i}: which number is ${i} more than one?`, options: [{ id: null, text: `${i + 1}`, correct: true }, { id: null, text: `${i + 2}`, correct: false }, { id: null, text: `${i + 3}`, correct: false }, { id: null, text: `${i + 4}`, correct: false }], topicId, difficulty: "EASY", marks: 1, markingGuide: null, guideNote: null });
      if (r.status !== 201) throw new Error(`question ${r.status} ${JSON.stringify(r.body).slice(0, 200)}`);
    }
    for (let i = 1; i <= theory; i++) {
      const r = await apiSend(p, "POST", `/exam/banks/${b.bankId}/questions`, { type: "THEORY", text: `Test theory question ${i}: explain one way to walk a list and what it costs.`, options: [], topicId, difficulty: "EASY", marks: 10, markingGuide: null, guideNote: null });
      if (r.status !== 201) throw new Error(`theory ${r.status} ${JSON.stringify(r.body).slice(0, 200)}`); theoryIds.push(r.body.id ?? r.body.question?.id);
    }
    if (bank.status !== "LOCKED") await apiSend(p, "POST", `/exam/banks/${b.bankId}/lock`, { until: null });
    if (!ex) { const r = await apiSend(p, "POST", "/exam/exams", { courseId: crs.course.id, semesterId: null, mode: "CBT" }); if (r.status !== 201) throw new Error(`exam ${r.status} ${r.body?.message}`); ex = r.body; }
    let r = await apiSend(p, "PUT", `/exam/exams/${ex.id}`, { title, durationMinutes: minutes, shuffleQuestions: true, shuffleOptions: true, instructions: "", rules: [{ topicId, type: null, easy: objective, medium: 0, hard: 0 }], theory: { questionIds: theoryIds, answerCount: theory ? 2 : 1 } });
    if (r.status !== 200) throw new Error(`exam setup ${r.status} ${JSON.stringify(r.body).slice(0, 300)}`);
    r = await apiSend(p, "POST", `/exam/exams/${ex.id}/publish`); if (r.status !== 200) throw new Error(`publish ${r.status} ${r.body?.message}`);
  });
  ex = await examOf(code);
  const all = (await body("/academic/centres")).items; const ids = centres.map((n) => all.find((c) => c.name === n).id);
  let sl = (await slotsOf(code)).filter(live).find((x) => x.date === lagos().date && x.kind === "REGULAR");
  if (!sl) await step(p, `Setup: the ${code} test sitting today (${centres.map((c) => c.split(" ")[0]).join(", ")}), published`, async () => {
    const t = lagos(Math.ceil(startAt / 300_000) * 300_000);
    const r = await apiSend(p, "POST", "/cbt/slots", { examId: ex.id, date: t.date, startTime: t.hhmm, centreIds: ids, centreMoves: [], kind: "REGULAR" });
    if (r.status !== 201) throw new Error(`slot ${r.status} ${JSON.stringify(r.body).slice(0, 300)}`);
    const pb = await apiSend(p, "POST", `/cbt/slots/${r.body.slot.id}/publish`); if (pb.status !== 200) throw new Error(`publish ${pb.status} ${pb.body?.message}`);
  });
  sl = (await slotsOf(code)).filter(live).find((x) => x.date === lagos().date && x.kind === "REGULAR");
  console.log(`      the ${code} test sitting: ${sl.label}`);
  await asStaff(ADE);
  for (const cid of ids) {
    const v = await body(`/cbt/slots/${sl.id}/centres/${cid}`);
    if (!v.seatsConfirmed) await step(p, `Setup: Mrs Ade seats the ${code} test at ${all.find((c) => c.id === cid).name} and sends the slips`, async () => {
      if (v.unseated.length) await apiSend(p, "POST", `/cbt/slots/${sl.id}/centres/${cid}/seat`, { roomIds: null });
      const r = await apiSend(p, "POST", `/cbt/slots/${sl.id}/centres/${cid}/confirm`); if (r.status !== 200) throw new Error(`${r.status} ${r.body?.message}`);
    });
  }
  return { exam: ex, slot: sl };
}

// ================================================================== H · exam day for CSC 201 (QA 6)
await group("H", "Exam day for CSC 201, or a fresh test room once its room has ended (CO-04 … CO-06b, X-10 … X-16, E-25 … E-31, XO-10): the hall, wrong details, wrong centre, Adeola writes, goes offline and reloads, console actions, another computer, submit; the report; the absentee; the exam officer's view", async () => {
  await asStaff(SEGUN);
  const lagosRoom = (code) => body("/cbt/console/sittings").then((d) => d.items.find((x) => x.slot.course.code === code && /Lagos/.test(JSON.stringify(x.centre ?? x.slot))) ?? d.items.find((x) => x.slot.course.code === code));
  let sitM = await lagosRoom(HX.code);
  if (!sitM || sitM.status === "ENDED") {
    // The day's CSC 201 room has ended (it stays for B6): exam day runs again on a fresh test room - the same paper shape, 30 minutes.
    console.log(`      (the ${HX.code} room ${sitM ? "has ended" : "is not on the console"}: a fresh "${DAY_EXAM}" room)`);
    // Courses all three take with no exam of their own (CSC 203, then MTH 201 for a second run the same day)
    for (const code of ["CSC 203", "MTH 201"]) { const x = await lagosRoom(code); if (!x || x.status !== "ENDED") { HX = { code, dur: 30, fresh: true }; break; } }
    if (!HX.fresh) { console.log("      (every course left for a fresh exam day room ran today, CSC 203 and MTH 201: exam day runs again tomorrow)"); return; }
    await testSitting({ code: HX.code, title: DAY_EXAM, minutes: HX.dur, objective: 40, theory: 3, startAt: Date.now() + 35 * 60_000, centres: [LAGOS, AKURE] });
    await asStaff(SEGUN); sitM = await lagosRoom(HX.code);
    if (!sitM) throw new Error(`no ${HX.code} sitting on Mr Adeyemi's console today`);
  }
  if (!codes[STU.matric]?.[HX.code]) codes[STU.matric] = await slipCodes(STU);
  if (!codes[ESE.matric]?.[HX.code]) await step(s, `Eseosa Edet (Akure) reads his ${HX.code} slip code on his Exams page`, async () => { codes[ESE.matric] = await slipCodes(ESE); });
  await asStaff(SEGUN);
  let con = await body(`/cbt/console/sittings/${sitM.id}`);
  const adSeat = con.seats.find((x) => x.fullName === STU.name).seat;
  await step(p, `Mr Adeyemi → Exam day → the ${HX.code} room → Hall link (Copy link)`, async () => {
    await p.goto(`${UNI}/staff/exam-day`); await p.getByRole("link", { name: new RegExp(HX.code) }).first().click(); await p.getByRole("heading", { name: "Hall link" }).waitFor();
    await p.getByRole("button", { name: /Copy link|Copied/ }).click(); await p.getByRole("button", { name: "Copied" }).waitFor().catch(() => console.log("      (the clipboard is not available to the test browser)"));
  });
  // Hall computers (owner decision, 30 Nov): the console's setup code, typed on a computer by hand; the computer list; removing one.
  // Only before the room starts (a fresh room in a regression); Adeola then writes on the computer set up by hand.
  let handSetUp = null;
  if ((await body(`/cbt/console/sittings/${sitM.id}`)).status === "SCHEDULED") {
    let typed = null;
    await step(p, "Set up a computer → a setup code (K7Q 2MX) and its countdown; New code gives another", async () => {
      await p.getByRole("button", { name: "Set up a computer" }).click(); const d = p.getByRole("dialog", { name: /^Set up a computer in / });
      const codeEl = d.getByTestId("setup-code"); const status = d.getByText(/Works on any number of computers for \d+:\d\d more/);
      await status.waitFor(); const first = (await codeEl.innerText()).trim();
      if (!/^[2-9A-Z]{3} [2-9A-Z]{3}$/.test(first)) throw new Error(`the code reads "${first}"`);
      const t1 = await status.innerText(); await p.waitForTimeout(2500); const t2 = await status.innerText(); if (t1 === t2) throw new Error("the countdown does not move");
      await d.getByRole("button", { name: "New code" }).click();
      for (let i = 0; i < 20 && (await codeEl.innerText()).trim() === first; i++) await p.waitForTimeout(300);
      typed = (await codeEl.innerText()).trim(); if (typed === first || !/^[2-9A-Z]{3} [2-9A-Z]{3}$/.test(typed)) throw new Error("New code did not give another code");
      console.log(`      two codes, ${t2.replace(/ \(until.*/, "")}`); await p.keyboard.press("Escape"); await d.waitFor({ state: "hidden" });
    });
    const bare = await hallComputer(`hall ${HX.code}`, { manual: true });
    await step(bare.h, "Negative - a computer that is not set up opens the hall link: This computer is not set up for this room, no sign-in form; signing in with only the room link is refused (403 computer_not_set_up)", async () => {
      await bare.h.goto(hallUrl(con.hallLink, adSeat)); await bare.h.getByRole("heading", { name: "This computer is not set up for this room" }).waitFor();
      if (await bare.h.getByLabel("Matric number").count()) throw new Error("a sign-in form shows on a computer that is not set up");
      const hallKey = new URL(hallUrl(con.hallLink)).searchParams.get("room");
      const r = await bare.h.evaluate(async ([k, m, c]) => { const x = await fetch("/api/v1/cbt/hall/sign-in", { method: "POST", credentials: "omit", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ hallKey: k, matricNumber: m, slipCode: c, seat: null, deviceId: "walkthrough" }) }); return { status: x.status, body: await x.json().catch(() => null) }; }, [hallKey, STU.matric, codes[STU.matric][HX.code]]);
      console.log(`      sign-in without a set-up computer → ${r.status} ${r.body?.error}: ${r.body?.message}`);
      if (r.status !== 403 || r.body?.error !== "computer_not_set_up") throw new Error(`${r.status} ${r.body?.error}`);
    });
    await step(bare.h, `Set up this computer by hand: the console's code and seat ${adSeat} → the sign-in form`, async () => {
      await bare.h.getByLabel("Setup code").fill(typed); const seatBox = bare.h.getByLabel("Seat on this computer (optional)");
      if (!(await seatBox.inputValue())) await seatBox.fill(adSeat);
      await bare.h.getByRole("button", { name: "Set up this computer" }).click(); await bare.h.getByRole("heading", { name: "Sign in to your exam" }).waitFor();
    });
    handSetUp = bare;
    const spare = await hallComputer("hall (spare computer)");
    await step(spare.h, "A spare computer at A-20 is set up too (the dev code)", async () => {
      await spare.h.goto(hallUrl(con.hallLink, "A-20")); await spare.h.getByRole("heading", { name: "Sign in to your exam" }).waitFor();
    });
    await step(p, `See computers → ${adSeat} and A-20, nobody writing; Remove A-20 (Screen flickering) → it leaves the list`, async () => {
      await p.bringToFront(); await p.getByRole("button", { name: "See computers" }).click(); const d = p.getByRole("dialog", { name: /^Computers in / });
      await d.getByText(adSeat, { exact: true }).first().waitFor(); const rows = d.getByRole("listitem").filter({ hasText: "A-20" }); await rows.first().waitFor();
      for (let had = await rows.count(); had > 0; had--) { // earlier runs may have left an A-20 too: every one goes
        await rows.last().getByRole("button", { name: "Remove" }).click(); await d.getByLabel("Why? (optional)").fill("Screen flickering");
        await d.getByRole("button", { name: "Remove computer" }).click(); await until("A-20 to leave the list", async () => (await rows.count()) === had - 1, { timeout: 15_000 });
      }
      await p.keyboard.press("Escape"); await d.waitFor({ state: "hidden" });
    });
    await step(spare.h, "Negative - the removed computer, reloaded: the set-up screen with The invigilator removed this computer…", async () => {
      await spare.h.bringToFront(); await spare.h.reload(); await spare.h.getByRole("heading", { name: "This computer is not set up for this room" }).waitFor({ timeout: 30_000 });
      await spare.h.getByText(/The invigilator removed this computer from the room/).first().waitFor();
    });
    await spare.c.close(); halls.splice(halls.indexOf(spare.c), 1);
  }
  let H1 = handSetUp ?? await hallComputer(`hall ${HX.code}`);
  const h = () => H1.h;
  await step(h(), `X-10 · the hall computer opens the link: ${HX.code}, Lagos (Ikeja) and the room, the sign-in form`, async () => {
    await h().goto(hallUrl(con.hallLink, adSeat)); await h().getByRole("heading", { name: "Sign in to your exam" }).waitFor(); await h().getByText(new RegExp(HX.code)).first().waitFor();
  });
  await step(h(), "Negative - a wrong slip code → That matric number and slip code do not match. Check your slip, or ask the invigilator.", async () => {
    const wrong = codes[STU.matric][HX.code].startsWith("Z") ? "Y22-222" : "Z22-222";
    await hallSignIn(h(), STU.matric, wrong); await h().getByText("That matric number and slip code do not match. Check your slip, or ask the invigilator.").waitFor();
  });
  if (codes[ESE.matric]?.[HX.code]) await step(h(), "Negative - E-29 · Eseosa (booked at Akure) at the Lagos hall → You are booked at Akure Study Centre … only the exams unit can move you.", async () => {
    await hallSignIn(h(), ESE.matric, codes[ESE.matric][HX.code]); await h().getByText(/You are booked at Akure Study Centre .+ only the exams unit can move you\./).waitFor();
  });
  await step(h(), `Adeola signs in with her ${HX.code} slip code → You are signed in, Adeola · Your paper (43 questions: 40 + 3 theory shown) is downloaded and saved on this computer`, async () => {
    await h().getByLabel("Matric number").fill(""); await hallSignIn(h(), STU.matric, codes[STU.matric][HX.code]);
    await h().getByRole("heading", { name: "You are signed in, Adeola" }).or(h().getByRole("heading", { name: /^Question \d+$/ })).first().waitFor({ timeout: 30_000 });
    if (await h().getByRole("heading", { name: "You are signed in, Adeola" }).count()) await h().getByText(/Your paper \(43 questions\) is downloaded/).waitFor(); // 40 objective + the 3 theory questions shown (answer 2)
    else console.log("      (the room is already running: she carries on)");
  });
  { // the console list carries no start time: the slot does
    const hsl = (await slotsOf(HX.code)).filter(live).filter((x) => x.kind === "REGULAR").sort((x, y) => Date.parse(y.startsAt) - Date.parse(x.startsAt))[0];
    const w = Date.parse(hsl?.startsAt) - 30 * 60_000 - Date.now(); if (w > 0) { await p.bringToFront(); await idle(w + 5000, "until the room may start (30 minutes before its time)"); await relogin(SEGUN); } }
  if ((await body(`/cbt/console/sittings/${sitM.id}`)).status === "SCHEDULED") {
    await step(p, "CO-04 · the console: tiles and every seat; Adeola's seat Signed in; Start the exam → the confirm says who is not here → Start now", async () => {
      await p.bringToFront(); await p.reload(); await p.getByRole("button", { name: new RegExp(`^${adSeat}`) }).filter({ hasText: "Signed in" }).waitFor({ timeout: 20_000 });
      await p.getByRole("button", { name: "Start the exam" }).click(); await p.getByRole("dialog").getByText(/not here/).waitFor(); await dialogOk(p, `Start ${HX.code} with a candidate missing`);
      await p.getByRole("dialog").getByRole("button", { name: "Start now" }).click(); await p.getByText("Running").first().waitFor();
    });
    await step(h(), "Within seconds the hall shows Question 1 and the server's clock counts down", async () => {
      await h().bringToFront(); await h().getByRole("heading", { name: "Question 1" }).waitFor({ timeout: 30_000 }); const t = await timeLeft(h()); console.log(`      ${t} s left`); if (t < (HX.dur - 10) * 60) throw new Error("the clock is off");
    });
  }
  const notAnswered = () => h().getByRole("complementary", { name: "Questions" }).getByRole("button", { name: /^Question ([1-9]|[1-3]\d|40), not answered/ }).first();
  const qNo = async () => Number((await h().getByRole("heading", { name: /^Question \d+$/ }).innerText()).replace(/\D/g, ""));
  await step(h(), "Adeola answers up to 20 questions: half with the mouse then → to move on (the answer stays), half with the letter keys; flags two (F and the Flag button); All answers saved", async () => {
    await h().bringToFront(); let k = 0;
    A0 = Math.max(20, (await navCounts(h())).answered); // a re-run carries on an attempt that already has answers
    while ((await navCounts(h())).answered < A0) {
      await notAnswered().click(); const q = await qNo();
      if (k % 2 === 0) { // the mouse, then the arrow key: she moves on and her choice stays
        await answerHere(h(), { k }); await h().waitForTimeout(300); await h().keyboard.press("ArrowRight");
        await h().getByRole("heading", { name: `Question ${q + 1}` }).waitFor();
        const cell = await h().getByRole("complementary", { name: "Questions" }).getByRole("button", { name: new RegExp(`^Question ${q},`) }).getAttribute("aria-label");
        if (!/, answered/.test(cell)) throw new Error(`question ${q} lost its answer when → was pressed`);
      } else await h().keyboard.press(k % 4 === 1 ? "A" : "B");
      k++;
    }
    let n = await navCounts(h());
    if (n.flagged < 1) { await notAnswered().click(); await h().keyboard.press("f"); }
    n = await navCounts(h()); if (n.flagged < 2) { await h().getByRole("complementary", { name: "Questions" }).getByRole("button", { name: /^Question \d+, answered$/ }).first().click(); await h().getByRole("button", { name: "Flag for review" }).click(); }
    await h().getByText("All answers saved").waitFor({ timeout: 30_000 });
    n = await navCounts(h()); console.log(`      navigator: ${n.answered} answered, ${n.flagged} flagged of ${n.all}`); if (n.answered !== A0 || n.flagged !== 2) throw new Error(`${n.answered} answered, ${n.flagged} flagged`);
  });
  const offAt = Date.now();
  await step(h(), "E-25 · the internet goes: No internet. Keep going… and Offline · n saved here; she answers 5 more", async () => {
    await H1.c.setOffline(true); for (let i = 0; i < 5; i++) { await notAnswered().click(); await answerHere(h(), { k: i + 1 }); }
    await h().getByText(/No internet\./).waitFor({ timeout: 20_000 }); await h().getByText(/Offline · \d+ saved here/).waitFor();
  });
  await step(p, "CO-05 · the console marks her seat Offline after about a minute", async () => {
    await p.bringToFront(); await until("the seat to turn Offline", async () => (await body(`/cbt/console/sittings/${sitM.id}`)).seats.find((x) => x.seat === adSeat).state === "OFFLINE", { timeout: 120_000, every: 5000 });
    await p.getByRole("button", { name: new RegExp(`^${adSeat}`) }).filter({ hasText: "Offline" }).waitFor({ timeout: 15_000 });
  });
  await step(h(), "E-30 · still offline, the page is reloaded: Welcome back, Adeola → slip code → Sign in and carry on → the same question, every answer still there", async () => {
    await h().bringToFront(); const before = (await navCounts(h())).answered;
    await h().reload().catch((e) => { throw new Error(`the reload while offline failed: ${String(e).split("\n")[0]}`); });
    await h().getByRole("heading", { name: "Welcome back, Adeola" }).waitFor({ timeout: 30_000 }); await shot(h(), "E-30 reload offline - Welcome back");
    await hallSignIn(h(), STU.matric, codes[STU.matric][HX.code], { carryOn: true }); await h().getByRole("heading", { name: /^Question \d+$/ }).waitFor({ timeout: 20_000 });
    const n = await navCounts(h()); console.log(`      after the reload: ${n.answered} answered (before ${before}), ${n.flagged} flagged; on ${await h().getByRole("heading", { name: /^Question \d+$/ }).innerText()}`);
    if (n.answered !== before || n.flagged !== 2) throw new Error("answers or flags lost on the reload");
  });
  await step(h(), "E-26 · after ~2½ minutes offline the internet is back: Back online · n saved changes sent to the server; All answers saved", async () => {
    const wait = 150_000 - (Date.now() - offAt); if (wait > 0) await h().waitForTimeout(wait);
    await H1.c.setOffline(false); await h().getByText(/Back online · \d+ saved changes? sent to the server\./).waitFor({ timeout: 60_000 }); await h().getByText("All answers saved").waitFor({ timeout: 30_000 });
  });
  await step(p, "The console shows her seat In progress again with 25 answered; the server holds each answer once", async () => {
    await p.bringToFront(); await until(`the console to count ${A0 + 5}`, async () => { const x = (await body(`/cbt/console/sittings/${sitM.id}`)).seats.find((y) => y.seat === adSeat); return x.state === "WRITING" && x.answered === A0 + 5; }, { timeout: 60_000, every: 5000 });
    await p.getByRole("button", { name: new RegExp(`^${adSeat}`) }).filter({ hasText: `${A0 + 5}/43` }).waitFor({ timeout: 15_000 });
    const chk = await A(`/dev/cbt/load/check?slotId=${sitM.slot.id}`); console.log(`      dev check: ${JSON.stringify(chk.body)}`);
    if (chk.status === 200 && chk.body.duplicateAnswers) throw new Error(`${chk.body.duplicateAnswers} duplicate answers`);
  });
  await step(p, "Pause room (Power cut) → the hall: The exam is paused · Your time has stopped; Resume room", async () => {
    await p.getByRole("button", { name: "Pause room" }).click(); const d = p.getByRole("dialog"); await d.getByLabel("Why?").fill("Power cut"); await d.getByRole("button", { name: "Pause room" }).click();
    await p.getByText("Paused", { exact: true }).first().waitFor(); await h().getByRole("heading", { name: "The exam is paused" }).waitFor({ timeout: 30_000 }); await shot(h(), "Hall paused");
    const t1 = await timeLeft(h()); await h().waitForTimeout(5000); const t2 = await timeLeft(h()); console.log(`      clock while paused: ${t1} → ${t2}`);
    await p.getByRole("button", { name: "Resume room" }).click(); await p.getByText("Running").first().waitFor(); await h().getByRole("heading", { name: "The exam is paused" }).waitFor({ state: "hidden", timeout: 30_000 });
  });
  await step(p, "Extra time: 15 minutes for the room (Power cut 9:47 – 9:56) → n minutes added", async () => {
    const t1 = await timeLeft(h());
    await p.getByRole("button", { name: "Extra time", exact: true }).click(); const d = p.getByRole("dialog", { name: "Add extra time" }); await d.getByLabel("Reason").fill("Power cut in the room");
    await dialogOk(p, "Extra time for the room"); await d.getByRole("button", { name: "Add 15 minutes" }).click(); await p.getByText(/15 minutes added/).first().waitFor();
    await until("the hall clock to grow", async () => (await timeLeft(h())) > t1 + 600, { timeout: 40_000 });
  });
  await step(p, "E-31 · open her seat → Extra time 10 minutes for her alone → her timer grows", async () => {
    const t1 = await timeLeft(h());
    await p.getByRole("button", { name: new RegExp(`^${adSeat}`) }).click(); const panel = p.getByRole("dialog", { name: new RegExp(`^${adSeat} · Adeola Okafor`) }); await panel.waitFor();
    await panel.getByRole("button", { name: "Extra time" }).click(); await pick(panel.getByLabel("Minutes", { exact: true }), /^10 minutes$/); await panel.getByLabel("Reason").fill("Her computer froze for ten minutes");
    await panel.getByRole("button", { name: "Add 10 minutes" }).click(); await p.getByText(/10 minutes added/).first().waitFor();
    await until("her clock to grow", async () => (await timeLeft(h())) > t1 + 400, { timeout: 40_000 });
  });
  await step(p, "Log incident: Computer fault at her seat with a note → it shows under Incidents", async () => {
    const note = p.getByText("Keyboard stopped for two minutes; replaced."); const had = await note.count(); // a re-run finds the earlier one
    await p.getByRole("button", { name: "Log incident" }).click(); const panel = p.getByRole("dialog", { name: "Log an incident" });
    await pick(panel.getByLabel("What happened", { exact: true }), /^Computer fault$/); await pick(panel.getByLabel("Candidate (optional)", { exact: true }), new RegExp(`${adSeat} · Adeola`));
    await panel.getByLabel("Note").fill("Keyboard stopped for two minutes; replaced."); await dialogOk(p, "Log an incident"); await panel.getByRole("button", { name: "Log incident" }).click();
    await note.nth(had).waitFor();
  });
  const newSeat = (await body(`/cbt/console/sittings/${sitM.id}`)).freeSeats.find((x) => x !== adSeat);
  await step(p, `E-30 · Move to another seat (${newSeat}, Computer froze) → the old computer says she signed in on another computer`, async () => {
    await p.getByRole("button", { name: new RegExp(`^${adSeat}`) }).click(); const panel = p.getByRole("dialog", { name: new RegExp(`^${adSeat} · Adeola Okafor`) });
    await panel.getByRole("button", { name: "Move to another seat" }).click(); await pick(panel.getByLabel("Free working seat", { exact: true }), new RegExp(`^${newSeat}$`));
    await panel.getByLabel("Note").fill("Computer froze"); await panel.getByRole("button", { name: `Move to ${newSeat}` }).click(); await p.getByText(`Moved to ${newSeat}`).first().waitFor();
    await h().bringToFront(); await h().getByText(/You signed in on another computer/).waitFor({ timeout: 40_000 });
  }, { allow: [/^401 POST \/api\/v1\/cbt\/hall\/sync/] }); // the old computer's sync is refused with 401 token_revoked (contract): that is how it learns
  await H1.c.close(); halls.splice(halls.indexOf(H1.c), 1);
  H1 = await hallComputer(`hall ${HX.code} (another computer)`);
  await step(h(), `Another computer at ${newSeat}: she signs in → her answers and both flags are back; her clock waited for her`, async () => {
    await h().goto(hallUrl(con.hallLink, newSeat)); await hallSignIn(h(), STU.matric, codes[STU.matric][HX.code]);
    await h().getByRole("heading", { name: /^Question \d+$/ }).waitFor({ timeout: 30_000 });
    const n = await navCounts(h()); console.log(`      another computer: ${n.answered} answered, ${n.flagged} flagged · ${(await hallText(h())).match(/Welcome back[^.]*\.[^.]*\./)?.[0] ?? ""}`);
    if (n.answered !== A0 + 5 || n.flagged !== 2) throw new Error(`${n.answered} answered and ${n.flagged} flagged on the other computer`);
  });
  await step(h(), "Section B: two theory answers; the navigator shows 27 answered", async () => {
    const cells = h().getByRole("complementary", { name: "Questions" }).getByRole("button", { name: /^Question (41|42)/ });
    for (let i = 0; i < 2; i++) { await cells.nth(i).click(); await answerHere(h()); }
    await h().getByText("All answers saved").waitFor({ timeout: 30_000 }); const n = await navCounts(h()); if (n.answered !== A0 + 7) throw new Error(`${n.answered} answered`);
  });
  await step(h(), "X-16 · Submit exam → the confirm lists the unanswered and the 2 flagged → Submit exam → Exam submitted with the receipt code; the receipt email", async () => {
    await h().getByRole("button", { name: "Submit exam" }).click(); const d = h().getByRole("alertdialog"); await d.getByText(`You answered ${A0 + 7} of 43 questions.`).waitFor(); await d.getByText("2 questions are flagged for review.").waitFor();
    await shot(h(), "X-16 submit confirm"); const t0 = Date.now(); await d.getByRole("button", { name: "Submit exam" }).click();
    await h().getByRole("heading", { name: "Exam submitted" }).waitFor({ timeout: 30_000 });
    const m = await waitEmail(STU.email, t0, (e) => /receipt|submitted/i.test(e.subject), { timeout: 90_000 }); console.log(`      "${m.subject}" (${m.status})`);
  });
  await step(h(), `Negative - signing in again → You have already submitted ${HX.code}. Your receipt is CBT-…`, async () => {
    await h().reload(); await h().getByRole("heading", { name: "Sign in to your exam" }).waitFor(); await hallSignIn(h(), STU.matric, codes[STU.matric][HX.code]);
    await h().getByText(new RegExp(`You have already submitted ${HX.code}\\. Your receipt is CBT-`)).waitFor();
  });
  await asStaff(KAYODE);
  await step(p, "XO-10 · Mr Ojo → Exam day: every centre's room live (writing, offline, submitted, last sync)", async () => {
    await p.goto(`${UNI}/staff/exam-day`); await p.getByRole("heading", { name: "Exam day · all centres" }).waitFor(); await p.getByText(LAGOS).first().waitFor();
  });
  await step(p, "XO-10b · opening the Lagos room is read-only: You are watching this room. Its invigilators and coordinator run it.", async () => {
    await p.goto(`${UNI}/staff/exam-day/${sitM.id}`); await p.getByText("You are watching this room. Its invigilators and coordinator run it.").waitFor();
    if (await p.getByRole("button", { name: "End the exam" }).count()) throw new Error("the exam officer can end the room");
  });
  await asStaff(SEGUN);
  await step(p, "End the exam (before time: a reason) → the session report; Tolu, who never signed in, is Absent", async () => {
    await p.goto(`${UNI}/staff/exam-day/${sitM.id}`); await p.getByRole("button", { name: "End the exam" }).click(); const d = p.getByRole("dialog");
    await d.getByLabel("Why end before time is up?").fill("Every candidate present has submitted; the walkthrough ends the room."); await d.getByRole("button", { name: "End the exam" }).click();
    await p.getByRole("heading", { name: "Session report" }).waitFor({ timeout: 30_000 }); await p.getByText(/Absent: .*Tolu Bankole/).waitFor();
  });
  await step(p, "The session report as PDF and CSV", async () => {
    const pdfH = await fetchHead(p, `/api/v1/cbt/console/sittings/${sitM.id}/report.pdf`); const csv = await fetchHead(p, `/api/v1/cbt/console/sittings/${sitM.id}/report.csv`);
    console.log(`      PDF ${pdfH.status} ${pdfH.size} bytes · CSV: ${csv.head.split("\n").slice(0, 3).join(" | ")}`);
    if (!pdfH.head.startsWith("%PDF") || !/^seat,matric_number,name,state,answered/.test(csv.head)) throw new Error("the report files are not right");
  });
  await asStaff(ADE);
  const akr = (await body("/cbt/console/sittings")).items.find((x) => x.slot.course.code === HX.code && x.centre?.name === AKURE || (x.slot.course.code === HX.code && /Akure/.test(JSON.stringify(x.centre))));
  if (akr && akr.status !== "ENDED") await step(p, "Mrs Ade (coordinator) runs the Akure room: start with Eseosa missing, end it → Eseosa Absent", async () => {
    await p.goto(`${UNI}/staff/exam-day/${akr.id}`);
    if (await p.getByRole("button", { name: "Start the exam" }).count()) { await p.getByRole("button", { name: "Start the exam" }).click(); await p.getByRole("dialog").getByRole("button", { name: "Start now" }).click(); await p.getByText("Running").first().waitFor(); }
    await p.getByRole("button", { name: "End the exam" }).click(); const d = p.getByRole("dialog"); await d.getByLabel(/Why end before time is up\?|Note/).fill("Nobody came; the walkthrough ends the room.");
    await d.getByRole("button", { name: "End the exam" }).click(); await p.getByRole("heading", { name: "Session report" }).waitFor({ timeout: 30_000 }); await p.getByText(/Absent: .*Eseosa Edet/).waitFor();
  });
  await closeHalls();
});

// ================================================================== R · time up offline, the answers arriving afterwards (X-16b, CO-06b) on a second short test
// The first test (group Q) showed Time is up offline and the waiting report; its browser closed before it came back online, so the
// arrival is checked here on a 10-minute MTH 211 test exam at Lagos (set up through the API: the screens for that were checked above).
const LATE_EXAM = "Test – late sync";
await group("R", "Time up offline and the answers arriving afterwards (X-16b, CO-06b): a 10-minute MTH 211 test at Lagos; Tolu times up offline, the room ends with his answers waiting, they arrive", async () => {
  // MTH 211 while its test is still to come; once it has run, a fresh 10-minute test on CSC 205 starting 5 minutes after the exam day slot
  await asStaff(SEGUN);
  const todays = (await body("/cbt/console/sittings")).items;
  RC = ["MTH 211", "CSC 205"].find((c) => !todays.some((x) => x.slot.course.code === c && x.status === "ENDED"));
  if (!RC) { console.log("      (both test courses for this group ran today, MTH 211 and CSC 205: nobody is left to book on a fresh test)"); return; }
  await asStaff(KAYODE);
  const hs = (await slotsOf(HX.code)).filter(live).filter((x) => x.kind === "REGULAR").sort((x, y) => Date.parse(y.startsAt) - Date.parse(x.startsAt))[0];
  const { slot: sl } = await testSitting({ code: RC, title: LATE_EXAM, minutes: 10, objective: 3, theory: 0, startAt: Math.max(hs ? Date.parse(hs.endsAt) + 5 * 60_000 : 0, Date.now() + 10 * 60_000), centres: [LAGOS] });
  await step(s, `Tolu reads his ${RC} slip code on his Exams page`, async () => { codes[TOLU.matric] = await slipCodes(TOLU); if (!codes[TOLU.matric][RC]) throw new Error(`no ${RC} slip code`); });
  await asStaff(SEGUN);
  const sit = (await body("/cbt/console/sittings")).items.find((x) => x.slot.course.code === RC);
  if (sit.status === "ENDED") { console.log(`      (the ${RC} test already ran)`); return; }
  const con = await body(`/cbt/console/sittings/${sit.id}`);
  await step(p, `Mr Adeyemi opens the ${RC} test room's console`, async () => { await p.goto(`${UNI}/staff/exam-day/${sit.id}`); await p.getByRole("heading", { name: "Hall link" }).waitFor(); });
  const T = await hallComputer("hall late sync");
  { // Sign-in opens ODEL_CBT_SIGN_IN_OPENS_MINUTES (60) before the start: wait for it, as the candidate would
    const opens = Date.parse(sl.startsAt) - 60 * 60_000 + 20_000;
    if (Date.now() < opens) { console.log(`      waiting ${Math.ceil((opens - Date.now()) / 1000)} s for sign-in to open`); await T.h.waitForTimeout(opens - Date.now()); await T.h.reload(); }
  }
  await step(T.h, `The hall computer: Tolu signs in to the ${RC} test`, async () => {
    await T.h.goto(hallUrl(con.hallLink, con.seats.find((x) => x.fullName === TOLU.name).seat)); await hallSignIn(T.h, TOLU.matric, codes[TOLU.matric][RC]);
    await T.h.getByText("Waiting for the invigilator to start…").waitFor({ timeout: 30_000 });
  });
  { const w = Date.parse(sl.startsAt) - 30 * 60_000 - Date.now(); if (w > 0) { await p.bringToFront(); await idle(w + 5000, "until the room may start (30 minutes before its time)"); } }
  await step(p, "Console → Start the exam → Start now", async () => {
    await p.bringToFront(); await p.reload(); await p.getByRole("button", { name: "Start the exam" }).click(); await p.getByRole("dialog").getByRole("button", { name: "Start now" }).click(); await p.getByText("Running").first().waitFor();
    await T.h.getByRole("heading", { name: "Question 1" }).waitFor({ timeout: 30_000 });
  });
  await step(T.h, "Tolu answers 2 (saved on the server), loses the internet, answers the third and flags it", async () => {
    await T.h.bringToFront(); for (let i = 0; i < 2; i++) { await answerHere(T.h, { k: i }); await nextQ(T.h); }
    await T.h.getByText("All answers saved").waitFor({ timeout: 20_000 }); await T.c.setOffline(true);
    await answerHere(T.h, { k: 2 }); await T.h.getByRole("button", { name: "Flag for review" }).click(); await T.h.getByText(/Offline · \d+ saved here/).waitFor({ timeout: 20_000 });
  });
  await step(T.h, "X-16b · time is up while offline: Time is up · There is no internet, so your last n changes are kept safely on this computer…, with the receipt code", async () => {
    await T.h.getByRole("heading", { name: "Time is up" }).waitFor({ timeout: 12 * 60_000 }); await T.h.getByText(/There is no internet, so your last \d+ changes? (is|are) kept safely on this computer/).waitFor();
    await T.h.getByText(/CBT-[0-9A-Z]{4}-\d{4}/).first().waitFor();
  });
  await step(p, "CO-06b · End the exam → the report: Answers are waiting from 1 seat; the seat shows Answers to come", async () => {
    await p.bringToFront(); await p.reload(); await p.getByRole("button", { name: "End the exam" }).click(); const d = p.getByRole("dialog");
    await d.getByRole("textbox").fill("Time is up for the test sitting."); await d.getByRole("button", { name: "End the exam" }).click();
    await p.getByRole("heading", { name: "Session report" }).waitFor({ timeout: 30_000 }); await p.getByText(/[Aa]nswers? (is|are) waiting from 1 seat/).first().waitFor();
    await p.getByText("Answers to come").first().waitFor();
  });
  await step(T.h, "Back online → Exam submitted", async () => { await T.h.bringToFront(); await T.c.setOffline(false); await T.h.getByRole("heading", { name: "Exam submitted" }).waitFor({ timeout: 60_000 }); });
  await step(p, "The report turns to Every answer is on the server.; 3 answers stored once each", async () => {
    await p.bringToFront(); await until("the report to say every answer is on the server", async () => { await p.reload(); return p.getByText("Every answer is on the server.").isVisible({ timeout: 8000 }).catch(() => false); }, { timeout: 90_000, every: 5000 });
    const r = await body(`/cbt/console/sittings/${sit.id}/report`); console.log(`      ${r.sat} of ${r.expected} sat · ${r.submitted} submitted · ${r.answersOnServer} answers on the server`);
    const chk = await A(`/dev/cbt/load/check?slotId=${sl.id}`); console.log(`      dev check: ${JSON.stringify(chk.body)}`);
    if (r.answersOnServer !== 3) throw new Error(`${r.answersOnServer} answers on the server, 3 expected`);
  });
  await closeHalls();
});

// ================================================================== A · absentees and a make-up (QA 7)
await group("A", "Absentees and a make-up (XO-09c): Tolu Missed → Book a make-up → publish → Mrs Ade seats and confirms → his new slip", async () => {
  await asStaff(KAYODE);
  await step(p, "Exam timetable → Absentees: Tolu and Eseosa with Missed", async () => {
    await p.goto(`${UNI}/staff/exam-timetable?tab=absentees`); await p.getByRole("heading", { name: /Absent candidates \(\d+\)/ }).waitFor(); await p.getByText(TOLU.name).first().waitFor();
  });
  let mk = (await slotsOf("CSC 201")).filter(live).find((s) => s.kind === "MAKEUP");
  if (!mk) await step(p, "Tick Tolu → Book a make-up (tomorrow 10:00) → the make-up sitting is created", async () => {
    await p.locator("main li").filter({ hasText: "CSC 201" }).filter({ hasText: TOLU.name }).getByRole("checkbox").check(); /* his CSC 201 row (later test rooms add others) */ await p.getByRole("button", { name: "Book a make-up for 1" }).click();
    const panel = p.getByRole("dialog", { name: "Book a make-up sitting" }); await panel.getByLabel("Date", { exact: true }).fill(addDays(lagos().date, 1)); await panel.getByLabel("Starts").fill("10:00");
    await dialogOk(p, "Book a make-up"); await panel.getByRole("button", { name: "Book make-up" }).click(); await p.getByText(/Publish it from the timetable to tell them/).waitFor();
  });
  mk = (await slotsOf("CSC 201")).filter(live).find((s) => s.kind === "MAKEUP");
  if (mk.status === "DRAFT") await step(p, "Open the make-up sitting → Publish and tell students", async () => {
    await p.goto(`${UNI}/staff/exam-timetable/${mk.id}`); await p.getByText(/Make-up sitting/).first().waitFor(); await p.getByRole("button", { name: "Publish and tell students" }).click(); await p.getByText(/^Published ·/).first().waitFor();
  });
  await asStaff(ADE);
  const lag = (await body("/academic/centres")).items.find((c) => c.name === LAGOS);
  await step(p, "Mrs Ade seats the make-up and confirms → a new slip", async () => {
    await p.goto(`${UNI}/staff/exam-seats/${mk.id}/${lag.id}`); await p.getByText("Working computers").first().waitFor();
    const al = p.getByRole("button", { name: /^Allocate seats \(\d+\)$/ }); if (await al.count()) { await al.click(); await p.getByText(/seated in/).first().waitFor(); }
    const cf = p.getByRole("button", { name: "Confirm seats and send slips" }); if (await cf.count()) { await cf.click(); await p.getByRole("dialog").getByRole("button", { name: "Confirm and send" }).click(); await p.getByText(/Seats confirmed · \d+ slips? sent/).first().waitFor(); }
  });
  await step(s, "Tolu → Exams: CSC 201 Missed · make-up …, and the make-up row with a new slip code", async () => {
    const c = await slipCodes(TOLU); await expectText(/make-up/i); console.log(`      Tolu's rows: ${(await mainText(s)).match(/CSC 201[^]*?(?=CSC \d{3}|Exam slip)/g)?.slice(0, 3).join(" || ").slice(0, 400)}`);
    if (!c["CSC 201"]) throw new Error("no new slip code for the make-up");
  });
});

// ================================================================== M · marking and paper scores (QA 8)
await group("M", "Marking (XO-09, LX-01, LX-02) with the Remind cooldown; Dr Bello marks the theory without names and submits; Dr Ige's GST 201 paper scores (LX-03 … LX-04e)", async () => {
  await asStaff(KAYODE);
  const exam = await examOf("CSC 201");
  await step(p, "Mr Ojo → Marking: the cards and a row per exam", async () => {
    await p.goto(`${UNI}/staff/marking`); await p.getByRole("link", { name: /CSC 201/ }).first().waitFor();
    const m = await body("/exam/marking"); console.log(`      cards ${JSON.stringify(m.cards)}`); console.log(`      ${m.items.map((i) => `${i.course.code} ${i.theoryLabel ?? i.paperLabel ?? ""} ${i.statusLabel} remind ${i.canRemind}`).join(" · ")}`);
  });
  await step(p, "Remind the lecturer → Dr Funmi Bello reminded; twice within the hour → … was reminded less than an hour ago", async () => {
    // CSC 201 until its marking is done (a later run): then any exam that still waits on a lecturer
    const items = (await body("/exam/marking")).items; const it = items.find((i) => i.course.code === "CSC 201" && i.canRemind) ?? items.find((i) => i.canRemind);
    if (!it) { console.log("      (no exam waits on a lecturer now: Remind shows on none, as designed)"); return; }
    const row = p.getByRole("row").filter({ hasText: it.course.code }); const btn = row.getByRole("button", { name: "Remind" });
    if (!(await btn.count())) throw new Error(`no Remind on the ${it.course.code} row`);
    await btn.click(); await row.getByText(/reminded/).waitFor(); console.log(`      first: ${await row.getByText(/reminded/).first().innerText()}`);
    await p.reload(); await row.getByRole("button", { name: "Remind" }).click(); await row.getByText(/reminded less than an hour ago/).waitFor();
  }, { allow: [429] });
  await asStaff(BELLO);
  await step(p, "LX-01 · Dr Bello → Marking → CSC 201: per theory question answered, marked and average", async () => {
    await p.goto(`${UNI}/staff/marking/${exam.id}`); await p.getByRole("table", { name: "Theory questions" }).waitFor();
  });
  const mk = await body(`/exam/exams/${exam.id}/marking`);
  for (const q of mk.theory.questions.filter((x) => x.answered > x.marked)) {
    await step(p, `LX-02 · ${q.label}: Start marking → Candidate C-… (names are hidden), the guide with a box per point; a point above its marks turns red; Save and next script`, async () => {
      await p.goto(`${UNI}/staff/marking/${exam.id}/questions/${q.questionId}`); await p.getByText(/Candidate C-\d+/).first().waitFor(); await p.getByText("Names are hidden until marking is complete").waitFor();
      const boxes = p.locator('aside input[inputmode="decimal"]'); const k = await boxes.count();
      const labels = await boxes.evaluateAll((els) => els.map((e) => e.getAttribute("aria-label")));
      await boxes.first().fill("99"); const red = await boxes.first().evaluate((e) => e.className.includes("danger")); if (!red) throw new Error("a point above its marks is not red");
      for (let i = 0; i < k; i++) { const max = Number(labels[i].match(/out of ([\d.]+)/)[1]); await boxes.nth(i).fill(String(Math.max(0, max - 1))); }
      await p.getByLabel("Private comment (markers only)").fill("Clear method; one step not justified.");
      await p.getByRole("button", { name: "Save and next script" }).click(); await p.getByText(/is marked|saved/i).first().waitFor();
    });
  }
  await step(p, "Submit scores → marking complete; names show from now on; Mr Ojo is told", async () => {
    await p.goto(`${UNI}/staff/marking/${exam.id}`); const b = p.getByRole("button", { name: "Submit scores" });
    if (await b.count() && !(await b.isDisabled())) { const t0 = Date.now(); await b.click(); await p.getByRole("dialog").getByRole("button", { name: /Submit/ }).click(); await p.getByText("Marking complete").first().waitFor();
      const m = await waitEmail(KAYODE.email, t0, () => true, { settled: true }).catch(() => null); console.log(`      Mr Ojo: ${m ? `"${m.subject}" (${m.status})` : "no email yet"}`); }
    else await p.getByText("Marking complete").first().waitFor();
    console.log(`      namesShown ${(await body(`/exam/exams/${exam.id}/marking`)).namesShown}`);
  });
  await asStaff(IGE);
  const gst = await examOf("GST 201");
  await step(p, "LX-03 · Dr Ige → Marking → GST 201 → Upload paper scores → Download the sheet (registered students)", async () => {
    await p.goto(`${UNI}/staff/marking/${gst.id}`); await p.getByRole("link", { name: "Upload paper scores" }).click(); await p.waitForURL(/\/scores$/);
    const sh = await fetchHead(p, `/api/v1/exam/exams/${gst.id}/score-sheet.csv`); console.log(`      sheet: ${sh.head.trim().split("\n").join(" | ")}`); if (!/^matric_number,full_name,centre,score/.test(sh.head)) throw new Error("not the sheet");
  });
  await step(p, "Upload: Adeola 74, Tolu ABS, a matric not registered (Chidinma), Eseosa left out → Rows with errors: Score is above 70 · Not registered for GST 201 this semester; 1 registered student has no score", async () => {
    await p.locator('input[type="file"]').setInputFiles(csvFile("gst201-scores.csv", ["matric_number,full_name,centre,score", `${STU.matric},Adeola Okafor,Lagos (Ikeja),74`, `${TOLU.matric},Tolu Bankole,Lagos (Ikeja),ABS`, `${CHI.matric},Chidinma Suleiman,Akure,55`]));
    await p.getByRole("heading", { name: /Rows with errors \(2\)/ }).waitFor(); await p.getByText(/Score is above 70/).waitFor(); await p.getByText(/Not registered for GST 201 this semester/).waitFor();
    await p.getByRole("heading", { name: /registered students? (has|have) no score/ }).waitFor();
  });
  await step(p, "LX-04d · Fix Adeola's row (68) → ready; Skip Chidinma's row", async () => {
    const r = p.getByRole("listitem").filter({ hasText: STU.matric }).first(); await r.getByRole("button", { name: "Fix" }).click(); await r.getByLabel("Score / 70").fill("68"); await r.getByRole("button", { name: "Check again" }).click();
    await p.getByRole("heading", { name: /Rows with errors \(1\)/ }).waitFor(); await p.getByRole("listitem").filter({ hasText: CHI.matric }).getByRole("button", { name: "Skip" }).click();
    await p.getByRole("heading", { name: /Rows with errors/ }).waitFor({ state: "hidden" });
  });
  await step(p, "LX-04c · Registered but missing: Add n scores stays off until Eseosa has a decision → Absent (0); Add → n scores added · n absent", async () => {
    const add = p.getByRole("button", { name: /^Add \d+ scores?$/ }); if (!(await add.isDisabled())) throw new Error("Add is on with a student undecided");
    await pickOption(p, `Decision for ${ESE.name}`, /^Absent \(0\)$/); await p.getByText("Absent", { exact: true }).first().waitFor();
    await add.click(); await p.getByText(/\d+ scores? added/).first().waitFor(); console.log(`      ${await p.getByText(/\d+ scores? added/).first().innerText()}`);
  });
});

// ================================================================== P · phone and tablet sizes (QA 9)
await group("P", "Phone (390×844) and tablet (768×1024) sizes for the staff pages: no sideways scroll, tables as cards, dialogs fit with their buttons", async () => {
  await asStaff(KAYODE);
  const bank = await bankOf("CSC 201"); const exam = await examOf("CSC 201"); const main = (await slotsOf("CSC 201")).filter(live).find((s) => s.kind === "REGULAR");
  for (const [w, hgt] of [[390, 844], [768, 1024]]) {
    await p.setViewportSize({ width: w, height: hgt });
    for (const [path, name] of [["/staff/question-banks", "Question banks"], [`/staff/question-banks/${bank.bankId}`, "CSC 201 bank"], [`/staff/exams/${exam.id}`, "CSC 201 exam"], ["/staff/exam-timetable", "Exam timetable"], [`/staff/exam-timetable/${main.id}`, "CSC 201 sitting"], ["/staff/exam-day", "Exam day"], ["/staff/marking", "Marking"]])
      await step(p, `${w}×${hgt} · ${name}`, async () => { await p.goto(`${UNI}${path}`); await noSideways(p); });
    await step(p, `${w}×${hgt} · the Schedule a sitting sheet fits with its buttons`, async () => {
      await p.goto(`${UNI}/staff/exam-timetable`); await p.getByRole("button", { name: "Schedule a sitting" }).click(); await dialogOk(p, `Schedule a sitting ${w}`); await p.keyboard.press("Escape");
    });
  }
  await desk();
  await asStaff(SEGUN);
  const sitM = (await body("/cbt/console/sittings")).items.find((x) => x.slot.course.code === "CSC 201");
  for (const [w, hgt] of [[390, 844], [768, 1024]]) {
    await p.setViewportSize({ width: w, height: hgt });
    if (sitM) await step(p, `${w}×${hgt} · the console and its seats wrap`, async () => { await p.goto(`${UNI}/staff/exam-day/${sitM.id}`); await noSideways(p); });
  }
  await desk();
});

// ================================================================== K · clean up
await group("K", "Clean up: every test sitting still to come is cancelled (the CSC 209 tomorrow, the make-up); ended rooms stay; the main CSC 201 exam and results stay for B6", async () => {
  await asStaff(KAYODE);
  const left = [...(await slotsOf("CSC 209")), ...(await slotsOf("GST 201")), ...(await slotsOf("CSC 201")).filter((s) => s.kind === "MAKEUP")].filter((s) => live(s) && s.submitted === 0 && Date.parse(s.startsAt) > Date.now());
  for (const sl of left) await step(p, `Cancel ${sl.course.code} ${sl.kind === "MAKEUP" ? "make-up" : "test"} sitting ${sl.label}`, async () => {
    await p.goto(`${UNI}/staff/exam-timetable/${sl.id}`); await p.getByRole("button", { name: "Cancel sitting" }).click(); await p.getByRole("dialog").getByRole("button", { name: "Cancel sitting" }).click(); await p.waitForURL(/done=Sitting/);
  });
  // A test room nobody came to (Eseosa's CSC 209 at Akure) is started and ended by its coordinator, so he is marked absent and nothing is left open.
  await asStaff(ADE);
  for (const x of ((await body("/cbt/console/sittings")).items ?? []).filter((y) => ["CSC 209", "MTH 211"].includes(y.slot.course.code) && y.status !== "ENDED" && Date.parse(y.slot.startsAt) < Date.now()))
    await step(p, `End the ${x.slot.course.code} test room nobody came to (${JSON.stringify(x.centre?.name ?? x.centre)})`, async () => {
      await p.goto(`${UNI}/staff/exam-day/${x.id}`);
      if (await p.getByRole("button", { name: "Start the exam" }).count()) { await p.getByRole("button", { name: "Start the exam" }).click(); await p.getByRole("dialog").getByRole("button", { name: "Start now" }).click(); await p.getByText("Running").first().waitFor(); }
      await p.getByRole("button", { name: "End the exam" }).click(); const d = p.getByRole("dialog"); await d.getByRole("textbox").fill("Test sitting: nobody came; ended in the clean-up.");
      await d.getByRole("button", { name: "End the exam" }).click(); await p.getByRole("heading", { name: "Session report" }).waitFor({ timeout: 30_000 });
    });
  await asStaff(KAYODE);
  await step(p, "What stays: the CSC 201 exam (marked) with its ended rooms; the GST 201 paper exam with its scores", async () => {
    await p.goto(`${UNI}/staff/exam-timetable`); console.log(`      ${(await body("/cbt/slots")).items.map((s) => `${s.course.code} ${s.kind} ${s.label} ${s.status}`).join(" · ")}`);
  });
});

// ================================================================== Z · probe (state only, read-only)
await group("Z", "Probe: what Wesley has now", async () => {
  await asStaff(ADMIN);
  await step(p, "probe", async () => {
    const show = (k, v) => console.log(`      ${k}: ${JSON.stringify(v).slice(0, 1800)}`);
    for (const m of ["WU/ODL/24/0153", "WU/ODL/24/8501", "WU/ODL/24/0009", "WU/ODL/24/0003"]) {
      const s1 = ((await apiGet(p, `/api/v1/students?q=${encodeURIComponent(m)}`)).body.items ?? [])[0];
      if (!s1) { show(m, "none"); continue; }
      const r = (await apiGet(p, `/api/v1/registration/students/${s1.id}`)).body;
      show(m, [s1.id, s1.fullName ?? s1.firstName, s1.status, s1.centre?.name ?? s1.centreName, s1.email, r?.registration?.status, (r?.registration?.courses ?? []).map((c) => c.code ?? c.course?.code)]);
    }
    const reg2 = (await apiGet(p, "/api/v1/registration/report?centreId=e8954e25-41b6-4fbf-9bfb-9f310c9485c0&size=50")).body;
    show("reg Akure", { total: reg2.total, items: (reg2.items ?? []).filter((x) => x.status !== "NOT_STARTED").slice(0, 12).map((x) => [x.matricNumber ?? x.student?.matricNumber, x.fullName ?? x.student?.fullName, x.status]) });
  });
});

// ================================================================== end of groups
await browser.close();
const passed = results.filter((r) => r.ok).length;
console.log(`\nRun ${RUN}. ${passed} of ${results.length} steps passed.`);
process.exit(passed === results.length ? 0 : 1);
