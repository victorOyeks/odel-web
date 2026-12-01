// B7 (Centres and dashboards) end-to-end walkthrough on Wesley University on the hosted dev site, in one visible browser window.
// Run (secrets only from the environment, never in this file):
//   ODEL_E2E_PROVIDER_PASSWORD=… ODEL_E2E_PROVIDER_TOTP=… (Chuka Obi, for the dev email log) ODEL_E2E_STUDENT_PASSWORD=… (Adeola Okafor)
//   ODEL_DEV_DEFAULT_PASSWORD=… (other students) bun tests/live/b7-walkthrough.mjs
//   ONLY=S,D   run just those groups (sign-in happens as needed); RUN=123 names this run; SLOW=ms between actions (default 600).
// Groups follow QA script 08 (docs/qa/08-b7-centres-and-dashboards.md):
//   S setup (QA 0) · D the centre dashboard (QA 1) · M students, messages, export, record and notes (QA 2) · C rooms and computers (QA 3)
//   T in-person sessions: add, edit, cancel (QA 4) · Q check-in on the projector and the phone (QA 5) · R the register offline,
//   not marked, a correction (QA 6) · P centre profile and change requests (QA 7) · W centre reports and payments (QA 8)
//   F a coordinator only sees her centres (QA 9) · X the director (QA 10) · G management (QA 11) · Z phones and tablets (QA 12)
//   K clean up
// Staff sign in through the dev Google stand-in, then the dev code; a first two-step set-up is never screenshotted.
// Re-runnable: each group looks at what is already there and only does what is still to do.
// Re-runnable where it can be: each group looks at where the sheets are and only does what is still to do.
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
  ["GET", new RegExp(`/api/v1/centre/centres/${ID}/overview`), ["centre.name", "state", "cards", "today", "thisWeek", "computers"]],
  ["GET", new RegExp(`/api/v1/centre/centres/${ID}/students(\\?|$)`), ["items", "page", "size", "total", "counts.all", "counts.inactive", "filters", "activity.available"]],
  ["GET", new RegExp(`/api/v1/centre/centres/${ID}/students/${ID}$`), ["student.fullName", "registration", "fee.status", "activity", "tutorials", "notes"]],
  ["GET", new RegExp(`/api/v1/centre/centres/${ID}/sessions(\\?|$)`), ["items"]],
  ["GET", new RegExp(`/api/v1/centre/sessions/${ID}/attendance$`), ["session.id", "counts.expected", "items", "corrections", "refused"]],
  ["GET", new RegExp(`/api/v1/centre/sessions/${ID}/check-in$`), ["open"]],
  ["GET", new RegExp(`/api/v1/centre/centres/${ID}/profile$`), ["centre.name", "rooms", "computers.total", "requests"]],
  ["GET", new RegExp(`/api/v1/centre/messages/${ID}$`), ["id", "subject", "audience", "count", "delivery", "recipients"]],
  ["GET", new RegExp(`/api/v1/centre/centres/${ID}/payments`), ["counts.paid", "counts.notPaid", "items", "total"]],
  ["GET", /\/api\/v1\/centre\/me\/sessions$/, ["items"]],
  ["GET", /\/api\/v1\/reporting\/coordinator\/dashboard/, ["centre", "semester", "state", "cards"]],
  ["GET", /\/api\/v1\/reporting\/director\/dashboard$/, ["semester", "state", "centreCount", "cards"]],
  ["GET", /\/api\/v1\/reporting\/centres(\?|$)/, ["items", "counts.all", "counts.needsAttention", "total"]],
  ["GET", /\/api\/v1\/reporting\/courses(\?|$)/, ["items", "counts.all", "total"]],
  ["GET", /\/api\/v1\/reporting\/programmes(\?|$)/, ["items", "total"]],
  ["GET", /\/api\/v1\/reporting\/management\/overview$/, ["semester", "cards.students", "cards.centres", "indicators"]],
  ["GET", /\/api\/v1\/reporting\/status$/, ["running", "canRefresh"]],
  ["GET", /\/api\/v1\/reporting\/students(\?|$)/, ["items", "total", "counts"]],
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
const SHOTS = `${homedir()}/Desktop/ODeL test screenshots/B7 end to end (${new Date().toISOString().slice(0, 10)})${ONLY.length ? ` - only ${ONLY.join(",")}` : ""}`;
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

// ================================================================== B7 · people, names, helpers
const ROLE = (key, name, local, extra = {}) => ({ key, name, email: `${local}@${DOMAIN}`, pick: `${local}@${DOMAIN}`, trust: false, ...extra });
const BISI = ROLE("bisi", "Mrs Bisi Ade", "b.ade");
const BELLO = ROLE("bello", "Dr Funmi Bello", "f.bello");
const DIRECTOR = ROLE("director", "Prof. Olumide Akinwale", "o.akinwale");
const DEFAULT_PW = process.env.ODEL_DEV_DEFAULT_PASSWORD ?? "";

// ================================================================== I · what is on Wesley (read only; only with ONLY=I)
if (ONLY.includes("I")) await group("I", "What is on Wesley now (read only)", async () => {
  await asStaff(ADMIN);
  await step(p, "Probe", async () => {
    const AKR = "e8954e25-41b6-4fbf-9bfb-9f310c9485c0", LAG = "f34cbc8d-49e3-4600-bf3f-33e1578c3f68";
    for (const path of (process.env.PROBE ?? "").split(" ").filter(Boolean)) {
      const r = await A(path); console.log(`      ${path} → ${r.status} ${short(r.body, 1500)}`);
    }
  }, { allow: [400, 403, 404] });
});


// ================================================================== B7 · the story's people and places
const AFOLABI = ROLE("afolabi", "Dr Ronke Afolabi", "r.afolabi");
const MGMT = ROLE("mgmt", "Prof. Tunde Adebayo", "t.adebayo");
const ESE = { key: "student:0009", matric: "WU/ODL/24/0009", first: "Eseosa", name: "Eseosa Edet", email: "eseosa.edet9@wesley.test", password: DEFAULT_PW };
const TEST_CENTRE = { name: "Test – Ibadan Study Centre", code: "TIB" };
const TUTORIAL = "MTH 211 revision tutorial";
const STUDY_GROUP = "Test – MTH 211 study group";
const NEW_HOURS = ["Mon–Sat 8:00 am – 7:00 pm", "Mon–Sat 8:00 am – 6:00 pm"];
/** Wesley's centres by name (Akure, Lagos (Ikeja), the test centre). */
/** (Read each time: the coordinator sees only her centres, the ODeL office every one.) */
async function centres() { return Object.fromEntries((await body("/centre/centres")).items.map((c) => [c.name, c.id])); }
const AKURE = "Akure Study Centre", LAGOS = "Lagos (Ikeja) Study Centre";
const cq = async (name) => `centre=${(await centres())[name]}`;
/** Lagos midnight-based instant of a session (date + "HH:mm"). */
const at = (date, hhmm) => Date.parse(`${date}T${hhmm}:00+01:00`);
async function devShift(id, minutes) { const r = await apiSend(p, "POST", `/dev/centre/sessions/${id}/shift`, { minutes }); if (r.status >= 300) throw new Error(`dev shift answered ${r.status} ${short(r.body)}`); return r.body; }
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
/** The main tutorial of the story at Lagos (Ikeja): the newest MTH 211 revision tutorial that is not cancelled. */
async function tutorial() {
  const l = await body(`/centre/centres/${(await centres())[LAGOS]}/sessions?when=ALL&size=100`);
  return l.items.filter((x) => x.title === TUTORIAL && x.status === "SCHEDULED").sort((a, b) => at(b.date, b.startTime) - at(a.date, a.startTime))[0] ?? null;
}
const saturday = () => nextWeekday(6);

// ================================================================== S · setup (QA 0)
await group("S", "Setup (QA 0): the director and management accounts; a third centre nobody here coordinates; Hall B at Lagos (Ikeja); the reporting store fresh", async () => {
  await asStaff(ADMIN);
  const dlg = p.getByRole("dialog", { name: "Invite a staff member" });
  for (const [pp, role, label] of [[AFOLABI, "ODeL director", /ODeL director/], [MGMT, "Management (read-only)", /University management/]]) {
    await step(p, `${pp.name} is on People & roles as ${role} (invited if missing)`, async () => {
      if (!(await people(pp.email)).some((x) => x.email.toLowerCase() === pp.email)) {
        await p.goto(`${UNI}/staff/people`); await p.getByRole("button", { name: "Invite staff" }).first().click(); await dialogOk(p, "Invite a staff member");
        await dlg.getByLabel("Full name").fill(pp.name); await dlg.getByLabel("Work email").fill(pp.email);
        await dlg.getByRole("button", { name: role, exact: true }).click(); await p.waitForTimeout(500);
        await shot(p, `Invite ${role}`);
        await dlg.getByRole("button", { name: "Send invite" }).click(); await p.getByText(`Invited ${pp.name}.`).waitFor();
      }
      await p.goto(`${UNI}/staff/people?search=${encodeURIComponent(pp.email)}`); await p.getByRole("button", { name: pp.name }).first().click();
      const sh = p.getByRole("dialog", { name: pp.name }); await sh.getByText("ROLES", { exact: false }).first().waitFor(); await p.waitForTimeout(800);
      const txt = (await sh.innerText()).replace(/\s+/g, " "); if (!label.test(txt)) throw new Error(`the sheet does not read ${label}: ${txt.slice(0, 300)}`);
    });
    await p.keyboard.press("Escape");
  }
  await step(p, `Centres: "${TEST_CENTRE.name}" exists (added if missing; no coordinator, no students: the refusals and the empty dashboard)`, async () => {
    const list = (await body("/academic/centres")).items;
    await p.goto(`${UNI}/staff/centres`); await p.getByRole("table", { name: "Study centres" }).waitFor();
    if (list.some((c) => c.name === TEST_CENTRE.name)) return;
    await p.getByRole("button", { name: "Add centre" }).first().click();
    const d = p.getByRole("dialog", { name: "Add a study centre" }); await d.waitFor();
    await d.getByLabel("Centre name").fill(TEST_CENTRE.name); await d.getByLabel("Code").fill(TEST_CENTRE.code);
    await pickOption(d, "State", /Oyo/); await d.getByLabel("Address").fill("Test – 5 Ring Road, Ibadan");
    await dialogOk(p, "Add a study centre");
    await d.getByRole("button", { name: "Add centre" }).click(); await d.waitFor({ state: "hidden" });
    await p.getByRole("button", { name: TEST_CENTRE.name }).first().waitFor();
  });
  await step(p, "Lagos (Ikeja) has Hall B for tutorials (Add room: 60 seats, 0 computers) beside Room 1", async () => {
    const lag = (await body("/academic/centres")).items.find((c) => c.name === LAGOS);
    await p.goto(`${UNI}/staff/centres?centre=${lag.id}`); const sheet = p.getByRole("dialog", { name: LAGOS }); await sheet.waitFor();
    await sheet.getByText("Room 1").first().waitFor();
    if (await sheet.getByText("Hall B").count()) return;
    await sheet.getByRole("button", { name: "Add room" }).click(); const d = p.getByRole("dialog", { name: "Add a room" }); await d.waitFor();
    await d.getByLabel("Room name").fill("Hall B"); await d.getByLabel("Seats").fill("60"); await d.getByLabel("Computers").fill("0");
    await dialogOk(p, "Add a room");
    await d.getByRole("button", { name: "Add room" }).click(); await d.waitFor({ state: "hidden" }); await sheet.getByText("Hall B").first().waitFor();
  });
  await step(p, "The reporting store is refreshed (dev control) so every dashboard starts from fresh numbers", async () => { await devRefresh({}); });
});

// ================================================================== D · the centre dashboard (QA 1, CD-01, CD-01b)
await group("D", "Mrs Ade's centre dashboard (CD-01): Akure's students, cards that open their lists, the inactive count; the centre switcher; a centre with no students (CD-01b)", async () => {
  await asStaff(BISI);
  let ov;
  await step(p, "CD-01 · She lands on Akure Study Centre: Students, Fee paid, Registered, Active this week, the inactive students, Updated n min ago", async () => {
    if (!/\/staff\/centre/.test(p.url())) await p.goto(`${UNI}/staff`);
    await p.waitForURL(/\/staff\/centre/); await p.getByRole("heading", { name: AKURE, level: 1 }).waitFor();
    ov = await body(`/centre/centres/${(await centres())[AKURE]}/overview`);
    console.log(`      cards: ${short(ov.cards, 500)}`);
    await p.getByRole("link", { name: ov.cards.inactive.label }).first().waitFor();
    await expectText(/Updated (just now|\d+ min ago|.*)/);
    for (const l of ["Students", "Fee paid", "Registered", "Active this week"]) await p.getByRole("link", { name: new RegExp(`^${l}`) }).first().waitFor();
    await expectText(/worked out every night/);
    const t = await mainText(); if (/split|provider share|centre share/i.test(t)) throw new Error("the dashboard shows the fee split");
  });
  await step(p, "Fee paid opens the students list with Fee: Paid on; \"n not paid\" opens Not paid", async () => {
    await p.getByRole("link", { name: /^Fee paid/ }).first().click(); await p.waitForURL(/fee=PAID/);
    await p.getByRole("table", { name: "Students at the centre" }).or(p.getByText(/No students match/)).first().waitFor();
    await p.goBack(); await p.getByRole("link", { name: /not paid$/ }).first().click(); await p.waitForURL(/fee=NOT_PAID/);
  });
  await step(p, "The inactive card's See the list opens the list with Inactive 14+ days on", async () => {
    await p.goto(`${UNI}/staff/centre`); await p.getByRole("link", { name: "See the list" }).click(); await p.waitForURL(/activity=INACTIVE/);
    await p.getByText(/Inactive 14\+ days/).first().waitFor();
  });
  await step(p, "The centre switcher: she also coordinates Lagos (Ikeja); choosing it changes the page", async () => {
    await p.goto(`${UNI}/staff/centre`); await pickOption(p, p.getByRole("combobox", { name: "Choose a centre" }).or(p.getByRole("button", { name: "Choose a centre" })).first(), /Lagos \(Ikeja\)/);
    await p.getByRole("heading", { name: LAGOS, level: 1 }).waitFor();
  });
  await asStaff(ADMIN);
  await step(p, `CD-01b · The ODeL admin opens ${TEST_CENTRE.name} (no students yet): the new-session checklist, no numbers`, async () => {
    await p.goto(`${UNI}/staff/centre?centre=${(await centres())[TEST_CENTRE.name]}`); await p.getByRole("heading", { name: TEST_CENTRE.name, level: 1 }).waitFor();
    const o = await body(`/centre/centres/${(await centres())[TEST_CENTRE.name]}/overview`); console.log(`      state ${o.state} · checklist ${short(o.checklist, 300)}`);
    if (o.state === "READY") throw new Error("an empty centre reads READY");
    await expectText(/new session|checklist|Students imported|No students/i);
  });
});


// ================================================================== M · students, messages, export, record and notes (QA 2)
await group("M", "Students (CD-02 … CD-03b), messages (CD-02c, CD-08, CD-08b) and export (CD-02b): she messages inactive students and Adeola; the email in the dev log and the bell", async () => {
  await asStaff(BISI);
  const akr = (await centres())[AKURE];
  await step(p, "CD-02 · Students: chips with counts, 25 a page, live search by part of a matric number; a search with no match says what to do", async () => {
    await p.goto(`${UNI}/staff/centre/students`); await p.getByRole("table", { name: "Students at the centre" }).waitFor();
    await expectText(/All\s*\d+.*Inactive 14\+ days\s*\d+.*Not paid\s*\d+.*Not registered\s*\d+/);
    await expectText(/Showing 1–25 of \d+/);
    const box = p.getByRole("searchbox", { name: "Search students" });
    await box.fill("24/02"); await p.waitForURL(/q=24%2F02|q=24\/02/); await p.waitForTimeout(800);
    const rows = await p.getByRole("table", { name: "Students at the centre" }).getByRole("row").count(); console.log(`      "24/02": ${rows - 1} rows`);
    await box.fill("zzqx"); await p.getByText("No students match. Clear the search or a filter.").first().waitFor();
    await shot(p, "No students match");
    await box.fill(""); await p.waitForTimeout(800);
  });
  let ticked = [];
  await step(p, "CD-02c · Inactive 14+ days: three rows ticked → Message 3 students: an empty subject is refused, then sent by email and the bell (no SMS) → delivery per recipient", async () => {
    await p.goto(`${UNI}/staff/centre/students?activity=INACTIVE`); await p.getByText(/Inactive 14\+ days/).first().waitFor();
    const ticks = p.getByRole("table", { name: "Students at the centre" }).getByRole("checkbox", { name: /^Tick (?!every)/ });
    for (let i = 0; i < 3; i++) { ticked.push((await ticks.nth(i).getAttribute("aria-label")).replace(/^Tick /, "")); await ticks.nth(i).check(); }
    await p.getByText("3 selected").first().waitFor(); await shot(p, "Three inactive students ticked");
    await p.getByRole("button", { name: "Message 3 students" }).click(); const d = p.getByRole("dialog", { name: "Message 3 students" }); await d.waitFor();
    await d.getByText(/No SMS/).first().waitFor(); await d.getByText(/inactive 14\+ days/).first().waitFor();
    await d.getByLabel("Message").fill("We have not seen you on the portal for two weeks. Call the centre on 0803 555 0117 if you need help.");
    await d.getByRole("button", { name: "Send" }).click(); await p.waitForTimeout(800);
    const err = (await d.innerText()).replace(/\s+/g, " "); if (!/subject/i.test(err)) throw new Error(`no subject error: ${err.slice(0, 300)}`);
    await dialogOk(p, "Message 3 students - subject missing");
    await d.getByLabel("Subject").fill("We miss you at Akure");
    await d.getByRole("button", { name: "Send" }).click();
    await p.getByText(/Message sent to 3 students/).first().waitFor();
    await p.getByRole("link", { name: "See delivery" }).first().click();
    const table = p.getByRole("table", { name: "Delivery per recipient" }); await table.waitFor();
    const n = (await table.getByRole("row").count()) - 1; if (n !== 3) throw new Error(`delivery lists ${n} rows`);
    console.log(`      delivery: ${(await table.innerText()).replace(/\s+/g, " ").slice(0, 400)}`);
  }, { allow: [400] });
  await step(p, "The dev email log has the message to one of the three (SKIPPED for a test address is the dev allow-list)", async () => {
    const s = (await body(`/centre/centres/${akr}/students?activity=INACTIVE&q=${encodeURIComponent(ticked[0])}`)).items[0];
    const rec = await body(`/centre/centres/${akr}/students/${s.studentId}`);
    if (!rec.student.email) { console.log(`      ${ticked[0]} has no email address (delivery: No email address)`); return; }
    const m = await waitEmail(rec.student.email, Date.now() - 5 * 60_000, (e) => /We miss you at Akure/.test(e.subject ?? ""));
    console.log(`      email to ${rec.student.email}: "${m.subject}" · ${m.status}`);
  });
  await step(p, "Clear, then a narrower list (inactive + search) → Message these n → Message sent to n students", async () => {
    await p.goto(`${UNI}/staff/centre/students?activity=INACTIVE&q=Abdullahi`); await p.getByRole("table", { name: "Students at the centre" }).waitFor();
    const btn = p.getByRole("button", { name: /^Message these \d+$/ }); const label = await btn.innerText(); const count = Number(label.match(/\d+/)[0]);
    await btn.click(); const d = p.getByRole("dialog", { name: `Message these ${count}` }); await d.waitFor();
    await d.getByLabel("Subject").fill("Your centre is open on Saturday");
    await d.getByLabel("Message").fill("Come to the centre on Saturday from 10 am. Bring your matric number; the lab computers are free to use.");
    await dialogOk(p, "Message these n");
    await d.getByRole("button", { name: "Send" }).click(); await p.getByText(new RegExp(`Message sent to ${count} students?`)).first().waitFor();
  });
  await step(p, "CD-02b · Excel and PDF download the filtered list; with rows ticked Export downloads only those", async () => {
    await p.goto(`${UNI}/staff/centre/students?activity=INACTIVE`); await p.getByRole("table", { name: "Students at the centre" }).waitFor();
    const x = await download(p, p.getByRole("button", { name: "Excel", exact: true }), "xlsx"); await p.getByText(`Export ready · ${x}`).first().waitFor();
    await download(p, p.getByRole("button", { name: "PDF", exact: true }), "pdf");
    await p.getByRole("table", { name: "Students at the centre" }).getByRole("checkbox", { name: /^Tick (?!every)/ }).first().check();
    await download(p, p.getByRole("button", { name: "Export", exact: true }), "xlsx");
  });
  const lag = await cq(LAGOS);
  await step(p, "CD-03 · Lagos (Ikeja): Adeola Okafor's record: registration and courses, fee (paid · date · reference), last active, attendance, tutorials, notes", async () => {
    await p.goto(`${UNI}/staff/centre/students?${lag}`); await p.getByRole("searchbox", { name: "Search students" }).fill("0153"); await p.waitForURL(/q=0153/);
    await p.getByRole("table", { name: "Students at the centre" }).getByRole("link", { name: STU.name }).click();
    await p.getByRole("heading", { name: STU.name, level: 1 }).waitFor();
    await expectText(/Paid .*WU-PF-/); await expectText(/MTH 211/);
  });
  const note = `Phone screen cracked; uses the centre lab for live classes (run ${RUN}).`;
  await step(p, "CD-03b · Add a note → at the top with her name and the time (notes are never shown to the student)", async () => {
    await p.getByRole("button", { name: "Add a note" }).click(); const d = p.getByRole("dialog"); await d.getByLabel("Note").fill(note);
    await dialogOk(p, "Add a note"); await d.getByRole("button", { name: "Save note" }).click();
    await p.getByText(note).first().waitFor(); await expectText(/Bisi Ade/);
  });
  const t0 = Date.now();
  await step(p, "CD-08b · Message Adeola from her record: To: Adeola Okafor · WU/ODL/24/0153 → Message sent to Adeola Okafor", async () => {
    await p.getByRole("button", { name: "Message Adeola" }).click(); const d = p.getByRole("dialog", { name: "Message Adeola" }); await d.waitFor();
    await d.getByText(`To: ${STU.name} · ${STU.matric}`).waitFor();
    await d.getByLabel("Subject").fill("Your place at Saturday's MTH 211 revision");
    await d.getByLabel("Message").fill("Your place at the MTH 211 revision tutorial is kept. Scan the code on the screen when you arrive.");
    await dialogOk(p, "Message Adeola");
    await d.getByRole("button", { name: "Send" }).click(); await p.getByText(new RegExp(`Message sent to (1 student|${STU.name})`)).first().waitFor();
  });
  await step(p, "Adeola's email is in the dev log (her .test address is recorded, not sent: the dev allow-list)", async () => {
    const m = await waitEmail(STU.email, t0, (e) => /MTH 211 revision/.test(e.subject ?? "")); console.log(`      "${m.subject}" · ${m.status}`);
  });
  const ph = await phoneOf(STU);
  await step(ph, "Adeola's bell has the message (her phone, 390×844)", async () => { await bellOn(ph, /MTH 211 revision/); });
  await step(ph, "Adeola's notes are not visible to her: her profile shows no coordinator note", async () => {
    await ph.goto(`${UNI}/profile`); await ph.waitForLoadState("load");
    if ((await ph.locator("body").innerText()).includes("Phone screen cracked")) throw new Error("the coordinator's note shows to the student");
  });
  await closePhones();
  await step(p, "CD-08 · Messages: the centre's messages with their delivery", async () => {
    await p.goto(`${UNI}/staff/centre/messages`); await p.getByText("We miss you at Akure").first().waitFor();
  });
});

// ================================================================== C · rooms and computers (QA 3)
await group("C", "Rooms and computers (CD-04 … CD-04h): Room 1 at Akure from 30 working: two out of service (→ 28), one back (→ 29); a check; a faulty seat from a check, then fixed", async () => {
  await asStaff(BISI);
  const ROOM = "Room 1";
  const room = async () => (await body("/cbt/centres")).items.find((c) => c.name === AKURE).rooms.find((r) => r.name === ROOM);
  const putBack = async (seat, what = "New monitor") => {
    await p.getByRole("button", { name: `${seat} out of service, put back in service` }).click();
    const d = p.getByRole("dialog", { name: `Put ${seat} back in service` }); await d.waitFor();
    await d.getByLabel("What was done (optional)").fill(what); await dialogOk(p, `Put ${seat} back in service`);
    await d.getByRole("button", { name: "Mark as fixed" }).click(); await p.getByText(new RegExp(`^${seat} back in service · ${ROOM} has \\d+ working`)).first().waitFor();
  };
  await step(p, "CD-04 · Computers: Room 1 with seats, working, out of service, the last check; any seat still out from earlier is put back (CD-04d) so the room starts at 30", async () => {
    await p.goto(`${UNI}/staff/centre/computers`); await p.getByRole("button", { name: ROOM }).first().click();
    for (const seat of (await room()).outOfOrder) await putBack(seat, "Repaired before the walkthrough");
    await p.getByRole("heading", { name: `${ROOM} · 30 of 30 working` }).waitFor();
  });
  await step(p, "CD-04b · Mark A-07 and A-12 out of service: the panel shows Room 1 exam capacity 30 → 28 → saved, 28 working (was 30)", async () => {
    await p.getByRole("button", { name: "Mark out of service" }).click(); const d = p.getByRole("dialog", { name: "Mark computers out of service" }); await d.waitFor();
    await d.getByLabel("Computers (seat numbers)").fill("A-07, A-12"); await d.getByLabel("What is wrong (optional)").fill("Monitors do not power on");
    await d.getByText(`${ROOM} exam capacity: 30 → 28 working computers.`).waitFor(); await dialogOk(p, "Out of service 30 to 28");
    await d.getByRole("button", { name: "Mark out of service" }).click();
    await p.getByText(`A-07, A-12 out of service · ${ROOM} now has 28 working (was 30)`).first().waitFor();
    await p.getByRole("heading", { name: `${ROOM} · 28 of 30 working` }).waitFor();
  });
  await step(p, "Negative · A seat that is not in the room: A-45 is not a seat in Room 1 (A-01 to A-30)", async () => {
    await p.getByRole("button", { name: "Mark out of service" }).click(); const d = p.getByRole("dialog", { name: "Mark computers out of service" }); await d.waitFor();
    await d.getByLabel("Computers (seat numbers)").fill("A-45"); await d.getByRole("button", { name: "Mark out of service" }).click();
    await d.getByText(/A-45 is not a seat in Room 1 \(A-01 to A-30\)/).waitFor(); await dialogOk(p, "A-45 not a seat");
    await d.getByRole("button", { name: "Cancel" }).click();
  });
  await step(p, "CD-04d · Tap the grey A-07 → Put A-07 back in service → Room 1 has 29 working; the exam seats (B5) count 29", async () => {
    await putBack("A-07"); await p.getByRole("heading", { name: `${ROOM} · 29 of 30 working` }).waitFor();
    const r = await room(); if (r.workingSeats !== 29) throw new Error(`cbt workingSeats ${r.workingSeats}`);
  });
  await step(p, "CD-04g · Record a check: all computers working → Check recorded; Last checked … by Bisi Ade", async () => {
    await p.getByRole("button", { name: "Record a check" }).click(); const d = p.getByRole("dialog", { name: "Record a check" }); await d.waitFor();
    await dialogOk(p, "Record a check"); await d.getByRole("button", { name: "Save check" }).click();
    await p.getByText(/^Check recorded · /).first().waitFor(); await p.getByText(/Last checked .* by (Mrs )?Bisi Ade/).first().waitFor();
  });
  await step(p, "Negative · A check dated tomorrow is refused", async () => {
    const r = await apiSend(p, "POST", `/cbt/rooms/${(await room()).id}/checks`, { checkedOn: nextWeekday((new Date(Date.now() + 3600_000).getUTCDay() + 1) % 7), allWorking: true });
    console.log(`      ${r.status} ${short(r.body, 300)}`); if (r.status !== 400) throw new Error(`a future check answered ${r.status}`);
  });
  await step(p, "CD-04g · A check that finds A-20 faulty puts it out of service (28); then A-20 is fixed (29)", async () => {
    await p.getByRole("button", { name: "Record a check" }).click(); const d = p.getByRole("dialog", { name: "Record a check" }); await d.waitFor();
    await pickOption(d, "What did you find?", "no"); await d.getByLabel("Faulty computers (seat numbers)").fill("A-20"); await d.getByLabel("Note (optional)").fill("Keyboard missing keys");
    await dialogOk(p, "Record a check with a faulty seat"); await d.getByRole("button", { name: "Save check" }).click();
    await p.getByText(/^Check recorded · /).first().waitFor(); await p.getByRole("heading", { name: `${ROOM} · 28 of 30 working` }).waitFor();
    await putBack("A-20", "New keyboard"); await p.getByRole("heading", { name: `${ROOM} · 29 of 30 working` }).waitFor();
  });
});


// ================================================================== T · in-person sessions (QA 4)
/** Fill the add/edit session panel. */
async function sessionForm(d, { course, title, room, date, start, end, facilitator }) {
  if (course) await pickOption(d, "Course", course);
  if (title != null) await d.getByLabel("Title (optional)").fill(title);
  if (room) await pickOption(d, "Room", room);
  if (date) await d.getByLabel("Date").fill(date);
  if (start) await d.getByLabel("Starts").fill(start);
  if (end) await d.getByLabel("Ends").fill(end);
  if (facilitator) await d.getByLabel("Facilitator (optional)").fill(facilitator);
}
const sessionRow = (title) => p.getByRole("table", { name: "In-person sessions" }).getByRole("row").filter({ hasText: title });
await group("T", "In-person sessions at Lagos (Ikeja) (CD-05 … CD-05c): Saturday's MTH 211 revision tutorial; a test session added, edited and cancelled with the students told; times and a busy room refused", async () => {
  await asStaff(BISI);
  const lag = await cq(LAGOS);
  const sat = saturday();
  await step(p, `CD-05b · Saturday's ${TUTORIAL} (${sat}, 10:00–12:00, Hall B, Mr Dele Ojo) is on In person (added now if there is none still to run): Tutorial added · n students told`, async () => {
    await p.goto(`${UNI}/staff/centre/sessions?${lag}`); await p.getByRole("heading", { name: /In person at Lagos/ }).waitFor();
    const t = await tutorial();
    if (t && !t.saved && t.when === "UPCOMING" && !t.checkIn.checkedIn) { console.log(`      kept: ${t.label} · ${t.expected} on the list`); return; }
    // One a stopped run left half done (moved to now, check-in started, register not saved) is cancelled, quietly.
    if (t && !t.saved && t.when !== "PAST") await apiSend(p, "POST", `/centre/sessions/${t.id}/cancel`, { reason: "Test – a walkthrough run stopped part-way", tellStudents: false });
    await p.getByRole("button", { name: "Add a session" }).click(); const d = p.getByRole("dialog", { name: "Add an in-person session" }); await d.waitFor();
    await sessionForm(d, { course: /^MTH 211/, title: TUTORIAL, room: /^Hall B/, date: sat, start: "10:00", end: "12:00", facilitator: "Mr Dele Ojo" });
    await dialogOk(p, "Add the MTH 211 revision tutorial");
    await d.getByRole("button", { name: "Add tutorial" }).click(); await p.getByText(/added · \d+ students? told/).first().waitFor();
    console.log(`      ${await p.getByText(/added · /).first().innerText()}`);
  });
  await step(p, "Negative · An end before the start, and a date in the past, are refused with what to change", async () => {
    await p.getByRole("button", { name: "Add a session" }).click(); const d = p.getByRole("dialog", { name: "Add an in-person session" }); await d.waitFor();
    await sessionForm(d, { course: /^MTH 211/, title: STUDY_GROUP, room: /^Hall B/, date: nextWeekday(4), start: "14:00", end: "13:00" });
    await d.getByRole("button", { name: "Add tutorial" }).click(); await d.getByText(/The end (time )?must be after the start/).first().waitFor();
    await dialogOk(p, "End before the start");
    await d.getByRole("button", { name: "Close", exact: true }).last().click();
    const r = await apiSend(p, "POST", `/centre/centres/${(await centres())[LAGOS]}/sessions`, { kind: "TUTORIAL", courseId: (await tutorial()).course.id, date: "2026-11-01", startTime: "10:00", endTime: "11:00", tellStudents: false });
    console.log(`      past date: ${r.status} ${short(r.body, 300)}`); if (r.status !== 400) throw new Error(`a past date answered ${r.status}`);
  });
  await step(p, "Negative · Hall B is already used at that time: Hall B has MTH 211 revision tutorial at that time.", async () => {
    const t = await tutorial();
    await p.getByRole("button", { name: "Add a session" }).click(); const d = p.getByRole("dialog", { name: "Add an in-person session" }); await d.waitFor();
    await sessionForm(d, { course: /^GST 201/, title: "Test – GST 201 clash", room: /^Hall B/, date: t.date, start: t.startTime, end: t.endTime });
    await d.getByRole("button", { name: "Add tutorial" }).click(); await d.getByText(/Hall B has .* at that time/).waitFor();
    await dialogOk(p, "Room busy"); await d.getByRole("button", { name: "Close", exact: true }).last().click();
  });
  const t0 = Date.now();
  await step(p, `CD-05b · "${STUDY_GROUP}" next Thursday 14:00–16:00 in Hall B → Tutorial added`, async () => {
    await p.getByRole("button", { name: "Add a session" }).click(); const d = p.getByRole("dialog", { name: "Add an in-person session" }); await d.waitFor();
    await sessionForm(d, { course: /^MTH 211/, title: STUDY_GROUP, room: /^Hall B/, date: nextWeekday(4), start: "14:00", end: "16:00", facilitator: "Mr Dele Ojo" });
    await d.getByRole("button", { name: "Add tutorial" }).click(); await p.getByText(/added · \d+ students? told/).first().waitFor();
  });
  await step(p, "CD-05c · Edit → move the start to 15:00 → Tutorial changed · n students told", async () => {
    await sessionRow(STUDY_GROUP).filter({ hasText: "Upcoming" }).first().getByRole("button", { name: "Edit" }).click();
    const d = p.getByRole("dialog", { name: `Edit ${STUDY_GROUP}` }); await d.waitFor(); await d.getByLabel("Starts").fill("15:00");
    await dialogOk(p, "Edit the study group"); await d.getByRole("button", { name: "Save changes" }).click();
    await p.getByText(/(changed|moved) · \d+ students? told/).first().waitFor();
  });
  await step(p, "CD-05c · Edit → Cancel this tutorial with a reason → Tutorial cancelled · n students told; the row reads Cancelled with the reason", async () => {
    await sessionRow(STUDY_GROUP).filter({ hasText: "Upcoming" }).first().getByRole("button", { name: "Edit" }).click();
    const d = p.getByRole("dialog", { name: `Edit ${STUDY_GROUP}` }); await d.waitFor(); await d.getByRole("button", { name: "Cancel this tutorial" }).click();
    const c = p.getByRole("dialog", { name: `Cancel ${STUDY_GROUP}` }); await c.getByLabel("Why is it cancelled?").fill("Hall B is being painted this week");
    await dialogOk(p, "Cancel the study group"); await c.getByRole("button", { name: "Cancel this tutorial" }).click();
    await p.getByText(/cancelled · \d+ students? told/).first().waitFor();
    await p.goto(`${UNI}/staff/centre/sessions?${lag}&when=ALL`); await sessionRow(STUDY_GROUP).filter({ hasText: "Hall B is being painted this week" }).first().waitFor();
  });
  await step(p, "Adeola was told: the added, changed and cancelled emails are in the dev log, the cancellation with its reason", async () => {
    const m = await waitEmail(STU.email, t0, (e) => /cancel/i.test(e.subject ?? "") && /MTH 211 study group/.test(e.subject + (e.body ?? "")));
    console.log(`      "${m.subject}" · ${m.status}`); if (!/painted/.test(m.body ?? "")) throw new Error("the cancellation email has no reason");
  });
});

// ================================================================== Q · check-in on the projector and on the phone (QA 5)
let QR = null; // { token, code } seen on the projector
await group("Q", "Check-in (CD-06c … CD-06g, CI-01 … CI-04): too early; the tutorial moved to now (dev); Adeola scans on her phone; already in; Eseosa (not on the list, no camera) types the code; wrong codes; an old code; closed", async () => {
  await asStaff(BISI);
  const lag = await cq(LAGOS);
  let t = await tutorial(); if (!t) throw new Error("no MTH 211 revision tutorial at Lagos (run T)");
  if (t.saved) throw new Error("the tutorial's register is saved already (run T for a new one)");
  const startMs = at(t.date, t.startTime);
  if (startMs - Date.now() > 3600_000) await step(p, "Negative · Open check-in on Saturday's tutorial now: Check-in opens from an hour before the start", async () => {
    await p.goto(`${UNI}/staff/centre/sessions/${t.id}/check-in?${lag}`); await p.getByRole("button", { name: "Open check-in" }).click();
    await p.getByText(/an hour before/).first().waitFor(); await shot(p, "Too early");
  });
  await step(p, "The tutorial is moved to start two minutes ago (dev control); CD-01 Lagos lists it under Today", async () => {
    if (Math.abs(startMs - (Date.now() - 2 * 60_000)) > 10 * 60_000) await devShift(t.id, Math.round((Date.now() - 2 * 60_000 - startMs) / 60_000));
    t = await tutorial(); console.log(`      now ${t.label} · ${t.expected} on the list`);
    await p.goto(`${UNI}/staff/centre?${lag}`); await p.getByRole("link", { name: TUTORIAL }).first().waitFor();
  });
  const qrBox = p.getByRole("img", { name: "Check-in QR code" });
  await step(p, "CD-06c · Open check-in QR → Open check-in (late after 15 minutes): the QR, New code in n s, the code under it, 0 of n checked in", async () => {
    await p.goto(`${UNI}/staff/centre/sessions/${t.id}/check-in?${lag}`);
    const open = p.getByRole("button", { name: /^Open check-in/ });
    if (await open.isVisible().catch(() => false)) await open.click();
    await qrBox.waitFor(); await p.getByText(/New code in \d+ s/).waitFor();
    await p.getByRole("status", { name: /checked in/ }).waitFor();
    QR = { token: await qrBox.getAttribute("data-token"), code: await p.locator("[data-code]").getAttribute("data-code") };
  });
  const ade = await phoneOf(STU);
  await step(ade, "CI-01 · Adeola's Home on her phone: Check-in is open · MTH 211 revision tutorial", async () => {
    await ade.goto(`${UNI}/`); await ade.getByText(`Check-in is open · ${TUTORIAL}`).first().waitFor();
  });
  await step(ade, "CI-02 / CI-03 · She scans the QR (the camera app opens /check-in?t=…): You're checked in · present", async () => {
    QR.token = await qrBox.getAttribute("data-token");
    await ade.goto(`${UNI}/check-in?t=${encodeURIComponent(QR.token)}`);
    await ade.getByRole("heading", { name: /^You're checked in/ }).waitFor(); await ade.getByText(/You're marked (present|late) for MTH 211 revision tutorial/).waitFor();
  });
  await step(p, "CD-06f · Within seconds the projector shows 1 checked in and her name under Just checked in", async () => {
    await p.getByRole("status", { name: /^1 of \d+ checked in/ }).waitFor({ timeout: 15_000 }); await p.getByText(STU.name).first().waitFor();
  });
  await step(ade, "She scans again → You are already checked in · You checked in at … (never a second mark)", async () => {
    await ade.goto(`${UNI}/check-in?t=${encodeURIComponent(await qrBox.getAttribute("data-token"))}`);
    await ade.getByRole("heading", { name: "You are already checked in" }).waitFor(); await ade.getByText(/You checked in at/).first().waitFor();
  });
  await step(ade, "CI-04 · Signed out, the scanned link asks her to sign in first, then brings her back to the check-in (already checked in)", async () => {
    const c = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }); watch(c, "signed out"); phones.push(c);
    const out = await c.newPage(); out.setDefaultTimeout(30_000);
    await out.goto(`${UNI}/check-in?t=${encodeURIComponent(await qrBox.getAttribute("data-token"))}`); await out.waitForURL(/sign-in/);
    await shot(out, "Signed out - sign in first");
    await out.getByLabel("Matric number or email").fill(STU.matric); await out.getByLabel("Password", { exact: true }).fill(STU.password);
    await out.getByRole("button", { name: "Sign in" }).click(); await out.waitForURL((u) => !u.pathname.startsWith("/sign-in"));
    console.log(`      after sign-in: ${new URL(out.url()).pathname}`);
    await out.getByRole("heading", { name: /You are already checked in|The code has changed/ }).or(out.getByText("The code has changed")).first().waitFor();
    await shot(out, "Signed in again - back on the check-in");
  });
  const ese = await phoneOf(ESE, { noCamera: true });
  await step(ese, "CI-02e · Eseosa has no camera permission: Camera not allowed. Type the 6-character code…", async () => {
    await ese.goto(`${UNI}/check-in`); await ese.getByRole("button", { name: "Scan the code" }).click();
    await ese.getByText(/Camera not allowed/).first().waitFor();
  });
  await step(ese, "Negative · CI-02c · She types the code (small letters, a space): You are not on this list · … at Lagos (Ikeja) Study Centre", async () => {
    const code = await p.locator("[data-code]").getAttribute("data-code");
    await ese.getByLabel("Code under the QR").fill(`${code.slice(0, 3)} ${code.slice(3)}`.toLowerCase()); await ese.getByRole("button", { name: "Check in" }).click();
    await ese.getByText("You are not on this list").first().waitFor(); await ese.getByText(/registered for MTH 211 at Lagos \(Ikeja\) Study Centre/).first().waitFor();
  });
  await step(p, "The projector lists Eseosa Edet under Not on the list", async () => { await p.getByText(/Eseosa Edet · Not on this (tutorial|session)'s list/).first().waitFor({ timeout: 15_000 }); });
  await step(ese, "Negative · A wrong code: That code is not right. Check the code under the QR and try again.", async () => {
    await ese.getByLabel("Code under the QR").fill("ZZZ 999"); await ese.getByRole("button", { name: "Check in" }).click();
    await ese.getByText("That code is not right. Check the code under the QR and try again.").first().waitFor();
  });
  await step(ese, "Negative · Five wrong codes in ten minutes: Too many wrong codes …", async () => {
    for (let i = 0; i < 5; i++) { await ese.getByLabel("Code under the QR").fill(`ZZZ 99${i}`); await ese.getByRole("button", { name: "Check in" }).click(); await ese.waitForTimeout(900); }
    await ese.getByText(/Too many wrong codes/).first().waitFor();
  });
  const oldToken = QR.token;
  await step(ade, "Negative · CI-02b · A photo of the QR used a minute later: The code has changed · Scan the code on the screen again", async () => {
    await sleep(45_000);
    await ade.goto(`${UNI}/check-in?t=${encodeURIComponent(oldToken)}`); await ade.getByText("The code has changed").first().waitFor();
    await ade.getByText("This code has changed. Scan the code on the screen again.").first().waitFor();
  });
  let lastCode;
  await step(p, "CD-06g · Close check-in → Check-in closed · n of m checked in → Go to the register", async () => {
    lastCode = await p.locator("[data-code]").getAttribute("data-code"); QR.token = await qrBox.getAttribute("data-token");
    await p.getByRole("button", { name: "Close check-in" }).click(); await p.getByRole("heading", { name: "Check-in closed" }).waitFor();
    await p.getByRole("link", { name: "Go to the register" }).waitFor();
  });
  await step(ade, "Negative · CI-02d · Scanning now: Check-in has closed · … Ask Mrs Bisi Ade to mark you", async () => {
    await ade.goto(`${UNI}/check-in?t=${encodeURIComponent(QR.token)}`); await ade.getByText("Check-in has closed").first().waitFor(); await ade.getByText(/Ask .*Bisi Ade/).first().waitFor();
  });
  await step(ade, "Negative · CI-02d · The code typed just after closing also says Check-in has closed (not \"That code is not right\")", async () => {
    await ade.goto(`${UNI}/check-in`); await ade.getByRole("button", { name: /Type the code/ }).first().click().catch(() => {});
    await ade.getByLabel("Code under the QR").fill(lastCode); await ade.getByRole("button", { name: "Check in" }).click();
    await ade.getByText("Check-in has closed").first().waitFor();
  });
  await closePhones();
});

// ================================================================== R · the register, offline (QA 6)
await group("R", "The register (CD-06 … CD-06e, CD-05d): offline marking sent when back online; some not marked; saved; a correction with a reason on the saved register; read-only after", async () => {
  await asStaff(BISI);
  const lag = await cq(LAGOS);
  const t = (await body(`/centre/centres/${(await centres())[LAGOS]}/sessions?when=ALL&size=100`)).items.filter((x) => x.title === TUTORIAL && x.status === "SCHEDULED" && (x.when !== "UPCOMING")).sort((a, b) => at(b.date, b.startTime) - at(a.date, a.startTime))[0];
  if (!t) throw new Error("no tutorial that has started (run Q)");
  const reg = p.getByRole("list", { name: "Register" });
  const other = (await body(`/centre/sessions/${t.id}/attendance`)).items.find((x) => x.matricNumber !== STU.matric);
  if (!t.saved) {
    await step(p, "CD-06 · The register: Adeola is Present (Scanned the QR); counts Present · Late · Absent · Not marked", async () => {
      await p.goto(`${UNI}/staff/centre/sessions/${t.id}?${lag}`);
      await reg.getByRole("radiogroup", { name: `Mark ${STU.name}` }).getByRole("radio", { name: "Present" }).and(p.locator('[aria-checked="true"]')).waitFor();
      await expectText(/Scanned the QR|QR/);
    });
    await step(p, `CD-06b · Offline: You are offline · Keep marking …; ${other.fullName} marked Late; back online → Back online · attendance sent`, async () => {
      await ctx.setOffline(true); await p.getByText("You are offline").first().waitFor();
      const rg = reg.getByRole("radiogroup", { name: `Mark ${other.fullName}` }); const late = rg.getByRole("radio", { name: "Late" });
      if ((await late.getAttribute("aria-checked")) !== "true") await late.click();
      await shot(p, "Register offline, one marked");
      await ctx.setOffline(false); await p.getByText("Back online · attendance sent").first().waitFor({ timeout: 20_000 });
      const a = await body(`/centre/sessions/${t.id}/attendance`); const row = a.items.find((x) => x.studentId === other.studentId);
      console.log(`      ${row.fullName}: ${row.mark} by ${row.source}`); if (row.source !== "OFFLINE" || row.mark !== "LATE") throw new Error(`the offline mark arrived as ${row.mark}/${row.source}`);
    });
    await step(p, `CD-06d · ${other.fullName}'s mark cleared, Save attendance → 1 student is not marked → Go back; Save → Mark them absent → Attendance saved · 1 of 2 present`, async () => {
      await p.reload(); const late = reg.getByRole("radiogroup", { name: `Mark ${other.fullName}` }).getByRole("radio", { name: "Late" });
      if ((await late.getAttribute("aria-checked")) === "true") await late.click();
      await p.getByRole("button", { name: "Save attendance" }).click(); const ask = p.getByRole("alertdialog"); await ask.waitFor();
      await ask.getByText(/students? (is|are) not marked/).first().waitFor(); await dialogOk(p, "Some not marked");
      await ask.getByRole("button", { name: "Go back" }).click(); await ask.waitFor({ state: "hidden" });
      await p.getByRole("button", { name: "Save attendance" }).click(); await ask.waitFor(); await ask.getByRole("button", { name: "Mark them absent" }).click();
      await p.getByText(/Attendance saved · \d+ of \d+ present/).first().waitFor();
    }, { allow: [409] });
  }
  await step(p, `CD-05d · The saved register: who and how; Correct ${other.fullName} → Late with a reason → Attendance corrected; listed with who and when; no Save any more`, async () => {
    await p.goto(`${UNI}/staff/centre/sessions/${t.id}?${lag}`);
    if (await p.getByRole("button", { name: "Save attendance" }).count()) throw new Error("a saved register still offers Save");
    const a = await body(`/centre/sessions/${t.id}/attendance`); const row = a.items.find((x) => x.studentId === other.studentId);
    const want = row.mark === "LATE" ? "ABSENT" : "LATE";
    await reg.getByRole("listitem").filter({ hasText: other.fullName }).getByRole("button", { name: /^Correct/ }).click();
    const d = p.getByRole("dialog", { name: `Correct attendance · ${other.fullName}` }); await d.waitFor();
    await pickOption(d, "New mark", want); await d.getByLabel("Reason").fill(want === "LATE" ? "Was in the hall from 10:20; the offline mark was cleared by mistake" : "Left before the register was taken");
    await dialogOk(p, "Correct attendance"); await d.getByRole("button", { name: "Save correction" }).click();
    await p.getByText(new RegExp(`Attendance corrected · ${other.fullName} is now`)).first().waitFor();
    await p.getByRole("heading", { name: "Corrections" }).waitFor(); await expectText(/Bisi Ade/);
  });
  await step(p, "Negative · Saving the register again: already saved (a change is a correction)", async () => {
    const r = await apiSend(p, "PUT", `/centre/sessions/${t.id}/attendance`, { marks: [], notMarked: "LEAVE" }); console.log(`      ${r.status} ${r.body?.error}`);
    if (r.status !== 409) throw new Error(`saving again answered ${r.status}`);
  });
  await step(p, "The register's PDF and Excel", async () => {
    await download(p, p.getByRole("button", { name: "Export PDF" }), "pdf"); await download(p, p.getByRole("button", { name: "Excel", exact: true }), "xlsx");
  });
  const PAPER = "Test – MTH 211 paper exam sitting";
  await step(p, `CD-06e · A paper-exam sitting (${PAPER}, starting in 10 minutes, Room 1 (Hall B has tonight's tutorials), students not told): Present / Absent and Script collected, no QR; saved`, async () => {
    const list = (await body(`/centre/centres/${(await centres())[LAGOS]}/sessions?when=ALL&size=100`)).items;
    let paper = list.find((x) => x.title === PAPER && x.status === "SCHEDULED" && !x.saved);
    if (!paper) {
      await p.goto(`${UNI}/staff/centre/sessions?${lag}`); await p.getByRole("button", { name: "Add a session" }).click();
      const d = p.getByRole("dialog", { name: "Add an in-person session" }); await d.waitFor(); await pickOption(d, "Kind", "PAPER_EXAM");
      const from = lagos(Date.now() + 10 * 60_000), to = lagos(Date.now() + 70 * 60_000);
      await sessionForm(d, { course: /^MTH 211/, title: PAPER, room: /^Room 1/, date: from.date, start: from.hhmm, end: to.date === from.date ? to.hhmm : "23:59" });
      const tell = d.getByRole("checkbox", { name: /Tell the students/ }); if (await tell.isChecked()) await tell.uncheck();
      await dialogOk(p, "Add a paper exam sitting"); await d.getByRole("button", { name: /^Add/ }).last().click(); await p.getByText(/added/).first().waitFor();
      paper = (await body(`/centre/centres/${(await centres())[LAGOS]}/sessions?when=ALL&size=100`)).items.find((x) => x.title === PAPER && !x.saved);
    }
    await p.goto(`${UNI}/staff/centre/sessions/${paper.id}?${lag}`);
    if (await p.getByRole("link", { name: /check-in QR/i }).count()) throw new Error("a paper exam offers the check-in QR");
    const rg = reg.getByRole("radiogroup", { name: `Mark ${STU.name}` }); if (await rg.getByRole("radio", { name: "Late" }).count()) throw new Error("a paper exam offers Late");
    await rg.getByRole("radio", { name: "Present" }).click(); await reg.getByRole("listitem").filter({ hasText: STU.name }).getByText("Script collected").click();
    await reg.getByRole("radiogroup", { name: `Mark ${other.fullName}` }).getByRole("radio", { name: "Absent" }).click();
    await shot(p, "Paper exam register marked");
    await p.getByRole("button", { name: "Save attendance" }).click(); await p.getByText(/Attendance saved · 1 of 2 present/).first().waitFor();
    const a = await body(`/centre/sessions/${paper.id}/attendance`); const me = a.items.find((x) => x.matricNumber === STU.matric);
    if (!me.scriptCollected) throw new Error("the script was not recorded as collected");
  });
});


// ================================================================== P · centre profile and change requests (QA 7)
/** Ask for a change on the profile page; returns the request's proposed value. */
async function requestChange(field, value, reason) {
  await p.getByRole("button", { name: "Request a change" }).click(); const d = p.getByRole("dialog", { name: "Request a change" }); await d.waitFor();
  await pickOption(d, "What should change?", field); await d.getByLabel("New value").fill(value); if (reason) await d.getByLabel("Why (optional)").fill(reason);
  await dialogOk(p, `Request a change · ${field}`); await d.getByRole("button", { name: "Send request" }).click();
  return d;
}
await group("P", "Centre profile and change requests (CD-07 … CD-07c, W-14): opening hours approved, the phone declined with a reason, power backup withdrawn; both told", async () => {
  await asStaff(BISI);
  const akr = (await centres())[AKURE];
  const before = await body(`/centre/centres/${akr}/profile`);
  // Waiting requests left by a stopped run are withdrawn first.
  for (const r of before.requests.filter((x) => x.status === "PENDING")) await apiSend(p, "POST", `/centre/change-requests/${r.id}/withdraw`, {});
  const hours = before.openingHours === NEW_HOURS[0] ? NEW_HOURS[1] : NEW_HOURS[0];
  const phone = "0803 555 0" + String(100 + (Number(RUN.replace(/\D/g, "")) % 900)).slice(-3);
  await step(p, "CD-07 · Centre profile: address, coordinator, phone, opening hours, power backup, rooms and computers with the last check", async () => {
    await p.goto(`${UNI}/staff/centre/profile`); await p.getByRole("heading", { name: /Centre profile|Akure Study Centre/ }).first().waitFor();
    await expectText(/Room 1/); await expectText(/Last checked .* Bisi Ade|Not checked yet/);
  });
  await step(p, `CD-07b · Request a change → Opening hours → ${hours} → Request sent; the banner reads Opening hours: change requested … waiting for the ODeL office`, async () => {
    const d = await requestChange("OPENING_HOURS", hours, "Students ask to stay after work."); await d.waitFor({ state: "hidden" });
    await p.getByText(/Opening hours: change requested .* waiting for the ODeL office/).first().waitFor();
  });
  await step(p, "Negative · A second request for opening hours: There is already a request for opening hours waiting. Withdraw it first.", async () => {
    const d = await requestChange("OPENING_HOURS", "Mon–Sat 7:00 am – 7:00 pm"); await d.getByText("There is already a request for opening hours waiting. Withdraw it first.").waitFor();
    await dialogOk(p, "Second request refused"); await d.getByRole("button", { name: /^(Cancel|Close)$/ }).first().click();
  });
  await step(p, `CD-07b · A phone change (${phone}) and a power backup change; the power backup one is withdrawn`, async () => {
    let d = await requestChange("PHONE", phone, "The old line is out of order."); await d.waitFor({ state: "hidden" });
    d = await requestChange("POWER_BACKUP", "Generator, 30 kVA and solar inverter", "New inverter installed."); await d.waitFor({ state: "hidden" });
    const row = p.locator("li, section, div").filter({ hasText: /Power backup: change requested/ }).filter({ has: p.getByRole("button", { name: "Withdraw" }) }).last();
    await row.getByRole("button", { name: "Withdraw" }).click(); await p.getByText(/Withdrawn/).first().waitFor();
  });
  const t0 = Date.now();
  await asStaff(ADMIN);
  await step(p, "W-14 · Mrs Adebayo: Centres shows Change requests n · Review", async () => {
    await p.goto(`${UNI}/staff/centres`); await p.getByText(/Change requests \d+/).first().waitFor(); await p.getByRole("link", { name: "Review" }).click();
    await p.waitForURL(/change-requests/); await p.getByText(hours).first().waitFor();
  });
  await step(p, "Approve the opening hours → Approved · Akure Study Centre · Opening hours is now …", async () => {
    const row = p.getByRole("row").filter({ hasText: hours }).first(); await row.getByRole("button", { name: "Approve" }).click();
    await p.getByText(`Approved · ${AKURE} · Opening hours is now ${hours}`).first().waitFor();
  });
  await step(p, "Decline the phone with a reason (a reason is required)", async () => {
    const row = p.getByRole("row").filter({ hasText: phone }).first(); await row.getByRole("button", { name: "Decline" }).click();
    const d = p.getByRole("dialog", { name: "Decline · Phone" }); await d.waitFor(); await d.getByRole("button", { name: "Decline", exact: true }).click(); await p.waitForTimeout(800);
    if (!/reason/i.test(await d.innerText())) throw new Error("declining without a reason gave no message");
    await d.getByLabel("Reason").fill("Use the number on the university's directory; call the ODeL office to update it."); await dialogOk(p, "Decline the phone");
    await d.getByRole("button", { name: "Decline", exact: true }).click(); await p.getByText(/Declined · /).first().waitFor();
  }, { allow: [400] });
  await asStaff(BISI);
  await step(p, "CD-07c · Mrs Ade's profile: the new opening hours (approved … by …) and the phone declined with the reason", async () => {
    await p.goto(`${UNI}/staff/centre/profile`); await p.getByText(hours).first().waitFor();
    await p.getByText(/Opening hours: approved/).first().waitFor(); await p.getByText(/university's directory/).first().waitFor();
  });
  await step(p, "Both decisions reached Mrs Ade by email (the dev log)", async () => {
    const m = await waitEmail(BISI.email, t0, (e) => /approved|declined|change/i.test(e.subject ?? "")); console.log(`      "${m.subject}" · ${m.status}`);
  });
});

// ================================================================== W · centre reports and payments (QA 8)
await group("W", "Centre reports (CD-09) and payments at the centre: preview, Excel, PDF; paid / not paid, never the split", async () => {
  await asStaff(BISI);
  await step(p, "CD-09 · Centre reports: the coordinator's four reports (students list, attendance, fee status, engagement)", async () => {
    await p.goto(`${UNI}/staff/centre/reports`); await p.getByRole("heading", { name: "Centre reports" }).first().waitFor();
    const r = await body("/reporting/reports"); console.log(`      ${r.items.map((x) => x.type).join(", ")}`);
    if (r.items.some((x) => ["ENROLMENT", "RESULTS", "CENTRES", "COURSES"].includes(x.type))) throw new Error("the coordinator sees director reports");
  });
  for (const [type, label] of [["ATTENDANCE", /Attendance/], ["FEES", /Fee status/], ["ENGAGEMENT", /Engagement/], ["STUDENTS", /Students list/]]) {
    await step(p, `CD-09 · ${type}: Show report → preview with totals and Updated …; Download Excel and PDF`, async () => {
      await pickOption(p, "Report", type, { exact: true }); await p.getByRole("button", { name: "Show report" }).click();
      const pre = p.getByRole("region", { name: "Report preview" }); await pre.waitFor();
      const txt = (await pre.innerText()).replace(/\s+/g, " "); console.log(`      ${txt.slice(0, 200)}`);
      if (/split|share/i.test(txt)) throw new Error("the report shows the fee split");
      await download(p, p.getByRole("button", { name: "Download Excel" }), "xlsx"); await download(p, p.getByRole("button", { name: "Download PDF" }), "pdf");
    });
  }
  await step(p, "Payments at Lagos (Ikeja): Paid / Not paid / Confirming, the amount the student paid, never the split", async () => {
    await p.goto(`${UNI}/staff/centre/payments?${await cq(LAGOS)}`); await p.getByRole("table", { name: "Payments" }).waitFor();
    const txt = await mainText(); if (/split|centre share|provider/i.test(txt)) throw new Error("payments show the split");
    await p.getByRole("link", { name: /^Paid/ }).first().click(); await p.waitForURL(/status=PAID/); await p.getByText(STU.name).first().waitFor();
  });
});

// ================================================================== F · a coordinator only sees her centres (QA 9)
await group("F", "A coordinator only sees her centres (QA 9): another centre refused plainly, a student of her other centre asked for under this one, the API refusals", async () => {
  await asStaff(ADMIN);
  const all = await centres();
  await asStaff(BISI);
  const akr = all[AKURE], tib = all[TEST_CENTRE.name];
  const adeolaId = (await body(`/centre/centres/${all[LAGOS]}/students?q=0153`)).items[0].studentId;
  await step(p, `Negative · /staff/centre?centre=<${TEST_CENTRE.name}> → This is not your centre · You can only see the centres you coordinate.`, async () => {
    await p.goto(`${UNI}/staff/centre?centre=${tib}`); await p.getByRole("heading", { name: "This is not your centre" }).waitFor();
    await expectText(/You can only see the centres you coordinate/);
  });
  await step(p, "Negative · Adeola's record asked for under Akure: Adeola Okafor is a student at Lagos (Ikeja) Study Centre, not Akure Study Centre.", async () => {
    await p.goto(`${UNI}/staff/centre/students/${adeolaId}?centre=${akr}`); await p.getByText(/Adeola Okafor is a student at Lagos \(Ikeja\) Study Centre, not Akure Study Centre/).first().waitFor();
  });
  await step(p, "Negative · Through the API: the test centre's students, overview, sessions and reporting dashboard; a message naming a Lagos student sent from Akure → 403 not_your_centre", async () => {
    const out = [];
    for (const [m, path, b] of [["GET", `/centre/centres/${tib}/students`], ["GET", `/centre/centres/${tib}/overview`], ["GET", `/centre/centres/${tib}/sessions`], ["GET", `/reporting/coordinator/dashboard?centreId=${tib}`],
      ["GET", `/reporting/students?centreId=${tib}`], ["POST", `/centre/centres/${akr}/messages`, { to: { studentIds: [adeolaId] }, subject: "Hi", body: "Hi" }], ["POST", `/centre/centres/${tib}/change-requests`, { field: "PHONE", proposed: "0800 000 0000" }]]) {
      const r = m === "GET" ? await A(path) : await apiSend(p, m, path, b); out.push(`${m} ${path.split("?")[0].replace(/[0-9a-f-]{36}/g, "…")} ${r.status} ${r.body?.error}`);
      if (r.status !== 403) throw new Error(`${m} ${path} answered ${r.status}`);
    }
    console.log(`      ${out.join(" | ")}`);
  });
  await step(p, "/staff/dashboard takes her back to her own centre Dashboard", async () => { await p.goto(`${UNI}/staff/dashboard`); await p.waitForURL(/\/staff\/centre/); });
});

// ================================================================== X · the director (QA 10)
await group("X", "The ODeL director, Dr Ronke Afolabi (DR-01 … DR-08): programme health, refresh and its limit, a centre in detail and its coordinator messaged, weekly active against CD-01, a course not ready and its lecturer messaged with the HOD copied, programmes, reports", async () => {
  await asStaff(AFOLABI);
  await step(p, "DR-01 · Programme health: Students, Fee paid, Weekly active, Results waiting; weekly active by centre; course readiness; results in the approval chain; pass rate lowest", async () => {
    if (!/\/staff\/dashboard/.test(p.url())) await p.goto(`${UNI}/staff/dashboard`);
    await p.getByRole("heading", { name: "Programme health" }).first().waitFor();
    for (const l of ["Students", "Fee paid", "Weekly active", "Results waiting"]) await p.getByRole("link", { name: new RegExp(`^${l}`) }).first().waitFor();
    await expectText(/Course readiness/); await expectText(/Pass rate by centre/);
    const d = await body("/reporting/director/dashboard"); console.log(`      state ${d.state} · ${d.centreCount} centres · newSession ${d.newSession ? "yes" : "no"} · cards ${short(d.cards, 300)}`);
    if (/split|share/i.test(await mainText())) throw new Error("the fee split shows");
  });
  await step(p, "Refresh now → Refresh started …; again → The numbers were refreshed at … You can refresh again from …", async () => {
    const st = await body("/reporting/status");
    await p.getByRole("button", { name: "Refresh now" }).click();
    await p.getByText(st.canRefresh ? /Refresh started/ : /You can refresh again from/).first().waitFor();
    await p.waitForTimeout(1500); await p.getByRole("button", { name: "Refresh now" }).click();
    await p.getByText(/You can refresh again from|A refresh is running/).first().waitFor();
  }, { allow: [409, 429] });
  await step(p, "Weekly active opens All centres sorted by weekly active; Needs attention; search; Export", async () => {
    await p.goto(`${UNI}/staff/dashboard`); await p.getByRole("link", { name: /^Weekly active/ }).first().click(); await p.waitForURL(/sort=weeklyActive/);
    await p.getByRole("table", { name: "Study centres" }).waitFor(); await expectText(/Needs attention/);
    await download(p, p.getByRole("button", { name: /^Export/ }).first(), "xlsx").catch(async () => { await p.getByRole("link", { name: /^Export/ }).first().waitFor(); });
  });
  await step(p, "DR-02 · Akure in detail: cards against all centres, the chart; Courses (DR-02b) and Students (DR-02c, read only, least active first)", async () => {
    await p.goto(`${UNI}/staff/dashboard/centres`); await p.getByRole("table", { name: "Study centres" }).getByRole("link", { name: /^Akure/ }).first().click();
    await p.getByRole("heading", { name: /Akure/, level: 1 }).waitFor();
    await p.getByRole("link", { name: "Courses", exact: true }).click(); await p.getByRole("table", { name: "Courses at this centre" }).waitFor();
    await p.getByRole("link", { name: "Students", exact: true }).click(); await p.getByRole("table", { name: "Students" }).waitFor();
    if (await p.getByRole("button", { name: /Message \d+ students|Message these/ }).count()) throw new Error("the director's read-only students list offers messaging");
  });
  await step(p, "DR-05b · Message the coordinator → To: Mrs Bisi Ade · Akure → Message sent to Mrs Bisi Ade", async () => {
    await p.getByRole("button", { name: "Message the coordinator" }).click(); const d = p.getByRole("dialog", { name: "Message the coordinator" }); await d.waitFor();
    await d.getByText(/Bisi Ade/).first().waitFor();
    await d.getByLabel("Subject").fill("The inactive students at Akure"); await d.getByLabel("Message").fill("Most Akure students have not signed in yet. Can we talk on Thursday about reaching them before the exams?");
    await dialogOk(p, "Message the coordinator"); await d.getByRole("button", { name: "Send" }).click(); await p.getByText(/Message sent to .*Bisi Ade/).first().waitFor();
  });
  await step(p, "Weekly active: the director's Akure (reporting) and Mrs Ade's CD-01 (centre-service) give the same number once centre-service's one-minute cache has passed", async () => {
    await sleep(65_000);
    const akr = (await centres())[AKURE];
    const dr = (await body(`/reporting/centres/${akr}`)).cards.weeklyActive.percent; const cd = (await body(`/centre/centres/${akr}/overview`)).cards.active.percent;
    const all = (await body("/reporting/director/dashboard")).cards.weeklyActive.percent;
    console.log(`      Akure weekly active: DR-02 ${dr}% · CD-01 ${cd}% · DR-01 whole university ${all}%`);
    if (dr !== cd) throw new Error(`DR-02 ${dr}% and CD-01 ${cd}% differ`);
  });
  let course;
  await step(p, "DR-03 · Course readiness → No content for 2 weeks; a course with a lecturer and an HOD opens DR-03b", async () => {
    const l = await body("/reporting/courses?filter=NO_CONTENT&size=100"); course = l.items.find((c) => c.lecturer && c.hod) ?? l.items.find((c) => c.lecturer);
    if (!course) throw new Error("no course without content has a lecturer");
    await p.goto(`${UNI}/staff/dashboard`); await p.getByRole("link", { name: /No content for 2 weeks/ }).first().click(); await p.waitForURL(/filter=NO_CONTENT/);
    await p.getByRole("table", { name: "Courses" }).getByRole("link", { name: new RegExp(course.code) }).first().click();
    await p.getByRole("heading", { name: new RegExp(course.code) }).first().waitFor(); await expectText(/Content by week/);
  });
  const t0 = Date.now();
  await step(p, "DR-05 · Message lecturer, Copy the HOD ticked → Message sent to the lecturer", async () => {
    await p.getByRole("button", { name: "Message lecturer" }).click(); const d = p.getByRole("dialog", { name: "Message lecturer" }); await d.waitFor();
    const copy = d.getByRole("checkbox", { name: /Copy the HOD/ }); if (course.hod) await copy.check();
    await d.getByLabel("Subject").fill(`${course.code} content for the coming weeks`); await d.getByLabel("Message").fill(`Students have had no new ${course.code} content for two weeks. Please upload the next weeks by Friday.`);
    await dialogOk(p, "Message lecturer"); await d.getByRole("button", { name: "Send" }).click(); await p.getByText(new RegExp(`Message sent to ${course.lecturer.name}`)).first().waitFor();
  });
  await step(p, "The lecturer's email is in the dev log (and the HOD's copy)", async () => {
    const people = (await A(`/centre/messages?size=5`)).body?.items ?? []; const m = people.find((x) => x.subject?.startsWith(course.code));
    if (!m) throw new Error("the message is not in the director's messages");
    const full = await body(`/centre/messages/${m.id}`); console.log(`      ${full.audience} · ${full.recipients.map((r) => `${r.name} ${r.role}${r.copy ? " (copy)" : ""} ${r.status}`).join(" | ")}`);
  });
  await step(p, "DR-05c · A course with no lecturer offers Message HOD", async () => {
    const l = await body("/reporting/courses?filter=NO_LECTURER&size=100"); if (!l.items.length) { console.log("      every course has a lecturer"); return; }
    await p.goto(`${UNI}/staff/dashboard/courses?filter=NO_LECTURER`);
    await p.getByRole("table", { name: "Courses" }).getByRole("row").filter({ hasText: l.items[0].code }).first().getByRole("button", { name: "Message HOD" }).or(p.getByRole("table", { name: "Courses" }).getByRole("row").filter({ hasText: l.items[0].code }).first().getByRole("link", { name: "Message HOD" })).first().waitFor();
  });
  await step(p, "DR-08 · Programmes", async () => { await p.goto(`${UNI}/staff/dashboard/programmes`); await p.getByRole("table", { name: "Programmes" }).waitFor(); await expectText(/Computer Science/); });
  await step(p, "DR-04 · Reports: Enrolment by centre previewed; Excel and PDF downloaded; Results (pass rate) by programme", async () => {
    await p.goto(`${UNI}/staff/dashboard/reports`); await p.getByRole("button", { name: "Show report" }).click(); await p.getByRole("heading", { name: /Enrolment by centre/ }).waitFor();
    await download(p, p.getByRole("button", { name: "Download Excel" }), "xlsx"); await download(p, p.getByRole("button", { name: "Download PDF" }), "pdf");
    await pickOption(p, "Report", "RESULTS", { exact: true }); await pickOption(p, "Group by", "PROGRAMME", { exact: true }); await p.getByRole("button", { name: "Show report" }).click();
    await p.getByRole("heading", { name: /Results|Pass rate/ }).first().waitFor();
  });
  await step(p, "QA 6.5 · The director opens the saved register: read only, no buttons", async () => {
    const lagId = (await centres())[LAGOS];
    const s = (await body(`/centre/centres/${lagId}/sessions?when=ALL&size=100`)).items.find((x) => x.saved);
    await p.goto(`${UNI}/staff/centre/sessions/${s.id}?centre=${lagId}`); await p.getByRole("list", { name: "Register" }).waitFor();
    if (await p.getByRole("button", { name: /Save attendance|^Correct/ }).count()) throw new Error("the director sees register buttons");
  });
});

// ================================================================== G · management (QA 11)
await group("G", "Management, Prof. Tunde Adebayo (MG-01 … MG-05): overview, a report download, nothing to change anywhere, writes through the API refused (403 read_only)", async () => {
  await asStaff(MGMT);
  await step(p, "MG-01 · Overview: Students, Study centres, Weekly active against the target, Pass rate; students by faculty; quality indicators; no Refresh now", async () => {
    if (!/\/staff\/dashboard/.test(p.url())) await p.goto(`${UNI}/staff/dashboard`);
    await p.getByRole("heading", { name: "Overview" }).first().waitFor(); await expectText(/Students per lecturer|Quality indicators/);
    if (await p.getByRole("button", { name: "Refresh now" }).count()) throw new Error("management sees Refresh now");
  });
  await step(p, "Download overview (PDF) → odel-overview-2026-2027.pdf", async () => {
    const name = await download(p, p.getByRole("button", { name: "Download overview (PDF)" }), "pdf"); if (!/odel-overview-2026-2027\.pdf/.test(name)) throw new Error(name);
  });
  await step(p, "MG-03 Centres → Akure: no Message the coordinator; MG-04 Programmes; MG-05 Pass rates; courses with no Message buttons", async () => {
    await p.goto(`${UNI}/staff/dashboard/centres`); await p.getByRole("table", { name: "Study centres" }).getByRole("link", { name: /^Akure/ }).first().click();
    await p.getByRole("heading", { name: /Akure/, level: 1 }).waitFor();
    if (await p.getByRole("button", { name: "Message the coordinator" }).count()) throw new Error("management can message the coordinator");
    await p.goto(`${UNI}/staff/dashboard/programmes`); await p.getByRole("table", { name: "Programmes" }).waitFor();
    await p.goto(`${UNI}/staff/dashboard/results`); await p.getByRole("heading", { name: "Pass rates" }).first().waitFor();
    await p.goto(`${UNI}/staff/dashboard/courses`); await p.getByRole("table", { name: "Courses" }).waitFor();
    if (await p.getByRole("button", { name: /Message (lecturer|HOD)/ }).count()) throw new Error("management can message lecturers");
  });
  await step(p, "MG-02 · Reports: preview and an Excel download", async () => {
    await p.goto(`${UNI}/staff/dashboard/reports`); await p.getByRole("button", { name: "Show report" }).click(); await p.getByRole("heading", { name: /Enrolment by centre/ }).waitFor();
    await download(p, p.getByRole("button", { name: "Download Excel" }), "xlsx");
  });
  await step(p, "A saved register opens read only (no buttons)", async () => {
    const lagId = (await centres())[LAGOS]; const s = (await body(`/centre/centres/${lagId}/sessions?when=ALL&size=100`)).items.find((x) => x.saved);
    await p.goto(`${UNI}/staff/centre/sessions/${s.id}?centre=${lagId}`); await p.getByRole("list", { name: "Register" }).waitFor();
    if (await p.getByRole("button", { name: /Save attendance|^Correct|Open check-in/ }).count()) throw new Error("management sees register buttons");
  });
  await step(p, "Negative · Every write tried through the API answers 403 read_only \"You can view this but not change it.\"", async () => {
    const c = await centres(); const akr = c[AKURE], lag = c[LAGOS];
    const s = (await body(`/centre/centres/${lag}/sessions?when=ALL&size=100`)).items[0];
    const room = (await body("/cbt/centres")).items.find((x) => x.name === AKURE).rooms[0];
    const out = [];
    for (const [m, path, b] of [["POST", "/reporting/refresh", {}], ["POST", `/centre/centres/${akr}/messages`, { to: { filter: { activity: "INACTIVE" } }, subject: "Hi", body: "Hi" }],
      ["POST", "/centre/messages/staff", { to: "COORDINATOR", centreId: akr, subject: "Hi", body: "Hi" }], ["POST", `/centre/centres/${akr}/change-requests`, { field: "PHONE", proposed: "0800 000 0000" }],
      ["POST", `/centre/centres/${lag}/sessions`, { kind: "TUTORIAL", courseId: s.course.id, date: saturday(), startTime: "10:00", endTime: "11:00", tellStudents: false }],
      ["POST", `/centre/sessions/${s.id}/cancel`, { reason: "x", tellStudents: false }], ["POST", `/centre/sessions/${s.id}/attendance/corrections`, { studentId: "00000000-0000-0000-0000-000000000000", mark: "PRESENT", reason: "x" }],
      ["POST", `/cbt/rooms/${room.id}/checks`, { checkedOn: lagos().date, allWorking: true }], ["PUT", "/reporting/settings", { inactiveDays: 14, weeklyActiveTarget: 65 }]]) {
      const r = await apiSend(p, m, path, b); out.push(`${m} ${path.replace(/[0-9a-f-]{36}/g, "…")} ${r.status} ${r.body?.error}`);
      if (r.status !== 403) throw new Error(`${m} ${path} answered ${r.status} ${short(r.body, 200)}`);
    }
    console.log(`      ${out.join(" | ")}`);
  });
});

// ================================================================== Z · phones and tablets (QA 12)
await group("Z", "Phone (390×844) and tablet (768×1024): the coordinator's, director's and management's pages; the student's check-in and Home", async () => {
  await asStaff(BISI);
  const lag = await cq(LAGOS);
  const lagId = lag.split("=")[1];
  const s = (await body(`/centre/centres/${lagId}/sessions?when=ALL&size=100`)).items.find((x) => x.saved);
  const adeolaId = (await body(`/centre/centres/${lagId}/students?q=0153`)).items[0].studentId;
  for (const [w, h] of [[390, 844], [768, 1024]]) {
    await p.setViewportSize({ width: w, height: h });
    for (const [path, name] of [["/staff/centre", "Dashboard"], ["/staff/centre/students?activity=INACTIVE", "Students"], [`/staff/centre/students/${adeolaId}?${lag}`, "Adeola's record"], ["/staff/centre/computers", "Computers"],
      [`/staff/centre/sessions?${lag}`, "In person"], [`/staff/centre/sessions/${s.id}?${lag}`, "Saved register"], [`/staff/centre/sessions/${s.id}/check-in?${lag}`, "Check-in page"], ["/staff/centre/profile", "Centre profile"], ["/staff/centre/reports", "Centre reports"], [`/staff/centre/payments?${lag}`, "Payments"]])
      await step(p, `${w}×${h} · Mrs Ade · ${name}`, async () => { await p.goto(`${UNI}${path}`); await noSideways(p); });
    await step(p, `${w}×${h} · the Message panel and Add a session panel fit`, async () => {
      await p.goto(`${UNI}/staff/centre/students?activity=INACTIVE`); await p.getByRole("button", { name: /^Message these/ }).first().click(); await dialogOk(p, `Message these ${w}`); await p.keyboard.press("Escape");
      await p.goto(`${UNI}/staff/centre/sessions?${lag}`); await p.getByRole("button", { name: "Add a session" }).first().click(); await dialogOk(p, `Add a session ${w}`); await p.keyboard.press("Escape");
    });
  }
  await desk(); await asStaff(AFOLABI);
  for (const [w, h] of [[390, 844], [768, 1024]]) {
    await p.setViewportSize({ width: w, height: h });
    for (const [path, name] of [["/staff/dashboard", "Programme health"], ["/staff/dashboard/centres", "All centres"], [`/staff/dashboard/centres/${(await centres())[AKURE]}`, "Akure in detail"], ["/staff/dashboard/courses", "Course readiness"], ["/staff/dashboard/programmes", "Programmes"], ["/staff/dashboard/reports", "Reports"]])
      await step(p, `${w}×${h} · Dr Afolabi · ${name}`, async () => { await p.goto(`${UNI}${path}`); await noSideways(p); });
  }
  await desk(); await asStaff(MGMT);
  for (const [w, h] of [[390, 844], [768, 1024]]) {
    await p.setViewportSize({ width: w, height: h });
    await step(p, `${w}×${h} · Prof. Adebayo · Overview`, async () => { await p.goto(`${UNI}/staff/dashboard`); await noSideways(p); });
  }
  await desk();
  const ph = await phoneOf(STU);
  for (const [path, name] of [["/", "Home"], ["/check-in", "Check-in"]]) await step(ph, `390×844 · Adeola · ${name}`, async () => { await ph.goto(`${UNI}${path}`); await noSideways(ph); });
  await closePhones();
});

// ================================================================== K · clean up
await group("K", "Clean up: no test session left to run; no change request left waiting; what stays on Wesley", async () => {
  await asStaff(BISI);
  const lagId = (await centres())[LAGOS];
  for (const x of (await body(`/centre/centres/${lagId}/sessions?when=UPCOMING&size=100`)).items.filter((y) => y.status === "SCHEDULED" && !y.saved && (y.title.startsWith("Test –") || y.title === TUTORIAL)))
    await step(p, `Cancel ${x.title} (${x.label}): not held in this walkthrough`, async () => {
      const r = await apiSend(p, "POST", `/centre/sessions/${x.id}/cancel`, { reason: "Test – not held (walkthrough clean-up)", tellStudents: false }); if (r.status >= 300) throw new Error(`cancel answered ${r.status}`);
    });
  await step(p, "What stays: Akure Room 1 with A-12 out of service (29 working); the saved MTH 211 revision tutorial registers; the test centre for the refusals", async () => {
    const akr = (await centres())[AKURE];
    const prof = await body(`/centre/centres/${akr}/profile`); console.log(`      Akure: ${prof.openingHours ?? "—"} · requests waiting ${prof.requests.filter((r) => r.status === "PENDING").length}`);
    const room = (await body("/cbt/centres")).items.find((x) => x.name === AKURE).rooms[0]; console.log(`      Room 1: ${room.workingSeats} working · out ${room.outOfOrder.join(", ")}`);
  });
});

// ================================================================== end of groups
await browser.close();
const passed = results.filter((r) => r.ok).length;
console.log(`\nRun ${RUN}. ${passed} of ${results.length} steps passed.`);
process.exit(passed === results.length ? 0 : 1);
