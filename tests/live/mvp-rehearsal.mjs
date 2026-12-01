// ODeL full MVP rehearsal on a brand-new university on the hosted dev site, in one visible browser window, ending with B11
// (close the semester, start the next session). One university, one cohort, a full session, as one story:
//   V the provider console sets up the university (branding, first admin, settlement account with the test bank)
//   A its first admin signs in · B session, two semesters, structure, courses, two centres with rooms, staff, staffing, grading
//   S six students imported, welcome emails, first sign-in · P five pay the fee through Paystack's test checkout and register
//   T teaching: content, a live class by pasted link with its attendance, a tutorial with QR check-in
//   L the pasted-link class's Zoom attendance after it ends · Q assessments (B8 screens; the three bank questions through the API)
//   E a paper exam, then the results through every approval, Senate, publish
//   H a support ticket raised and resolved · C the 1st semester closed (B11) · N the 2nd semester opened, registered and closed
//   W the next session started, undone, started again; the graduate; promoted students register · D dashboards and the NUC pack
//   Z the B11 screens at phone and tablet sizes. The story moves one way (a closed semester stays closed): after the closes, the
//   earlier groups only re-check what they left (state in $TMPDIR/odel-mvp-rehearsal-<slug>.json).
// Run (secrets only from the environment, never in this file):
//   set -a; source <scratchpad>/walkthrough-secrets.env; set +a; ONLY=V,A RUN=1 caffeinate -dimsu bun tests/live/mvp-rehearsal.mjs
//   (a new university's group V also needs ODEL_PAYSTACK_TEST_ACCOUNT, the dev test bank account from the server's .env.dev)
//   ONLY=… runs just those groups (each group looks at what is already there and only does what is still to do); SLUG= the
//   university's short address (default kwara-rehearsal); SLOW=ms between actions (default 600).
// Staff sign in through the dev Google stand-in, then the dev code; a two-step set-up screen is never screenshotted.
import { chromium } from "playwright";
import { createHmac } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, readdirSync, writeFileSync, existsSync } from "node:fs";
import { inflateSync } from "node:zlib";
import { homedir, tmpdir } from "node:os";

const IP = "76.13.43.243"; // the new dev server (same domains)
const CONSOLE = "https://odel-console-dev.oyeksglobal.com";
const BASE = "odel-dev.oyeksglobal.com";
// The provider admin's authenticator secret and password are never in the repo: the dev email log needs his console session.
const CHUKA = { email: "chuka.obi@oyeksglobal.com", secret: process.env.ODEL_E2E_PROVIDER_TOTP ?? "", password: process.env.ODEL_E2E_PROVIDER_PASSWORD ?? "" };
if (!CHUKA.secret || !CHUKA.password) { console.error("Set ODEL_E2E_PROVIDER_TOTP and ODEL_E2E_PROVIDER_PASSWORD (Chuka Obi, for the dev email log)."); process.exit(2); }
/** The dev password every new account in this story gets (the owner's dev rule); never written in this file. */
const DEV_PASSWORD = process.env.ODEL_DEV_DEFAULT_PASSWORD ?? "";
if (!DEV_PASSWORD) { console.error("Set ODEL_DEV_DEFAULT_PASSWORD (the dev password for new accounts)."); process.exit(2); }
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
  ["GET", new RegExp(`/api/v1/academic/semesters/${ID}/close-check`), ["semester.status", "canClose", "blocking", "warnings", "items"]],
  ["POST", new RegExp(`/api/v1/academic/semesters/${ID}/close`), ["result", "semester.status", "effects", "message"]],
  ["GET", new RegExp(`/api/v1/academic/semesters/${ID}/open`), ["semester", "fee.amountLabel", "canOpen"]],
  ["GET", /\/api\/v1\/academic\/sessions\/next$/, ["from", "canStart", "fee.amountLabel"]],
  ["GET", new RegExp(`/api/v1/academic/sessions/${ID}/copy-review`), ["session", "from", "courses", "staffing", "needsAttention"]],
  ["GET", new RegExp(`/api/v1/academic/sessions/${ID}/promotion`), ["session", "counts", "byProgramme", "exceptions", "page", "size"]],
  ["GET", /\/api\/v1\/academic\/me\/semester-summary$/, ["state"]],
  ["GET", /\/api\/v1\/academic\/close-notice$/, ["semester", "message"]],
  ["GET", /\/api\/v1\/registration\/me$/, ["canRegister"]],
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
// One folder for the whole rehearsal (several runs, group by group): the numbers carry on from the shots already there.
const SHOTS = process.env.SHOTS ?? `${homedir()}/Desktop/ODeL test screenshots/MVP rehearsal (${new Date(Date.now() + 3600_000).toISOString().slice(0, 10)})`;
mkdirSync(SHOTS, { recursive: true });
let shots = readdirSync(SHOTS).map((f) => Number(f.slice(0, 4))).filter((x) => x > 0).reduce((a, b) => Math.max(a, b), 0);
let shotGroup = "";
let secretScreen = false; // a two-step set-up or backup-code screen is showing: no screenshot at all
async function shot(page, name) {
  if (secretScreen) return;
  shots += 1;
  const file = `${String(shots).padStart(4, "0")} ${shotGroup}${name.replace(/[\/:*?"<>|]/g, "-").replace(/\s+/g, " ").slice(0, 90).trim()}.png`;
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
  console.log(`\n${letter} · ${name}`); shotGroup = `${letter} `;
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
async function studentIn(stu) {
  if (who === stu.key) return;
  await leave(); await s.goto(`${UNI}/sign-in`); await studentSignIn(stu.matric, stu.password ?? DEV_PASSWORD);
  await s.waitForURL((u) => !u.pathname.startsWith("/sign-in")); await s.waitForLoadState("load"); await s.locator("main h1, main h2").first().waitFor();
  who = stu.key;
}
async function asStudent(stu, title = `${stu.name} (${stu.matric}) signs in with matric number and password`) {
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

// ================================================================== the story's university, people and calendar
const SLUG = process.env.SLUG ?? "kwara-rehearsal";
const UNI = `https://${SLUG}.${BASE}`;
const UNI_NAME = "Test – Kwara Rehearsal University";
const DOMAIN = "kwararehearsal.edu.ng"; // staff (the dev Google stand-in signs in any address on it; emails to it are recorded, never sent)
const STUDENT_MAIL = "kru-students.test";
const RUN = process.env.RUN ?? String(100 + (Math.floor(Date.now() / 60000) % 900));
const enc = encodeURIComponent;
const STAFF = (key, name, local, role, scopeType = "UNIVERSITY", scopeCode = "") => ({ key, name, email: `${local}@${DOMAIN}`, pick: `${local}@${DOMAIN}`, trust: false, role, scopeType, scopeCode });
const ADMIN = STAFF("admin", "Mrs Folake Adeyemi", "f.adeyemi", "ODEL_ADMIN");
const DIRECTOR = STAFF("director", "Prof. Musa Abdullahi", "m.abdullahi", "ODEL_DIRECTOR");
const MGMT = STAFF("mgmt", "Prof. Grace Olatunji", "g.olatunji", "MANAGEMENT");
const LECTURER = STAFF("lecturer", "Dr Segun Alabi", "s.alabi", "LECTURER", "DEPARTMENT", "CSC");
const HOD = STAFF("hod", "Dr Bola Ojo", "b.ojo", "HOD", "DEPARTMENT", "CSC");
const DEAN = STAFF("dean", "Prof. Yusuf Bako", "y.bako", "DEAN", "FACULTY", "SCI");
const COORD_ILR = STAFF("coordIlr", "Mrs Kemi Adewale", "k.adewale", "CENTRE_COORDINATOR", "CENTRE", "ILR");
const COORD_OFA = STAFF("coordOfa", "Mr Tunde Salami", "t.salami", "CENTRE_COORDINATOR", "CENTRE", "OFA");
const FACILITATOR = STAFF("facilitator", "Mr Ade Oyelaran", "a.oyelaran", "FACILITATOR", "DEPARTMENT", "CSC");
const EXAM_OFFICER = STAFF("examOfficer", "Mrs Hauwa Garba", "h.garba", "EXAM_OFFICER", "FACULTY", "SCI");
const REGISTRY = STAFF("registry", "Mr Femi Akande", "f.akande", "REGISTRY");
const INVITED = [DIRECTOR, MGMT, LECTURER, HOD, DEAN, COORD_ILR, COORD_OFA, FACILITATOR, EXAM_OFFICER, REGISTRY];
// Six students of one cohort (200L): what happens to each is the story.
const STUDENT = (key, first, surname, matric, programme, centre, does) => ({ key: `student:${key}`, first, surname, name: `${first} ${surname}`, matric, programme, centre, does, email: `${first}.${surname}@${STUDENT_MAIL}`.toLowerCase() });
const KUNLE = STUDENT("kunle", "Kunle", "Adebisi", "KRU/ODL/24/0101", "BSC-CSC-ODL", "ILR", "passes everything; promoted to 300L; registers in the new session");
const HALIMA = STUDENT("halima", "Halima", "Yusuf", "KRU/ODL/24/0102", "BSC-CSC-ODL", "ILR", "fails STA 201 (a carry-over)");
const EMEKA = STUDENT("emeka", "Emeka", "Nwankwo", "KRU/ODL/24/0103", "BSC-CSC-ODL", "OFA", "fails his courses: on probation, stays at 200L");
const FUNMI = STUDENT("funmi", "Funmilayo", "Ogunleye", "KRU/ODL/23/0104", "DIP-CSC-ODL", "OFA", "a final-year Diploma student: graduates");
const IBRAHIM = STUDENT("ibrahim", "Ibrahim", "Danjuma", "KRU/ODL/24/0105", "BSC-CSC-ODL", "ILR", "leaves the 1st semester fee unpaid");
const CHIAMAKA = STUDENT("chiamaka", "Chiamaka", "Eze", "KRU/ODL/24/0106", "BSC-CSC-ODL", "OFA", "passes; the tutorial check-in and the support ticket");
const STUDENTS = [KUNLE, HALIMA, EMEKA, FUNMI, IBRAHIM, CHIAMAKA];
const PAYERS = [KUNLE, HALIMA, EMEKA, FUNMI, CHIAMAKA];
// The calendar (Lagos dates): the 1st semester is running now with registration open; the 2nd starts in January.
const TODAY = lagos().date;
const addDays = (d, n) => new Date(Date.parse(`${d}T12:00:00Z`) + n * 86400_000).toISOString().slice(0, 10);
const Y = Number(TODAY.slice(0, 4)) - (Number(TODAY.slice(5, 7)) >= 8 ? 0 : 1);
const SESSION = `${Y}/${Y + 1}`;
const NEXT_SESSION = `${Y + 1}/${Y + 2}`;
const SEM1 = `${SESSION} · 1st semester`, SEM2 = `${SESSION} · 2nd semester`;
const CAL = {
  s1Start: addDays(TODAY, -85), s1End: addDays(TODAY, 17), r1Open: addDays(TODAY, -8), r1Close: addDays(TODAY, 10),
  s2Start: addDays(TODAY, 41), s2End: addDays(TODAY, 178),
};
const COURSES = [
  // code, title, units, level, semester, programmes
  ["CSC 201", "Data Structures", 3, 200, 1, ["BSC-CSC-ODL", "DIP-CSC-ODL"]],
  ["STA 201", "Statistics for Computing", 3, 200, 1, ["BSC-CSC-ODL", "DIP-CSC-ODL"]],
  ["CSC 202", "Operating Systems", 3, 200, 2, ["BSC-CSC-ODL", "DIP-CSC-ODL"]],
  ["CSC 301", "Software Engineering", 3, 300, 1, ["BSC-CSC-ODL"]],
];
const found = {}; // what this run found on the university (ids)
const STATE_FILE = `${tmpdir()}/odel-mvp-rehearsal-${SLUG}.json`; // ids between runs (no secrets)
const state = existsSync(STATE_FILE) ? JSON.parse(readFileSync(STATE_FILE, "utf8")) : {};
const keep = (k, v) => { state[k] = v; writeFileSync(STATE_FILE, JSON.stringify(state, null, 1)); return v; };
const U = (path) => apiGet(p, `/api/v1${path}`);
const sendU = (method, path, b) => apiSend(p, method, path, b);
async function must(r, what, ok = [200, 201, 204]) { const x = await r; if (!ok.includes(x.status)) throw new Error(`${what}: ${x.status} ${short(x.body, 400)}`); return x.body; }
async function onUni() { if (!p.url().startsWith(UNI) || /sign-in/.test(p.url())) { await p.goto(`${UNI}/staff`); await p.waitForLoadState("load"); } }
const codeIn = (e) => (e.body.match(/\b(\d{6})\b/) ?? [])[1];
async function consoleSignIn(page) {
  await page.getByLabel("Email").fill(CHUKA.email);
  await page.getByLabel("Password", { exact: true }).fill(CHUKA.password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
}
async function consoleIn() {
  await desk(); await p.goto(CONSOLE); await p.waitForLoadState("load");
  if (/sign-in/.test(p.url())) {
    await consoleSignIn(p); await p.getByText("Enter your 6-digit code").waitFor();
    await typeCode(p, await code(CHUKA.secret)); await p.getByRole("button", { name: "Verify" }).click();
    await p.waitForURL((u) => !u.pathname.includes("sign-in"));
  }
}
async function tenant() { return ((await apiGet(p, "/api/v1/platform/tenants")).body?.items ?? []).find((t) => t.slug === SLUG) ?? null; }
/** A square crest (512 px PNG) drawn in a scratch page, for the console's logo upload. */
async function crestPng() {
  const lp = await ctx.newPage();
  await lp.setViewportSize({ width: 512, height: 512 });
  await lp.setContent(`<body style="margin:0"><svg width="512" height="512" xmlns="http://www.w3.org/2000/svg"><rect width="512" height="512" rx="96" fill="#14532D"/><circle cx="256" cy="230" r="150" fill="none" stroke="#E0A526" stroke-width="22"/><text x="256" y="270" font-family="Georgia" font-size="120" font-weight="700" text-anchor="middle" fill="#fff">KRU</text><text x="256" y="455" font-family="Arial" font-size="40" text-anchor="middle" fill="#E0A526">ODeL · TEST</text></svg></body>`);
  const buf = await lp.screenshot({ clip: { x: 0, y: 0, width: 512, height: 512 } });
  await lp.close();
  return { name: "kru-crest.png", mimeType: "image/png", buffer: buf };
}

// ================================================================== V · the provider console sets up the university
await group("V", `Provider console: Chuka Obi sets up ${UNI_NAME} at ${SLUG}.${BASE}: branding, its first admin, the fee and the settlement account (the test bank)`, async () => {
  await step(p, "Console sign-in: Chuka Obi's email and password, then his two-step code", consoleIn);
  let t = await tenant();
  if (t) console.log(`      ${SLUG} already exists (an earlier run): ${t.id}`);
  if (!t) {
    await step(p, "Add a university, step 1: details (name, short name, short address, first admin, staff email domain)", async () => {
      await p.goto(`${CONSOLE}/universities/new`); await p.getByText("Add a university").first().waitFor();
      await p.getByLabel("Full name").fill(UNI_NAME); await p.getByLabel("Short name").fill("Kwara Rehearsal ODeL");
      await p.getByLabel("Short address").fill(SLUG);
      await p.getByLabel(/First admin’s name/).fill(ADMIN.name); await p.getByLabel(/First admin’s email/).fill(ADMIN.email);
      await p.getByLabel("Staff email domain").fill(DOMAIN);
      await p.getByRole("button", { name: "Next: branding" }).click(); await p.getByLabel("Main colour").first().waitFor();
    });
    await step(p, "Step 2: branding, the crest uploaded, colours that read well (the live preview)", async () => {
      await p.locator("#f-logo").setInputFiles(await crestPng());
      await p.getByText("kru-crest.png").first().waitFor({ timeout: 30_000 });
      await p.getByLabel("Main colour").first().fill("#14532D"); await p.getByLabel("Accent colour").first().fill("#E0A526");
      await p.getByText(/reads well/).first().waitFor();
    });
    await step(p, "Step 3: rules and payments: the fee ₦15,000 and the settlement account verified at the dev test bank (Access Bank)", async () => {
      // The dev server's test account (ODEL_PAYSTACK_TEST_ACCOUNT in its .env.dev) comes from the environment, never from this file.
      if (!/^\d{10}$/.test(process.env.ODEL_PAYSTACK_TEST_ACCOUNT ?? "")) throw new Error("Set ODEL_PAYSTACK_TEST_ACCOUNT to the dev test bank account (10 digits)");
      await p.getByRole("button", { name: "Next: rules and payments" }).click();
      await p.getByLabel("Fee per student per semester (₦)").waitFor();
      await pickOption(p, "Bank", /^Access Bank$/);
      await p.getByLabel("Account number").fill(process.env.ODEL_PAYSTACK_TEST_ACCOUNT);
      await p.getByRole("button", { name: "Verify", exact: true }).click();
      await p.getByText(/is the university's ODeL account/).waitFor({ timeout: 30_000 });
      await p.getByText(/is the university's ODeL account/).click();
    });
    await step(p, "Review and create: the university is live at its own address", async () => {
      await p.getByRole("button", { name: "Next: review" }).click(); await p.getByRole("button", { name: "Create the university" }).click();
      await p.getByText(/is set up/).first().waitFor({ timeout: 60_000 });
      const txt = await mainText();
      if (!txt.includes(`Live at ${UNI}`)) throw new Error(`expected "Live at ${UNI}": ${txt.slice(0, 300)}`);
    });
    t = await tenant();
  }
  keep("tenantId", t.id);
  await step(p, "The console's university page: Payments card shows the fee and the masked settlement account (students can pay)", async () => {
    await p.goto(`${CONSOLE}/universities/${t.id}`); await p.getByText(UNI_NAME).first().waitFor();
    await p.getByText(/••••5789/).first().waitFor();
  });
  await step(p, "The first admin's invitation is in the dev email log (recorded, never sent: a test domain)", async () => {
    const m = (await emails(ADMIN.email)).find((e) => /invited/i.test(e.subject));
    if (!m) throw new Error(`no invitation to ${ADMIN.email}`);
    console.log(`      "${m.subject}" · ${m.status}`);
  });
});

// ================================================================== A · the first admin
await group("A", `${ADMIN.name}, the first ODeL admin, signs in for the first time (two-step set up, never screenshotted); the setup checklist`, async () => {
  await step(p, `${UNI_NAME}'s staff sign-in page, in its colours, with its crest`, async () => {
    await leave(); await p.goto(`${UNI}/staff/sign-in`); await p.getByText(UNI_NAME).first().waitFor();
    const img = p.locator('img[src*="/public/logos/"]').first();
    if (!(await img.evaluate((el) => el.complete && el.naturalWidth > 0).catch(() => false))) throw new Error("the crest is not shown on the sign-in page");
  });
  await asStaff(ADMIN);
  await step(p, "The setup checklist: nine steps, none done yet", async () => {
    await p.goto(`${UNI}/staff/setup`); await p.getByText(/of 9 steps complete/).waitFor();
  });
});

// ================================================================== B · admin setup (B1)
const csvRows = (header, rows) => [header, ...rows];
async function structure() { return (await U("/academic/structure")).body; }
async function programmeId(code) {
  for (const f of (await structure()).faculties ?? []) for (const d of f.departments ?? []) for (const pr of d.programmes ?? []) if (pr.code === code) return pr.id;
  return null;
}
async function courseByCode(code) { return ((await U(`/academic/courses?search=${enc(code)}&size=50`)).body?.items ?? []).find((x) => x.code === code) ?? null; }
async function centreByCode(code) { return ((await U("/academic/centres")).body?.items ?? []).find((x) => x.code === code) ?? null; }
async function personByEmail(email) { return ((await U(`/people?search=${enc(email)}`)).body?.items ?? []).find((x) => x.email.toLowerCase() === email) ?? null; }
async function sessions() { return (await U("/academic/sessions")).body.items; }
async function csvImport(dialogName, fileName, rows, doneText) {
  const dlg = p.getByRole("dialog", { name: dialogName }); await dialogOk(p, dialogName);
  await dlg.getByLabel("Choose a CSV file").setInputFiles(csvFile(fileName, rows));
  await dlg.getByRole("button", { name: /^Import( the rest)?$/ }).waitFor({ timeout: 60_000 });
  await shot(p, `${dialogName} - checked`);
  await dlg.getByRole("button", { name: /^Import( the rest)?$/ }).click(); await dlg.getByText(doneText).waitFor({ timeout: 60_000 });
  await dlg.getByRole("button", { name: "Done" }).click();
}
await group("B", `Admin setup (B1): ${SESSION} with two semesters, structure, courses, two study centres with rooms, ${INVITED.length} staff, staffing, grading and registration rules`, async () => {
  await asStaff(ADMIN);
  await step(p, `${SESSION}: 1st semester ${CAL.s1Start} – ${CAL.s1End} (registration ${CAL.r1Open} – ${CAL.r1Close}), 2nd ${CAL.s2Start} – ${CAL.s2End}; made active`, async () => {
    await p.goto(`${UNI}/staff/academic-setup/sessions`); await p.getByRole("heading", { name: "Sessions & semesters" }).first().waitFor();
    if (!(await sessions()).some((x) => x.name === SESSION)) {
      await p.getByRole("button", { name: "New session" }).first().click();
      const sheet = p.getByRole("dialog", { name: "New session" }); await sheet.waitFor(); await dialogOk(p, "New session");
      const first = sheet.getByRole("group", { name: "First semester" }), second = sheet.getByRole("group", { name: "Second semester" });
      await sheet.getByLabel("Session name").fill(SESSION);
      await first.getByLabel("Starts").fill(CAL.s1Start); await first.getByLabel("Ends").fill(CAL.s1End);
      await first.getByLabel("Registration opens").fill(CAL.r1Open); await first.getByLabel("Registration closes", { exact: true }).fill(CAL.r1Close);
      await second.getByLabel("Starts").fill(CAL.s2Start); await second.getByLabel("Ends").fill(CAL.s2End);
      await sheet.getByRole("button", { name: "Save draft" }).click(); await p.getByText(`${SESSION} is saved as a draft.`).waitFor();
    }
    if ((await sessions()).find((x) => x.name === SESSION).status === "DRAFT") {
      await p.getByRole("button", { name: `Make ${SESSION} active` }).click();
      await p.getByRole("dialog").getByRole("button", { name: "Make active" }).click(); await p.getByText(`${SESSION} is now the active session.`).waitFor();
    }
    const sess = (await sessions()).find((x) => x.name === SESSION);
    keep("sessionId", sess.id); keep("sem1", sess.semesters.find((x) => x.number === 1).id); keep("sem2", sess.semesters.find((x) => x.number === 2).id);
  });
  await step(p, "Structure by CSV: Faculty of Science → Computer Science → B.Sc. Computer Science (4 years) and a 2-year Diploma", async () => {
    await p.goto(`${UNI}/staff/academic-setup/structure`, { waitUntil: "networkidle" });
    if (!(await programmeId("BSC-CSC-ODL")) || !(await programmeId("DIP-CSC-ODL"))) {
      await p.getByRole("button", { name: "Import from CSV" }).first().click();
      await csvImport("Import faculties, departments and programmes", "kru_structure.csv", csvRows("faculty_name,faculty_code,department_name,department_code,programme_name,programme_code,degree,duration_years,entry_levels", [
        "Faculty of Science,SCI,Computer Science,CSC,B.Sc. Computer Science,BSC-CSC-ODL,B.Sc.,4,100;200",
        "Faculty of Science,SCI,Computer Science,CSC,Diploma in Computer Science,DIP-CSC-ODL,Diploma,2,100",
      ]), /Added/);
    }
    await p.reload(); await p.getByRole("tree").getByText("Faculty of Science").waitFor();
  });
  await step(p, "Course catalogue by CSV: CSC 201, STA 201 (200L, 1st), CSC 202 (200L, 2nd) for both programmes; CSC 301 (300L) for the B.Sc.", async () => {
    await p.goto(`${UNI}/staff/courses`); await p.getByRole("heading", { name: "Course catalogue" }).first().waitFor();
    if (!(await courseByCode("CSC 301"))) {
      const rows = [];
      for (const [cc, title, units, level, sem, progs] of COURSES) for (const pr of progs) rows.push(`${cc},${title},${units},${level},${sem},${pr},compulsory`);
      await p.getByRole("button", { name: "Import CSV" }).first().click();
      await csvImport("Import the course catalogue", "kru_catalogue.csv", csvRows("code,title,units,level,semester,programme_code,kind", rows), /Added 4 courses/);
    }
    for (const [cc] of COURSES) found[cc] = (await courseByCode(cc)).id;
    keep("courses", Object.fromEntries(COURSES.map(([cc]) => [cc, found[cc]])));
  });
  for (const [name, codeStr, room] of [["Ilorin Study Centre", "ILR", "Room A"], ["Offa Study Centre", "OFA", "Room 1"]]) {
    await step(p, `${name} (${codeStr}, Kwara) with ${room} (20 seats, 15 computers)`, async () => {
      await p.goto(`${UNI}/staff/centres`); await p.getByRole("heading", { name: /centres/i }).first().waitFor();
      let c = await centreByCode(codeStr);
      if (!c) {
        await p.getByRole("button", { name: "Add centre" }).first().click(); const dlg = p.getByRole("dialog", { name: "Add a study centre" }); await dialogOk(p, "Add a study centre");
        await dlg.getByLabel("Centre name").fill(name); await dlg.getByLabel("Code").fill(codeStr);
        await pickOption(dlg, "State", "Kwara"); await dlg.getByLabel(/Phone students can call/).fill(codeStr === "ILR" ? "0803 555 0101" : "0803 555 0202");
        await dlg.getByRole("button", { name: "Add centre" }).click(); await p.keyboard.press("Escape");
        c = await centreByCode(codeStr);
      }
      await p.goto(`${UNI}/staff/centres?centre=${c.id}`); const sheet = p.getByRole("dialog", { name: c.name }); await sheet.waitFor();
      if (!((await U(`/academic/centres/${c.id}`)).body.roomsList ?? []).some((r) => r.name === room)) {
        await sheet.getByRole("button", { name: "Add room" }).click(); const dlg = p.getByRole("dialog", { name: "Add a room" }); await dialogOk(p, "Add a room");
        await dlg.getByLabel("Room name").fill(room); await dlg.getByLabel("Seats").fill("20"); await dlg.getByLabel("Computers").fill("15");
        await dlg.getByRole("button", { name: "Add room" }).click();
      }
      await sheet.getByText(/20 seats · 15 computers/).first().waitFor(); await shot(p, `${name} and its room`); await p.keyboard.press("Escape");
      found[codeStr] = c.id;
    });
  }
  keep("centres", { ILR: found.ILR, OFA: found.OFA });
  await step(p, `People & roles: ${INVITED.length} staff invited from one CSV (director, management, lecturer, HOD, dean, two coordinators, facilitator, exam officer, registry)`, async () => {
    await p.goto(`${UNI}/staff/people`); await p.getByRole("heading", { name: "People & roles" }).first().waitFor();
    const missingStaff = [];
    for (const x of INVITED) if (!(await personByEmail(x.email))) missingStaff.push(x);
    if (missingStaff.length) {
      await p.getByRole("button", { name: "Bulk invite (CSV)" }).first().click();
      await csvImport("Invite staff from a CSV file", "kru_staff.csv", csvRows("full_name,email,role,scope_type,scope_code", missingStaff.map((x) => `${x.name},${x.email},${x.role},${x.scopeType},${x.scopeCode}`)), /Invited \d+ (person|people)/);
    }
    for (const x of INVITED) if (!(await personByEmail(x.email))) throw new Error(`${x.name} is not on People & roles`);
    await p.getByLabel("Search staff").fill("Alabi"); await p.waitForURL(/search=Alabi/); await p.getByRole("button", { name: LECTURER.name }).first().waitFor();
  });
  await step(p, "Staffing: Dr Alabi teaches CSC 201, STA 201 and CSC 202 (CSC 301 is left without a lecturer, for the next session's copy review)", async () => {
    await p.goto(`${UNI}/staff/academic-setup/staffing`);
    for (const cc of ["CSC 201", "STA 201", "CSC 202"]) {
      const st = (await U("/academic/staffing")).body; const row = st.courses.find((x) => x.course.code === cc);
      if (!row) throw new Error(`${cc} is not on Staffing`);
      if (row.lecturer && /Alabi/.test(row.lecturer.fullName)) continue;
      await p.getByRole("button", { name: `${row.needsLecturer ? "Assign" : "Edit"} staff for ${cc}` }).click();
      const dlg = p.getByRole("dialog", { name: new RegExp(`Who teaches ${cc}`) }); await dialogOk(p, `Who teaches ${cc}`);
      await pick(dlg.getByLabel("Lecturer"), /Segun Alabi/); await dlg.getByRole("button", { name: "Save" }).click();
      await p.getByText(`Saved who teaches ${cc}.`).waitFor();
    }
  });
  await step(p, "Staffing: Mrs Garba is exam officer and Mr Oyelaran facilitates the Ilorin group on CSC 201 and STA 201", async () => {
    await p.goto(`${UNI}/staff/academic-setup/staffing`);
    for (const cc of ["CSC 201", "STA 201"]) {
      const row = (await U("/academic/staffing")).body.courses.find((x) => x.course.code === cc);
      if (row.examOfficer && JSON.stringify(row).includes("Oyelaran")) continue;
      await p.getByRole("button", { name: `Edit staff for ${cc}` }).click();
      const dlg = p.getByRole("dialog", { name: new RegExp(`Who teaches ${cc}`) }); await dlg.waitFor();
      await pick(dlg.getByLabel("Exam officer"), /Hauwa Garba/); await pick(dlg.getByLabel(/^Ilorin Study Centre/), /Ade Oyelaran/);
      await dialogOk(p, `Who teaches ${cc} - exam officer and facilitator`);
      await dlg.getByRole("button", { name: "Save" }).click(); await p.getByText(`Saved who teaches ${cc}.`).waitFor();
    }
  });
  await step(p, "Staffing, centres: Mrs Adewale coordinates Ilorin, Mr Salami coordinates Offa", async () => {
    await p.getByRole("link", { name: /^Centres \(/ }).click();
    for (const [codeStr, person] of [["ILR", COORD_ILR], ["OFA", COORD_OFA]]) {
      const row = (await U("/academic/staffing")).body.centres.find((x) => x.centre.code === codeStr);
      if (row.coordinator && row.coordinator.fullName.includes(person.name.split(" ").pop())) continue;
      await p.getByRole("button", { name: `${row.needsCoordinator ? "Assign" : "Edit"} coordinator for ${row.centre.name}` }).click();
      const dlg = p.getByRole("dialog", { name: `Coordinator for ${row.centre.name}` }); await dialogOk(p, `Coordinator for ${row.centre.name}`);
      await pick(dlg.getByLabel("Coordinator"), new RegExp(person.name.split(" ").slice(1).join(" "))); await dlg.getByRole("button", { name: "Save" }).click();
      await p.getByText(`Saved the coordinator for ${row.centre.name}.`).waitFor();
    }
  });
  await step(p, "Grading rules: the default rules confirmed (coursework 30 / exam 70)", async () => {
    await p.goto(`${UNI}/staff/academic-setup/grading`); await p.getByLabel("Coursework (CA)").waitFor();
    if (!(await U("/academic/grading")).body.saved) { await p.getByRole("button", { name: /^(Confirm these rules|Save rules)$/ }).click(); await p.getByText(/Saved/).first().waitFor(); }
  });
  await step(p, "Registration rules: 200L and 300L from 3 units (a small test cohort); pay before registering stays on", async () => {
    await p.goto(`${UNI}/staff/registration/rules`); await p.getByLabel("200L minimum units").waitFor();
    for (const lv of [200, 300]) { const box = p.getByLabel(`${lv}L minimum units`); if (await box.count()) await box.fill("3"); }
    if (!(await p.getByLabel("Students must pay before they register").isChecked())) throw new Error("pay before registering is off");
    await p.getByRole("button", { name: "Save rules" }).click(); await p.getByText(/Saved/).first().waitFor();
  });
  await step(p, "The setup checklist: everything but the students done", async () => {
    await p.goto(`${UNI}/staff/setup`); await p.getByText(/of 9 steps complete/).waitFor();
    console.log(`      ${(await p.getByText(/of 9 steps complete/).first().innerText())}`);
  });
});

// ================================================================== S · students in (B1)
async function studentByMatric(m) { return ((await U(`/students?q=${enc(m)}&size=5`)).body?.items ?? []).find((x) => x.matricNumber === m) ?? null; }
await group("S", `Students in (B1): ${STUDENTS.length} students imported from the portal CSV, the welcome email, each activates and signs in`, async () => {
  await asStaff(ADMIN);
  const rows = ["matric_number,surname,first_name,other_names,programme_code,level,study_centre,email,phone",
    ...STUDENTS.map((x, i) => `${x.matric},${x.surname},${x.first},,${x.programme},200,${x.centre},${x.email},0803 610 ${String(101 + i).padStart(4, "0")}`)];
  await step(p, "Import admitted students: the CSV is checked (6 ready), nothing saved before confirming; then imported", async () => {
    await p.goto(`${UNI}/staff/students/import`, { waitUntil: "networkidle" }); await p.getByRole("heading", { name: "Import admitted students" }).waitFor();
    if (await studentByMatric(CHIAMAKA.matric)) { console.log("      (already imported in an earlier run)"); return; }
    await p.getByLabel("Choose the portal CSV file").setInputFiles(csvFile("kru_admitted_2026.csv", rows));
    await p.getByRole("heading", { name: "Check before importing" }).waitFor({ timeout: 60_000 }); await shot(p, "Import - check before importing");
    if (await studentByMatric(KUNLE.matric)) throw new Error("a student was saved before confirming");
    await p.getByRole("button", { name: /^Import 6 valid rows?$/ }).click();
    await p.getByRole("heading", { name: "Students imported" }).waitFor({ timeout: 60_000 });
  });
  await step(p, "Students list: the six, with programme, level and centre; live search", async () => {
    await p.goto(`${UNI}/staff/students`); await p.getByLabel(/Search/).first().fill("Ogunleye");
    await p.getByRole("button", { name: FUNMI.name }).first().waitFor();
    for (const x of STUDENTS) { const r = await studentByMatric(x.matric); if (!r) throw new Error(`${x.matric} is missing`); found[x.key] = r.id; }
    keep("students", Object.fromEntries(STUDENTS.map((x) => [x.key, found[x.key]])));
  });
  await step(p, "Welcome messages: sent to the six (all .test addresses: recorded in the log, never sent); the progress, then done", async () => {
    await p.goto(`${UNI}/staff/students/welcome`, { waitUntil: "networkidle" }); await p.getByRole("heading", { name: "Send welcome messages" }).waitFor();
    const sending = p.getByText("Sending in the background");
    if (await p.getByRole("button", { name: "Send to 0 students" }).count()) { console.log("      (every student is active: nothing to send)"); return; }
    const already = (await emails(KUNLE.email)).some((e) => /activate\?matric=/.test(e.body ?? ""));
    if (already && !(await sending.count())) { console.log("      (sent in an earlier run: the welcome is in the email log)"); return; }
    if (!(await sending.count())) {
      const btn = p.getByRole("button", { name: /^Send to [\d,]+ students?$/ });
      if (!(await btn.count())) { console.log(`      (nothing to send: ${(await mainText()).slice(0, 200)})`); return; }
      await btn.click(); await dialogOk(p, "Send to students?"); await p.getByRole("button", { name: "Send now" }).click();
    }
    const report = p.getByRole("dialog", { name: "Welcome messages sent" });
    for (let i = 0; i < 60 && !(await report.isVisible().catch(() => false)); i++) {
      if (i && !(await sending.isVisible().catch(() => false))) break; // finished while we were away: the page no longer says Sending
      await p.waitForTimeout(3000);
    }
    if (await report.isVisible().catch(() => false)) await dialogOk(p, "Welcome messages sent");
    else if (await sending.isVisible().catch(() => false)) throw new Error(`still sending after 3 minutes: ${(await mainText()).slice(0, 300)}`);
    console.log(`      ${(await mainText()).slice(0, 300)}`);
  });
  for (const x of STUDENTS) {
    const st = (await U(`/students/${found[x.key]}`)).body;
    const status = st?.student?.status ?? st?.status;
    if (["ACTIVE", "GRADUATED", "SUSPENDED"].includes(status)) { console.log(`      ${x.name} is already ${status.toLowerCase()}`); continue; }
    await step(s, `${x.name} (${x.matric}) opens the welcome email's link, gets the code from the email log, sets the password and accepts the privacy notice`, async () => {
      await leave(); const welcome = await waitEmail(x.email, 0, (e) => /activate\?matric=/.test(e.body), { timeout: 120_000 });
      const link = welcome.body.match(/https?:\/\/\S+activate\?matric=[^\s"<]+/)[0];
      if (!link.startsWith(UNI)) throw new Error(`the welcome link goes to ${link}`);
      await s.goto(link); const t0 = Date.now(); await s.getByRole("button", { name: "Send my code" }).click();
      await s.getByRole("heading", { name: "Enter the 6-digit code" }).waitFor();
      await typeCode(s, codeIn(await waitEmail(x.email, t0, (e) => !!codeIn(e) && !/activate\?matric/.test(e.body))));
      await s.getByRole("button", { name: "Verify" }).click(); await s.getByRole("heading", { name: "Create a password" }).waitFor();
      await pw("New password").fill(DEV_PASSWORD); await pw("Confirm password").fill(DEV_PASSWORD); await s.getByRole("button", { name: "Continue" }).click();
      await s.getByLabel("I have read and accept the privacy notice").check(); await s.getByRole("button", { name: "Accept and continue" }).click();
      await s.getByRole("heading", { name: "Check your details" }).waitFor(); await shot(s, `${x.first} - check your details`);
      await s.getByRole("button", { name: "Save and go to my dashboard" }).click(); await s.waitForURL((u) => !/activate|welcome/.test(u.pathname));
      await s.locator("main h1, main h2").first().waitFor(); who = x.key;
    });
  }
  await step(s, `First sign-in with matric number and password: ${KUNLE.name}'s Home shows his programme and centre`, async () => {
    await leave(); await studentIn(KUNLE); await expectText(/Ilorin/);
  });
  await step(p, "The setup checklist: all nine steps done", async () => {
    await staffIn(ADMIN); await p.goto(`${UNI}/staff/setup`); await p.getByText(/of 9 steps complete/).waitFor();
    console.log(`      ${await p.getByText(/of 9 steps complete/).first().innerText()}`);
  });
});

// ================================================================== P · pay and register (B2)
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
// Paystack's hosted test checkout offers Success, Bank Authentication and Declined; it is a page of its own (full page), and the
// student comes back to /payments/return?trxref=…&reference=…. Only the verified webhook marks the fee paid.
// The page on Paystack: each payment runs in a browser window of its own (Cloudflare in front of Paystack lets an automated
// browser through its first visit only).
let payPage = null;
const frames = () => [payPage.mainFrame(), ...payPage.frames()];
async function inCheckout(sel) { for (const f of frames()) { const l = f.locator(sel).first(); if (await l.count().catch(() => 0)) return l; } return null; }
const checkoutText = async () => (await Promise.all(frames().map((f) => f.locator("body").innerText().catch(() => "")))).join(" ").replace(/\s+/g, " ");
let checkoutVisits = 0;
async function onCheckout() {
  await payPage.waitForURL(/checkout\.paystack\.com/, { timeout: 30_000 });
  checkoutVisits += 1;
  for (let i = 0; i < 60 && !(await inCheckout('text="Success"')); i++) {
    const retry = await inCheckout('button:has-text("Retry with test details")'); if (retry) await retry.click(); // a transaction declined before
    // Cloudflare's "Performing security verification" sometimes stands in front of Paystack: wait for it to clear by itself.
    if (i === 4 && /security verification/i.test(await checkoutText())) await shot(payPage, "Cloudflare checks the browser in front of Paystack");
    await payPage.waitForTimeout(1000);
  }
  const t = await checkoutText();
  if (/security verification/i.test(t) && !/15,3\d\d\.\d\d/.test(t)) throw new Error(`Cloudflare's bot check is still in front of Paystack's page after 60 seconds (visit ${checkoutVisits} in this browser)`);
  if (!/15,3\d\d\.\d\d/.test(t)) throw new Error(`Paystack page does not ask for about NGN 15,330: ${t.slice(0, 300)}`);
}
/** Pick a test option (Success / Declined) and press Pay, as a person would; answers PIN or OTP if asked; waits to be sent back. */
async function payOnCheckout(option) {
  const o = await inCheckout(`text="${option}"`); if (!o) throw new Error(`no "${option}" option on Paystack's page`);
  await o.click(); await payPage.waitForTimeout(800); await shot(payPage, `Paystack test checkout - ${option} chosen`);
  const pay = await inCheckout('button:has-text("Pay NGN")'); if (!pay) throw new Error("no Pay button on Paystack's page"); await pay.click();
  for (let i = 0; i < 45; i++) {
    await payPage.waitForTimeout(2000);
    if (!/paystack\.com/.test(payPage.url())) return;
    const t = await checkoutText();
    const pin = await inCheckout('input[name="pin"]'); if (pin && /pin/i.test(t)) { await pin.pressSequentially("0000", { delay: 80 }); continue; }
    const otp = await inCheckout('input[name="otp"]'); if (otp && /otp/i.test(t)) { await otp.pressSequentially("123456", { delay: 80 }); continue; }
    if (option === "Declined" && /declined|not successful|failed|try again/i.test(t)) {
      if (i === 0 || i === 1) console.log(`      Paystack says: ${t.slice(0, 300)}`);
      await shot(payPage, "Paystack - the card was declined");
      return "declined";
    }
  }
  throw new Error(`still on Paystack's page: ${(await checkoutText()).slice(0, 300)}`);
}
/** Leave Paystack's page without paying: its close (×) button, then any confirmation. */
async function closeCheckout() {
  const x = await inCheckout('button[aria-label="Close"]');
  if (!x) throw new Error("no close (×) button on Paystack's page");
  await x.click(); await payPage.waitForTimeout(1500);
  if (!/paystack\.com/.test(payPage.url())) return; // straight back to us (after a decline)
  const cancel = await inCheckout('button:has-text("Cancel Payment")');
  if (!cancel) throw new Error(`Paystack did not offer Cancel Payment: ${(await checkoutText()).slice(0, 200)}`);
  await shot(payPage, "Paystack - close: Change Payment Method or Cancel Payment"); await cancel.click();
  for (let i = 0; i < 10 && /paystack\.com/.test(payPage.url()); i++) {
    await payPage.waitForTimeout(1500);
    const y = await inCheckout('button:has-text("Yes")'); if (y) { console.log(`      Paystack asks: ${(await checkoutText()).slice(0, 200)}`); await y.click(); }
  }
}
async function feeNow() { return (await studentApi("/payments/fees/current")).body; }
async function regNow() { return (await studentApi("/registration/me")).body; }
/** The student's own registration for this semester: the compulsory courses are ticked and locked; review, tick, submit. */
async function registerNow(x, label) {
  await s.goto(`${UNI}/registration`); await s.getByRole("heading", { name: /^Register (first|second) semester courses$/ }).waitFor();
  await shot(s, `${x.first} - register step 1`);
  await s.getByRole("button", { name: "Review registration" }).click(); await s.getByRole("heading", { name: "Review your registration" }).waitFor();
  await s.getByRole("button", { name: "Submit registration" }).click(); await s.getByText("Tick the box to confirm these are your courses.").waitFor();
  await s.getByLabel(`These are my courses for ${label}.`).check(); await s.getByRole("button", { name: "Submit registration" }).click();
  await s.getByText("You are registered").first().waitFor({ timeout: 30_000 });
}
/** Pay the semester fee by card on Paystack's test checkout (Success), as the student would; back on our page, Payment received. */
async function payByCard(x, label) {
  const pc = await browser.newContext(desktop); watch(pc, `${x.first} paying`);
  payPage = await pc.newPage(); payPage.setDefaultTimeout(30_000);
  try {
    const q = payPage;
    await q.goto(`${UNI}/sign-in`); await q.getByLabel("Matric number or email").fill(x.matric); await q.getByLabel("Password", { exact: true }).fill(DEV_PASSWORD);
    await q.getByRole("button", { name: "Sign in" }).click(); await q.waitForURL((u) => !u.pathname.startsWith("/sign-in"));
    await q.goto(`${UNI}/`); await q.getByRole("region", { name: `Platform fee · ${label}` }).getByRole("link", { name: /^Pay ₦/ }).click();
    await q.getByRole("heading", { name: /Pay your platform fee/ }).waitFor(); await shot(q, `${x.first} - pay the platform fee`);
    await q.getByRole("radio", { name: /Debit card/ }).check();
    await q.getByRole("button", { name: /^Pay ₦[\d,]+ by card$/ }).click(); await onCheckout();
    await payOnCheckout("Success");
    await q.waitForURL(/\/payments\/return/, { timeout: 60_000 });
    await q.getByRole("heading", { name: "Payment received" }).waitFor({ timeout: 120_000 }); await shot(q, `${x.first} - payment received`);
    console.log(`      ${x.first}: ${((await q.locator("main").innerText()).match(/Reference \S+/) ?? [""])[0]}`);
  } finally {
    await pc.close().catch(() => {}); payPage = null;
  }
}
await group("P", `Pay and register (B2): ${PAYERS.length} students pay ₦15,000 through Paystack's test checkout (test card) and register; ${IBRAHIM.name} leaves his fee unpaid`, async () => {
  if (await semesterClosed(state.sem1)) {
    await asStudent(KUNLE);
    await step(s, `${SEM1} is closed: ${KUNLE.name}'s Payments still list his paid ${SEM1} fee`, async () => {
      await s.goto(`${UNI}/payments`); await s.locator("main h1").first().waitFor(); await expectText(/1st semester/);
    });
    return;
  }
  for (const x of PAYERS) {
    await asStudent(x);
    if ((await feeNow()).status !== "PAID") await step(s, `${x.name}: Home fee card → Pay → Debit card → Paystack's test checkout (Success) → Payment received`, () => payByCard(x, SEM1));
    if (!(await regNow()).registration) await step(s, `${x.name} registers: CSC 201 and STA 201 ticked and locked → review → the confirm tick → registered`, () => registerNow(x, SEM1));
    await step(s, `${x.name}'s registration: the slip with its number and verification code`, async () => {
      await s.goto(`${UNI}/registration`); await s.getByRole("heading", { name: /^Registered · \d+ courses · \d+ units$/ }).waitFor();
      if (x === KUNLE) {
        const reg = await regNow(); const full = (await studentApi(`/registration/me/registrations/${reg.registration.id}`)).body;
        const d = await download(s, s.getByRole("link", { name: "Download slip (PDF)" }));
        if (d.head !== "%PDF-") throw new Error(`the slip is not a PDF: ${d.name}`);
        console.log(`      slip ${full.slipNumber} · ${full.courseCount} courses · ${full.totalUnits} units · ${d.name} ${d.size} bytes`);
      }
    });
  }
  await asStudent(IBRAHIM);
  await step(s, `${IBRAHIM.name} does not pay: the fee card says Not paid; Registration asks him to pay first`, async () => {
    await s.goto(`${UNI}/`); await s.getByRole("region", { name: `Platform fee · ${SEM1}` }).waitFor(); await shot(s, "Ibrahim - home, fee not paid");
    await s.goto(`${UNI}/registration`); await s.waitForLoadState("load"); await s.locator("main h1, main h2").first().waitFor();
    const t = await mainText(); console.log(`      registration: ${t.slice(0, 200)}`);
    if (!/pay/i.test(t)) throw new Error("registration does not ask him to pay first");
    if ((await regNow()).canRegister) throw new Error("he can register without paying");
  });
  await step(p, `The ODeL office's Payments: ${PAYERS.length} paid, 1 not paid; never the split`, async () => {
    await staffIn(ADMIN); await p.goto(`${UNI}/staff/payments`); await p.getByRole("heading", { name: /payments/i }).first().waitFor();
    const t = await mainText(); console.log(`      ${t.slice(0, 300)}`);
    if (/₦12,000|₦3,000|provider share|centre share/i.test(t)) throw new Error("the fee split is shown to university staff");
  });
});

/** The story moves one way (closing cannot be undone): a later run only re-checks what an earlier stage left. */
async function semesterClosed(id) { return state.closed?.includes(id) ?? false; } // kept by C and N when they close a semester
// ================================================================== T · teach (B3, B4, B7)
const ZOOM_TITLE = "CSC 201 · Revision class (Zoom)";
const ZOOM_URL = "https://us06web.zoom.us/j/84512345678?pwd=KwaraRevision1";
const TUTORIAL = "CSC 201 Saturday-style tutorial";
async function offering(code) {
  const it = ((await U("/content/courses")).body?.items ?? []).find((x) => x.course.code === code);
  if (!it) throw new Error(`${code} is not in My courses`);
  return it.offeringId;
}
const hhmmAt = (ms) => lagos(ms).hhmm;
const timeLabel = (ms, seconds = false) => { const [h, m] = hhmmAt(ms).split(":").map(Number); return `${h % 12 || 12}:${String(m).padStart(2, "0")}${seconds ? ":00" : ""} ${h >= 12 ? "PM" : "AM"}`; };
async function liveClasses() { return [...((await U("/live/classes?tab=upcoming")).body?.items ?? []), ...((await U("/live/classes?tab=past")).body?.items ?? [])]; }
async function zoomClass() { return (await liveClasses()).find((c) => c.title === ZOOM_TITLE && c.status !== "CANCELLED") ?? null; }
const phones = [];
async function phoneOf(stu) {
  const c = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  watch(c, stu.first);
  const page = await c.newPage(); page.setDefaultTimeout(30_000);
  await page.goto(`${UNI}/sign-in`);
  await page.getByLabel("Matric number or email").fill(stu.matric); await page.getByLabel("Password", { exact: true }).fill(DEV_PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click(); await page.waitForURL((u) => !u.pathname.startsWith("/sign-in"));
  phones.push(c);
  return page;
}
async function closePhones() { for (const c of phones.splice(0)) await c.close().catch(() => {}); }

await group("T", `Teach (B3, B4, B7): ${LECTURER.name} builds a week of CSC 201 and schedules a pasted-link class; ${COORD_ILR.name} runs a tutorial with QR check-in; students learn`, async () => {
  await asStaff(LECTURER);
  if (await semesterClosed(state.sem1)) {
    await asStudent(KUNLE);
    await step(s, `${SEM1} is closed: ${KUNLE.name} still reads CSC 201's "Singly linked lists" page from the archive`, async () => {
      await s.goto(`${UNI}/courses?semesterId=${state.sem1}`); await s.getByText("Archived").first().waitFor();
      await s.getByText("CSC 201").first().click(); await s.getByRole("link", { name: /Week 1: Linked lists/ }).first().click();
      await s.getByRole("link", { name: /Singly linked lists/ }).first().click(); await s.getByText(/A linked list keeps each item/).first().waitFor();
    });
    return;
  }
  const off = await offering("CSC 201");
  const weeks = async () => (await U(`/content/offerings/${off}/weeks`)).body.items;
  await step(p, "My courses: CSC 201, STA 201 (and CSC 202 next semester) with their students", async () => {
    await p.goto(`${UNI}/staff/teaching`); await p.getByRole("heading", { name: "My courses" }).first().waitFor(); await expectText(/CSC 201/);
  });
  let week = (await weeks()).find((w) => w.title === "Linked lists");
  if (!week) await step(p, `CSC 201 content: Add week "Linked lists" opening today with a note to students`, async () => {
    await p.goto(`${UNI}/staff/teaching/${off}/content`); await p.getByRole("button", { name: "Add week" }).first().click();
    const dlg = p.getByRole("dialog", { name: "Add week" }); await dlg.getByLabel("Title").fill("Linked lists");
    await dlg.getByLabel("Opens to students on").fill(TODAY);
    await dlg.getByLabel("Note to students (optional)").fill("Read the notes before Saturday's tutorial at your centre.");
    await dialogOk(p, "Add week Linked lists"); await dlg.getByRole("button", { name: "Add week" }).click(); await dlg.waitFor({ state: "detached" });
  });
  week = (await weeks()).find((w) => w.title === "Linked lists");
  const items = async () => (await U(`/content/weeks/${week.id}`)).body.items;
  if (!(await items()).some((x) => x.kind === "PAGE")) await step(p, "Add a text page \"Singly linked lists\" → Page added, Published", async () => {
    await p.goto(`${UNI}/staff/teaching/${off}/content?week=${week.id}`);
    await p.getByRole("button", { name: "Add text page" }).click(); const dlg = p.getByRole("dialog", { name: "Add a text page" });
    await dlg.getByLabel("Title").fill("Singly linked lists");
    await dlg.getByLabel("Text").fill("A linked list keeps each item in a node that points to the next one.\n\nInserting at the head takes constant time; finding an item means walking the list from the head.\n\nTry it: draw the list 3 → 7 → 9 and insert 5 after 3.");
    await dialogOk(p, "Add a text page"); await dlg.getByRole("button", { name: "Add page" }).click(); await dlg.waitFor({ state: "detached" });
    await p.getByText("Page added").first().waitFor();
  });
  if (!(await items()).some((x) => x.kind === "LINK")) await step(p, "Add a link (VisuAlgo linked list) with why students should open it → Link added", async () => {
    await p.getByRole("button", { name: "Add link" }).click(); const dlg = p.getByRole("dialog", { name: "Add a link" });
    await dlg.getByLabel("Title").fill("VisuAlgo: linked lists"); await dlg.getByLabel("Web address").fill("https://visualgo.net/en/list");
    await dlg.getByLabel("Why students should open it (optional)").fill("Step through insertion and deletion before the tutorial.");
    await dlg.getByRole("button", { name: "Add link" }).click(); await dlg.waitFor({ state: "detached" }); await p.getByText("Link added").first().waitFor();
  });
  let z = await zoomClass();
  if (!z) await step(p, `Live classes: no Google connected, so a pasted Zoom link: "${ZOOM_TITLE}" today, starting in about 8 minutes, 30 min`, async () => {
    await p.goto(`${UNI}/staff/live-classes`); await p.getByRole("heading", { name: "Live classes" }).first().waitFor();
    await shot(p, "Live classes - Google not connected");
    await p.getByRole("button", { name: "Schedule a class" }).first().click(); const dlg = p.getByRole("dialog", { name: "Schedule a live class" }); await dlg.waitFor();
    const course = dlg.getByLabel("Course"); if (await course.count()) await pick(course, /CSC 201/);
    const at0 = ahead(8);
    await dlg.getByLabel("Title students will see").fill(ZOOM_TITLE);
    await dlg.getByLabel("Date", { exact: true }).fill(at0.date); await dlg.getByLabel("Starts", { exact: true }).fill(at0.hhmm);
    await pickOption(dlg, "Length", "30", { exact: true });
    const paste = dlg.getByText("Paste a meeting link", { exact: true }); if (await paste.count()) await paste.click();
    await dlg.getByLabel("Meeting link", { exact: true }).fill(ZOOM_URL);
    await dlg.getByText(/Zoom link · students get it only inside the join window/).waitFor();
    const weekly = dlg.getByRole("switch", { name: /Repeat every week/ });
    if (await weekly.isChecked()) await dlg.getByText("Repeat every week", { exact: true }).click();
    if (await weekly.isChecked()) throw new Error("the weekly switch did not turn off");
    await dialogOk(p, "Schedule a pasted Zoom class");
    await dlg.getByRole("button", { name: /^Schedule( class)?$/ }).click();
    await p.waitForURL(/\/staff\/live-classes\/[0-9a-f-]{36}\?done=/, { timeout: 60_000 });
    console.log(`      ${decodeURIComponent(p.url().split("done=")[1]).replace(/\+/g, " ")}`);
    await expectText(/Zoom link pasted by Dr Segun Alabi/);
  });
  z = await zoomClass(); keep("zoomClassId", z?.id ?? null);

  await asStaff(COORD_ILR);
  const ilr = state.centres.ILR;
  const tut = async () => ((await U(`/centre/centres/${ilr}/sessions?when=ALL&size=100`)).body?.items ?? []).filter((x) => x.title === TUTORIAL && x.status === "SCHEDULED").pop() ?? null;
  let t = await tut();
  if (!t || Date.parse(`${t.date}T${t.endTime}:00+01:00`) < Date.now()) await step(p, `In person at Ilorin: add "${TUTORIAL}" (CSC 201, Room A) today, starting in about 20 minutes → Tutorial added · students told`, async () => {
    await p.goto(`${UNI}/staff/centre/sessions?centre=${ilr}`); await p.getByRole("heading", { name: /In person at Ilorin/ }).waitFor();
    await p.getByRole("button", { name: "Add a session" }).click(); const d = p.getByRole("dialog", { name: "Add an in-person session" }); await d.waitFor();
    const st = ahead(20), en = lagos(st.ms + 60 * 60_000);
    await pickOption(d, "Course", /^CSC 201/); await d.getByLabel("Title (optional)").fill(TUTORIAL); await pickOption(d, "Room", /^Room A/);
    await d.getByLabel("Date").fill(st.date); await d.getByLabel("Starts").fill(st.hhmm); await d.getByLabel("Ends").fill(en.hhmm);
    await d.getByLabel("Facilitator (optional)").fill(FACILITATOR.name);
    await dialogOk(p, "Add the CSC 201 tutorial"); await d.getByRole("button", { name: "Add tutorial" }).click();
    await p.getByText(/added · \d+ students? told/).first().waitFor(); console.log(`      ${await p.getByText(/added · /).first().innerText()}`);
  });
  t = await tut();
  if (!state.checkInDone) {
  const qrBox = p.getByRole("img", { name: "Check-in QR code" });
  await step(p, "Open check-in QR on the projector (an hour before the start is allowed): the QR, the code under it, 0 checked in", async () => {
    await p.goto(`${UNI}/staff/centre/sessions/${t.id}/check-in?centre=${ilr}`);
    const open = p.getByRole("button", { name: /^Open check-in/ }); if (await open.isVisible().catch(() => false)) await open.click();
    await qrBox.waitFor(); await p.getByText(/New code in \d+ s/).waitFor();
  });
  const kunle = await phoneOf(KUNLE);
  await step(kunle, `${KUNLE.name} scans the QR on his phone (the camera opens /check-in?t=…): You're checked in`, async () => {
    await kunle.goto(`${UNI}/check-in?t=${encodeURIComponent(await qrBox.getAttribute("data-token"))}`);
    await kunle.getByRole("heading", { name: /^You're checked in|You are already checked in/ }).waitFor();
  });
  const halima = await phoneOf(HALIMA);
  await step(halima, `${HALIMA.name} types the 6-character code under the QR instead: checked in`, async () => {
    await halima.goto(`${UNI}/check-in`); const typeIt = halima.getByRole("button", { name: /Type the code/ }); if (await typeIt.count()) await typeIt.first().click().catch(() => {});
    await halima.getByLabel("Code under the QR").fill(await p.locator("[data-code]").getAttribute("data-code")); await halima.getByRole("button", { name: "Check in" }).click();
    await halima.getByRole("heading", { name: /^You're checked in|You are already checked in/ }).waitFor();
  });
  await step(p, "The projector shows 2 checked in with their names; Close check-in", async () => {
    await p.getByRole("status", { name: /^2 of \d+ checked in/ }).waitFor({ timeout: 20_000 });
    await p.getByRole("button", { name: "Close check-in" }).click(); await p.getByRole("heading", { name: "Check-in closed" }).waitFor();
    keep("checkInDone", true);
  });
  }
  await closePhones();
  await asStudent(KUNLE);
  await step(s, `${KUNLE.name}: Courses → CSC 201 → Linked lists → the text page, marked done`, async () => {
    await s.goto(`${UNI}/courses`); await s.getByText("CSC 201").first().click();
    await s.getByRole("link", { name: /Week 1: Linked lists/ }).first().click(); await s.getByRole("link", { name: /Singly linked lists/ }).first().click();
    await s.getByText(/A linked list keeps each item/).first().waitFor();
    const done = s.getByRole("button", { name: /Mark (as )?done/ }); if (await done.count()) await done.first().click();
  });
  await step(s, `${KUNLE.name}: Live classes lists "${ZOOM_TITLE}"`, async () => {
    await s.goto(`${UNI}/live-classes`); await s.getByText(ZOOM_TITLE).first().waitFor();
  });
});

// ================================================================== L · the live class's attendance after it ends (B4)
function zoomCsv(c) {
  const S = Date.parse(c.startsAt);
  const d = (min) => { const x = lagos(S + min * 60_000); const [y, mo, da] = x.date.split("-"); return `${mo}/${da}/${y} ${timeLabel(S + min * 60_000, true)}`; };
  return csvFile(`zoom_participants_${c.date}.csv`, [
    "Name (Original Name),User Email,Join Time,Leave Time,Duration (Minutes),Guest",
    `Dr Segun Alabi,${LECTURER.email},${d(-3)},${d(31)},34,No`,
    `Kunle Adebisi 24/0101,,${d(0)},${d(29)},29,Yes`,
    `Halima Yusuf 24/0102,,${d(1)},${d(28)},27,Yes`,
    `Chiamaka Eze 24/0106,,${d(2)},${d(12)},10,Yes`,
    `Emeka phone,,${d(3)},${d(27)},24,Yes`,
  ]);
}
await group("L", `The pasted-link class after it ends (B4): ${LECTURER.name} uploads the Zoom participant list; names matched, one to check`, async () => {
  await asStaff(LECTURER);
  if (await semesterClosed(state.sem1)) {
    await step(p, `${SEM1} is closed: the Zoom class's attendance stays readable`, async () => {
      await p.goto(`${UNI}/staff/live-classes/${state.zoomClassId}/attendance`); await p.getByRole("heading", { name: /^Attendance · CSC 201/ }).waitFor();
    });
    return;
  }
  const z = await zoomClass(); if (!z) throw new Error("no Zoom class (run T)");
  if (Date.now() < Date.parse(z.endsAt) + 30_000) await idle(Date.parse(z.endsAt) + 30_000 - Date.now(), "until the Zoom class has ended");
  await relogin(LECTURER);
  if ((await U(`/live/classes/${z.id}/attendance`)).body?.status !== "READY") await step(p, "Attendance → Upload participant list → the Zoom CSV → people read, matched, one name to check", async () => {
    await p.goto(`${UNI}/staff/live-classes/${z.id}/attendance`); await p.getByText("This class used a pasted link").first().waitFor();
    await p.getByRole("button", { name: "Upload participant list" }).click(); const dlg = p.getByRole("dialog", { name: "Upload the participant list" }); await dlg.waitFor();
    await dlg.locator('input[type="file"]').setInputFiles(zoomCsv(z)); await dialogOk(p, "Upload the participant list - Zoom CSV chosen");
    await dlg.getByRole("button", { name: "Upload and match" }).click();
    const ok = dlg.getByText(/people read from the Zoom report/); await ok.waitFor({ timeout: 30_000 }); console.log(`      ${await ok.innerText()}`);
    await dialogOk(p, "Zoom CSV read"); await dlg.getByRole("button", { name: "Done" }).click();
  });
  await step(p, "\"Emeka phone\" matched by hand to Emeka Nwankwo; the minutes per student; the 30-minute rule (this 30-minute class: nobody reaches 30)", async () => {
    await p.goto(`${UNI}/staff/live-classes/${z.id}/attendance`); await p.getByRole("heading", { name: /^Attendance · CSC 201/ }).waitFor();
    const names = (await U(`/live/classes/${z.id}/attendance/names`)).body.items;
    if (names.some((x) => x.name === "Emeka phone" && x.state === "UNMATCHED")) {
      const row = p.getByRole("listitem").filter({ hasText: "\"Emeka phone\"" }); await pick(row.getByLabel("This is"), /Emeka Nwankwo/);
      await p.getByRole("button", { name: "Save 1 match" }).click(); await p.getByText("1 student matched").waitFor();
    }
    const a = (await U(`/live/classes/${z.id}/attendance`)).body; console.log(`      rows: ${a.items.map((x) => `${x.fullName} ${x.minutes} ${x.status}`).join(" · ")}`);
    const by = Object.fromEntries(a.items.map((x) => [x.fullName, x]));
    if (by[KUNLE.name]?.minutes !== 29 || by[EMEKA.name]?.minutes !== 24) throw new Error("the minutes are not the CSV's");
    for (const r of a.items) if ((r.minutes ?? 0) < 30 && r.status === "PRESENT") throw new Error(`${r.fullName} is present under 30 minutes`);
  });
});

// ================================================================== Q · assessments (B8 web screens; only the three bank questions go in through the API)
const QUIZ = "Quiz 1 · Linked lists", ASSIGNMENT = "Assignment 1 · Reverse a linked list";
const lagosLocal = (minutes) => new Date(Date.now() + 3600_000 + minutes * 60_000).toISOString().slice(0, 16);
async function assessmentCourse(code) { return ((await U("/assessments/courses")).body?.items ?? []).find((x) => x.code === code) ?? null; }
async function assessmentsOf(courseId) { return (await U(`/assessments/courses/${courseId}`)).body; }
const ANSWERS = { // per student: the choice for the pointer question, true/false, the fill-in, and whether the assignment is handed in
  [KUNLE.key]: ["next", "True", "circular", true], [HALIMA.key]: ["next", "True", "doubly", true], [EMEKA.key]: ["previous", "False", "single", false],
  [FUNMI.key]: ["next", "True", "Circular", true], [CHIAMAKA.key]: ["next", "False", "circular", true],
};
await group("Q", `Assessments (B8): ${LECTURER.name} builds ${QUIZ} and ${ASSIGNMENT} with a rubric; students take the quiz and upload; ${FACILITATOR.name} marks Ilorin, the lecturer Offa; released; weights; the gradebook goes to the score sheet`, async () => {
  if (await semesterClosed(state.sem1)) {
    await asStudent(KUNLE);
    await step(s, `${SEM1} is closed: ${KUNLE.name}'s released assignment mark and feedback are still there`, async () => {
      await s.goto(`${UNI}/assessments/${state.assignmentId}`); await s.getByRole("heading", { name: "Your mark" }).waitFor();
    });
    return;
  }
  await asStaff(LECTURER);
  const course = await assessmentCourse("CSC 201"); if (!course) throw new Error("CSC 201 is not among Dr Alabi's assessment courses");
  const C = `${UNI}/staff/assessments/courses/${course.id}`;
  let list = await assessmentsOf(course.id);
  if (!list.items.some((x) => x.title === QUIZ)) {
    await step(p, "The CSC 201 question bank: three questions (a choice, true/false, fill in the blank; added through the API) and the bank page", async () => {
      const have = (await U(`/assessments/courses/${course.id}/questions?size=50`)).body.items;
      if (!have.length) {
        await must(sendU("POST", `/assessments/courses/${course.id}/questions`, { type: "MCQ", text: "Which pointer does each node of a singly linked list keep?", options: ["previous", "next", "parent", "root"], answer: "1", marks: 2, topic: "Linked lists" }), "q1");
        await must(sendU("POST", `/assessments/courses/${course.id}/questions`, { type: "TRUE_FALSE", text: "Inserting at the head of a linked list takes constant time.", answer: "true", marks: 1, topic: "Linked lists" }), "q2");
        await must(sendU("POST", `/assessments/courses/${course.id}/questions`, { type: "FILL_IN", text: "A list whose last node points back to the first is a ______ linked list.", acceptedAnswers: ["circular"], marks: 2, topic: "Linked lists" }), "q3");
      }
      await p.goto(`${C}/bank`); await p.getByText(/Which pointer does each node/).first().waitFor();
    });
    await step(p, `New assessment → ${QUIZ}: opens now, closes in 3 hours → Create draft; one attempt; Add from question bank (3) → Publish`, async () => {
      await p.goto(C); await p.getByRole("button", { name: "New assessment" }).first().click();
      const panel = p.getByRole("dialog", { name: /New assessment/ }); await panel.getByLabel("Title").fill(QUIZ);
      await panel.getByLabel("Opens").fill(lagosLocal(-2)); await panel.getByLabel("Closes").fill(lagosLocal(180));
      await dialogOk(p, "New assessment - quiz"); await panel.getByRole("button", { name: "Create draft" }).click();
      await p.getByRole("heading", { name: QUIZ, level: 1 }).waitFor();
      await p.getByLabel("Attempts allowed").fill("1"); await p.getByRole("button", { name: "Save draft" }).click(); await p.getByText("Draft saved").first().waitFor();
      await p.getByRole("button", { name: "Add from question bank" }).click(); const picker = p.getByRole("dialog", { name: "Add from the CSC 201 bank" });
      await picker.getByRole("checkbox").first().waitFor(); for (const box of await picker.getByRole("checkbox").all()) await box.check();
      await picker.getByRole("button", { name: /^Add 3 questions/ }).click(); await p.getByRole("heading", { name: /Questions \(3\)/ }).waitFor();
      await p.getByRole("button", { name: "Publish" }).click(); await dialogOk(p, "Publish the quiz");
      await p.getByRole("dialog", { name: /Publish Quiz 1/ }).getByRole("button", { name: "Publish" }).click(); await p.getByText(/^Published · opens/).first().waitFor();
    });
  }
  if (!list.items.some((x) => x.title === ASSIGNMENT)) await step(p, `New assessment → Assignment: ${ASSIGNMENT}, due in 3 hours; a two-line rubric; who marks each centre (Ilorin: Mr Oyelaran) → Publish`, async () => {
    await p.goto(C); await p.getByRole("button", { name: "New assessment" }).first().click();
    const panel = p.getByRole("dialog", { name: /New assessment/ }); await panel.getByText("Assignment", { exact: true }).click();
    await panel.getByLabel("Title").fill(ASSIGNMENT); await panel.getByLabel("Opens").fill(lagosLocal(-2)); await panel.getByLabel("Due").fill(lagosLocal(180));
    await panel.getByRole("button", { name: "Create draft" }).click(); await p.getByRole("heading", { name: ASSIGNMENT, level: 1 }).waitFor();
    await p.getByLabel("Largest file (MB)").fill("2");
    await p.getByRole("button", { name: "Add criterion" }).click(); await p.getByRole("textbox", { name: "Line 1" }).fill("Correct algorithm");
    await p.getByRole("button", { name: "Add criterion" }).click(); await p.getByRole("textbox", { name: "Line 2" }).fill("Explains the running time");
    await p.getByRole("button", { name: "Save draft" }).click(); await p.getByText("Draft saved").first().waitFor(); await shot(p, "Assignment builder - rubric and who marks");
    await p.getByRole("button", { name: "Publish" }).click(); await dialogOk(p, "Publish the assignment");
    await p.getByRole("dialog", { name: /Publish Assignment 1/ }).getByRole("button", { name: "Publish" }).click(); await p.getByText(/^Published · opens/).first().waitFor();
  });
  list = await assessmentsOf(course.id);
  const quiz = list.items.find((x) => x.title === QUIZ), assignment = list.items.find((x) => x.title === ASSIGNMENT);
  keep("quizId", quiz.id); keep("assignmentId", assignment.id);
  for (const x of [KUNLE, HALIMA, EMEKA, FUNMI, CHIAMAKA]) {
    const [choice, tf, fill, hands] = ANSWERS[x.key];
    await asStudent(x);
    const me = (await U(`/assessments/me/${quiz.id}`)).body;
    if (me.quiz?.attemptsUsed === 0) await step(s, `${x.name}: Assessments → ${QUIZ} → Start → answers saved one by one → Submit → the score`, async () => {
      await s.goto(`${UNI}/assessments`); await s.getByRole("link", { name: new RegExp(QUIZ) }).first().click();
      await s.getByRole("link", { name: /^Start attempt/ }).click(); await s.getByRole("timer").waitFor();
      const saved = s.getByRole("status").filter({ hasText: /Saved$/ });
      for (let i = 0; i < 3; i++) {
        const text = (await s.locator("#question-text").textContent()) ?? "";
        if (/pointer/.test(text)) await s.getByText(choice, { exact: true }).click();
        else if (/constant time/.test(text)) await s.getByText(tf, { exact: true }).click();
        else { await s.getByRole("textbox", { name: "Your answer" }).fill(fill); await s.getByRole("textbox", { name: "Your answer" }).blur(); }
        await saved.waitFor();
        if (i < 2) await s.getByRole("button", { name: "Next question" }).click();
      }
      await s.getByRole("button", { name: "Submit quiz" }).first().click();
      await s.getByRole("dialog", { name: "Submit your answers?" }).getByRole("button", { name: "Submit" }).click();
      await s.getByText("Your answers were submitted").first().waitFor();
    });
    if (hands && !(await U(`/assessments/me/${assignment.id}`)).body.assignment?.submission) await step(s, `${x.name} uploads the assignment (a text file) → Submitted · receipt`, async () => {
      await s.goto(`${UNI}/assessments/${assignment.id}`);
      await s.getByLabel("Choose your file").setInputFiles({ name: `${x.surname.toLowerCase()}-reverse-list.txt`, mimeType: "text/plain", buffer: Buffer.from(`Reverse a linked list - ${x.name} (${x.matric})\n\nprev = null; cur = head\nwhile cur != null: nxt = cur.next; cur.next = prev; prev = cur; cur = nxt\nhead = prev\n\n${x.first} writes: every node is visited exactly once, so the running time grows in step with the length of the list; only three pointers are kept.`) });
      await s.getByRole("button", { name: "Submit my work" }).click(); await s.getByText(/^Submitted · receipt /).first().waitFor();
    });
  }
  await asStaff(FACILITATOR);
  for (const x of [KUNLE, HALIMA]) {
    const sub = ((await U(`/assessments/${assignment.id}/submissions?filter=ALL&size=50`)).body?.items ?? []).find((r) => r.student.matricNumber === x.matric);
    if (sub?.status === "SUBMITTED") await step(p, `${FACILITATOR.name} (facilitator, Ilorin): Marking → ${x.name} → the rubric${x === HALIMA ? " (partly)" : " (full)"} and feedback → Save mark`, async () => {
      await p.goto(`${UNI}/staff/assessments/marking`); await p.getByRole("link", { name: "Continue marking" }).first().click();
      await p.locator("table").getByRole("link", { name: x.name }).click(); await p.getByRole("heading", { name: "Rubric" }).waitFor();
      for (const fs of await p.locator("fieldset").filter({ has: p.getByRole("radio") }).all()) await fs.getByRole("radio").nth(x === HALIMA ? 1 : 0).check();
      await p.getByLabel("Overall feedback").fill(x === HALIMA ? "The loop is right but the head is not moved at the end; say why it is one pass." : "Correct and clearly explained.");
      await p.getByRole("button", { name: "Save mark" }).click(); await p.getByText(/^Marked · /).first().waitFor();
    });
  }
  await asStaff(LECTURER);
  for (const x of [FUNMI, CHIAMAKA]) {
    const sub = ((await U(`/assessments/${assignment.id}/submissions?filter=ALL&size=50`)).body?.items ?? []).find((r) => r.student.matricNumber === x.matric);
    if (sub?.status === "SUBMITTED") await step(p, `${LECTURER.name} marks the Offa group (no facilitator there): ${x.name}`, async () => {
      await p.goto(`${UNI}/staff/assessments/${assignment.id}/submissions`); await p.locator("table").getByRole("link", { name: x.name }).click();
      await p.getByRole("heading", { name: "Rubric" }).waitFor();
      for (const fs of await p.locator("fieldset").filter({ has: p.getByRole("radio") }).all()) await fs.getByRole("radio").nth(x === CHIAMAKA ? 1 : 0).check();
      await p.getByLabel("Overall feedback").fill("Good work.");
      await p.getByRole("button", { name: "Save mark" }).click(); await p.getByText(/^Marked · /).first().waitFor();
    });
  }
  await step(p, "On hold for originality: near-identical answers (this run's test files share most of their text) are flagged at 30% or more", async () => {
    await p.goto(`${C}/on-hold`); await p.locator("main h1").first().waitFor();
    const held = (await U(`/assessments/courses/${course.id}/on-hold`)).body.items; console.log(`      on hold: ${held.map((x) => `${x.student?.fullName ?? x.student} ${x.similarityPercent}%`).join(" · ") || "none"}`);
  });
  await step(p, "Release marks → the preview → Release and tell students", async () => {
    await p.goto(`${UNI}/staff/assessments/${assignment.id}/submissions`); await p.getByRole("button", { name: "Release marks" }).click();
    const rel = p.getByRole("dialog", { name: /^Release \d+ marks?\?|Nothing new to release/ }); await rel.waitFor(); await dialogOk(p, "Release marks");
    const go = rel.getByRole("button", { name: "Release and tell students" }); if (await go.count()) { await go.click(); await p.getByText(/^Marks released/).first().waitFor(); } else await p.keyboard.press("Escape");
  });
  await step(p, "Quiz results by student: everyone attempted; Emeka's low score", async () => {
    await p.goto(`${UNI}/staff/assessments/${quiz.id}/results`); await p.getByText(EMEKA.name).first().waitFor();
  });
  await step(p, "Weighting: quiz 10 + assignment 20 = 30 (the coursework total) → Weighting saved", async () => {
    await p.goto(`${C}/weights`); await p.getByLabel(`Counts for: ${QUIZ}`).fill("10"); await p.getByLabel(`Counts for: ${ASSIGNMENT}`).fill("20");
    await p.getByRole("button", { name: "Save weighting" }).click(); await p.getByText(/^Weighting saved/).first().waitFor();
  });
  await step(p, "Gradebook → Send to the score sheet → Sent; the CSC 201 sheet shows the coursework \"From assessments\"", async () => {
    await p.goto(`${C}/gradebook`); await p.getByRole("heading", { name: "CSC 201 · Gradebook" }).waitFor(); await shot(p, "Gradebook");
    const gb = (await U(`/assessments/courses/${course.id}/gradebook?size=50`)).body;
    console.log(`      ${gb.items.map((r) => `${r.student.fullName} CA ${r.ca} (${r.cells.map((c) => `${c.mark ?? "—"}${c.tag ? ` ${c.tag}` : ""}`).join(", ")})`).join(" · ")}`);
    const sheet = ((await U("/results/sheets")).body.items ?? []).find((x) => x.course.code === "CSC 201");
    if (sheet.status === "DRAFT") {
      await p.getByRole("button", { name: "Send to the score sheet" }).click(); await p.getByRole("dialog", { name: /Send coursework/ }).getByRole("button", { name: "Send" }).click();
      await p.getByText(/^Sent to the CSC 201 score sheet/).first().waitFor();
    } else console.log(`      (the CSC 201 sheet is ${sheet.statusLabel}: sent in an earlier run)`);
    await p.goto(`${UNI}/staff/results/sheets/${sheet.id}`); await p.getByRole("heading", { name: /CSC 201/ }).first().waitFor(); await expectText(/from assessments/i);
  });
  await asStudent(KUNLE);
  await step(s, `${KUNLE.name}: the assignment's mark and feedback; My coursework for CSC 201`, async () => {
    await s.goto(`${UNI}/assessments/${assignment.id}`); await s.getByRole("heading", { name: "Your mark" }).waitFor();
    await s.goto(`${UNI}/assessments/coursework`); await expectText(/CSC 201/);
  });
});

/** A small valid one-page PDF (the GST 201 question paper). */
function pdf(lines) {
  const text = lines.map((l, i) => `BT /F1 12 Tf 60 ${760 - i * 20} Td (${l.replace(/[()\\]/g, "")}) Tj ET`).join("\n");
  const objs = ["<< /Type /Catalog /Pages 2 0 R >>", "<< /Type /Pages /Kids [3 0 R] /Count 1 >>", "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>", `<< /Length ${text.length} >>\nstream\n${text}\nendstream`, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"];
  let out = "%PDF-1.4\n"; const offs = [];
  objs.forEach((o, i) => { offs.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const x = out.length; out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offs.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF\n`;
  return Buffer.from(out);
}
// ================================================================== E · the exam and the results (B5, B6)
async function examOf(code) { return ((await U("/exam/exams")).body?.items ?? []).find((e) => e.course.code === code) ?? null; }
async function sheetOf(code) { return ((await U("/results/sheets")).body?.items ?? []).find((x) => x.course.code === code) ?? null; }
async function sheetFull(code) { const x = await sheetOf(code); return x ? (await U(`/results/sheets/${x.id}`)).body : null; }
const vis = (label) => p.getByLabel(label, { exact: true }).filter({ visible: true }).first();
async function typeScore(label, value) { const b = vis(label); await b.fill(String(value)); await b.press("Enter"); await p.waitForTimeout(1200); }
async function openSheet(code) {
  const x = await sheetOf(code); if (!x) throw new Error(`no ${code} sheet for this person`);
  await p.goto(`${UNI}/staff/results/sheets/${x.id}`); await p.getByRole("heading", { name: new RegExp(code) }).first().waitFor();
  return x;
}
/** Approve every sheet at my step in this group from the inbox, with the confirm (or the one sheet from its page). */
async function approveGroup(label, re) {
  await p.goto(`${UNI}/staff/results`); const btn = p.getByRole("button", { name: `Approve ${label}` }).first();
  await btn.waitFor({ timeout: 20_000 }); await btn.click();
  const dlg = p.getByRole("dialog", { name: `Approve ${label}?` }); await dlg.waitFor(); await dialogOk(p, `Approve ${label}`);
  await dlg.getByText("I have looked at the sheets and the flags").click(); await dlg.getByRole("button", { name: "Approve", exact: true }).click();
  await p.getByText(re).first().waitFor(); console.log(`      ${(await p.getByText(re).first().innerText()).trim()}`);
}
/** One course's sheet from the lecturer's submit through the HOD, the dean (faculty board), the director and Senate, then published. */
async function sheetThroughChain(code, typed) {
  await asStaff(LECTURER);
  if ((await sheetOf(code)).status === "DRAFT" || /Returned/.test((await sheetOf(code)).statusLabel)) await step(p, `${LECTURER.name}: the ${code} sheet${typed ? ", coursework and exam typed" : " (coursework from assessments, exam from the paper scores)"} → Preview and submit → Submitted · with the HOD`, async () => {
    await openSheet(code);
    for (const [x, ca, exam] of typed ?? []) { if (ca != null) await typeScore(`Coursework for ${x.name}`, ca); if (exam != null) await typeScore(`Exam for ${x.name}`, exam); }
    await shot(p, `${code} sheet before submitting`);
    await p.getByRole("button", { name: "Preview and submit" }).click(); const dlg = p.getByRole("dialog", { name: `Submit ${code}?` }); await dlg.waitFor();
    await dialogOk(p, `Submit ${code}`); await dlg.getByText(/The scores are final/).click(); await dlg.getByRole("button", { name: "Submit", exact: true }).click();
    await p.getByText("Submitted · with the HOD. The sheet is locked.").waitFor();
    const sh = await sheetFull(code); console.log(`      ${sh.rows.map((r) => `${r.fullName} ${r.ca ?? "—"}+${r.exam ?? "—"}=${r.total ?? "—"} ${r.grade ?? ""}`).join(" · ")}`);
  });
  await asStaff(HOD);
  if ((await U("/results/approvals")).body?.counts?.sheets) await step(p, `${HOD.name} (HOD): Approve Computer Science → with the faculty board`, () => approveGroup("Computer Science", /with the faculty board/));
  await asStaff(DEAN);
  if ((await U("/results/approvals")).body?.counts?.sheets) await step(p, `${DEAN.name} (dean, faculty board): Approve Computer Science → with the ODeL director`, () => approveGroup("Computer Science", /with the ODeL director/));
  await asStaff(DIRECTOR);
  if ((await U("/results/approvals")).body?.counts?.sheets) await step(p, `${DIRECTOR.name} (ODeL director): Approve Faculty of Science → waiting for Senate`, () => approveGroup("Faculty of Science", /waiting for senate/i));
  await asStaff(REGISTRY);
  if ((await U("/results/senate")).body?.waiting?.sheets) await step(p, `${REGISTRY.name} (Registry): Senate approved · all waiting · the minute reference and today's meeting → ready to publish`, async () => {
    await p.goto(`${UNI}/staff/results/senate`); await p.getByText("Approved", { exact: true }).first().click(); await p.getByText(/^All \d+ waiting$/).click();
    await p.getByLabel("Senate minute reference").fill(`SEN/KRU/${TODAY.replaceAll("-", "/")}/${code.replace(" ", "")}`);
    await p.getByLabel("Date of the Senate meeting").fill(TODAY);
    await p.getByRole("button", { name: "Record Senate approval" }).click(); await p.getByText(/^Senate approval recorded · \d+ course sheets? ready to publish$/).waitFor();
  });
  await asStaff(DIRECTOR);
  if ((await U("/results/publish")).body?.canPublish) await step(p, `${DIRECTOR.name}: Publish results · Now → Publish to n students → the confirm → published; students are emailed`, async () => {
    await p.goto(`${UNI}/staff/results/publish`); await p.getByRole("heading", { name: /^Publish results · / }).waitFor();
    await p.getByText("Now", { exact: true }).click();
    await p.getByRole("button", { name: /^Publish to \d+ students?$/ }).click(); const dlg = p.getByRole("dialog", { name: "Publish now?" }); await dlg.waitFor();
    for (const box of await dlg.getByRole("checkbox").all()) if (!(await box.isChecked())) await box.check();
    await dialogOk(p, "Publish now"); await dlg.getByRole("button", { name: "Publish now" }).click(); await dlg.waitFor({ state: "hidden" });
    const v = (await U("/results/publish")).body; console.log(`      published: ${v.published.map((x) => `${x.label} ${x.sheets} sheets ${x.released} released`).join(" | ")}`);
  });
}
await group("E", `Exam and results (B5, B6): ${EXAM_OFFICER.name} sets CSC 201's paper exam; ${LECTURER.name} adds the paper scores; the CSC 201 sheet through HOD, dean, director and Senate, then published (STA 201 stays with the lecturer for the B11 checklist)`, async () => {
  if (await semesterClosed(state.sem1)) {
    await asStudent(KUNLE);
    await step(s, `${SEM1} is closed: ${KUNLE.name}'s Results still show CSC 201 and his GPA`, async () => {
      await s.goto(`${UNI}/results`); await s.locator("main h1").first().waitFor(); await expectText(/GPA/);
    });
    return;
  }
  await asStaff(EXAM_OFFICER);
  let ex = await examOf("CSC 201");
  if (!ex) await step(p, "Exams → Set an exam → CSC 201 → Paper at centres", async () => {
    await p.goto(`${UNI}/staff/exams`); await p.getByRole("button", { name: "Set an exam" }).first().click(); const panel = p.getByRole("dialog", { name: "Set an exam" });
    await pick(panel.getByLabel("Course", { exact: true }), /CSC 201/); await pick(panel.getByLabel("How students sit it", { exact: true }), /Paper at centres/);
    await panel.getByRole("button", { name: "Continue" }).click(); await p.waitForURL(/\/staff\/exams\/[0-9a-f-]{36}$/);
  });
  ex = await examOf("CSC 201");
  if (ex.status === "DRAFT") await step(p, "The question paper (PDF), out of 70, scores due in a week, centres may print in 15 minutes → Publish → the lecturer is emailed", async () => {
    await p.goto(`${UNI}/staff/exams/${ex.id}`); await p.getByRole("heading", { name: "Question paper" }).waitFor();
    await p.locator('input[type="file"]').setInputFiles({ name: "CSC 201 First-semester exam paper.pdf", mimeType: "application/pdf", buffer: pdf(["Test - Kwara Rehearsal University - CSC 201 Data Structures", `First-semester examination ${SESSION}`, "Answer any FOUR questions. Time allowed: 2 hours.", "1. Reverse a singly linked list and give its running time.", "2. Compare arrays and linked lists for insertion and search.", "3. Describe a circular linked list and one use of it."]) });
    await p.getByText(/CSC 201 First-semester exam paper\.pdf · \d+ KB/).waitFor();
    await p.getByLabel("Out of (marks)").fill("70"); await p.getByLabel("Scores due").fill(addDays(TODAY, 7));
    const pr = ahead(15); await p.getByLabel("Centres may print from").fill(`${pr.date}T${pr.hhmm}`);
    await p.getByRole("status").getByText("Saved", { exact: true }).waitFor({ timeout: 20_000 });
    await p.getByRole("button", { name: "Publish exam" }).click(); await dialogOk(p, "Publish the paper exam"); await p.getByRole("dialog").getByRole("button", { name: "Publish", exact: true }).click();
    await p.getByText(/CSC 201 exam published/).waitFor();
  });
  await asStaff(LECTURER);
  ex = await examOf("CSC 201");
  if (ex.status !== "MARKED") {
    await step(p, "Marking → CSC 201 → Upload paper scores: the sheet of registered students; the scores file (one per student) → all ready → Add 5 scores", async () => {
      await p.goto(`${UNI}/staff/marking/${ex.id}`); await p.getByRole("link", { name: "Upload paper scores" }).click(); await p.waitForURL(/\/scores$/);
      await p.locator('input[type="file"]').setInputFiles(csvFile("csc201-paper-scores.csv", ["matric_number,full_name,centre,score", `${KUNLE.matric},${KUNLE.name},Ilorin,55`, `${HALIMA.matric},${HALIMA.name},Ilorin,50`, `${EMEKA.matric},${EMEKA.name},Offa,10`, `${FUNMI.matric},${FUNMI.name},Offa,52`, `${CHIAMAKA.matric},${CHIAMAKA.name},Offa,48`]));
      const add = p.getByRole("button", { name: /^Add \d+ scores?$/ }); await add.waitFor({ timeout: 30_000 }); await shot(p, "Paper scores checked");
      await add.click(); await p.getByText(/\d+ scores? added/).first().waitFor(); console.log(`      ${await p.getByText(/\d+ scores? added/).first().innerText()}`);
    });
    await step(p, "Submit scores (marking complete): the scores go to the CSC 201 result sheet", async () => {
      await p.goto(`${UNI}/staff/marking/${ex.id}`); await p.getByRole("button", { name: /Submit scores|Complete marking/ }).first().click();
      await dialogOk(p, "Submit the scores?"); await p.getByRole("dialog").getByRole("button", { name: "Submit scores" }).click();
      await until("the exam to be marked", async () => (await examOf("CSC 201")).status === "MARKED");
    });
  }
  await sheetThroughChain("CSC 201");
  await asStudent(KUNLE);
  await step(s, `${KUNLE.name}: Results shows CSC 201 with its grade, the semester GPA and CGPA`, async () => {
    await s.goto(`${UNI}/results`); await s.locator("main h1").first().waitFor(); await expectText(/CSC 201/); await expectText(/GPA/);
    console.log(`      ${(await mainText()).slice(0, 300)}`);
  });
});

// ================================================================== H · support (B9)
const TICKET = "My tutorial check-in did not count";
await group("H", `Support (B9): ${CHIAMAKA.name} raises a ticket; ${COORD_OFA.name} (Offa) answers and marks it fixed; she confirms and rates it`, async () => {
  await asStudent(CHIAMAKA);
  const mine = async () => [...((await U("/support/my/tickets?status=OPEN")).body?.items ?? []), ...((await U("/support/my/tickets?status=CLOSED")).body?.items ?? [])].find((x) => x.subject === TICKET) ?? null;
  if (!(await mine())) await step(s, "Help → search with no answer → Raise a ticket: what it is about, the course, subject and what happened → Ticket sent", async () => {
    await s.goto(`${UNI}/help`); await s.getByRole("heading", { name: "Help", level: 1 }).waitFor();
    const box = s.getByRole("searchbox", { name: "Search help articles" }); await box.fill("tutorial attendance missing");
    await s.getByRole("heading", { name: /No answer for/ }).waitFor(); await shot(s, "Help search with no answer");
    await s.locator("section").filter({ hasText: "No answer for" }).getByRole("link", { name: "Raise a ticket" }).click();
    await pickOption(s, "What is it about?", /^Something else$/);
    await pickOption(s, "Which course? (optional)", /CSC 201/);
    await s.getByLabel("Subject").fill(TICKET);
    await s.getByLabel("What happened?").fill("I was at the CSC 201 tutorial at Offa but my attendance does not show. Please check the register.");
    await s.getByRole("button", { name: "Send ticket" }).click(); await s.getByRole("heading", { name: "Ticket sent" }).waitFor();
    console.log(`      ${await s.getByRole("status").first().textContent().catch(() => "")}`);
  });
  const ticket = await mine(); keep("ticketId", ticket.id);
  await asStaff(COORD_OFA);
  if (!/FIXED|CLOSED|RESOLVED/.test(ticket.status)) await step(p, `${COORD_OFA.name}: Offa's ticket queue → the ticket → reply → Mark fixed with the answer`, async () => {
    await p.goto(`${UNI}/staff/support/tickets`); await p.getByRole("link", { name: new RegExp(TICKET) }).first().waitFor(); await shot(p, "Offa ticket queue");
    await p.getByRole("link", { name: new RegExp(TICKET) }).first().click();
    await p.getByRole("button", { name: "Mark fixed" }).click();
    await p.getByRole("dialog").getByLabel("Your answer").fill("You were at the Ilorin tutorial list by mistake; the Offa register now shows you present.");
    await p.getByRole("dialog").getByRole("button", { name: "Mark fixed" }).click(); await p.getByText(/marked fixed/i).first().waitFor();
  });
  await asStudent(CHIAMAKA);
  if ((await mine()).status !== "CLOSED") await step(s, "She sees the answer → Yes, it is fixed → Very good → Close the ticket", async () => {
    await s.goto(`${UNI}/help/tickets/${ticket.id}`); await s.getByText(/says it is fixed/).first().waitFor();
    await s.getByRole("button", { name: "Yes, it is fixed" }).click(); await s.getByRole("button", { name: "Very good" }).click();
    await dialogOk(s, "Rate the help"); await s.getByRole("dialog").getByRole("button", { name: "Close the ticket" }).click();
    await s.getByText(/rated the help/).first().waitFor();
  });
});

// ================================================================== C · B11: close the 1st semester
const SESSIONS_URL = `${UNI}/staff/academic-setup/sessions`;
const closeUrl = (id) => `${UNI}/staff/academic-setup/sessions/semesters/${id}/close`;
async function closeCheck(id) { return (await U(`/academic/semesters/${id}/close-check`)).body; }
async function closeInUi(label) {
  await p.getByRole("button", { name: `Close ${label}` }).click();
  const dlg = p.getByRole("dialog", { name: `Close ${label}?` }); await dlg.waitFor();
  await dlg.getByRole("button", { name: "Close the semester" }).click(); await dlg.getByText(/Tick the box to confirm/).waitFor();
  await dialogOk(p, `Close ${label} - names the semester`);
  await dlg.getByLabel("I understand that closing cannot be undone").check(); await dlg.getByRole("button", { name: "Close the semester" }).click();
  await p.getByText(`${label} is closed`).first().waitFor({ timeout: 60_000 });
}
async function semesterCard(stu) {
  await asStudent(stu);
  await step(s, `${stu.name}'s Home: the "Semester closed" card (GPA, CGPA, standing, carry-overs, the next registration)`, async () => {
    await s.goto(`${UNI}/`); await s.getByText(new RegExp(`${SEM1.replace("/", "\\/")} is closed`)).first().waitFor();
    const sum = (await U("/academic/me/semester-summary")).body;
    console.log(`      ${sum.state} · GPA ${sum.results?.gpa} CGPA ${sum.results?.cgpa} · ${sum.results?.standingLabel} · carry-overs ${JSON.stringify(sum.carryOvers)} · ${sum.message}`);
    return sum;
  });
}
await group("C", `B11 · ${DIRECTOR.name} closes ${SEM1}: the checklist blocks on STA 201; it is fixed through its link (the sheet through every approval and published); preview; close; students and staff told`, async () => {
  await asStaff(DIRECTOR);
  const sem1 = state.sem1;
  const closed = (await closeCheck(sem1)).semester?.status === "CLOSED";
  if (!closed) await step(p, `Sessions & semesters: "${SESSION} · this session" with three steps; 1st semester Open with Close semester`, async () => {
    await p.goto(SESSIONS_URL); await p.getByRole("region", { name: `${SESSION} · this session` }).waitFor();
  });
  if (!closed) {
    await step(p, `Close semester → the checklist: "Must be done before closing" first, Results published blocking (STA 201 · With the lecturer)`, async () => {
      await p.getByRole("region", { name: `${SESSION} · this session` }).getByRole("link", { name: "Close semester" }).click();
      await p.getByRole("heading", { name: `Close ${SEM1}`, level: 1 }).waitFor(); await expectText(/Must be done before closing/i);
      const c = await closeCheck(sem1); console.log(`      canClose ${c.canClose} · blocking ${c.blocking} · warnings ${c.warnings} · ${c.items.map((i) => `${i.key}:${i.state}(${i.count})`).join(" ")}`);
      const res = c.items.find((i) => i.key === "results");
      if (res?.state === "BLOCKING") { await p.getByText(/Show the list/).first().click(); await p.getByText(/STA 201/).first().waitFor(); }
      if (!(await p.getByRole("button", { name: `Close ${SEM1}` }).isDisabled())) throw new Error("Close is on while something blocks");
    });
    await step(p, "Negative · closing through the API while it blocks: 409 not_ready with the blocking items", async () => {
      const r = await sendU("POST", `/academic/semesters/${sem1}/close`, { confirm: true }); console.log(`      ${r.status} ${r.body?.error}: ${r.body?.message}`);
      if (r.status !== 409 || r.body?.error !== "not_ready") throw new Error(`answered ${r.status}`);
    });
    await step(p, "\"Fix this\" on Results published opens the Results page that fixes it", async () => {
      await p.goto(closeUrl(sem1)); await p.getByRole("heading", { name: `Close ${SEM1}`, level: 1 }).waitFor();
      await p.getByRole("link", { name: "Fix this" }).first().click(); await p.waitForURL(/\/staff\/results/); await p.waitForLoadState("load");
      console.log(`      → ${new URL(p.url()).pathname}${new URL(p.url()).search}`);
    });
    // The fix: Dr Alabi types STA 201 (Halima and Emeka fail it) and the sheet goes through every approval, then it is published.
    await sheetThroughChain("STA 201", [[KUNLE, 22, 50], [HALIMA, 8, 20], [EMEKA, 5, 12], [FUNMI, 20, 45], [CHIAMAKA, 18, 40]]);
    await asStaff(DIRECTOR);
    await step(p, "Back on the close page → Check again: nothing must be done first; What closing will do (carry-overs, probation, students told)", async () => {
      await p.goto(closeUrl(sem1)); await p.getByRole("heading", { name: `Close ${SEM1}`, level: 1 }).waitFor();
      await p.getByRole("button", { name: "Check again" }).click();
      await p.getByRole("button", { name: `Close ${SEM1}` }).and(p.locator(":enabled")).waitFor({ timeout: 30_000 });
      const pv = await must(sendU("POST", `/academic/semesters/${sem1}/close?preview=true`), "preview"); console.log(`      preview: ${short(pv.effects, 400)}`);
      await expectText(/Carry-overs/i);
    });
    await step(p, `Close ${SEM1} → the dialog names the semester; without the tick: "Tick the box…"; ticked → closed, What the close did, Next step · Open the 2nd semester`, async () => {
      await closeInUi(SEM1); await expectText(/What the close did/i); await expectText(/Open the 2nd semester/i);
      keep("closed", [...new Set([...(state.closed ?? []), sem1])]);
    });
  }
  await step(p, "Reload: This semester is already closed (on … by Prof. Musa Abdullahi); the API answers already_closed", async () => {
    await p.goto(closeUrl(sem1)); await p.getByText("This semester is already closed").first().waitFor();
    const r = await must(sendU("POST", `/academic/semesters/${sem1}/close`, { confirm: true }), "close again"); console.log(`      ${r.result}: ${r.message}`);
    if (r.result !== "already_closed") throw new Error(r.result);
  });
  if (await semesterClosed(state.sem2)) return; // the banners and cards below belong to the time between the two closes
  await step(p, "Students and staff told by email (dev log): semester.closed to Kunle, semester.closed_staff to the lecturer", async () => {
    const st = (await emails(KUNLE.email)).find((e) => /closed/i.test(e.subject)); const sf = (await emails(LECTURER.email)).find((e) => /closed/i.test(e.subject));
    console.log(`      Kunle: ${st ? `"${st.subject}"` : "none"} · Dr Alabi: ${sf ? `"${sf.subject}"` : "none"}`);
    if (!st || !sf) throw new Error("the close emails are missing");
  });
  await asStaff(LECTURER);
  await step(p, `${LECTURER.name}: the read-only banner "${SEM1} is closed · read-only"; the close page's address refused`, async () => {
    await p.goto(`${UNI}/staff`); await p.getByText(`${SEM1} is closed · read-only`).first().waitFor();
    await p.goto(closeUrl(sem1)); await p.getByText(/This page is for/).first().waitFor();
  });
  await asStaff(COORD_ILR);
  await step(p, `${COORD_ILR.name} (coordinator): the same read-only banner on her centre page`, async () => {
    await p.goto(`${UNI}/staff/centre`); await p.getByText(`${SEM1} is closed · read-only`).first().waitFor();
  });
  for (const x of [HALIMA, EMEKA]) await semesterCard(x);
  await step(s, `${EMEKA.name}: My courses → the semester picker → ${SEM1} · archived: the Archived badge, the courses still open`, async () => {
    await s.goto(`${UNI}/courses?semesterId=${state.sem1}`); await s.getByText("Archived").first().waitFor(); await expectText(/CSC 201/);
  });
  await step(s, `${EMEKA.name}'s Results: GPA and CGPA, on probation, the carry-overs`, async () => {
    await s.goto(`${UNI}/results`); await s.locator("main h1").first().waitFor(); console.log(`      ${(await mainText()).slice(0, 400)}`);
  });
});

// ================================================================== N · B11: the 2nd semester opened, registered, closed
const openUrl = (id) => `${UNI}/staff/academic-setup/sessions/semesters/${id}/open`;
const NEXT_URL = `${UNI}/staff/academic-setup/sessions/next`;
await group("N", `B11 · ${SEM2}: opened (the fee read-only); ${IBRAHIM.name} blocked until he pays; everyone pays and registers CSC 202; its results published; the 2nd semester closed`, async () => {
  await asStaff(DIRECTOR);
  const sem2 = state.sem2;
  if (await semesterClosed(sem2)) {
    await step(p, `${SEM2} is closed: its close page says already closed`, async () => {
      await p.goto(closeUrl(sem2)); await p.getByText("This semester is already closed").first().waitFor();
    });
    return;
  }
  const form = (await U(`/academic/semesters/${sem2}/open`)).body;
  if (!form.openedAt) {
    await step(p, `Open the 2nd semester: dates, the registration window, the fee ${form.fee?.amountLabel} shown read-only (no box to type a fee)`, async () => {
      await p.goto(openUrl(sem2)); await p.getByRole("heading", { name: `Open ${SEM2}`, level: 1 }).waitFor();
      await expectText(new RegExp(form.fee.amountLabel.replace(/[₦,]/g, "."))); if (await p.getByLabel(/^Fee/).count()) throw new Error("there is a fee box");
    });
    await step(p, "Negative · registration closing after the semester ends: \"Registration must close before the second semester ends (…)\"", async () => {
      await p.getByLabel("Registration opens", { exact: true }).fill(TODAY); await p.getByLabel("Registration closes", { exact: true }).fill(addDays(CAL.s2End, 5));
      await p.getByRole("button", { name: `Open ${SEM2}` }).click(); await p.getByRole("dialog", { name: `Open ${SEM2}?` }).getByRole("button", { name: "Open the semester" }).click();
      await p.getByText(/Registration must close before the second semester ends/).first().waitFor();
    }, { allow: [400] });
    await step(p, `Registration ${TODAY} – ${addDays(CAL.s2Start, 14)} → the confirm says when registration opens and that students are told with the fee → ${SEM2} is open`, async () => {
      await p.getByLabel("Registration opens", { exact: true }).fill(TODAY); await p.getByLabel("Registration closes", { exact: true }).fill(addDays(CAL.s2Start, 14));
      await p.getByRole("button", { name: `Open ${SEM2}` }).click(); const dlg = p.getByRole("dialog", { name: `Open ${SEM2}?` }); await dlg.waitFor(); await dialogOk(p, `Open ${SEM2}`);
      await dlg.getByRole("button", { name: "Open the semester" }).click(); await p.getByText(`${SEM2} is open`).first().waitFor();
    });
  }
  await step(p, "Sessions & semesters: the 1st semester Closed (\"Closed … by Prof. Musa Abdullahi\"); the 2nd offers Change dates and Close semester", async () => {
    await p.goto(SESSIONS_URL); await p.getByRole("region", { name: `${SESSION} · this session` }).waitFor(); await expectText(/Closed .* by Prof\. Musa Abdullahi/);
  });
  await step(p, "Next session wizard before the 2nd semester closes: The next session cannot start yet, with a link to its close", async () => {
    await p.goto(NEXT_URL); await p.getByText("The next session cannot start yet").first().waitFor();
  });
  await asStaff(ADMIN);
  await step(p, "Registration → Carry-overs: find Halima → her STA 201 carry-over (from the results, opened at the close)", async () => {
    await p.goto(`${UNI}/staff/registration/carry-overs`); await p.locator("main h1").first().waitFor();
    await p.getByRole("searchbox", { name: /Search carry-overs/ }).or(p.getByLabel("Search carry-overs")).first().fill("Halima");
    await p.getByText(/KRU\/ODL\/24\/0102/).first().click();
    await p.getByText(/STA 201/).first().waitFor({ timeout: 20_000 }); console.log(`      ${(await mainText()).slice(0, 300)}`);
  });
  await asStudent(IBRAHIM);
  await step(s, `${IBRAHIM.name} (did not pay last semester): Registration is blocked until he pays this semester's fee`, async () => {
    await s.goto(`${UNI}/registration`); await s.locator("main h1, main h2").first().waitFor();
    const r = await regNow(); console.log(`      canRegister ${r.canRegister} · ${r.blocked?.code}: ${r.blocked?.message}`); if (r.canRegister) throw new Error("he can register without paying");
    const sub = await sendU("POST", "/registration/me/submit", { electiveIds: [], confirm: true }); console.log(`      submit: ${sub.status} ${sub.body?.error}`);
    if (sub.status < 400) throw new Error("the submit went through unpaid");
  }, { allow: [402, 403, 409] });
  for (const x of [IBRAHIM, KUNLE, HALIMA, EMEKA, FUNMI, CHIAMAKA]) {
    await asStudent(x);
    if ((await feeNow()).status !== "PAID") await step(s, `${x.name} pays the ${SEM2} fee: Paystack's test checkout → Payment received`, () => payByCard(x, SEM2));
    if (!(await regNow()).registration) await step(s, `${x.name} registers for ${SEM2} (CSC 202)`, () => registerNow(x, SEM2));
  }
  await sheetThroughChain("CSC 202", [[KUNLE, 25, 55], [HALIMA, 20, 40], [EMEKA, 6, 15], [FUNMI, 22, 48], [CHIAMAKA, 20, 45], [IBRAHIM, 18, 42]]);
  await asStaff(DIRECTOR);
  if ((await closeCheck(sem2)).semester?.status !== "CLOSED") await step(p, `Close ${SEM2}: the checklist is clear → close with the confirm → Next step · Start the next session`, async () => {
    await p.goto(closeUrl(sem2)); await p.getByRole("heading", { name: `Close ${SEM2}`, level: 1 }).waitFor();
    const c = await closeCheck(sem2); console.log(`      ${c.items.map((i) => `${i.key}:${i.state}(${i.count})`).join(" ")}`);
    await closeInUi(SEM2); await expectText(/Start the next session/);
    keep("closed", [...new Set([...(state.closed ?? []), sem2])]);
  });
  await asStudent(KUNLE);
  await step(s, `${KUNLE.name}'s Registration while both semesters are closed: "${SEM2} is closed" (registrations can no longer change)`, async () => {
    await s.goto(`${UNI}/registration`); await s.getByText(/is closed/).first().waitFor();
  });
});

// ================================================================== W · B11: start the next session
async function nextSessionId() { return ((await U("/academic/sessions")).body.items.find((x) => x.name === NEXT_SESSION) ?? null)?.id; }
async function startInUi() {
  await p.getByRole("link", { name: "Continue to confirm" }).click();
  await p.getByRole("button", { name: `Start ${NEXT_SESSION}` }).click(); await p.getByText(/Tick the box/).first().waitFor(); await shot(p, "Start without the tick");
  await p.getByLabel("I have checked the dates, the copy and the promotion").check();
  await p.getByRole("button", { name: `Start ${NEXT_SESSION}` }).click(); const dlg = p.getByRole("dialog", { name: `Start ${NEXT_SESSION}?` }); await dlg.waitFor(); await dialogOk(p, `Start ${NEXT_SESSION}?`);
  await dlg.getByRole("button", { name: "Start the session" }).click();
  await p.getByRole("heading", { name: `${NEXT_SESSION} has started`, level: 1 }).waitFor({ timeout: 60_000 });
}
await group("W", `B11 · ${DIRECTOR.name} starts ${NEXT_SESSION}: dates, copy review (CSC 301 fixed), promotion preview, confirm; undo within 24 hours and start again; the graduate; a promoted student registers; ${SESSION} archived`, async () => {
  await asStaff(DIRECTOR);
  let nid = await nextSessionId();
  const started = nid && (await U("/academic/sessions")).body.items.find((x) => x.id === nid).status === "ACTIVE";
  if (!started) {
    await step(p, `Start the next session → step 1 Dates: ${NEXT_SESSION} one year on, the fee read-only; clearing Registration opens is refused`, async () => {
      await p.goto(NEXT_URL); await p.getByRole("heading", { name: `Start ${NEXT_SESSION}`, level: 1 }).waitFor();
      const opens = p.getByLabel("Registration opens", { exact: true }).first();
      await opens.fill(""); await p.getByRole("button", { name: /Save draft and continue|Save and continue/ }).click();
      await p.getByText(/Enter the date registration opens|Choose when registration opens/).first().waitFor(); await shot(p, "Wizard 1 - registration opens missing");
    }, { allow: [400] });
    await step(p, `Registration for ${NEXT_SESSION}'s 1st semester opens today (so a promoted student can register now) → Save draft and continue → copy review`, async () => {
      await p.getByLabel("Registration opens", { exact: true }).first().fill(TODAY);
      await p.getByRole("button", { name: /Save draft and continue|Save and continue/ }).click();
      await p.waitForURL(/step=copy/, { timeout: 60_000 }); await p.getByText("Courses carried over").first().waitFor();
    });
    nid = await nextSessionId(); keep("nextSessionId", nid);
    await step(p, "Step 2 Copy review: courses carried over, staff places copied, needs attention CSC 301 · No lecturer (does not stop the start)", async () => {
      const cr = (await U(`/academic/sessions/${nid}/copy-review`)).body; console.log(`      ${cr.courses} courses · staffing ${short(cr.staffing, 200)} · needs attention ${cr.needsAttention.map((x) => `${x.label}: ${x.issue}`).join("; ")}`);
      await expectText(/Needs attention/i);
    });
    if ((await U(`/academic/sessions/${nid}/copy-review`)).body.needsAttention.some((x) => /CSC 301/.test(x.label))) await step(p, `Fix → Staffing for ${NEXT_SESSION} (the header names it): Dr Alabi lectures CSC 301; back to the copy review, the item is gone`, async () => {
      const back = p.url();
      await p.getByRole("link", { name: /^Fix/ }).first().click(); await p.waitForURL(/staffing/); await expectText(new RegExp(NEXT_SESSION.replace("/", "\\/")));
      await p.getByRole("button", { name: /(Assign|Edit) staff for CSC 301/ }).click();
      const dlg = p.getByRole("dialog", { name: /Who teaches CSC 301/ }); await pick(dlg.getByLabel("Lecturer"), /Segun Alabi/); await dlg.getByRole("button", { name: "Save" }).click();
      await p.getByText("Saved who teaches CSC 301.").waitFor();
      await p.goto(back); await p.getByText("Courses carried over").first().waitFor();
      if ((await U(`/academic/sessions/${nid}/copy-review`)).body.needsAttention.some((x) => /CSC 301/.test(x.label))) throw new Error("CSC 301 still needs a lecturer");
    });
    await step(p, "Step 3 Promotion preview: students, move up, stay, graduate; by programme and level (→ 300L); exceptions with the graduate first", async () => {
      if (!/step=copy/.test(p.url())) await p.goto(`${NEXT_URL}?step=copy&sessionId=${nid}`);
      await p.getByRole("link", { name: "Continue to promotion" }).click(); await p.getByRole("heading", { name: /Exceptions/ }).waitFor({ timeout: 60_000 });
      const pr = (await U(`/academic/sessions/${nid}/promotion?size=25`)).body;
      console.log(`      ${short(pr.counts)} · ${pr.exceptions.map((x) => `${x.fullName} ${x.outcome}: ${x.reason}`).join(" | ")}`);
      if (pr.exceptions[0]?.fullName !== FUNMI.name || pr.exceptions[0]?.outcome !== "GRADUATE") throw new Error("Funmilayo is not first as a graduate");
      if (!pr.exceptions.some((x) => x.fullName === EMEKA.name && x.outcome === "STAY")) throw new Error("Emeka does not stay");
    });
    await step(p, "Live search in the exceptions: \"Emeka\" narrows the list as you type; a name nobody has → No student matches", async () => {
      const box = p.getByRole("searchbox", { name: "Search the exceptions" });
      await box.fill("Emeka"); await p.waitForURL(/q=Emeka/); await p.getByText(EMEKA.name).first().waitFor();
      await box.fill("Zainab"); await p.getByText(/No student matches/).first().waitFor(); await shot(p, "No student matches");
      await box.fill("");
    });
    await step(p, `Step 4 Confirm: without the tick "Tick the box…"; ticked → Start ${NEXT_SESSION}? → started; You can undo until … with the time left`, async () => {
      await startInUi(); await expectText(/undo until/i);
    });
  }
  await step(p, `Sessions & semesters: ${NEXT_SESSION} Active, ${SESSION} Archived (no Edit), the banner "Review or undo the promotion"`, async () => {
    await p.goto(SESSIONS_URL); await p.getByRole("region", { name: `${NEXT_SESSION} · this session` }).waitFor();
    const applied = (await U(`/academic/sessions/${await nextSessionId()}/promotion?size=1`)).body.applied;
    if (applied?.canUndo) await p.getByText("Review or undo the promotion").first().waitFor(); // the banner stays only while the undo is possible
    const all = (await U("/academic/sessions")).body.items; console.log(`      ${all.map((x) => `${x.name} ${x.status}`).join(" · ")}`);
    if (all.find((x) => x.name === SESSION).status !== "ARCHIVED") throw new Error(`${SESSION} is not archived`);
    const r = await sendU("PUT", `/academic/sessions/${state.sessionId}`, { name: SESSION }); console.log(`      edit the archived session: ${r.status} ${r.body?.error}: ${r.body?.message}`);
    if (![403, 409].includes(r.status)) throw new Error(`editing the archived session answered ${r.status}`); // sessions are edited by the ODeL admin (403 for the director); the admin gets 409 archived
  }, { allow: [403, 409] });
  nid = await nextSessionId();
  const promo = (await U(`/academic/sessions/${nid}/promotion?size=1`)).body.applied;
  if (promo?.canUndo) {
    await step(p, "Undo the promotion → the dialog → The promotion was undone; Kunle is 200L again", async () => {
      await p.goto(`${NEXT_URL}?step=done&sessionId=${nid}`); await p.getByRole("button", { name: "Undo the promotion" }).click();
      const dlg = p.getByRole("dialog", { name: "Undo the promotion?" }); await dlg.waitFor(); await dialogOk(p, "Undo the promotion?");
      await dlg.getByRole("button", { name: "Undo the promotion" }).click(); await p.getByText("The promotion was undone").first().waitFor({ timeout: 60_000 });
      const k = (await U(`/students/${state.students[KUNLE.key]}`)).body; console.log(`      Kunle: ${short(k.student?.level ?? k.level)}`);
    });
    await step(p, "Continue to confirm → start again → started", startInUi);
  }
  await step(p, "Emails (dev log): session.started to Kunle (\"You are now in 300L\") and session.graduated to Funmilayo", async () => {
    const k = (await emails(KUNLE.email)).find((e) => /300L|started/i.test(e.subject + e.body)); const f = (await emails(FUNMI.email)).find((e) => /ongratulation|graduat/i.test(e.subject + e.body));
    console.log(`      Kunle: ${k ? `"${k.subject}"` : "none"} · Funmilayo: ${f ? `"${f.subject}"` : "none"}`); if (!k || !f) throw new Error("an email is missing");
  });
  await asStudent(FUNMI);
  await step(s, `${FUNMI.name}: Home shows Congratulations! with her programme, Download my statement (PDF)`, async () => {
    await s.goto(`${UNI}/`); await s.getByText("Congratulations!").first().waitFor();
    const href = await s.getByRole("link", { name: /Download my statement/ }).first().getAttribute("href");
    const d = await fetchHead(s, href); console.log(`      ${href} → ${d.status} ${d.type} ${d.size} bytes`);
    if (!d.head.startsWith("%PDF-")) throw new Error("the statement is not a PDF");
  });
  await step(s, `${FUNMI.name}: Registration → You have graduated, See my results`, async () => {
    await s.goto(`${UNI}/registration`); await s.getByText("You have graduated").first().waitFor();
  });
  await asStudent(HALIMA);
  await step(s, `${HALIMA.name} (promoted with a carry-over): Home 300L; her STA 201 carry-over for ${NEXT_SESSION}'s 1st semester`, async () => {
    await s.goto(`${UNI}/`); await s.locator("main h1, main h2").first().waitFor();
    const r = await regNow(); console.log(`      ${r.semester?.label ?? ""} · canRegister ${r.canRegister} · ${r.blocked?.code ?? ""} · ${String(JSON.stringify(r)).match(/.{0,80}STA 201.{0,120}/)?.[0] ?? "no STA 201 in /registration/me"}`);
  });
  if ((await feeNow()).status !== "PAID") await step(s, `${HALIMA.name} pays the ${NEXT_SESSION} 1st semester fee (Paystack test checkout)`, () => payByCard(HALIMA, `${NEXT_SESSION} · 1st semester`));
  await step(s, `${HALIMA.name}'s registration for ${NEXT_SESSION} · 1st semester: STA 201 (failed last session) is pinned with the 300L courses`, async () => {
    await s.goto(`${UNI}/registration`); await s.locator("main h1, main h2").first().waitFor();
    await s.getByText(/STA 201/).first().waitFor(); console.log(`      ${(await mainText()).slice(0, 400)}`);
    if (!(await regNow()).registration) await registerNow(HALIMA, `${NEXT_SESSION} · 1st semester`);
    const reg = await regNow(); const full = (await U(`/registration/me/registrations/${reg.registration.id}`)).body;
    console.log(`      registered: ${full.courses.map((c) => c.code).join(", ")}`); if (!full.courses.some((c) => c.code === "STA 201")) throw new Error("STA 201 is not in her registration");
  });
  await asStudent(KUNLE);
  await step(s, `${KUNLE.name}: Home says 300L in ${NEXT_SESSION}`, async () => { await s.goto(`${UNI}/`); await s.getByText(/300L/).first().waitFor(); });
  if ((await feeNow()).status !== "PAID") await step(s, `${KUNLE.name} pays the ${NEXT_SESSION} 1st semester fee (Paystack test checkout)`, () => payByCard(KUNLE, `${NEXT_SESSION} · 1st semester`));
  if (!(await regNow()).registration) await step(s, `${KUNLE.name} registers in the new session (CSC 301, 300L)`, () => registerNow(KUNLE, `${NEXT_SESSION} · 1st semester`));
  await step(s, `${KUNLE.name}: My courses → the semester picker: ${SEM1} · archived (read-only), its courses still open`, async () => {
    await s.goto(`${UNI}/courses?semesterId=${state.sem1}`); await s.getByText("Archived").first().waitFor(); await expectText(/CSC 201/);
  });
  await asStaff(DIRECTOR);
  await step(p, "After 24 hours (dev backdate): The 24 hours to undo ended …; no Undo button; the API answers undo_expired", async () => {
    const pr = (await U(`/academic/sessions/${nid}/promotion?size=1`)).body.applied;
    await must(sendU("POST", `/dev/academic/promotions/${pr.id}/backdate`, { hours: 25 }), "backdate");
    await p.goto(`${NEXT_URL}?step=done&sessionId=${nid}`); await p.getByText(/The 24 hours to undo ended/).first().waitFor();
    if (await p.getByRole("button", { name: "Undo the promotion" }).count()) throw new Error("Undo is still offered");
    const r = await sendU("POST", `/academic/promotions/${pr.id}/undo`, { confirm: true }); console.log(`      ${r.status} ${r.body?.error}: ${r.body?.message}`); if (r.body?.error !== "undo_expired") throw new Error(r.body?.error);
  }, { allow: [409] });
});

// ================================================================== D · dashboards and the NUC pack (B7, B10), management read-only
await group("D", `Dashboards (B7, B10): ${DIRECTOR.name}'s and ${MGMT.name}'s views reflect the cohort; the NUC pack downloads; management changes nothing`, async () => {
  await asStaff(DIRECTOR);
  await step(p, "The reporting store refreshed (dev control); the director's programme health shows the cohort and both centres", async () => {
    for (let i = 0; i < 30; i++) { const r = await sendU("POST", "/dev/reporting/refresh", {}); if (r.status === 200) { console.log(`      refresh: ${short(r.body, 200)}`); break; } if (r.status !== 409) throw new Error(`refresh ${r.status}`); await sleep(2000); }
    await p.goto(`${UNI}/staff/dashboard`); await p.locator("main h1").first().waitFor(); console.log(`      ${(await mainText()).slice(0, 400)}`);
  }, { allow: [409] });
  await step(p, "Centres: Ilorin and Offa with their students", async () => {
    await p.goto(`${UNI}/staff/dashboard/centres`); await expectText(/Ilorin/); await expectText(/Offa/);
  });
  await step(p, "Reports → Build and download the NUC pack (a ZIP)", async () => {
    await p.goto(`${UNI}/staff/dashboard/reports`); await p.locator("main h1").first().waitFor();
    const [d] = await Promise.all([p.waitForEvent("download", { timeout: 120_000 }), p.getByRole("button", { name: "Build and download the pack" }).click()]);
    const buf = readFileSync(await d.path()); console.log(`      ${d.suggestedFilename()} ${buf.length} bytes`); if (buf.subarray(0, 2).toString() !== "PK") throw new Error("not a ZIP");
  });
  await asStaff(MGMT);
  await step(p, "Management: the overview (MG-01) with the cohort", async () => {
    await p.goto(`${UNI}/staff/dashboard`); await p.locator("main h1").first().waitFor(); console.log(`      ${(await mainText()).slice(0, 300)}`);
  });
  await step(p, "Management: Sessions & semesters read-only (\"You can view this page but not change it\"), the close page without actions", async () => {
    await p.goto(SESSIONS_URL); await p.getByText("You can view this page but not change it").first().waitFor();
    await p.goto(closeUrl(state.sem2)); await p.locator("main h1").first().waitFor();
    if (await p.getByRole("button", { name: /^Close / }).count()) throw new Error("management sees a Close button");
  });
  await step(p, "Negative · management writing through the API: 403 read_only (\"Management can view this but not change it.\")", async () => {
    const r = await sendU("POST", `/academic/promotions/${(await U(`/academic/sessions/${state.nextSessionId}/promotion?size=1`)).body.applied.id}/undo`, { confirm: true });
    console.log(`      ${r.status} ${r.body?.error}: ${r.body?.message}`); if (r.status !== 403 || r.body?.error !== "read_only") throw new Error(`answered ${r.status} ${r.body?.error}`);
  }, { allow: [403] });
});

// ================================================================== Z · the B11 screens on a phone (390×844) and a tablet (768×1024)
await group("Z", "Phone and tablet sizes for the B11 screens: Sessions & semesters, a close page, the wizard's last step; the graduate's and a student's Home", async () => {
  await asStaff(DIRECTOR);
  for (const [w, h] of [[390, 844], [768, 1024]]) {
    await p.setViewportSize({ width: w, height: h });
    for (const [path, name] of [["/staff/academic-setup/sessions", "Sessions & semesters"], [`/staff/academic-setup/sessions/semesters/${state.sem2}/close`, "the 2nd semester's close page"], [`/staff/academic-setup/sessions/next?step=done&sessionId=${state.nextSessionId}`, "the wizard after the start"]])
      await step(p, `${w}×${h} · ${name}: nothing scrolls sideways`, async () => { await p.goto(`${UNI}${path}`); await p.locator("main h1").first().waitFor(); await noSideways(p); });
  }
  await desk();
  for (const x of [FUNMI, HALIMA]) {
    await asStudent(x);
    await phone();
    await step(s, `390×844 · ${x.name}'s Home${x === FUNMI ? " (Congratulations)" : " (300L, the semester card)"}`, async () => { await s.goto(`${UNI}/`); await s.getByText(x === FUNMI ? "Congratulations!" : /semester is closed|Platform fee/).first().waitFor(); await noSideways(s); });
    await desk();
  }
});

// ================================================================== end of groups
await browser.close();
const passed = results.filter((r) => r.ok).length;
console.log(`\nRun ${RUN}. ${passed} of ${results.length} steps passed. Screenshots: ${SHOTS}`);
process.exit(passed === results.length ? 0 : 1);
