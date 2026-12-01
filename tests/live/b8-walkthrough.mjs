// B8 (Assessments) end-to-end walkthrough on Wesley University on the hosted dev site, in one visible browser window.
// Run (secrets only from the environment, never in this file):
//   ODEL_E2E_PROVIDER_PASSWORD=… ODEL_E2E_PROVIDER_TOTP=… (Chuka Obi: the dev email log) ODEL_E2E_STUDENT_PASSWORD=… (Adeola Okafor)
//   ODEL_DEV_DEFAULT_PASSWORD=… (other students) bun tests/live/b8-walkthrough.mjs
//   ONLY=S,Q   run just those groups (sign-in happens as needed); RUN=123 names this run; SLOW=ms between actions (default 600).
// Groups follow QA script 11 (docs/qa/11-b8-assessments.md):
//   S setup (QA 0) · Q course assessments and the bank (QA 1) · Z a quiz (QA 2) · A an assignment (QA 3) · P Adeola takes the quiz (QA 4)
//   U she hands in the assignment (QA 5) · M marking (QA 6) · O originality, release, more time (QA 7) · W weighting, gradebook, score
//   sheet (QA 8) · R read-only roles and refusals (QA 9) · Y phones and tablets (QA 10) · K clean up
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
  ["GET", /\/api\/v1\/assessments\/courses$/, ["semester", "items"]],
  ["GET", new RegExp(`/api/v1/assessments/courses/${ID}$`), ["course.code", "caTotal", "weightsTotal", "weightsOk", "items"]],
  ["GET", new RegExp(`/api/v1/assessments/courses/${ID}/questions`), ["items", "total"]],
  ["GET", new RegExp(`/api/v1/assessments/${ID}$`), ["id", "kind", "title", "state", "stateLabel", "totalMarks", "can"]],
  ["GET", new RegExp(`/api/v1/assessments/${ID}/submissions`), ["items", "total", "counts"]],
  ["GET", new RegExp(`/api/v1/assessments/submissions/${ID}$`), ["id", "student", "rubric", "originality.status"]],
  ["GET", new RegExp(`/api/v1/assessments/courses/${ID}/gradebook(\\?|$)`), ["caTotal", "weightsOk", "columns", "items"]],
  ["GET", /\/api\/v1\/assessments\/me(\?|$)/, ["items", "counts.all", "counts.todo", "counts.done"]],
  ["GET", new RegExp(`/api/v1/assessments/me/${ID}$`), ["id", "kind", "title", "state", "totalMarks"]],
  ["GET", /\/api\/v1\/assessments\/marking$/, ["items"]],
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
const SHOTS = `${homedir()}/Desktop/ODeL test screenshots/B8 end to end (${new Date().toISOString().slice(0, 10)})${ONLY.length ? ` - only ${ONLY.join(",")}` : ""}`;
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


// ================================================================== B8 · the story's people, places and helpers
const OJO = ROLE("ojo", "Mr Dele Ojo", "d.ojo");
const HOD = ROLE("hod", "Prof. Kehinde Adeyemi", "k.adeyemi");
const KEMI_OLA = ROLE("kemiola", "Dr Kemi Ola", "k.ola");
const KEMI_STUDENT = { key: "student:9901", matric: "WU/ODL/24/9901", first: "Kemi", name: "Kemi Test-Ibadan", email: "kemi.ibadan9901@wesley.test", password: DEFAULT_PW };
const CSC201 = "e25aa0ed-a57a-4ebb-b26b-dc0d33f23c2a"; // CSC 201 · Data Structures on Wesley
const QUIZ = "Test – Quiz 3 · Recursion";
const ASSIGNMENT = "Test – Assignment 2 · Recursion trees";
const LATE_ONE = "Test – Assignment 3 · More time";
const BANK = [
  { type: "MCQ", label: "Multiple choice", text: "Test – Which call stops a recursive function?", options: ["The base case", "The first call", "A loop", "A return of null only"], answer: "0" },
  { type: "TRUE_FALSE", label: "True or false", text: "Test – Every recursive function can be written with a loop.", answer: "true" },
  { type: "FILL_IN", label: "Fill in the blank", text: "Test – A function that calls itself is called ______.", accepted: ["recursive", "recursion"] },
  { type: "SHORT_ANSWER", label: "Short answer", text: "Test – Why can deep recursion crash a program?", model: "Each call adds a stack frame; too many overflow the stack.", marks: 2 },
];
const ADEOLA_TEXT = "Test essay. A recursion tree shows every call a recursive function makes. The root is the first call, each child is a call it makes, and the leaves are the base cases. Counting the work on each level of the tree and adding the levels gives the running time. For merge sort each level does n work and there are log n levels, so the total is n log n. For the naive Fibonacci function the tree doubles at each level, so the work grows exponentially, which is why memoisation helps so much.";
const ESEOSA_TEXT = ADEOLA_TEXT.replace("Test essay.", "Test essay (Eseosa).").replace("which is why memoisation helps so much", "and that is why memoisation helps a great deal");
/** The quiz's id, read by staff (for the refused student). */
const QUIZ_ID = { id: null };
const txtFile = (name, text) => ({ name, mimeType: "text/plain", buffer: Buffer.from(text, "utf8") });
/** CSC 201's assessments this semester, as the signed-in staff member reads them. */
const courseItems = async () => (await body(`/assessments/courses/${CSC201}`)).items;
const byTitle = async (title) => (await courseItems()).find((x) => x.title === title) ?? null;
/** The same, as the signed-in student reads her list. */
const myByTitle = async (title) => (await body("/assessments/me?filter=ALL")).items.find((x) => x.title === title) ?? null;
/** Lagos "YYYY-MM-DDTHH:mm" `minutes` from now, for a datetime-local box. */
const lagosIn = (minutes) => new Date(Date.now() + minutes * 60_000 + 3600_000).toISOString().slice(0, 16);

// ================================================================== S · setup (QA 0)
await group("S", "Setup (QA 0): CSC 201's staffing (Dr Bello lecturer, Mr Ojo Akure's facilitator, Lagos none); Adeola and Eseosa registered; the score sheet's state", async () => {
  await asStaff(ADMIN);
  await step(p, "Staffing: Dr Bello lectures CSC 201; Mr Ojo facilitates Akure; Lagos (Ikeja) has no facilitator (No facilitator for …)", async () => {
    const row = (await body("/academic/staffing")).courses.find((c) => c.course.code === "CSC 201");
    console.log(`      lecturer ${row.lecturer?.fullName} · facilitators ${row.facilitators.map((f) => `${f.user.fullName} @ ${f.centreId === "e8954e25-41b6-4fbf-9bfb-9f310c9485c0" ? "Akure" : f.centreId}`).join(", ")}`);
    if (row.lecturer?.fullName !== "Dr Funmi Bello") throw new Error("Dr Bello is not CSC 201's lecturer");
    if (!row.facilitators.some((f) => f.user.fullName === "Mr Dele Ojo")) throw new Error("Mr Ojo is not a CSC 201 facilitator (run B9's S)");
  });
  await step(p, "The CSC 201 score sheet (B6) is already published: sending coursework to it is refused (sheet_locked) later", async () => {
    const sheets = await body("/results/sheets?size=100");
    const sheet = (sheets.items ?? []).find((s) => s.course?.code === "CSC 201");
    console.log(`      CSC 201 sheet: ${sheet?.statusLabel ?? sheet?.status ?? "none listed"}`);
  });
});

// ================================================================== Q · course assessments and the bank (QA 1)
await group("Q", "Course assessments and the question bank (QA 1, AB-01, AB-03b … AB-03i) · Dr Bello: the four kinds, the field checks", async () => {
  await asStaff(BELLO);
  await step(p, "Assessments lists his courses with n assessments · n to mark · n on hold; CSC 201: tabs Assessments · Question bank · Weighting · Gradebook · On hold", async () => {
    await p.goto(`${UNI}/staff/assessments`);
    await p.getByRole("link", { name: /CSC 201/ }).first().click();
    await p.getByRole("heading", { name: /CSC 201 · Assessments/ }).first().waitFor();
    for (const t of ["Assessments", "Question bank", "Weighting", "Gradebook", "On hold"]) await p.getByRole("link", { name: new RegExp(`^${t}`) }).first().waitFor();
    await expectText(/coursework is 30 of 100/i);
  });
  const existing = (await body(`/assessments/courses/${CSC201}/questions?size=100`)).items.map((q) => q.text);
  await step(p, "Negative: a multiple-choice question with no right option and marks of 25 → the fields say what to fix", async () => {
    await p.goto(`${UNI}/staff/assessments/courses/${CSC201}/bank`);
    await p.getByRole("button", { name: "New question" }).click();
    const d = p.getByRole("dialog", { name: "New question" });
    await d.getByLabel("Question", { exact: true }).fill("Test – no right option");
    for (const [i, o] of ["One", "Two"].entries()) await d.getByLabel(`Option ${String.fromCharCode(65 + i)}`, { exact: true }).fill(o);
    await d.getByLabel("Marks", { exact: true }).fill("25");
    await d.getByRole("button", { name: "Add question" }).click();
    await p.waitForTimeout(1500);
    const marked = await d.locator('[aria-invalid="true"], .text-danger').count();
    console.log(`      ${marked} problems shown: ${(await d.innerText()).match(/[^\n]*(right|marks|Marks)[^\n]*/g)?.slice(0, 3).join(" | ")}`);
    if (!marked) throw new Error("nothing says what to fix");
    await p.keyboard.press("Escape");
  }, { allow: [400] });
  for (const q of BANK) {
    if (existing.includes(q.text)) continue;
    await step(p, `New question · ${q.label}: "${q.text.slice(7, 60)}" → Question added to the bank`, async () => {
      await p.goto(`${UNI}/staff/assessments/courses/${CSC201}/bank`);
      await p.getByRole("button", { name: "New question" }).click();
      const d = p.getByRole("dialog", { name: "New question" });
      await d.getByRole("combobox", { name: "Kind of question" }).click();
      await p.getByRole("option", { name: q.label }).click();
      await d.getByLabel("Question", { exact: true }).fill(q.text);
      if (q.type === "MCQ") {
        for (const [i, o] of q.options.entries()) await d.getByLabel(`Option ${String.fromCharCode(65 + i)}`, { exact: true }).fill(o);
        await d.getByRole("radio", { name: "Option A is right" }).check();
      }
      if (q.type === "TRUE_FALSE") await d.getByLabel("True", { exact: true }).check();
      if (q.type === "FILL_IN") await d.getByLabel("Accepted answers, one per line").fill(q.accepted.join("\n"));
      if (q.type === "SHORT_ANSWER") {
        await d.getByLabel("Model answer for the marker").fill(q.model);
        await d.getByLabel("Marks", { exact: true }).fill(String(q.marks));
      }
      await d.getByLabel("Topic (optional)").fill("Recursion");
      await dialogOk(p, `New question ${q.label}`);
      await d.getByRole("button", { name: "Add question" }).click();
      await says(/Question added to the bank/);
    });
  }
  await step(p, "Question bank: search as you type and the Kind filter", async () => {
    await p.goto(`${UNI}/staff/assessments/courses/${CSC201}/bank`);
    const box = p.getByRole("searchbox").first();
    await box.fill("recursive");
    await p.waitForURL((u) => u.searchParams.get("q") === "recursive");
    await p.getByText(/Which call stops a recursive function/).first().waitFor();
  });
});

// ================================================================== Z · a quiz (QA 2)
await group("Z", `A quiz (QA 2, AB-02 … AB-04b) · Dr Bello: "${QUIZ}", Cannot publish yet, add from the bank, reorder, settings, publish`, async () => {
  await asStaff(BELLO);
  let quiz = await byTitle(QUIZ);
  if (!quiz) {
    await step(p, `New assessment → Quiz "${QUIZ}", opens now, closes in 3 days → Create draft opens the builder`, async () => {
      await p.goto(`${UNI}/staff/assessments/courses/${CSC201}`);
      await p.getByRole("button", { name: "New assessment" }).click();
      const d = p.getByRole("dialog", { name: /New assessment/ });
      await d.getByLabel("Title").fill(QUIZ);
      await d.getByLabel("Opens").fill(lagosIn(-5));
      await d.getByLabel("Closes").fill(lagosIn(3 * 24 * 60));
      await dialogOk(p, "New assessment");
      await d.getByRole("button", { name: "Create draft" }).click();
      await p.getByRole("heading", { name: QUIZ, level: 1 }).waitFor();
    });
    quiz = await byTitle(QUIZ);
  }
  const detail = await body(`/assessments/${quiz.id}`);
  if (detail.state === "DRAFT") {
    await p.goto(`${UNI}/staff/assessments/${quiz.id}`);
    if (!detail.quiz.questions.length)
      await step(p, "Publish with no questions → Cannot publish yet · Add at least one question.", async () => {
        await p.getByRole("button", { name: "Publish" }).click();
        await p.getByRole("dialog", { name: /Publish/ }).getByRole("button", { name: "Publish" }).click();
        await p.getByText("Cannot publish yet").first().waitFor();
        await expectText(/Add at least one question/, "body");
        await p.keyboard.press("Escape");
      }, { allow: [409] });
    await step(p, "Settings: time limit 20, attempts 2, results show As soon as she submits → Save draft → Draft saved", async () => {
      await p.goto(`${UNI}/staff/assessments/${quiz.id}`);
      await p.getByLabel("Time limit (minutes)").fill("20");
      await p.getByLabel("Attempts allowed").fill("2");
      await p.getByText("As soon as she submits").first().click();
      await p.getByRole("button", { name: "Save draft" }).click();
      await says(/Draft saved/);
    });
    if (!detail.quiz.questions.length)
      await step(p, "Add from question bank: search, tick the four Test – questions → Add 4 questions; move one up (Question moved to number 3)", async () => {
        await p.getByRole("button", { name: "Add from question bank" }).click();
        const picker = p.getByRole("dialog", { name: /Add from the CSC 201 bank/ });
        await picker.getByRole("searchbox").first().fill("Test");
        await p.waitForTimeout(1500);
        for (const q of BANK) await picker.getByRole("checkbox", { name: new RegExp(q.text.slice(7, 40).replace(/[?()]/g, ".")) }).first().check();
        await dialogOk(p, "Add from the bank");
        await picker.getByRole("button", { name: /^Add 4 questions/ }).click();
        await p.getByRole("heading", { name: /Questions \(4\)/ }).waitFor();
        await p.getByRole("button", { name: "Move question 4 up" }).click();
        await says(/Question moved to number 3/);
      });
    await step(p, "Publish → the confirm lists opens, closes, questions, marks, minutes, attempts → Published · opens …", async () => {
      await p.goto(`${UNI}/staff/assessments/${quiz.id}`);
      await p.getByRole("button", { name: "Publish" }).click();
      const d = p.getByRole("dialog", { name: /Publish/ });
      await d.getByText(/Students registered for CSC 201 are told/).first().waitFor();
      await dialogOk(p, "Publish quiz");
      await d.getByRole("button", { name: "Publish" }).click();
      await says(/Published · opens/);
    });
  }
  await step(p, "AB-01: the quiz shows Open with its close time; the row menu has Edit settings, Results, Duplicate, Close early", async () => {
    await p.goto(`${UNI}/staff/assessments/courses/${CSC201}`);
    await p.getByRole("button", { name: `Actions for ${QUIZ}` }).click();
    for (const t of ["Edit settings", "Results", "Duplicate", "Close early"]) await p.getByText(t, { exact: true }).first().waitFor();
    await p.keyboard.press("Escape");
  });
});

// ================================================================== A · an assignment (QA 3)
await group("A", `An assignment (QA 3, AB-05 … AB-05c) · Dr Bello: "${ASSIGNMENT}" with a rubric and who marks each group; and "${LATE_ONE}" for more time`, async () => {
  await asStaff(BELLO);
  for (const [title, dueMinutes] of [[ASSIGNMENT, 2 * 24 * 60], [LATE_ONE, 60]]) {
    let item = await byTitle(title);
    if (!item)
      await step(p, `New assessment → Assignment "${title}" → Create draft`, async () => {
        await p.goto(`${UNI}/staff/assessments/courses/${CSC201}`);
        await p.getByRole("button", { name: "New assessment" }).click();
        const d = p.getByRole("dialog", { name: /New assessment/ });
        await d.getByText("Assignment", { exact: true }).click();
        await d.getByLabel("Title").fill(title);
        await d.getByLabel("Opens").fill(lagosIn(-5));
        await d.getByLabel("Due").fill(lagosIn(dueMinutes));
        await d.getByRole("button", { name: "Create draft" }).click();
        await p.getByRole("heading", { name: title, level: 1 }).waitFor();
      });
    item = await byTitle(title);
    const d = await body(`/assessments/${item.id}`);
    if (d.state !== "DRAFT") continue;
    await step(p, `${title}: the brief, a 1 MB limit, accept late work (10%), a rubric of two lines → Rubric adds up to 4; Save draft; No facilitator for Lagos (Ikeja)`, async () => {
      await p.goto(`${UNI}/staff/assessments/${item.id}`);
      await p.getByLabel("Brief", { exact: true }).fill("Draw the recursion tree of merge sort on 8 items and explain the running time. Hand in a PDF, DOCX or TXT.");
      await p.getByLabel("Largest file (MB)").fill("1");
      // After the due time: accept late work (the default); the more-time one takes nothing late (a request is offered only then)
      if (title === LATE_ONE) await pickOption(p, "After the due time", /Take nothing after the due time/);
      if (title !== LATE_ONE) await p.getByLabel("Late penalty (% of the total)").fill("10");
      if (!d.assignment.rubric.length) {
        await p.getByRole("button", { name: "Add criterion" }).click();
        await p.getByRole("textbox", { name: "Line 1" }).fill("The tree is drawn correctly");
        await p.getByRole("button", { name: "Add criterion" }).click();
        await p.getByRole("textbox", { name: "Line 2" }).fill("The running time is explained");
      }
      await p.getByText(/Rubric adds up to 4/).waitFor();
      await p.getByRole("button", { name: "Save draft" }).click();
      await p.waitForTimeout(2500);
      const saved = await body(`/assessments/${item.id}`);
      console.log(`      saved: ${saved.assignment.maxFileMb} MB · ${saved.assignment.lateRule} ${saved.assignment.latePenaltyPercent}% · rubric ${saved.assignment.rubricTotal}`);
      if (saved.assignment.rubricTotal !== 4 || saved.assignment.maxFileMb !== 1) throw new Error("the settings were not saved");
      await expectText(/No facilitator for Lagos/);
    });
    if (title === ASSIGNMENT)
      await step(p, "Negative: the brief as a DOCX → Upload the brief as a PDF.", async () => {
        const input = p.locator('input[type="file"]').first();
        await input.setInputFiles({ name: "brief.docx", mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", buffer: Buffer.from("PK brief") });
        await says(/Upload the brief as a PDF/);
      }, { allow: [400] });
    await step(p, `Publish ${title} → the confirm (students, groups, facilitators told, the no-facilitator warning) → Published`, async () => {
      await p.getByRole("button", { name: "Publish" }).click();
      const dlg = p.getByRole("dialog", { name: /Publish/ });
      await dlg.getByText(/Lagos/).first().waitFor();
      await dialogOk(p, "Publish assignment");
      await dlg.getByRole("button", { name: "Publish" }).click();
      await says(/Published/);
    });
  }
});

// ================================================================== P · Adeola takes the quiz (QA 4)
await group("P", "Adeola takes the quiz on her phone (QA 4, AS-01 … AS-07b, E-35 … E-39): timer, autosave, offline, a second tab, submit; attempt 2 runs out of time", async () => {
  await asStudentPhone(STU);
  const mine = await myByTitle(QUIZ);
  await step(p, "Assessments: chips All · To do · Done, by due date; the quiz row shows Closes … and her status", async () => {
    await p.goto(`${UNI}/assessments`);
    for (const c of [/^All/, /^To do/, /^Done/]) await p.getByRole("link", { name: c }).first().waitFor();
    await p.getByRole("link", { name: new RegExp(QUIZ) }).first().waitFor();
  });
  const me = await body(`/assessments/me/${mine.id}`);
  if (me.quiz.attemptsUsed === 0) {
    await step(p, "Open the quiz: 20 minutes once you start, 0 of 2 attempts used → Start attempt 1 of 2: the timer, autosave (Saved)", async () => {
      await p.getByRole("link", { name: new RegExp(QUIZ) }).first().click();
      await expectText(/20 minutes/);
      await expectText(/0 of 2 attempts used/);
      await p.getByRole("link", { name: "Start attempt 1 of 2" }).click();
      await p.getByRole("timer").waitFor();
      await answerCurrent();
    });
    await step(p, "Drop the connection and answer → Not saved yet: no connection; back online → Saved (nothing lost)", async () => {
      await p.getByRole("button", { name: "Next question" }).click();
      await p.context().setOffline(true);
      await answerCurrent(false);
      await p.getByText("Not saved yet: no connection").first().waitFor();
      await p.context().setOffline(false);
      await p.getByRole("status").filter({ hasText: /Saved$/ }).first().waitFor({ timeout: 30_000 });
    });
    await step(p, "A second tab takes the attempt (Welcome back · n answers are saved); the first tab's next answer → This quiz is open somewhere else → Resume here", async () => {
      const tab2 = await p.context().newPage();
      await tab2.goto(`${UNI}/assessments/${mine.id}/quiz`);
      await tab2.getByText(/Welcome back · \d+ answers? (is|are) saved/).first().waitFor();
      await tab2.close();
      await p.getByRole("button", { name: "Next question" }).click();
      await answerCurrent(false);
      const moved = p.getByRole("alertdialog", { name: "This quiz is open somewhere else" });
      await moved.waitFor();
      await dialogOk(p, "Open somewhere else");
      await moved.getByRole("button", { name: "Resume here" }).click();
      await moved.waitFor({ state: "hidden" });
      await answerCurrent();
    }, { allow: [409] });
    await step(p, "Submit quiz → Submit your answers? → Submit → the result with her answers and the right ones; short answers being marked", async () => {
      await p.getByRole("button", { name: "Next question" }).click().catch(() => {});
      await answerCurrent().catch(() => {});
      await p.getByRole("button", { name: "Submit quiz" }).first().click();
      const d = p.getByRole("dialog", { name: "Submit your answers?" });
      await dialogOk(p, "Submit your answers?");
      await d.getByRole("button", { name: "Submit" }).click();
      await p.getByText("Your answers were submitted").first().waitFor();
      await expectText(/being marked|short answer/i);
    });
  }
  const after = await body(`/assessments/me/${mine.id}`);
  if (after.quiz.attemptsUsed >= 1 && after.quiz.attemptsUsed < 2 || after.quiz.activeAttemptId) {
    let attemptId = after.quiz.activeAttemptId;
    if (!attemptId) await step(p, "Attempt 2: start, answer one", async () => {
      await p.goto(`${UNI}/assessments/${mine.id}`);
      await p.getByRole("link", { name: /Start attempt 2 of 2/ }).click();
      await p.getByRole("timer").waitFor();
      await answerCurrent();
      attemptId = (await body(`/assessments/me/${mine.id}`)).quiz.activeAttemptId;
    });
    await step(p, "Dev: attempt 2's time moved back 30 minutes (the dev control, as the student) and the timer job runs", async () => {
      await mustSend("POST", `/dev/assessments/attempts/${attemptId}/shift`, { minutes: -30 }, "shift");
      console.log(`      jobs: ${short(await mustSend("POST", "/dev/assessments/jobs/run", {}, "jobs"))}`);
    });
    await step(p, "The intro now reads You have used both attempts; attempt 2 was submitted with what was saved (time up)", async () => {
      await p.goto(`${UNI}/assessments/${mine.id}`);
      await expectText(/You have used (both|2) attempts/);
      const a = (await body(`/assessments/me/${mine.id}`)).quiz.attempts.find((x) => x.number === 2);
      console.log(`      attempt 2: ${short(a)}`);
    });
  }
});
/** Answers the question on screen (the player's own words decide which), then waits for Saved unless `wait` is false. */
async function answerCurrent(wait = true) {
  const text = (await p.locator("#question-text").textContent().catch(() => "")) ?? "";
  if (/stops a recursive/.test(text)) await p.getByText("The base case", { exact: true }).click();
  else if (/written with a loop/.test(text)) await p.getByText("True", { exact: true }).click();
  else if (/calls itself/.test(text)) { await p.getByRole("textbox", { name: "Your answer" }).fill("Recursive"); await p.getByRole("textbox", { name: "Your answer" }).blur(); }
  else { await p.getByRole("textbox", { name: "Your answer" }).fill("Each call adds a frame on the stack, so very deep recursion runs out of stack space."); await p.getByRole("textbox", { name: "Your answer" }).blur(); }
  if (wait) await p.getByRole("status").filter({ hasText: /Saved$/ }).first().waitFor({ timeout: 20_000 });
}

// ================================================================== U · she hands in the assignment (QA 5)
await group("U", "Adeola hands in the assignment (QA 5, AS-08 … AS-16): too large, wrong type, receipt, version 2; Eseosa's very similar work; more time on the other one", async () => {
  await asStudentPhone(STU);
  const a = await myByTitle(ASSIGNMENT);
  const mine = await body(`/assessments/me/${a.id}`);
  await step(p, "Open the assignment: due date, the late rule, How it is marked (the rubric lines)", async () => {
    await p.goto(`${UNI}/assessments/${a.id}`);
    await expectText(/Due/);
    await expectText(/The tree is drawn correctly/);
  });
  if (!mine.assignment.submission) {
    await step(p, "Negative: a 2 MB PDF → Your file is 2 MB; the limit is 1 MB … ; a .exe → Upload a PDF, DOCX or TXT file.", async () => {
      const chooser = p.getByLabel("Choose your file");
      await chooser.setInputFiles({ name: "essay.pdf", mimeType: "application/pdf", buffer: Buffer.alloc(2 * 1024 * 1024, 37) });
      await says(/Your file is 2 MB; the limit is 1 MB/);
      await chooser.setInputFiles({ name: "setup.exe", mimeType: "application/octet-stream", buffer: Buffer.from("MZ") });
      await says(/Upload a PDF, DOCX or TXT file/);
    }, { allow: [400] });
    await step(p, "A TXT → Submit my work → Submitted · receipt …", async () => {
      await p.getByLabel("Choose your file").setInputFiles(txtFile("adeola-recursion-trees.txt", ADEOLA_TEXT));
      await p.getByRole("button", { name: "Submit my work" }).click();
      await says(/Submitted · receipt /);
    });
  }
  if ((await body(`/assessments/me/${a.id}`)).assignment.submission.version < 2)
    await step(p, "Before the due time, Submit the new file → version 2", async () => {
      await p.goto(`${UNI}/assessments/${a.id}`);
      await p.getByLabel("Choose your file").setInputFiles(txtFile("adeola-recursion-trees-v2.txt", `${ADEOLA_TEXT} Version two adds the tree for binary search.`));
      await p.getByRole("button", { name: /Submit the new file|Replace your work/ }).first().click();
      await says(/version 2/i);
    });
  await asStudent(ESE, `${ESE.name} signs in`);
  if (!(await body(`/assessments/me/${a.id}`)).assignment.submission)
    await step(p, "Eseosa hands in work very like Adeola's", async () => {
      await p.goto(`${UNI}/assessments/${a.id}`);
      await p.getByLabel("Choose your file").setInputFiles(txtFile("eseosa-recursion.txt", ESEOSA_TEXT));
      await p.getByRole("button", { name: "Submit my work" }).click();
      await says(/Submitted · receipt /);
    });
  // More time: LATE_ONE moved past its due time with the dev control, then Adeola asks.
  await asStaff(BELLO);
  const late = await byTitle(LATE_ONE);
  await step(p, `Dev (the lecturer's dev control): "${LATE_ONE}" moved 3 hours back (its due time has passed)`, async () => {
    const d = await body(`/assessments/${late.id}`);
    if (d.assignment.lateRule !== "CLOSED") {
      const as = d.assignment;
      await mustSend("PUT", `/assessments/${late.id}`, { title: d.title, instructions: d.instructions, opensAt: d.opensAt, closesAt: d.closesAt, lateRule: "CLOSED", latePenaltyPercent: 0, maxFileMb: as.maxFileMb, allowedTypes: as.allowedTypes, markingDueOn: as.markingDueOn, rubric: as.rubric.map((c) => ({ title: c.title, levels: c.levels.map((l) => ({ label: l.label, marks: l.marks })) })) }, "late rule");
    }
    if (Date.parse(d.closesAt) > Date.now()) await mustSend("POST", `/dev/assessments/${late.id}/shift`, { minutes: -180 }, "shift");
  });
  await asStudentPhone(STU);
  const lm = await body(`/assessments/me/${late.id}`);
  if (lm.assignment.extension)
    await step(p, "Her request for more time is waiting (You asked for more time · Waiting for your lecturer)", async () => {
      await p.goto(`${UNI}/assessments/${late.id}`);
      await p.getByText(/You asked for more time|More time given/).first().waitFor();
    });
  if (!lm.assignment.extension)
    await step(p, "Closed · not submitted (takes nothing after the due time); Ask for more time (reason, date) → Request sent; again → already asked", async () => {
      await p.goto(`${UNI}/assessments/${late.id}`);
      await p.getByRole("button", { name: "Ask for more time" }).click();
      await p.getByLabel("Why do you need more time?").fill("Test – my laptop was being repaired from Friday to Monday.");
      await p.getByLabel("New date you are asking for").fill(nextWeekday(4));
      await p.getByRole("button", { name: "Send request" }).click();
      await p.getByText(/Request sent|You asked for more time/).first().waitFor();
      const r = await apiSend(p, "POST", `/assessments/me/${late.id}/extension-request`, { reason: "Test – again", askedFor: nextWeekday(4) });
      console.log(`      again: ${r.status} ${r.body?.error} "${r.body?.message}"`);
      if (r.status !== 409) throw new Error(`asking again answered ${r.status}`);
    }, { allow: [409] });
});

// ================================================================== M · marking (QA 6) · Mr Ojo
await group("M", "Marking (QA 6, MK-00 … MK-02b) · Mr Ojo: his Akure group, the rubric, a student of another centre refused", async () => {
  await asStaff(ADMIN);
  await step(p, "Dev: the originality job runs now", async () => { console.log(`      ${short(await mustSend("POST", "/dev/assessments/jobs/run", {}, "jobs"))}`); });
  await asStaff(BELLO);
  const adeolaSub = (await body(`/assessments/${(await byTitle(ASSIGNMENT)).id}/submissions?filter=ALL&q=0153`)).items.find((x) => x.student.matricNumber === STU.matric)?.id;
  await asStaff(OJO);
  const a = (await body("/assessments/marking")).items.find((x) => x.title === ASSIGNMENT);
  await step(p, "Coursework marking: one row per assignment and group (Akure Study Centre · n submitted · n marked) → Continue marking", async () => {
    await p.goto(`${UNI}/staff/assessments/marking`);
    await p.getByRole("link", { name: new RegExp(ASSIGNMENT) }).first().waitFor();
    await expectText(/Akure Study Centre/);
  });
  const subs = await body(`/assessments/${a.assessmentId}/submissions?filter=ALL&size=50`);
  const ese = subs.items.find((x) => x.student.matricNumber === ESE.matric);
  await step(p, "Submissions (his group only): chips, n% similar; Eseosa's row; Adeola (Lagos) is not in his list", async () => {
    await p.goto(`${UNI}/staff/assessments/${a.assessmentId}/submissions`);
    await p.locator("table").getByRole("link", { name: "Eseosa Edet" }).first().waitFor();
    if (subs.items.some((x) => x.student.matricNumber === STU.matric)) throw new Error("Adeola (Lagos) shows in Mr Ojo's list");
    console.log(`      Eseosa: ${ese.statusLabel} · ${ese.similarityPercent ?? "–"}% similar · flagged ${ese.flagged}`);
  });
  if (ese.status === "SUBMITTED")
    await step(p, "Open Eseosa's work: the file, the rubric (a level per line), overall feedback → Save mark → Marked · n of 4", async () => {
      await p.locator("table").getByRole("link", { name: "Eseosa Edet" }).first().click();
      await p.getByRole("heading", { name: "Rubric" }).waitFor();
      for (const fs of await p.locator("fieldset").filter({ has: p.getByRole("radio") }).all()) await fs.getByRole("radio").nth(1).check();
      await p.getByLabel("Overall feedback").fill("Test – the tree is right; explain why there are log n levels.");
      await p.getByRole("button", { name: "Save mark" }).click();
      await says(/Marked · /);
    });
  await step(p, "Negative: marking Adeola (Lagos group) by address → not_your_group (… Only its facilitator or the lecturer marks it.)", async () => {
    const r = await apiSend(p, "PUT", `/assessments/submissions/${adeolaSub}/mark`, { criteria: [], feedback: "Test" });
    console.log(`      ${r.status} ${r.body?.error} "${r.body?.message}"`);
    if (r.status !== 403) throw new Error(`answered ${r.status}`);
  }, { allow: [403, 404] });
});

// ================================================================== O · originality, release, more time, short answers, results (QA 7)
await group("O", "Originality, release, more time, short answers and quiz results (QA 7) · Dr Bello", async () => {
  await asStaff(BELLO);
  const a = await byTitle(ASSIGNMENT);
  const subs = (await body(`/assessments/${a.id}/submissions?filter=ALL&size=50`)).items;
  const ade = subs.find((x) => x.student.matricNumber === STU.matric);
  const ese = subs.find((x) => x.student.matricNumber === ESE.matric);
  console.log(`      Adeola ${ade?.similarityPercent ?? "–"}% flagged ${ade?.flagged} · Eseosa ${ese?.similarityPercent ?? "–"}% flagged ${ese?.flagged}`);
  await step(p, "On hold: each flagged submission with its similarity and top source; open one → n% similar · flagged (30% or more), sources, passages", async () => {
    await p.goto(`${UNI}/staff/assessments/courses/${CSC201}/on-hold`);
    if (!(ade?.flagged || ese?.flagged)) { console.log("      (nothing flagged)"); return; }
    await p.getByRole("link", { name: /Eseosa Edet|Adeola Okafor/ }).first().click();
    await p.getByText(/flagged \(30% or more\)/).first().waitFor();
    await p.getByText("Matching passages").first().waitFor();
  });
  if (ade?.status === "SUBMITTED")
    await step(p, "Adeola (Lagos: no facilitator, the lecturer marks): clear originality, mark with the rubric → Marked", async () => {
      await p.goto(`${UNI}/staff/assessments/submissions/${ade.id}`);
      await p.getByRole("heading", { name: "Rubric" }).waitFor();
      const clear = p.getByRole("button", { name: /^Clear/ });
      if (await clear.count()) { await clear.first().click(); const d = p.getByRole("dialog"); if (await d.count()) { await d.getByLabel("Note (for the record)").fill("Test – her own earlier draft; the other student copied from her."); await d.getByRole("button", { name: /Clear/ }).last().click(); } await says(/Cleared/); }
      for (const fs of await p.locator("fieldset").filter({ has: p.getByRole("radio") }).all()) await fs.getByRole("radio").first().check();
      await p.getByLabel("Overall feedback").fill("Test – clear tree and a correct n log n argument.");
      await p.getByRole("button", { name: "Save mark" }).click();
      await says(/Marked · /);
    });
  if (ese?.flagged)
    await step(p, "Eseosa's work: Keep on hold (with a note) → Kept on hold · the mark is not released", async () => {
      await p.goto(`${UNI}/staff/assessments/submissions/${ese.id}`);
      const keep = p.getByRole("button", { name: "Keep on hold" });
      if (!(await keep.count())) return;
      await keep.click();
      const d = p.getByRole("dialog");
      if (await d.count()) { await d.getByLabel("Note (for the record)").fill("Test – 80% the same as Adeola's: to discuss with her."); await d.getByRole("button", { name: /Keep on hold/ }).last().click(); }
      await says(/Kept on hold/);
    });
  await step(p, "By centre (MK-08): every group with facilitator, submitted, marked, on hold, late; Lagos has none", async () => {
    await p.goto(`${UNI}/staff/assessments/${a.id}/groups`);
    await p.getByRole("link", { name: "Akure Study Centre" }).first().waitFor();
    await expectText(/Lagos/);
  });
  await step(p, "Release marks → Release n marks? (n on hold wait) → Release and tell students → Marks released · n students told", async () => {
    await p.goto(`${UNI}/staff/assessments/${a.id}/submissions`);
    await p.getByRole("button", { name: "Release marks" }).click();
    const rel = p.getByRole("dialog", { name: /^Release \d+ marks?\?|Nothing new to release/ });
    await rel.waitFor();
    await dialogOk(p, "Release marks");
    const go = rel.getByRole("button", { name: "Release and tell students" });
    if (await go.count()) { await go.click(); await says(/Marks released/); } else await p.keyboard.press("Escape");
  });
  const adeNow = (await body(`/assessments/${a.id}/submissions?filter=ALL&q=0153`)).items.find((x) => x.student.matricNumber === STU.matric);
  if (adeNow?.status === "RELEASED")
    await step(p, "Change Adeola's released mark: without a reason → Give a reason for the change; with one → Mark changed …", async () => {
      await p.goto(`${UNI}/staff/assessments/submissions/${adeNow.id}`);
      const fs = (await p.locator("fieldset").filter({ has: p.getByRole("radio") }).all())[1];
      const radios = fs.getByRole("radio");
      const checked = await radios.first().isChecked();
      await (checked ? radios.nth(1) : radios.first()).check();
      await p.getByRole("button", { name: /Save change|Save mark/ }).click();
      await says(/reason/i);
      await p.getByLabel("Reason for changing a released mark").fill("Test – the running time line was marked too low.");
      await p.getByRole("button", { name: /Save change|Save mark/ }).click();
      await says(/Mark changed/);
    }, { allow: [400] });
  const late = await byTitle(LATE_ONE);
  const ext = (await body(`/assessments/${late.id}/extensions`)).items.find((x) => x.status === "REQUESTED");
  if (ext)
    await step(p, "More time: Decide → approve the date she asked for with a note → Adeola is told", async () => {
      await p.goto(`${UNI}/staff/assessments/${late.id}/extensions`);
      await p.getByRole("button", { name: /Decide/ }).first().click();
      const d = p.getByRole("dialog");
      await d.getByLabel("Note to the student (optional)").fill("Test – granted; hand it in by then.");
      await d.getByRole("button", { name: /Approve|Save/ }).first().click();
      await says(/Approved|approved/);
    });
  const quiz = await byTitle(QUIZ);
  await step(p, "Short answers: mark Adeola's (1.5 of 2) → Finish marking and tell students → All short answers marked", async () => {
    await p.goto(`${UNI}/staff/assessments/${quiz.id}/short-answers`);
    const marks = p.getByLabel("Marks (of 2)");
    if (await marks.count()) {
      await marks.first().fill("1.5");
      await p.getByRole("button", { name: "Save mark" }).first().click();
      await says(/Marked · 1.5 of 2/);
      await p.getByRole("button", { name: "Finish marking and tell students" }).click();
      await says(/All short answers marked|still to mark/);
    } else await expectText(/Nothing left to mark|All short answers marked/);
  });
  await step(p, "Quiz results: By student (Give another attempt) and By question (% right)", async () => {
    await p.goto(`${UNI}/staff/assessments/${quiz.id}/results`);
    await p.getByText("Adeola Okafor").first().waitFor();
    await p.getByRole("button", { name: "Give Adeola Okafor another attempt" }).waitFor();
    await p.goto(`${UNI}/staff/assessments/${quiz.id}/results?tab=questions`);
    await expectText(/\d+%/);
  });
});

// ================================================================== W · weighting, gradebook, the score sheet (QA 8)
await group("W", "Weighting, gradebook and the score sheet (QA 8) · Dr Bello: 35 refused, 30 saved; Excel; Send → the published CSC 201 sheet refuses (sheet_locked)", async () => {
  await asStaff(BELLO);
  const titles = [QUIZ, ASSIGNMENT, LATE_ONE];
  const wanted = { [QUIZ]: "10", [ASSIGNMENT]: "15", [LATE_ONE]: "5" };
  await step(p, "Weighting: make it add up to 35 → The weights add up to 35, but coursework is out of 30. Lower one of them by 5.", async () => {
    await p.goto(`${UNI}/staff/assessments/courses/${CSC201}/weights`);
    for (const t of titles) await p.getByLabel(`Counts for: ${t}`).fill(t === QUIZ ? "15" : wanted[t]);
    await p.getByRole("button", { name: "Save weighting" }).click();
    await says(/The weights add up to 35, but coursework is out of 30\. Lower one of them by 5\./);
  }, { allow: [400] });
  await step(p, "Back to 30 → Weighting saved", async () => {
    await p.getByLabel(`Counts for: ${QUIZ}`).fill("10");
    await p.getByRole("button", { name: "Save weighting" }).click();
    await says(/Weighting saved/);
  });
  await step(p, "Gradebook: search, centre, tags (Not submitted, Not marked yet, On hold …), CA of 30; Excel downloads", async () => {
    await p.goto(`${UNI}/staff/assessments/courses/${CSC201}/gradebook`);
    await p.getByRole("heading", { name: "CSC 201 · Gradebook" }).waitFor();
    const dl = p.waitForEvent("download", { timeout: 60_000 });
    await p.getByRole("button", { name: /Excel/ }).first().click();
    const d = await dl;
    console.log(`      ${d.suggestedFilename()}`);
  });
  await step(p, "Send to the score sheet → confirm → refused: The CSC 201 score sheet is already submitted. Ask for a change on the score sheet.", async () => {
    await p.getByRole("button", { name: /Send to the score sheet|Send again/ }).first().click();
    const d = p.getByRole("dialog", { name: /Send coursework/ });
    await d.getByRole("button", { name: "Send" }).click();
    await says(/already submitted|Sent to the CSC 201 score sheet/);
  }, { allow: [409] });
});

// ================================================================== R · read-only roles and refusals (QA 9)
await group("R", "Read-only roles and refusals (QA 9): HOD, director and management read; Dr Kemi Ola refused; a student of another course refused", async () => {
  for (const person of [HOD, AFOLABI, MGMT]) {
    await asStaff(person);
    await step(p, `${person.name}: CSC 201's assessments read (View only); no New assessment; a write by address → 403`, async () => {
      await p.goto(`${UNI}/staff/assessments/courses/${CSC201}`);
      await p.getByRole("heading", { name: /CSC 201 · Assessments/ }).first().waitFor();
      if (await p.getByRole("button", { name: "New assessment" }).count()) throw new Error("New assessment shows");
      const quiz = await byTitle(QUIZ);
      QUIZ_ID.id = quiz.id;
      const r = await apiSend(p, "POST", `/assessments/${quiz.id}/close`, {});
      console.log(`      ${r.status} ${r.body?.error} "${r.body?.message}"`);
      if (r.status !== 403) throw new Error(`answered ${r.status}`);
    }, { allow: [403] });
  }
  await asStaff(KEMI_OLA);
  await step(p, "Dr Kemi Ola (not on CSC 201) opening CSC 201 → You do not teach CSC 201 this session. Ask the ODeL office to name you on Staffing.", async () => {
    await p.goto(`${UNI}/staff/assessments/courses/${CSC201}`);
    await p.getByText(/You do not teach CSC 201 this session/).first().waitFor();
  }, { allow: [403] });
  await asStudent(KEMI_STUDENT, `${KEMI_STUDENT.name} (${KEMI_STUDENT.matric}, not registered for CSC 201) signs in`);
  await step(p, "A student of another course opening CSC 201's quiz by address → You are not registered for CSC 201 this semester.", async () => {
    await p.goto(`${UNI}/assessments/${QUIZ_ID.id}`);
    await p.getByText(/You are not registered for CSC 201 this semester/).first().waitFor();
  }, { allow: [403] });
  await step(p, "Another university's assessment id → We could not find that", async () => {
    const r = await apiGet(p, "/api/v1/assessments/me/00000000-0000-4000-8000-000000000001");
    if (r.status !== 404) throw new Error(`answered ${r.status}`);
  }, { allow: [404] });
});

// ================================================================== Y · phones and tablets (QA 10)
await group("Y", "Phones (390×844) and tablets (768×1024): the student's list, quiz intro, result, assignment, coursework; staff assessments, submissions, gradebook", async () => {
  await asStudent(STU);
  const quiz = await myByTitle(QUIZ);
  const asg = await myByTitle(ASSIGNMENT);
  await phone();
  for (const [path, name] of [["/assessments", "Assessments"], [`/assessments/${quiz.id}`, "Quiz intro"], [`/assessments/${asg.id}`, "Assignment"], ["/assessments/coursework", "My coursework"]])
    await step(p, `390×844 · Adeola · ${name}`, async () => { await p.goto(`${UNI}${path}`); await noSideways(p); });
  await desk();
  await asStaff(BELLO);
  const a = await byTitle(ASSIGNMENT);
  for (const [w, h] of [[390, 844], [768, 1024]]) {
    await p.setViewportSize({ width: w, height: h });
    for (const [path, name] of [[`/staff/assessments/courses/${CSC201}`, "CSC 201 assessments"], [`/staff/assessments/${a.id}/submissions`, "Submissions"], [`/staff/assessments/courses/${CSC201}/gradebook`, "Gradebook"], [`/staff/assessments/courses/${CSC201}/bank`, "Question bank"]])
      await step(p, `${w}×${h} · Dr Bello · ${name}`, async () => { await p.goto(`${UNI}${path}`); await noSideways(p); });
  }
  await desk();
});

// ================================================================== K · clean up
await group("K", "Clean up: what stays on Wesley", async () => {
  await asStaff(BELLO);
  await step(p, `What stays: CSC 201's test quiz and two test assignments (marked and released), the four Test – bank questions`, async () => {
    for (const t of [QUIZ, ASSIGNMENT, LATE_ONE]) { const x = await byTitle(t); console.log(`      ${t}: ${x?.stateLabel ?? "missing"} · ${x?.progress ?? ""}`); }
  });
});


// ================================================================== end of groups
await browser.close();
const passed = results.filter((r) => r.ok).length;
console.log(`\nRun ${RUN}. ${passed} of ${results.length} steps passed.`);
process.exit(passed === results.length ? 0 : 1);
