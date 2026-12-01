// B9 (Support and community) end-to-end walkthrough on Wesley University on the hosted dev site, in one visible browser window.
// Run (secrets only from the environment, never in this file):
//   ODEL_E2E_PROVIDER_PASSWORD=… ODEL_E2E_PROVIDER_TOTP=… (Chuka Obi: the console and the dev email log) ODEL_E2E_STUDENT_PASSWORD=… (Adeola Okafor)
//   ODEL_DEV_DEFAULT_PASSWORD=… (other students) bun tests/live/b9-walkthrough.mjs
//   ONLY=S,H   run just those groups (sign-in happens as needed); RUN=123 names this run; SLOW=ms between actions (default 600).
// Groups follow QA script 12 (docs/qa/12-b9-support.md):
//   S setup (QA 0) · H help centre (QA 1) · R raise a ticket (QA 2) · C the centre's queue and ticket (QA 3) · O the ODeL office (QA 4)
//   P the platform team on the console (QA 5) · F is it fixed, reopen, too late (QA 6) · A help articles (QA 7) · U course forums (QA 8)
//   M moderation (QA 9) · G facilitator groups (QA 10) · T message templates (QA 11) · N notification settings (QA 12)
//   E the clock and the edge cases (QA 13) · Z phones and tablets (QA 14) · K clean up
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
  ["GET", /\/api\/v1\/support\/help\/articles(\?|$)/, ["items", "page", "size", "total", "noAnswer"]],
  ["GET", new RegExp(`/api/v1/support/help/articles/${ID}$`), ["id", "title", "body", "category", "categoryLabel", "helpful.yes", "helpful.no"]],
  ["GET", /\/api\/v1\/support\/categories$/, ["items.0.code", "items.0.label"]],
  ["GET", /\/api\/v1\/support\/my\/tickets(\?|$)/, ["items", "total", "counts.open", "counts.closed"]],
  ["GET", new RegExp(`/api/v1/support/(my/|platform/)?tickets/${ID}$`), ["id", "number", "subject", "status", "statusLabel", "level", "levelLabel", "messages", "history", "who", "can"]],
  ["GET", /\/api\/v1\/support\/(platform\/)?tickets(\?|$)/, ["items", "total", "counts.open", "counts.waiting", "counts.resolved", "counts.closed", "counts.overdue", "counts.mine"]],
  ["GET", /\/api\/v1\/support\/forums(\?|$)/, ["items"]],
  ["GET", new RegExp(`/api/v1/support/forums/${ID}/threads`), ["items"]],
  ["GET", new RegExp(`/api/v1/support/forums/threads/${ID}(\\?|$)`), ["thread.id", "thread.title", "posts", "total"]],
  ["GET", /\/api\/v1\/support\/groups(\?|$)/, ["items"]],
  ["GET", new RegExp(`/api/v1/support/groups/${ID}/centres/${ID}/students`), ["items", "total", "counts.all", "counts.inactive", "activityAvailable"]],
  ["GET", /\/api\/v1\/notifications\/preferences$/, ["items.0.category", "items.0.label", "items.0.canTurnOffEmail", "note"]],
  ["GET", /\/api\/v1\/notifications\/templates(\?|$)/, ["items"]],
  ["GET", /\/api\/v1\/notifications\/templates\/[a-z_.]+$/, ["key", "name", "channels", "placeholders"]],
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
const SHOTS = `${homedir()}/Desktop/ODeL test screenshots/B9 end to end (${new Date().toISOString().slice(0, 10)})${ONLY.length ? ` - only ${ONLY.join(",")}` : ""}`;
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

// ================================================================== B9 · the story's people, places and helpers
const OJO = ROLE("ojo", "Mr Dele Ojo", "d.ojo");
const LAGOS_TEXT = "Lagos (Ikeja) Study Centre";
const CSC201 = "CSC 201";
const CSC202 = "CSC 202"; // a second-semester course: Adeola is not registered for it this semester (the refusal)
const TICKET_SUBJECT = "Videos will not play since the update";
const RULES_TITLE = "Read first: how to ask a good question";
const ANSWERS_TITLE = "Test – Assignment 1 full answers";
const QUESTION_TITLE = "How do I reverse a linked list in place?";
const PLATFORM_ARTICLE = "Videos will not play";
const NO_ANSWER = "scholarship grant";
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
const pngFile = (name) => ({ name, mimeType: "image/png", buffer: PNG });

/** Wesley's course ids by code: from Staffing (the ODeL office), else from the person's forums or registration; kept once known. */
const COURSE_IDS = {};
async function courseId(code) {
  if (COURSE_IDS[code]) return COURSE_IDS[code];
  for (const f of (await body("/support/forums?size=100")).items) COURSE_IDS[f.course.code] = f.course.id;
  if (!COURSE_IDS[code]) {
    for (const c of (await body("/academic/staffing")).courses) COURSE_IDS[c.course.code] = c.course.id;
  }
  if (!COURSE_IDS[code]) throw new Error(`${code} is not among the courses this person can see`);
  return COURSE_IDS[code];
}
/** A ticket of Wesley's by subject (newest first), read through whatever list the signed-in person may read. */
async function ticketBySubject(subject, path = "/support/tickets?level=ALL&status=ALL&size=100") {
  const list = (await body(`${path}&q=${encodeURIComponent(subject)}`)).items;
  return list.find((t) => t.subject === subject) ?? null;
}
async function myTicketBySubject(subject) {
  for (const status of ["OPEN", "CLOSED"]) {
    const found = (await body(`/support/my/tickets?status=${status}&size=100`)).items.find((t) => t.subject === subject);
    if (found) return found;
  }
  return null;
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
  await p.goto(`${CONSOLE}/support/tickets`);
  await p.waitForLoadState("load");
  if (/sign-in/.test(p.url())) {
    await p.getByLabel("Email").fill(CHUKA.email);
    await p.getByLabel("Password", { exact: true }).fill(CHUKA.password);
    await p.getByRole("button", { name: "Sign in", exact: true }).click();
    await p.getByText("Enter your 6-digit code").waitFor();
    await typeCode(p, await code(CHUKA.secret));
    await p.getByRole("button", { name: "Verify" }).click();
    await p.waitForURL((u) => !u.pathname.includes("sign-in") && !u.pathname.includes("two-step"));
    await p.goto(`${CONSOLE}/support/tickets`);
  }
}
const asConsole = () => step(p, "Console: Chuka Obi (platform team) signs in with email, password and his two-step code", consoleIn);
/** Adeola (or another student) at phone size in the same window. */
async function asStudentPhone(stu = STU) {
  await asStudent(stu);
  await phone();
}
/** The CSC 202 forum (Adeola is not registered for CSC 202): its id, read by the ODeL office. */
const CSC202_FORUM = { id: null };
/** A ticket of another university from the console's platform queue (for the 404 check), when there is one. */
const OTHER_TICKET = { id: null, number: null };
const conApi = (path) => apiGet(p, `${CONSOLE}/api/v1${path}`);

// ================================================================== S · setup (QA 0)
await group("S", "Setup (QA 0): Mr Dele Ojo is CSC 201's facilitator at Akure; the forum's rules thread; a platform-wide help article", async () => {
  await asStaff(ADMIN);
  await step(p, `${OJO.name} is on People & roles as Facilitator on CSC 201 (invited if missing)`, async () => {
    if (!(await people(OJO.email)).some((x) => x.email.toLowerCase() === OJO.email)) {
      await p.goto(`${UNI}/staff/people`);
      await p.getByRole("button", { name: "Invite staff" }).first().click();
      const dlg = p.getByRole("dialog", { name: "Invite a staff member" });
      await dlg.getByLabel("Full name").fill(OJO.name);
      await dlg.getByLabel("Work email").fill(OJO.email);
      await dlg.getByRole("button", { name: "Facilitator", exact: true }).click();
      await pickOption(dlg, "Scope", /course/i);
      await pickOption(dlg, "Course", /CSC 201/);
      await dialogOk(p, "Invite a facilitator");
      await dlg.getByRole("button", { name: "Send invite" }).click();
      await p.getByText(`Invited ${OJO.name}.`).waitFor();
    }
    await p.goto(`${UNI}/staff/people?search=${encodeURIComponent(OJO.email)}`);
    await p.getByRole("button", { name: OJO.name }).first().waitFor();
  });
  await step(p, "Academic setup → Staffing: CSC 201 has Dr Bello as lecturer and Mr Ojo as Akure's facilitator", async () => {
    const row = (await body("/academic/staffing")).courses.find((c) => c.course.code === CSC201);
    await p.goto(`${UNI}/staff/academic-setup/staffing`);
    if (!row.facilitators.some((f) => f.user.fullName === OJO.name)) {
      await p.getByRole("button", { name: `Edit staff for ${CSC201}` }).click();
      const panel = p.getByRole("dialog", { name: /Who teaches CSC 201/ });
      await pickOption(panel, new RegExp(`^${AKURE}`), new RegExp(OJO.name));
      await panel.getByText("Email them that they have been assigned").click();
      await dialogOk(p, "Who teaches CSC 201");
      await panel.getByRole("button", { name: "Save" }).click();
      await panel.waitFor({ state: "hidden" });
    }
    await p.getByRole("row", { name: /CSC 201/ }).getByText(OJO.name).waitFor();
    if (!row.lecturer || row.lecturer.fullName !== "Dr Funmi Bello") throw new Error(`CSC 201's lecturer is ${row.lecturer?.fullName}`);
  });
  await step(p, "The CSC 202 forum exists (opened once by the ODeL office): Adeola is not registered for CSC 202 this semester", async () => {
    const forum = await body(`/support/forums/courses/${await courseId(CSC202)}`);
    CSC202_FORUM.id = forum.id;
    console.log(`      CSC 202 forum ${forum.id} · ${forum.semester?.label}`);
  });
  await asStaff(BELLO);
  await step(p, `Dr Bello pins and locks "${RULES_TITLE}" in the CSC 201 forum (FM-00b; once)`, async () => {
    const forum = await body(`/support/forums/courses/${await courseId(CSC201)}`);
    const threads = (await body(`/support/forums/${forum.id}/threads?filter=PINNED&size=50`)).items;
    await p.goto(`${UNI}/staff/forum/${forum.id}`);
    if (threads.some((t) => t.title === RULES_TITLE)) return;
    await p.getByRole("button", { name: "New post" }).click();
    const d = p.getByRole("dialog", { name: "New post" });
    await d.getByLabel("Your question in one line").fill(RULES_TITLE);
    await d.getByLabel("Details").fill("1. Search the forum first.\n2. Say which week and item.\n3. Say what you tried and what happened.\n4. Never post assignment answers.");
    await d.getByText("Pin it at the top (the forum rules)").click();
    await d.getByText("Lock it (no replies)").click();
    await dialogOk(p, "New post (rules)");
    await d.getByRole("button", { name: "Post" }).click();
    await p.getByRole("heading", { name: RULES_TITLE }).waitFor();
  });
  await asConsole();
  await step(p, `Console → Platform help articles: "${PLATFORM_ARTICLE}" is published for every university (QA 7.5; once)`, async () => {
    await p.goto(`${CONSOLE}/support/articles`);
    await p.getByRole("heading", { name: "Platform help articles" }).waitFor();
    const list = (await conApi(`/support/help/manage/articles?q=${encodeURIComponent(PLATFORM_ARTICLE)}&size=50`)).body?.items ?? [];
    if (list.some((a) => a.title === PLATFORM_ARTICLE && a.status === "PUBLISHED")) return;
    await p.getByRole("button", { name: "New article" }).first().click();
    const d = p.getByRole("dialog", { name: "New article" });
    await d.getByLabel("Title").fill(PLATFORM_ARTICLE);
    await d.getByLabel("Article").fill("1. Update the app or refresh the page.\n2. Choose a lower quality (360p) or Audio only.\n3. Switch between Wi-Fi and mobile data.\n4. Still stuck? Raise a ticket and say which video and which phone.");
    await pickOption(d, "Category", /Videos and course materials/);
    await d.getByLabel("Search words (optional)").fill("video play buffering stops");
    await dialogOk(p, "New platform article");
    await d.getByRole("button", { name: "Publish" }).click();
    await d.waitFor({ state: "hidden" });
    await p.getByRole("button", { name: PLATFORM_ARTICLE }).first().waitFor();
  });
});

// ================================================================== H · help centre (QA 1)
await group("H", "Help centre (QA 1, H-01 … H-03, E-49): live search, an article, Was this helpful, no answer", async () => {
  await asStudentPhone(STU);
  const box = p.getByRole("searchbox", { name: "Search help articles" });
  await step(p, "Adeola opens Help on her phone: the search box, the articles and My tickets", async () => {
    await p.goto(`${UNI}/help`);
    await p.getByRole("heading", { name: "Help", level: 1 }).waitFor();
    await box.waitFor();
    await expectText(/My tickets/);
    await expectText(/Raise a ticket/);
  });
  await step(p, `Typing "video" slowly searches as she types (no button): "${PLATFORM_ARTICLE}" shows`, async () => {
    await box.click();
    await box.pressSequentially("video", { delay: 250 });
    await p.getByRole("heading", { name: /answers? for “video”/ }).waitFor();
    await p.getByRole("link", { name: new RegExp(PLATFORM_ARTICLE) }).first().waitFor();
  });
  await step(p, "The article: the steps, Updated …, Was this helpful? Yes → Thanks for telling us; No changes the vote", async () => {
    await p.getByRole("link", { name: new RegExp(PLATFORM_ARTICLE) }).first().click();
    await p.getByRole("heading", { name: PLATFORM_ARTICLE }).waitFor();
    await expectText(/Updated/);
    await p.getByRole("button", { name: "Yes", exact: true }).click();
    await says(/Thanks for telling us/);
    await p.getByRole("button", { name: "No", exact: true }).click();
    await p.waitForTimeout(800);
    if ((await p.getByRole("button", { name: "No", exact: true }).getAttribute("aria-pressed")) !== "true") throw new Error("No did not become her vote");
    const id = p.url().split("/").pop();
    const art = await studentApi(`/support/help/articles/${id}`);
    console.log(`      helpful ${short(art.body.helpful)} · my vote ${art.body.myVote}`);
    if (art.body.myVote !== false) throw new Error(`her vote reads ${art.body.myVote}`);
  });
  await step(p, `"${NO_ANSWER}" → No answer with Raise a ticket; Enter counts the search once (record=true)`, async () => {
    await p.goto(`${UNI}/help`);
    await box.click();
    await box.pressSequentially(NO_ANSWER, { delay: 120 });
    await p.getByRole("heading", { name: `No answer for “${NO_ANSWER}”` }).waitFor();
    calls.length = 0;
    await box.press("Enter");
    await p.waitForTimeout(1500);
    const recorded = calls.filter((c) => c.path.includes("record=true"));
    if (recorded.length !== 1) throw new Error(`Enter sent ${recorded.length} recorded searches`);
    await p.locator("section").filter({ hasText: "No answer for" }).getByRole("link", { name: "Raise a ticket" }).waitFor();
  });
  await step(p, "One letter does nothing; clearing the box shows the articles again", async () => {
    await box.fill("");
    await box.pressSequentially("v", { delay: 100 });
    await p.waitForTimeout(1200);
    await p.getByRole("heading", { name: "Help articles" }).waitFor();
    await box.fill("");
    await p.getByRole("heading", { name: "Help articles" }).waitFor();
  });
});

// ================================================================== R · raise a ticket (QA 2)
await group("R", "Raise a ticket (QA 2, H-04, H-05, E-50, SH-02): files, missing fields, sent to Mrs Ade; a staff member's ticket", async () => {
  await asStudentPhone(STU);
  // Re-runnable: a ticket of this subject still open is used as it is.
  const open = await myTicketBySubject(TICKET_SUBJECT);
  if (open && open.status !== "CLOSED") {
    await step(p, `Adeola's ticket "${TICKET_SUBJECT}" is already raised (${open.number}): not raised again`, async () => {
      await p.goto(`${UNI}/help/tickets/${open.id}`);
      await p.getByRole("heading", { name: TICKET_SUBJECT }).waitFor();
    });
  } else {
    await step(p, "From the no-answer card, Raise a ticket: the subject is her words; her coordinator at Lagos (Ikeja) answers first", async () => {
      await p.goto(`${UNI}/help`);
      const box = p.getByRole("searchbox", { name: "Search help articles" });
      await box.click();
      await box.pressSequentially(NO_ANSWER, { delay: 80 });
      await p.locator("section").filter({ hasText: "No answer for" }).getByRole("link", { name: "Raise a ticket" }).click();
      await p.getByLabel("Subject").waitFor();
      if ((await p.getByLabel("Subject").inputValue()) !== NO_ANSWER) throw new Error("the subject is not her search words");
      await expectText(new RegExp(`Your coordinator at ${LAGOS_TEXT.replace(/[()]/g, "\\$&")} answers first`));
    });
    await step(p, "What is it about? (our own dropdown, nine categories) and Which course? (her registered courses)", async () => {
      await p.getByLabel("What is it about?").click();
      const options = await p.getByRole("listbox").getByRole("option").allTextContents();
      console.log(`      categories: ${options.join(" | ")}`);
      if (options.filter((o) => !/Choose one/.test(o)).length !== 9) throw new Error(`${options.length} categories`);
      await p.getByRole("listbox").getByRole("option", { name: "Videos and course materials" }).click();
      await pickOption(p, "Which course? (optional)", /CSC 201/);
    });
    await step(p, "Negative: a .docx, a 6 MB file and a fourth file are refused with plain words", async () => {
      const input = p.getByLabel("Choose files to attach");
      await input.setInputFiles({ name: "notes.docx", mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", buffer: Buffer.from("PK test") });
      await says(/notes\.docx is not a PDF, JPG or PNG/);
      await input.setInputFiles({ name: "big-photo.jpg", mimeType: "image/jpeg", buffer: Buffer.alloc(6_000_000, 1) });
      await says(/Files can be 5 MB at most/);
      await input.setInputFiles([pngFile("video-error.png"), pngFile("settings.png"), pngFile("about.png"), pngFile("fourth.png")]);
      await says(/You can attach 3 files at most/);
      for (const name of ["video-error.png", "settings.png", "about.png"]) await p.getByText(name).first().waitFor();
      await p.getByRole("button", { name: "Remove about.png" }).click();
      await p.getByRole("button", { name: "Remove settings.png" }).click();
    });
    await step(p, "Negative: an empty subject and a 3-letter message → each field says what is missing", async () => {
      await p.getByLabel("Subject").fill("");
      await p.getByLabel("What happened?").fill("Bad");
      await p.getByRole("button", { name: "Send ticket" }).click();
      await p.waitForTimeout(1500);
      const text = await mainText();
      if (!/Subject/i.test(text) || (await p.locator('[aria-invalid="true"]').count()) < 2) throw new Error(`the fields do not both say what is missing: ${text.slice(0, 400)}`);
    }, { allow: [400] });
    await step(p, `Send properly → Ticket sent: Ticket TK-… sent to Mrs Bisi Ade at ${LAGOS_TEXT}, 48 h left`, async () => {
      await p.getByLabel("Subject").fill(TICKET_SUBJECT);
      await p.getByLabel("What happened?").fill("Since the update, every CSC 201 video stops at 0:03 on my Tecno Spark 10. The audio-only file plays.");
      await p.getByRole("button", { name: "Send ticket" }).click();
      await p.getByRole("heading", { name: "Ticket sent" }).waitFor();
      const line = await p.getByRole("status").first().innerText();
      console.log(`      ${line}`);
      if (!new RegExp(`Ticket TK-\\d+ sent to Mrs Bisi Ade at ${LAGOS_TEXT.replace(/[()]/g, "\\$&")}`).test(line)) throw new Error(`the line reads "${line}"`);
      await expectText(/4[78] h left/);
    });
  }
  const ticket = await myTicketBySubject(TICKET_SUBJECT);
  // the dev email log lists each person's newest emails only: an earlier run's ticket email may have scrolled off
  const raisedThisRun = Date.parse(ticket.createdAt) > Date.now() - 30 * 60_000;
  if (raisedThisRun) await step(p, "Adeola's ticket-received email (dev log) and bell; Mrs Ade's new-ticket email", async () => {
    const after = Date.parse(ticket.createdAt);
    const mine = await waitEmail(STU.email, after, (e) => e.subject === `We have your ticket ${ticket.number}`);
    console.log(`      to Adeola: "${mine.subject}" · ${mine.status}`);
    const hers = await waitEmail(BISI.email, after, (e) => e.subject === `${ticket.number}: ${TICKET_SUBJECT}`);
    console.log(`      to Mrs Ade: "${hers.subject}" · ${hers.status}`);
    await desk();
    const item = await bellHas(new RegExp(`Ticket ${ticket.number} sent`));
    await item.waitFor();
    await p.keyboard.press("Escape");
  });
  await asStaff(BELLO);
  await step(p, "Staff: Dr Bello → /staff/help → Raise a ticket: the line says the ODeL office answers first", async () => {
    await p.goto(`${UNI}/staff/help`);
    await p.getByRole("link", { name: "Raise a ticket", exact: true }).first().click();
    await expectText(/The ODeL office answers first/);
  });
  const STAFF_SUBJECT = "Test – Week 5 slides will not convert to PDF";
  await step(p, `Dr Bello sends "${STAFF_SUBJECT}" → it reaches the ODeL office and shows in her My tickets`, async () => {
    const already = await myTicketBySubject(STAFF_SUBJECT);
    if (!already) {
      await pickOption(p, "What is it about?", /Videos and course materials/);
      await p.getByLabel("Subject").fill(STAFF_SUBJECT);
      await p.getByLabel("What happened?").fill("The Week 5 .pptx has said Converting to PDF for an hour. The file is 4 MB.");
      await p.getByRole("button", { name: "Send ticket" }).click();
      await p.getByRole("heading", { name: "Ticket sent" }).waitFor();
      const line = await p.getByRole("status").first().innerText();
      console.log(`      ${line}`);
      if (!/ODeL office/.test(line)) throw new Error(`the line reads "${line}"`);
    }
    await p.goto(`${UNI}/staff/help/tickets`);
    await p.getByRole("link", { name: new RegExp(STAFF_SUBJECT) }).first().waitFor();
  });
  await asStaff(ADMIN);
  await step(p, "The ODeL admin's own Raise a ticket page says where hers goes (QA 2.6: the platform team)", async () => {
    await p.goto(`${UNI}/staff/help/tickets/new`);
    await p.getByLabel("Subject").waitFor();
    const text = await mainText();
    console.log(`      first line: ${(text.match(/[^.]*answers first[^.]*\./) ?? [""])[0]}`);
    if (!/platform team answers first/i.test(text)) throw new Error("the ODeL admin's form does not say the platform team answers first");
  });
});

// ================================================================== C · the centre's queue and ticket (QA 3)
/** Adeola's main ticket as staff read it (null when it is not raised yet). */
const mainTicket = () => ticketBySubject(TICKET_SUBJECT);
await group("C", "The centre's queue and ticket (QA 3, TQ-01, TQ-02, TQ-02b, TQ-02c): note, question, answer, move up", async () => {
  await asStaff(BISI);
  let t = await mainTicket();
  if (!t) throw new Error("Adeola's ticket is not raised yet (run R)");
  await step(p, "Mrs Ade → Support tickets · your centre: cards, status chips with counts, Past 48 hours, Mine", async () => {
    await p.goto(`${UNI}/staff/support/tickets`);
    await p.getByRole("heading", { name: "Support tickets · your centre" }).waitFor();
    for (const label of ["Open", "Past 48 hours", "Waiting for the person", "Assigned to me"]) await p.getByText(label, { exact: true }).first().waitFor();
    for (const chip of [/^Active \(\d+\)/, /^Open \(\d+\)/, /^Waiting for the person \(\d+\)/, /^Fixed, to confirm \(\d+\)/, /^Closed \(\d+\)/, /^Past 48 hours \(\d+\)/, /^Mine \(\d+\)/])
      await p.getByRole("link", { name: chip }).first().waitFor();
  });
  await step(p, "The search finds a ticket's number, a word of its subject and the person's name as she types; About filters by category", async () => {
    // the newest ticket at her level (Adeola's own may have moved up in an earlier run)
    const first = (await body("/support/tickets?status=ALL&size=25")).items[0];
    if (!first) throw new Error("no ticket in Mrs Ade's queue");
    await p.goto(`${UNI}/staff/support/tickets?status=ALL`);
    const box = p.getByRole("searchbox", { name: "Search tickets" });
    for (const q of [first.number, first.subject.split(" ").slice(0, 2).join(" "), first.raisedBy.name.split(" ").pop()]) {
      await box.fill(q);
      await p.waitForURL((u) => u.searchParams.get("q") === q, { timeout: 15_000 });
      await p.getByRole("link", { name: new RegExp(first.subject.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")) }).first().waitFor();
    }
    await box.fill("");
    await p.waitForURL((u) => !u.searchParams.get("q"), { timeout: 15_000 });
    await pickOption(p, filterBox("About"), /Payments|Fees and payments/);
    await p.waitForURL(/category=PAYMENTS/);
    await pickOption(p, filterBox("About"), /Everything/);
  });
  if (t.level === "COORDINATOR" && ["OPEN", "WAITING"].includes(t.status) && !t.history?.some?.((h) => h.action === "ESCALATED")) {
    await step(p, "Open Adeola's ticket: her message and the screenshot (opens a 5-minute link in a new tab)", async () => {
      await p.goto(`${UNI}/staff/support/tickets/${t.id}`);
      await p.getByRole("heading", { name: TICKET_SUBJECT }).waitFor();
      const file = p.getByRole("button", { name: /video-error\.png/ }).first();
      if (await file.count()) {
        const tab = p.context().waitForEvent("page");
        await file.click();
        const opened = await tab;
        await opened.waitForLoadState().catch(() => {});
        console.log(`      the file opened at ${new URL(opened.url()).host}`);
        await opened.close();
      } else console.log("      (no attachment on this ticket)");
    });
    const detail = await body(`/support/tickets/${t.id}`);
    if (!detail.messages.some((m) => m.kind === "NOTE" && /Two other students/.test(m.body)))
      await step(p, "Staff-only note → it shows on a yellow card: the person who raised it does not see this", async () => {
        await p.getByRole("radio", { name: "Staff-only note" }).click();
        await p.getByLabel("Note (only staff see it)").fill("Two other students at Lagos (Ikeja) have the same problem since Monday.");
        await p.getByRole("button", { name: "Add note" }).click();
        await says(/Note added/);
        await p.getByText("Staff-only note · the person who raised it does not see this").first().waitFor();
      });
    if (detail.status !== "WAITING" && !detail.history.some((h) => h.action === "ASKED"))
      await step(p, "Ask a question → Waiting for the student, the clock Paused · waiting for the student", async () => {
        await p.getByRole("radio", { name: "Ask a question" }).click();
        await p.getByLabel("Your question").fill("Which app version do you see under More → About? And does it happen on Wi-Fi too?");
        await p.getByRole("button", { name: "Send question" }).click();
        await p.getByText(/Paused · waiting for the student/).first().waitFor();
        await expectText(/Waiting for the student/);
      });
    t = await mainTicket();
    if (t.status === "WAITING") {
      await step(p, "Adeola's question email (dev log): Reply by …, or the ticket closes on its own", async () => {
        const mail = await waitEmail(STU.email, Date.now() - 10 * 60_000, (e) => e.subject === `We need your answer on ${t.number}`);
        console.log(`      "${mail.subject}" · ${mail.status}`);
        if (!/Reply by .*closes on its own/s.test(mail.body ?? "")) console.log(`      (body: ${(mail.body ?? "").slice(0, 300).replace(/\s+/g, " ")})`);
      });
      await asStudentPhone(STU);
      await step(p, "Adeola: We need your answer; the staff-only note is not there; she answers → Reply sent", async () => {
        await p.goto(`${UNI}/help/tickets/${t.id}`);
        await p.getByText("We need your answer").waitFor();
        if (await p.getByText("Two other students").count()) throw new Error("the student sees the staff-only note");
        await shot(p, "Adeola sees the question");
        await p.getByLabel("Message").fill("It says 1.4.2. Same problem on the centre Wi-Fi and at home.");
        await p.getByRole("button", { name: "Send", exact: true }).click();
        await says(/Reply sent/);
      });
      await asStaff(BISI);
    }
    await step(p, "Mrs Ade: the ticket is Open again with the clock running (… h left)", async () => {
      await p.goto(`${UNI}/staff/support/tickets/${t.id}`);
      await p.getByText(/\d+ h left/).first().waitFor();
      await p.getByText("It says 1.4.2").first().waitFor();
    });
    await step(p, "Move up → Move up to the ODeL office with What you have tried → moved up; the page now allows only a note (TQ-02c)", async () => {
      await p.getByRole("button", { name: "Move up" }).click();
      const d = p.getByRole("dialog", { name: "Move up to the ODeL office" });
      await d.getByLabel(/What you have tried/).fill("Cleared the app cache with her and tried the centre Wi-Fi; still stops at 0:03.");
      await dialogOk(p, "Move up to the ODeL office");
      await d.getByRole("button", { name: "Move up" }).click();
      await says(/moved up to the ODeL office|Moved up/i);
      await p.getByText("This ticket is with the ODeL office now").waitFor();
      await expectText(/You can still add what you know as a staff-only note/);
      for (const b of ["Move up", "Mark fixed"]) if (await p.getByRole("button", { name: b, exact: true }).count()) throw new Error(`${b} still shows`);
      if (await p.getByRole("radio", { name: /^Reply to/ }).count()) throw new Error("Reply still shows");
    });
  } else {
    await step(p, `Adeola's ticket is at ${t.levelLabel} (${t.statusLabel}): Mrs Ade's view allows only a note`, async () => {
      await p.goto(`${UNI}/staff/support/tickets/${t.id}`);
      await p.getByRole("heading", { name: TICKET_SUBJECT }).waitFor();
    });
  }
  await step(p, "Negative: another centre's ticket by address → We could not find that; ?centreId= of another centre → not one of your centres", async () => {
    const staffTicket = await apiGet(p, `/api/v1/support/tickets?level=ALL&status=ALL&q=${encodeURIComponent("Week 5 slides")}`);
    const other = staffTicket.body?.items?.[0];
    const id = other?.id ?? "00000000-0000-4000-8000-000000000000";
    await p.goto(`${UNI}/staff/support/tickets/${id}`);
    await expectText(/could not find that/i);
    const ibadan = (await body("/academic/centres")).items.find((c) => c.name === TEST_CENTRE.name);
    await p.goto(`${UNI}/staff/support/tickets?centreId=${ibadan.id}`);
    await expectText(/not one of your centres|only see the tickets of the centres you coordinate/i);
  });
});

// ================================================================== O · the ODeL office (QA 4)
await group("O", "The ODeL office (QA 4, TQ-03, TQ-04, TQ-04b/c/d): category, assign, send back, move up to the platform team", async () => {
  await asStaff(ADMIN);
  let t = await mainTicket();
  await step(p, "Mrs Adebayo → Support tickets (ODeL office level by default; Level, Centre, About filters)", async () => {
    await p.goto(`${UNI}/staff/support/tickets`);
    await p.getByRole("heading", { name: "Support tickets" }).waitFor();
    for (const label of ["Level", "Centre", "About"]) await filterBox(label).waitFor();
    if (t.level === "ODEL_OFFICE") await p.getByRole("link", { name: new RegExp(TICKET_SUBJECT) }).first().waitFor();
    await pickOption(p, filterBox("Level"), /All levels/);
    await p.waitForURL(/level=ALL/);
    await p.getByRole("link", { name: new RegExp(TICKET_SUBJECT) }).first().waitFor();
  });
  if (t.level !== "ODEL_OFFICE") {
    console.log(`    (the ticket is at ${t.levelLabel}: the ODeL office steps were done in an earlier run)`);
    return;
  }
  await step(p, "Open the ticket: Mrs Ade's note and the history (Moved up to the ODeL office · Mrs Bisi Ade)", async () => {
    await p.goto(`${UNI}/staff/support/tickets/${t.id}`);
    await p.getByText("Two other students").first().waitFor();
    await p.getByRole("list", { name: "History" }).getByText(/Moved up to the ODeL office/).first().waitFor();
    await expectText(/Mrs Bisi Ade/);
  });
  await step(p, "Category → The app is not working → Category changed", async () => {
    await pickOption(p, "Category", /The app is not working/);
    await says(/Category changed/);
  });
  await step(p, "Assigned to → Mrs Adebayo herself → the Mine chip and the queue's Assigned to column follow", async () => {
    await p.getByLabel("Assigned to", { exact: true }).click();
    const options = await p.getByRole("listbox").getByRole("option").allTextContents();
    console.log(`      assign options: ${options.join(" | ")}`);
    await p.getByRole("listbox").getByRole("option", { name: /Ngozi Adebayo|^Me$/ }).first().click();
    await says(/Assign/);
    await p.goto(`${UNI}/staff/support/tickets?mine=true`);
    await p.getByRole("row", { name: new RegExp(TICKET_SUBJECT) }).getByText(/Ngozi Adebayo/).waitFor();
  });
  await step(p, "Send back → What they should do, Tell Adeola where the ticket is → Sent back", async () => {
    await p.goto(`${UNI}/staff/support/tickets/${t.id}`);
    await p.getByRole("button", { name: "Send back" }).click();
    const d = p.getByRole("dialog", { name: /Send back to/ });
    await d.getByLabel("What they should do").fill("Please check which phone model she uses and whether the audio-only file plays.");
    await dialogOk(p, "Send back to the centre");
    await d.getByRole("button", { name: "Send back" }).click();
    await says(/Sent back|sent back/);
  });
  await asStaff(BISI);
  await step(p, "Mrs Ade's queue shows it Sent back; the ticket shows the note at the top (TQ-01d); she moves it up again", async () => {
    await p.goto(`${UNI}/staff/support/tickets`);
    await p.getByRole("row", { name: new RegExp(TICKET_SUBJECT) }).getByText("Sent back").waitFor();
    await p.goto(`${UNI}/staff/support/tickets/${t.id}`);
    await p.getByText(/which phone model she uses/).first().waitFor();
    await shot(p, "Sent back banner");
    await p.getByRole("button", { name: "Move up" }).click();
    const d = p.getByRole("dialog", { name: "Move up to the ODeL office" });
    await d.getByLabel(/What you have tried/).fill("Tecno Spark 10; the audio-only file plays, the video stops at 0:03.");
    await d.getByRole("button", { name: "Move up" }).click();
    await p.getByText("This ticket is with the ODeL office now").waitFor();
  });
  await asStaff(ADMIN);
  await step(p, "Mrs Adebayo: Move up → moved up to the platform team", async () => {
    await p.goto(`${UNI}/staff/support/tickets/${t.id}`);
    await p.getByRole("button", { name: "Move up" }).click();
    const d = p.getByRole("dialog", { name: "Move up to the platform team" });
    await d.getByLabel(/What you have tried/).fill("Same on two phones at Lagos (Ikeja). Looks like the new video format.");
    await d.getByRole("button", { name: "Move up" }).click();
    await says(/moved up to the platform team|Moved up/i);
    await p.getByText("This ticket is with the platform team now").waitFor();
  });
});

// ================================================================== P · the platform team on the console (QA 5)
await group("P", "The platform team on the provider console (QA 5, TQ-05, TQ-06, TQ-06b, TQ-06c): send back once, then mark fixed", async () => {
  await asStaff(ADMIN);
  const t = await mainTicket();
  if (t.level !== "PROVIDER" || t.status !== "OPEN") {
    console.log(`    (the ticket is at ${t.levelLabel}, ${t.statusLabel}: nothing for the platform team now)`);
    return;
  }
  const sentBackBefore = (await body(`/support/tickets/${t.id}`)).history.some((h) => h.action === "SENT_BACK" && /platform/i.test(`${h.by} ${h.label}`));
  await asConsole();
  await step(p, "Platform tickets: every university's tickets with a University column, the same chips and the search", async () => {
    await p.goto(`${CONSOLE}/support/tickets`);
    await p.getByRole("heading", { name: "Platform tickets" }).waitFor();
    await p.getByRole("columnheader", { name: "University" }).first().waitFor();
    await p.getByRole("row", { name: /Wesley/ }).getByRole("link", { name: new RegExp(TICKET_SUBJECT) }).first().waitFor();
    const other = ((await conApi("/support/platform/tickets?status=ALL&size=100")).body?.items ?? []).find((x) => !/Wesley/.test(x.university?.name ?? ""));
    if (other) Object.assign(OTHER_TICKET, { id: other.id, number: other.number });
    const box = p.getByRole("searchbox", { name: "Search tickets" });
    await box.fill(t.number);
    await p.waitForURL((u) => u.searchParams.get("q") === t.number);
    await p.getByRole("link", { name: new RegExp(TICKET_SUBJECT) }).first().waitFor();
  });
  await step(p, "Open the ticket: the whole conversation (with Adeola's answer), the clock, the history", async () => {
    await p.getByRole("link", { name: new RegExp(TICKET_SUBJECT) }).first().click();
    await p.getByRole("heading", { name: TICKET_SUBJECT }).waitFor();
    await p.getByText("It says 1.4.2").first().waitFor();
    await p.getByText(/\d+ h left/).first().waitFor();
  });
  if (!sentBackBefore) {
    await step(p, "Send back → to the ODeL office with a note", async () => {
      await p.getByRole("button", { name: "Send back" }).click();
      const d = p.getByRole("dialog", { name: "Send back to the ODeL office" });
      await d.getByLabel("What they should do").fill("Please ask which app version she has after updating; we need 1.4.3 or later.");
      await dialogOk(p, "Send back to the ODeL office");
      await d.getByRole("button", { name: "Send back" }).click();
      await says(/Sent back|sent back/);
    });
    await asStaff(ADMIN);
    await step(p, "The ODeL office sees it Sent back with the platform team's note, and moves it up again", async () => {
      await p.goto(`${UNI}/staff/support/tickets/${t.id}`);
      await p.getByText(/we need 1\.4\.3 or later/).first().waitFor();
      await p.getByRole("button", { name: "Move up" }).click();
      const d = p.getByRole("dialog", { name: "Move up to the platform team" });
      await d.getByLabel(/What you have tried/).fill("She has 1.4.2; the store shows no update yet at her end.");
      await d.getByRole("button", { name: "Move up" }).click();
      await p.getByText("This ticket is with the platform team now").waitFor();
    });
    await consoleIn();
    await p.goto(`${CONSOLE}/support/tickets/${t.id}`);
  }
  await step(p, "Mark fixed → Your answer (Found it: …) → marked fixed · Adeola is asked to confirm", async () => {
    await p.goto(`${CONSOLE}/support/tickets/${t.id}`);
    await p.getByRole("button", { name: "Mark fixed" }).click();
    const d = p.getByRole("dialog", { name: "Mark fixed" });
    await d.getByLabel("Your answer").fill("Found it: version 1.4.2 could not read the new video format. Update to 1.4.3 from the store, then open the video again.");
    await dialogOk(p, "Mark fixed");
    await d.getByRole("button", { name: "Mark fixed" }).click();
    await says(/marked fixed|Marked fixed/i);
  });
});

// ================================================================== F · is it fixed? (QA 6)
await group("F", "Is it fixed? (QA 6, H-07, H-08, H-08b, E-52, E-53): confirm with a rating, reopen, too late after 7 days, My tickets", async () => {
  await asStudentPhone(STU);
  let t = await myTicketBySubject(TICKET_SUBJECT);
  if (t.status === "RESOLVED") {
    await step(p, "The ticket says The platform team says it is fixed, with Yes, it is fixed and Still not working", async () => {
      await p.goto(`${UNI}/help/tickets/${t.id}`);
      await p.getByText("The platform team says it is fixed").waitFor();
      await p.getByRole("button", { name: "Still not working" }).waitFor();
      await p.getByText(/Found it: version 1\.4\.2/).first().waitFor();
    });
    await step(p, "Yes, it is fixed → How was the help? Very good + a comment → Ticket closed · thank you; the banner shows her rating", async () => {
      await p.getByRole("button", { name: "Yes, it is fixed" }).click();
      const d = p.getByRole("dialog", { name: "How was the help?" });
      for (const r of ["Very poor", "Poor", "OK", "Good", "Very good"]) await d.getByRole("button", { name: r, exact: true }).waitFor();
      await d.getByRole("button", { name: "Very good", exact: true }).click();
      await d.getByLabel("Anything to add? (optional)").fill("Quick and clear");
      await dialogOk(p, "How was the help?");
      await d.getByRole("button", { name: "Close the ticket" }).click();
      await says(/Ticket closed · thank you/);
      await says(/You rated the help Very good/);
    });
    t = await myTicketBySubject(TICKET_SUBJECT);
  }
  if (t.status === "CLOSED") {
    await step(p, "Reopen (within 7 days) → What is still not working? → reopened, back with the platform team, a new 48 hours", async () => {
      await p.goto(`${UNI}/help/tickets/${t.id}`);
      await p.getByRole("button", { name: "Reopen" }).click();
      const d = p.getByRole("dialog", { name: "What is still not working?" });
      await d.getByLabel("Tell us what happens now").fill("Updated to 1.4.3. The video starts but has no sound.");
      await dialogOk(p, "What is still not working?");
      await d.getByRole("button", { name: "Reopen" }).click();
      await says(/[Rr]eopened/);
      await expectText(/platform team/);
      await p.getByText(/4[78] h left/).first().waitFor();
    });
  }
  const OLD_SUBJECT = "Test – Payment not showing";
  // Set up through the API (Adeola raises, Mrs Ade marks it fixed, Adeola closes it, the dev control moves the closing 8 days back).
  let old = await myTicketBySubject(OLD_SUBJECT);
  if (!old) old = await mustSend("POST", "/support/my/tickets", { category: "PAYMENTS", subject: OLD_SUBJECT, body: "I paid the platform fee (reference WU-PF-88213) but the app still says Not paid." }, "raise");
  if (old.status !== "CLOSED") {
    await asStaff(BISI);
    await mustSend("POST", `/support/tickets/${old.id}/resolve`, { body: "The bank confirmed it overnight. It now shows as Paid." }, "resolve");
    await asStudentPhone(STU);
    await mustSend("POST", `/support/my/tickets/${old.id}/close`, { rating: 5 }, "close");
    await asStaff(ADMIN);
    await mustSend("POST", `/dev/support/tickets/${old.id}/closed-days-ago`, { days: 8 }, "closed 8 days ago");
    await asStudentPhone(STU);
  }
  await step(p, `A ticket closed 8 days ago ("${OLD_SUBJECT}"): no Reopen, "It closed more than 7 days ago. Raise a new ticket and mention TK-…"; reopen by address → 409`, async () => {
    await p.goto(`${UNI}/help/tickets/${old.id}`);
    await p.getByText(/It closed more than 7 days ago\. Raise a new ticket and mention TK-\d+/).waitFor();
    if (await p.getByRole("button", { name: "Reopen" }).count()) throw new Error("Reopen still shows");
    await p.getByRole("link", { name: "Raise a new ticket" }).waitFor();
    const r = await apiSend(p, "POST", `/support/my/tickets/${old.id}/reopen`, { body: "Still not paid" });
    console.log(`      reopen by address: ${r.status} ${r.body?.error} "${r.body?.message}"`);
    if (r.status !== 409 || r.body?.error !== "reopen_too_late") throw new Error(`reopen answered ${r.status}`);
  }, { allow: [409] });
  await step(p, "My tickets: two groups, Open (n) and Closed (n), no chips", async () => {
    await p.goto(`${UNI}/help/tickets`);
    await p.getByRole("heading", { name: /^Open \(\d+\)$/ }).waitFor();
    await p.getByRole("heading", { name: /^Closed \(\d+\)$/ }).waitFor();
  });
});

// ================================================================== A · help articles (QA 7)
const NEW_ARTICLE = "Scholarships and grants";
const STAFF_ARTICLE = "Test – Staff only: moving a ticket up";
const DRAFT_ARTICLE = "Test – draft article to delete";
await group("A", "Help articles (QA 7, FQ-01, FQ-02, FQ-02b): searches with no answer, write and publish, draft, status, delete, staff-only", async () => {
  await asStaff(ADMIN);
  const manage = async (q) => (await body(`/support/help/manage/articles?q=${encodeURIComponent(q)}&size=50`)).items;
  await step(p, `Help articles → Searches with no answer: “${NO_ANSWER}” with the number of searches and the last time`, async () => {
    await p.goto(`${UNI}/staff/support/articles?tab=no-answer`);
    await p.getByRole("table").getByText(`“${NO_ANSWER}”`).first().waitFor();
    console.log(`      ${(await p.getByRole("row", { name: new RegExp(NO_ANSWER) }).first().innerText()).replace(/\s+/g, " ")}`);
  });
  if (!(await manage(NEW_ARTICLE)).some((a) => a.title === NEW_ARTICLE))
    await step(p, "Write an article opens New article with the search words filled in; Publish is off until title and text are there → Article published", async () => {
      await p.getByRole("row", { name: new RegExp(NO_ANSWER) }).first().getByRole("link", { name: "Write an article" }).click();
      const d = p.getByRole("dialog", { name: "New article" });
      await d.waitFor();
      const words = await d.getByLabel("Search words (optional)").inputValue();
      if (!words.includes(NO_ANSWER)) throw new Error(`search words read "${words}"`);
      if (await d.getByRole("button", { name: "Publish" }).isEnabled()) throw new Error("Publish is on with no title");
      await d.getByLabel("Title").fill(NEW_ARTICLE);
      await d.getByLabel("Article").fill("1. Open Payments.\n2. Choose Scholarships.\n3. Upload your award letter (PDF).\n4. The ODeL office answers within 5 working days.");
      await pickOption(d, "Category", /Fees and payments/);
      await pickOption(d, "Shown to", /Students/);
      await dialogOk(p, "New article");
      await d.getByRole("button", { name: "Publish" }).click();
      await says(/Article published/);
    });
  await step(p, `Save draft keeps "${DRAFT_ARTICLE}" as a draft; a staff-only article "${STAFF_ARTICLE}" is published`, async () => {
    await p.goto(`${UNI}/staff/support/articles`);
    if (!(await manage(DRAFT_ARTICLE)).length) {
      await p.getByRole("button", { name: "New article" }).first().click();
      const d = p.getByRole("dialog", { name: "New article" });
      await d.getByLabel("Title").fill(DRAFT_ARTICLE);
      await d.getByLabel("Article").fill("A draft that the walkthrough deletes again.");
      await pickOption(d, "Category", /Something else/);
      await d.getByRole("button", { name: "Save draft" }).click();
      await d.waitFor({ state: "hidden" });
    }
    if (!(await manage(STAFF_ARTICLE)).length) {
      await p.getByRole("button", { name: "New article" }).first().click();
      const d = p.getByRole("dialog", { name: "New article" });
      await d.getByLabel("Title").fill(STAFF_ARTICLE);
      await d.getByLabel("Article").fill("1. Open the ticket.\n2. Press Move up.\n3. Say what you have tried: it is kept as a staff-only note.");
      await pickOption(d, "Category", /Something else/);
      await pickOption(d, "Shown to", /Staff/);
      await d.getByLabel("Search words (optional)").fill("escalate move up ticket");
      await d.getByRole("button", { name: "Publish" }).click();
      await says(/Article published/);
    }
    await p.getByRole("row", { name: new RegExp(DRAFT_ARTICLE) }).getByText("Draft", { exact: true }).waitFor();
  });
  await step(p, "Articles: Status filter, live search, Helpful n yes · n no; Unpublish then Publish; click a title to edit", async () => {
    await pickOption(p, filterBox("Status"), /Draft/);
    await p.waitForURL(/status=DRAFT/);
    await p.getByRole("button", { name: DRAFT_ARTICLE }).waitFor();
    await pickOption(p, filterBox("Status"), /^All|Every/);
    const box = p.getByRole("searchbox", { name: "Search articles" });
    await box.fill("Scholar");
    await p.waitForURL((u) => u.searchParams.get("q") === "Scholar");
    const row = p.getByRole("row", { name: new RegExp(NEW_ARTICLE) });
    await row.getByText(/\d+ yes · \d+ no/).waitFor();
    await row.getByRole("button", { name: "Unpublish" }).click();
    await row.getByRole("button", { name: "Publish" }).waitFor();
    await row.getByRole("button", { name: "Publish" }).click();
    await row.getByRole("button", { name: "Unpublish" }).waitFor();
    await p.getByRole("button", { name: NEW_ARTICLE }).click();
    const d = p.getByRole("dialog", { name: "Edit article" });
    await d.getByLabel("Title").waitFor();
    await dialogOk(p, "Edit article");
    await p.keyboard.press("Escape");
  });
  await step(p, `Delete "${DRAFT_ARTICLE}" (with a confirmation)`, async () => {
    await p.goto(`${UNI}/staff/support/articles?q=${encodeURIComponent("draft article")}`);
    await p.getByRole("row", { name: new RegExp(DRAFT_ARTICLE) }).getByRole("button", { name: "Delete", exact: true }).click();
    const d = p.getByRole("dialog", { name: new RegExp(`Delete “${DRAFT_ARTICLE}”`) });
    await dialogOk(p, "Delete article");
    await d.getByRole("button", { name: "Delete" }).click();
    await p.getByRole("button", { name: DRAFT_ARTICLE }).waitFor({ state: "detached" });
  });
  await asStudentPhone(STU);
  await step(p, `Adeola searches “${NO_ANSWER}” again → ${NEW_ARTICLE}; the staff-only article never shows to students`, async () => {
    await p.goto(`${UNI}/help`);
    const box = p.getByRole("searchbox", { name: "Search help articles" });
    await box.click();
    await box.pressSequentially(NO_ANSWER, { delay: 60 });
    await p.getByRole("link", { name: new RegExp(NEW_ARTICLE) }).first().waitFor();
    const staffOnly = await studentApi(`/support/help/articles?q=${encodeURIComponent("escalate move up ticket")}`);
    if (staffOnly.body.items.some((a) => a.title === STAFF_ARTICLE)) throw new Error("a staff article shows to a student");
  });
  await asStaff(BISI);
  await step(p, `Staff help (/staff/help) shows the staff-only article "${STAFF_ARTICLE}" and the platform-wide one`, async () => {
    await p.goto(`${UNI}/staff/help`);
    const box = p.getByRole("searchbox", { name: "Search help articles" });
    await box.click();
    await box.pressSequentially("move up ticket", { delay: 60 });
    await p.getByRole("link", { name: new RegExp(STAFF_ARTICLE) }).first().waitFor();
    await box.fill("");
    await box.pressSequentially("video", { delay: 60 });
    await p.getByRole("link", { name: new RegExp(PLATFORM_ARTICLE) }).first().waitFor();
  });
});

// ================================================================== U · course forums (QA 8)
await group("U", "Course forums (QA 8, F-01 … F-04, E-54, E-55): the Forum tab, the rules thread, ask, report, another course's forum", async () => {
  if (!CSC202_FORUM.id) {
    await asStaff(ADMIN);
    CSC202_FORUM.id = (await body(`/support/forums/courses/${await courseId(CSC202)}`)).id;
  }
  // Eseosa (Akure, CSC 201) posts the answers that are reported.
  await asStudent(ESE, `${ESE.name} (${ESE.matric}) signs in`);
  const forum = await body(`/support/forums/courses/${await courseIdForStudent()}`);
  await step(p, `Eseosa posts "${ANSWERS_TITLE}" in the CSC 201 forum (once)`, async () => {
    await p.goto(`${UNI}/forum/${forum.id}`);
    const mine = (await body(`/support/forums/${forum.id}/threads?filter=MINE&size=50`)).items.find((x) => x.title === ANSWERS_TITLE);
    if (mine) return;
    await p.getByRole("button", { name: "Ask a question" }).click();
    const d = p.getByRole("dialog", { name: "Ask a question" });
    await d.getByLabel("Your question in one line").fill(ANSWERS_TITLE);
    await d.getByLabel("Details").fill("Here are all the answers for Assignment 1 (Test): 1(a) O(n), 1(b) use a stack, 2 see the attached code. Copy them before Monday.");
    await pickOption(d, "Week (optional)", /4/);
    await d.getByRole("button", { name: "Post" }).click();
    await p.getByRole("heading", { name: ANSWERS_TITLE }).waitFor();
  });
  await asStudentPhone(STU);
  const offerings = (await studentApi("/content/me/courses")).body;
  const csc = (offerings.items ?? []).find((o) => o.course?.code === CSC201);
  await step(p, "My courses → CSC 201 → Forum tab: pinned rules first (locked), then newest; chips All, Unanswered, Pinned, Mine", async () => {
    if (!csc) throw new Error(`no CSC 201 offering: ${short(offerings, 300)}`);
    await p.goto(`${UNI}/courses`);
    await p.getByRole("link", { name: /CSC 201/ }).first().click();
    await p.waitForURL(new RegExp(`/courses/${csc.offeringId}`));
    await p.getByRole("link", { name: "Forum", exact: true }).click();
    await p.waitForURL(/tab=forum/);
    const first = p.locator('main a[href*="/forum/threads/"]').first();
    await first.waitFor();
    const text = (await first.innerText()).replace(/\s+/g, " ");
    if (!text.includes(RULES_TITLE) || !/Pinned/.test(text) || !/Locked/.test(text)) throw new Error(`the first thread reads "${text}"`);
    for (const chip of [/^All \(\d+\)/, /^Unanswered \(\d+\)/, /^Pinned \(\d+\)/, /^Mine$/]) await p.getByRole("link", { name: chip }).first().waitFor();
  });
  await step(p, "The forum search works as she types; Pinned shows the rules thread", async () => {
    const box = p.getByRole("searchbox", { name: "Search the forum" });
    await box.fill("Assignment");
    await p.waitForURL((u) => u.searchParams.get("q") === "Assignment");
    await p.getByRole("link", { name: new RegExp(ANSWERS_TITLE) }).first().waitFor();
    await box.fill("");
    await p.waitForURL((u) => !u.searchParams.get("q"));
    await p.getByRole("link", { name: /^Pinned \(\d+\)/ }).click();
    await p.getByRole("link", { name: new RegExp(RULES_TITLE) }).first().waitFor();
  });
  await step(p, "The rules thread: no reply box, This thread is locked", async () => {
    await p.getByRole("link", { name: new RegExp(RULES_TITLE) }).first().click();
    await p.getByText("This thread is locked").waitFor();
    if (await p.getByLabel("Reply", { exact: true }).count()) throw new Error("a reply box shows on a locked thread");
    const id = p.url().split("/").pop().split("?")[0];
    const r = await apiSend(p, "POST", `/support/forums/threads/${id}/posts`, { body: "Can I still ask here?" });
    console.log(`      a reply by address: ${r.status} ${r.body?.error} "${r.body?.message}"`);
    if (r.status !== 409 || r.body?.error !== "thread_locked") throw new Error(`a reply on a locked thread answered ${r.status}`);
  }, { allow: [409] });
  const mine = (await body(`/support/forums/${forum.id}/threads?filter=MINE&size=50`)).items.find((x) => x.title === QUESTION_TITLE);
  if (!mine)
    await step(p, `Ask a question "${QUESTION_TITLE}" (week 5) → Posted · you follow this thread, Following`, async () => {
      await p.goto(`${UNI}/forum/${forum.id}`);
      await p.getByRole("button", { name: "Ask a question" }).click();
      const d = p.getByRole("dialog", { name: "Ask a question" });
      await d.getByLabel("Your question in one line").fill(QUESTION_TITLE);
      await d.getByLabel("Details").fill("Week 5's example builds a new list. Can it be done without making a new one?");
      await pickOption(d, "Week (optional)", /5/);
      await dialogOk(p, "Ask a question");
      await d.getByRole("button", { name: "Post" }).click();
      await p.getByRole("heading", { name: QUESTION_TITLE }).waitFor();
      await says(/Posted · you follow this thread/);
      await p.getByRole("button", { name: "Following" }).waitFor();
      if (await p.getByRole("button", { name: "Report" }).count()) throw new Error("her own post has a Report button");
    });
  const answers = (await body(`/support/forums/${forum.id}/threads?size=50&q=${encodeURIComponent("Assignment 1")}`)).items.find((x) => x.title === ANSWERS_TITLE);
  await step(p, "Eseosa's post → Report (Why?) → Thanks. A moderator will look at it.; the post then says You reported this post", async () => {
    if (!answers) throw new Error("Eseosa's post is not visible to Adeola (already hidden?)");
    await p.goto(`${UNI}/forum/threads/${answers.id}`);
    const reported = p.getByText("You reported this post");
    if (!(await reported.count())) {
      await p.getByRole("button", { name: "Report" }).first().click();
      const d = p.getByRole("dialog", { name: "Report this post" });
      await d.getByLabel("Why? (optional)").fill("Shares assignment answers");
      await dialogOk(p, "Report this post");
      await d.getByRole("button", { name: "Report" }).click();
      await says(/Thanks\. A moderator will look at it\./);
    }
    await reported.first().waitFor();
  });
  await step(p, "Negative: the CSC 202 forum by address (a course she does not take) → This forum is for students registered…", async () => {
    await p.goto(`${UNI}/forum/${CSC202_FORUM.id}`);
    await expectText(/forum is for (the course's )?students registered/i);
  });
});
async function courseIdForStudent() {
  const regs = (await studentApi("/registration/me")).body?.registration?.courses ?? [];
  const row = regs.find((c) => c.code === CSC201);
  if (!row) throw new Error("the student is not registered for CSC 201");
  return row.courseId;
}

// ================================================================== M · moderation (QA 9)
const REPLY_TEXT = "Yes: keep three pointers, prev, current and next, and turn each link around as you walk the list.";
const DISMISS_TITLE = "Test – Is week 4's quiz open yet?";
let ANSWERS_ID = null;
/** A thread of the CSC 201 forum by title, as the signed-in person sees it (null when hidden from them). */
async function threadByTitle(forumId, title) {
  return (await body(`/support/forums/${forumId}/threads?size=50&q=${encodeURIComponent(title)}`)).items.find((x) => x.title === title) ?? null;
}
await group("M", "Moderation (QA 9, FM-00 … FM-04): Dr Bello replies, pin and lock; Mr Ojo hides, dismisses, warns; restore; conduct", async () => {
  await asStaff(BELLO);
  const forum = await body(`/support/forums/courses/${await courseId(CSC201)}`);
  const question = await threadByTitle(forum.id, QUESTION_TITLE);
  if (!question) throw new Error("Adeola's question is not posted yet (run U)");
  const replyAt = Date.now();
  await step(p, "Dr Bello: Course forums → CSC 201 (You moderate); Adeola's question → Reply as moderator → Reply posted", async () => {
    await p.goto(`${UNI}/staff/forum`);
    await p.getByRole("link", { name: /CSC 201/ }).filter({ hasText: "You moderate" }).first().waitFor();
    await p.goto(`${UNI}/staff/forum/threads/${question.id}`);
    await p.getByRole("heading", { name: QUESTION_TITLE }).waitFor();
    const page = await body(`/support/forums/threads/${question.id}?size=100`);
    if (page.posts.some((x) => x.body === REPLY_TEXT)) return;
    await p.getByText("Reply as moderator").waitFor();
    await p.getByLabel("Reply", { exact: true }).fill(REPLY_TEXT);
    await p.getByRole("button", { name: "Post reply" }).click();
    await says(/Reply posted/);
  });
  await step(p, "Adeola follows her question: the forum-reply email (dev log) is there", async () => {
    const mail = await waitEmail(STU.email, replyAt - 30 * 60_000, (e) => e.subject === `New reply in CSC 201: ${QUESTION_TITLE}`);
    console.log(`      "${mail.subject}" · ${mail.status}`);
  });
  await step(p, "Pin and Lock on Adeola's question, then Unlock and Unpin it", async () => {
    await p.goto(`${UNI}/staff/forum/threads/${question.id}`);
    await p.getByRole("button", { name: "Pin" }).click();
    await says(/Pinned at the top of the forum/);
    await p.getByRole("button", { name: "Lock" }).click();
    await says(/Locked · students cannot reply/);
    await p.getByRole("button", { name: "Unlock" }).click();
    await says(/Unlocked · students can reply/);
    await p.getByRole("button", { name: "Unpin" }).click();
    await says(/No longer pinned/);
  });
  // Eseosa's harmless question that Adeola reports by mistake (for Dismiss).
  await asStudent(ESE, `${ESE.name} signs in`);
  await step(p, `Eseosa asks "${DISMISS_TITLE}" (once)`, async () => {
    if (await threadByTitle(forum.id, DISMISS_TITLE)) return;
    await mustSend("POST", `/support/forums/${forum.id}/threads`, { title: DISMISS_TITLE, body: "The quiz link in week 4 says not open yet. Is that right?", week: 4 }, "thread");
  });
  await asStudentPhone(STU);
  await step(p, "Adeola reports the quiz question by mistake (for Dismiss)", async () => {
    const t = await threadByTitle(forum.id, DISMISS_TITLE);
    const pg = await body(`/support/forums/threads/${t.id}?size=10`);
    if (!pg.posts[0].reportedByMe) await mustSend("POST", `/support/forums/posts/${pg.posts[0].id}/report`, { reason: "Off topic?" }, "report");
    await p.goto(`${UNI}/forum/threads/${t.id}`);
    await p.getByText("You reported this post").waitFor();
  });
  await asStaff(OJO);
  await step(p, "Mr Ojo: Reported posts (Waiting / Dealt with): Eseosa's answers with n reports and the reasons", async () => {
    await p.goto(`${UNI}/staff/forum/${forum.id}/reports`);
    await p.getByRole("link", { name: "Waiting" }).waitFor();
    await p.getByRole("link", { name: "Dealt with" }).waitFor();
    await p.getByText(/Here are all the answers for Assignment 1/).first().waitFor();
    await p.locator("li").filter({ hasText: ANSWERS_TITLE }).getByText(/\d+ reports?/).first().waitFor();
    await p.locator("li").filter({ hasText: ANSWERS_TITLE }).getByText(/Shares assignment answers/).first().waitFor();
  });
  await step(p, "Dismiss keeps the quiz question (Reports dismissed · the post stays)", async () => {
    const row = p.locator("li").filter({ hasText: DISMISS_TITLE });
    if (!(await row.count())) return;
    await row.getByRole("button", { name: "Dismiss" }).click();
    await says(/Reports dismissed · the post stays/);
  });
  await step(p, "Hide Eseosa's answers (reason) → Post hidden · Eseosa Edet is told why", async () => {
    const row = p.locator("li").filter({ hasText: ANSWERS_TITLE });
    await row.getByRole("button", { name: "Hide" }).click();
    const d = p.getByRole("dialog", { name: "Hide this post" });
    await d.getByLabel("Reason (the author reads it)").fill("Shares assignment answers");
    await dialogOk(p, "Hide this post");
    await d.getByRole("button", { name: "Hide post" }).click();
    await says(/Post hidden/);
  });
  await step(p, "Warn the author → Eseosa gets the warning by email and in the bell", async () => {
    await p.goto(`${UNI}/staff/forum/${forum.id}/reports?status=DONE`);
    const row = p.locator("li").filter({ hasText: ANSWERS_TITLE }).first();
    await row.getByRole("button", { name: "Warn the author" }).click();
    const d = p.getByRole("dialog", { name: "Warn the author" });
    await d.getByLabel("Your warning").fill("Sharing answers breaks the course rules. Next time the post is removed and the ODeL office is told.");
    await d.getByRole("button", { name: "Send warning" }).click();
    await d.waitFor({ state: "hidden" });
    const mail = await waitEmail(ESE.email, Date.now() - 60_000, (e) => /warning|forum/i.test(e.subject));
    console.log(`      to Eseosa: "${mail.subject}" · ${mail.status}`);
  });
  await asStudentPhone(STU);
  const hidden = (await body(`/support/forums/${forum.id}/threads?size=50`)).items;
  await step(p, "Adeola: the hidden thread is gone from the list; its address says This thread is not available", async () => {
    if (hidden.some((x) => x.title === ANSWERS_TITLE)) throw new Error("a hidden thread still shows to a student");
    await p.goto(`${UNI}/forum/${forum.id}`);
    await p.getByRole("link", { name: new RegExp(QUESTION_TITLE) }).first().waitFor();
    if (await p.getByRole("link", { name: new RegExp(ANSWERS_TITLE) }).count()) throw new Error("a hidden thread shows");
    await asStaff(OJO);
    const id = (await threadByTitle(forum.id, ANSWERS_TITLE)).id;
    await asStudentPhone(STU);
    await p.goto(`${UNI}/forum/threads/${id}`);
    await expectText(/not available|could not find/i);
    ANSWERS_ID = id;
  }, { allow: [404] });
  await asStaff(OJO);
  await step(p, "Restore brings it back (Post restored); Adeola sees it again; then it is hidden again (the answers must not stay up)", async () => {
    await p.goto(`${UNI}/staff/forum/threads/${ANSWERS_ID}`);
    await p.getByRole("button", { name: "Restore" }).first().click();
    await says(/Post restored/);
    await asStudentPhone(STU);
    const back = (await body(`/support/forums/${forum.id}/threads?size=50`)).items.some((x) => x.title === ANSWERS_TITLE);
    if (!back) throw new Error("the restored thread does not show to the student");
    await asStaff(OJO);
    await p.goto(`${UNI}/staff/forum/threads/${ANSWERS_ID}`);
    await p.getByRole("button", { name: "Hide" }).first().click();
    const d = p.getByRole("dialog", { name: "Hide this post" });
    await d.getByLabel("Reason (the author reads it)").fill("Shares assignment answers");
    await d.getByRole("button", { name: "Hide post" }).click();
    await says(/Post hidden|hidden/i);
  });
  await asStaff(ADMIN);
  await step(p, "Mrs Adebayo: Forum conduct lists the hides and the warning of the last 30 days with n times this month", async () => {
    await p.goto(`${UNI}/staff/forum/conduct`);
    await p.getByRole("heading", { name: "Forum conduct" }).waitFor();
    await p.getByRole("row", { name: /Eseosa Edet/ }).first().waitFor();
    await p.getByText(/\d+ times|Once/).first().waitFor();
    await expectText(/Post hidden/);
    await expectText(/Warned/);
  });
});

// ================================================================== G · facilitator groups (QA 10)
await group("G", "Facilitator groups (QA 10, FG-01 … FG-04): nobody inactive, then (the night run as if 15 days on) message the inactive, the group, the ticked", async () => {
  await asStaff(ADMIN);
  await step(p, "The reporting store as it is today (dev refresh, a normal run)", async () => { await devRefresh(); });
  await asStaff(OJO);
  const AKR = (await body("/academic/centres")).items.find((c) => c.name === AKURE).id;
  const CSC = await courseId(CSC201);
  const groupUrl = `${UNI}/staff/groups/${CSC}/${AKR}`;
  await step(p, "My groups: CSC 201 · Akure Study Centre with its students and inactive (14+ days), Updated …", async () => {
    await p.goto(`${UNI}/staff/groups`);
    await p.getByText(`CSC 201 · ${AKURE}`).waitFor();
    await expectText(/students/);
    await expectText(/inactive 14\+ days|Activity is being worked out/);
  });
  await step(p, "Open it: All students and Inactive tabs, live search, tick boxes; Inactive → Nobody in CSC 201 · Akure … (FG-02b)", async () => {
    await p.goto(groupUrl);
    await p.getByRole("link", { name: /^All students \(\d+\)/ }).waitFor();
    await p.getByRole("checkbox", { name: /Tick Eseosa Edet/ }).waitFor();
    const box = p.getByRole("searchbox", { name: "Search students" });
    await box.fill("0009");
    await p.waitForURL((u) => u.searchParams.get("q") === "0009");
    await p.getByRole("cell", { name: "Eseosa Edet" }).first().waitFor();
    await p.goto(`${groupUrl}?activity=INACTIVE`);
    const d = await body(`/support/groups/${CSC}/centres/${AKR}/students?activity=INACTIVE`);
    console.log(`      counts ${short(d.counts)} · emptyMessage "${d.emptyMessage ?? ""}"`);
    if (d.counts.inactive === 0) await expectText(/Nobody in CSC 201 · .* has been inactive for 14 days/);
  });
  await asStaff(ADMIN);
  await step(p, "Dev: the reporting night run as if 15 days on (everyone quiet since then becomes inactive)", async () => {
    await devRefresh({ nightly: true, at: new Date(Date.now() + 15 * 86400_000).toISOString() });
    // support-service keeps each centre's activity for a minute (a short cache by design)
    await idle(65_000, "support-service's one-minute activity cache");
  });
  await asStaff(OJO);
  const sentAt = Date.now();
  await step(p, "Inactive tab: Eseosa Inactive 15+ days; Message the n inactive → To: n inactive students → Send → Message sent · See delivery", async () => {
    await p.goto(`${groupUrl}?activity=INACTIVE`);
    await p.getByRole("cell", { name: "Eseosa Edet" }).first().waitFor();
    const row = (await p.getByRole("row", { name: /Eseosa Edet/ }).first().innerText()).replace(/\s+/g, " ");
    console.log(`      row: ${row}`);
    await p.getByRole("button", { name: /^Message the \d+ inactive$/ }).click();
    const d = p.getByRole("dialog", { name: /^Message \d+ students?$/ });
    await d.getByText(/To: \d+ inactive students in CSC 201 · Akure Study Centre/).waitFor();
    await d.getByLabel("Message").fill("We have not seen you in CSC 201 for two weeks. Week 5 is open and Thursday's class is recorded. Reply here if you need help.");
    await dialogOk(p, "Message the inactive");
    await d.getByRole("button", { name: "Send" }).click();
    await p.getByText(/Message sent to/).first().waitFor();
    await p.getByRole("link", { name: "See delivery" }).click();
    await p.getByRole("table").first().waitFor();
    await expectText(/Eseosa Edet/);
  });
  await step(p, "Eseosa's email (dev log) is signed by Mr Dele Ojo · Facilitator", async () => {
    const mail = await waitEmail(ESE.email, sentAt, (e) => /We miss you in CSC 201/.test(e.subject));
    console.log(`      "${mail.subject}" · ${mail.status}`);
    if (mail.body && !/Dele Ojo/.test(mail.body)) throw new Error("the email is not signed by Mr Ojo");
  });
  await step(p, "Message the group (everyone) and Message 1 selected (ticked row) work the same way", async () => {
    await p.goto(groupUrl);
    await p.getByRole("button", { name: "Message the group" }).click();
    let d = p.getByRole("dialog", { name: /^Message \d+ students?$/ });
    await d.getByText(/To: Everyone in CSC 201 · Akure Study Centre/).waitFor();
    await d.getByLabel("Message").fill("Test – Saturday's tutorial at Akure starts at 10 am in Room 1.");
    await d.getByRole("button", { name: "Send" }).click();
    await p.getByText(/Message sent to/).first().waitFor();
    await p.getByRole("checkbox", { name: /Tick Eseosa Edet/ }).check();
    await p.getByRole("button", { name: "Message 1 selected" }).click();
    d = p.getByRole("dialog", { name: "Message 1 student" });
    await d.getByText("To: 1 selected student").waitFor();
    await d.getByLabel("Message").fill("Test – Please bring your Assignment 1 draft on Saturday.");
    await d.getByRole("button", { name: "Send" }).click();
    await p.getByText(/Message sent to/).first().waitFor();
  });
  await step(p, "Sent messages lists each message with its group and count", async () => {
    await p.goto(`${UNI}/staff/groups/messages`);
    await p.getByText(/We miss you in CSC 201/).first().waitFor();
    await expectText(/Akure Study Centre/);
  });
  await asStaff(BISI);
  await step(p, "The facilitator's message also shows in Mrs Ade's centre messages", async () => {
    await p.goto(`${UNI}/staff/centre/messages`);
    await p.getByText(/We miss you in CSC 201/).first().waitFor();
  });
});

// ================================================================== T · message templates (QA 11)
await group("T", "Message templates (QA 11, NT-01, NT-02): live search, Area, Email and Bell tabs, unknown placeholder refused, preview, save, reset", async () => {
  await asStaff(ADMIN);
  await step(p, "Message templates: every email and bell message, live search, Area filter, Changed or Default", async () => {
    await p.goto(`${UNI}/staff/templates`);
    await p.getByRole("heading", { name: "Message templates" }).waitFor();
    const box = p.getByRole("searchbox", { name: "Search templates" });
    await box.fill("forum");
    await p.waitForURL((u) => u.searchParams.get("q") === "forum");
    await p.getByRole("link", { name: /Forum · reply/ }).first().waitFor();
    await box.fill("");
    await p.waitForURL((u) => !u.searchParams.get("q"));
    await pickOption(p, filterBox("Area"), /Support tickets/);
    await p.waitForURL(/category=SUPPORT/);
    await expectText(/Default|Changed/);
  });
  await step(p, "Open Forum · reply: Email and Bell tabs, the placeholders (click to add)", async () => {
    await p.goto(`${UNI}/staff/templates/forum.reply`);
    await p.getByRole("tab", { name: /Email/ }).waitFor();
    await p.getByRole("tab", { name: /Bell/ }).waitFor();
    await p.getByText("Placeholders you can use").waitFor();
  });
  const original = await p.getByLabel("Email text").inputValue();
  await step(p, "Negative: add {{matric}} → Save → {{matric}} is not available in this message. Use one of: … under the text", async () => {
    await p.getByLabel("Email text").fill(`${original}\nYour matric number: {{matric}}`);
    await p.getByRole("button", { name: "Save" }).click();
    await says(/\{\{matric\}\} is not available in this message\. Use one of:/);
  }, { allow: [400] });
  await step(p, "Fix it (a placeholder chip) → Preview with Adeola's sample data → Save → the Email tab shows Changed", async () => {
    await p.getByLabel("Email text").fill(`${original}\nThe forum rules are pinned at the top. `);
    await p.getByRole("button", { name: "{{course}}" }).click();
    await p.getByRole("button", { name: "Preview" }).click();
    const box = p.locator('[aria-live="polite"]').filter({ hasText: "The forum rules are pinned at the top." });
    await box.waitFor();
    const preview = (await box.innerText()).replace(/\s+/g, " ");
    console.log(`      preview: ${preview.slice(0, 300)}`);
    if (/\{\{/.test(preview)) throw new Error("the preview still has placeholders");
    await shot(p, "Template preview with sample data");
    await p.getByRole("button", { name: "Save" }).click();
    await says(/Email saved · it is used from the next message/);
    await p.getByRole("tab", { name: /Email/ }).getByText("Changed").waitFor();
  });
  await step(p, "Reset to default (confirm) → Back to the default", async () => {
    await p.getByRole("button", { name: "Reset to default" }).click();
    const d = p.getByRole("dialog", { name: /Reset the email to the default/ });
    await dialogOk(p, "Reset to default");
    await d.getByRole("button", { name: "Reset" }).click();
    await says(/Back to the default/);
    if ((await p.getByLabel("Email text").inputValue()) !== original) throw new Error("the text is not the default again");
  });
});

// ================================================================== N · notification settings (QA 12)
await group("N", "Notification settings (QA 12, N-01): forum reply emails off → the bell still shows, the email is not sent; locked rows; staff", async () => {
  await asStudentPhone(STU);
  await step(p, "Settings: one row per kind of message; the bell Always on; Payments and Sign-in and security locked with the reason", async () => {
    await p.goto(`${UNI}/settings`);
    await p.getByRole("switch", { name: "Email for Forum replies" }).waitFor();
    await expectText(/Always on · your receipts/);
    await expectText(/Always on · keeps your account safe/);
    if (await p.getByRole("switch", { name: /SMS|WhatsApp/i }).count()) throw new Error("an SMS or WhatsApp switch shows");
  });
  await step(p, "Turn Forum replies email off → Forum reply emails are off", async () => {
    const sw = p.getByRole("switch", { name: "Email for Forum replies" });
    if ((await sw.getAttribute("aria-checked")) === "false") {
      // left off by a stopped run: on first, so the switch is seen going off
      await sw.click();
      await says(/Forum reply emails are on/);
    }
    await sw.click();
    await says(/Forum reply emails are off/);
    if ((await sw.getAttribute("aria-checked")) !== "false") throw new Error("the switch is still on");
  });
  await step(p, "Negative: turning off payment emails by address → 409 cannot_turn_off (Payment emails always come: they are your receipts.)", async () => {
    const r = await apiSend(p, "PUT", "/notifications/preferences", { category: "PAYMENTS", email: false });
    console.log(`      ${r.status} ${r.body?.error} "${r.body?.message}"`);
    if (r.status !== 409 || r.body?.error !== "cannot_turn_off") throw new Error(`answered ${r.status}`);
  }, { allow: [409] });
  await asStaff(BELLO);
  const forum = await body(`/support/forums/courses/${await courseId(CSC201)}`);
  const question = await threadByTitle(forum.id, QUESTION_TITLE);
  const at2 = Date.now();
  await step(p, "Dr Bello replies again on Adeola's question", async () => {
    await p.goto(`${UNI}/staff/forum/threads/${question.id}`);
    await p.getByLabel("Reply", { exact: true }).fill(`Test – a second hint (${RUN}): draw the three pointers on paper first.`);
    await p.getByRole("button", { name: "Post reply" }).click();
    await says(/Reply posted/);
  });
  await step(p, "The forum-reply email to Adeola is recorded SKIPPED: Not sent: turned off in notification settings", async () => {
    const mail = await waitEmail(STU.email, at2, (e) => e.subject === `New reply in CSC 201: ${QUESTION_TITLE}`, { settled: true });
    console.log(`      "${mail.subject}" · ${mail.status} · ${mail.error ?? mail.reason ?? mail.note ?? ""}`);
    if (mail.status !== "SKIPPED" || !/turned off in notification settings/.test(JSON.stringify(mail))) throw new Error(`the email reads ${mail.status} ${short(mail, 300)}`);
  });
  await asStudentPhone(STU);
  await step(p, "Adeola's bell still shows the reply", async () => {
    await desk();
    await bellHas(new RegExp(`New reply · ${QUESTION_TITLE.replace(/\?/g, "\\?")}`));
    await p.keyboard.press("Escape");
  });
  await step(p, "Forum reply emails back on (left on for later runs)", async () => {
    await p.goto(`${UNI}/settings`);
    await p.getByRole("switch", { name: "Email for Forum replies" }).click();
    await p.waitForTimeout(800);
    if ((await p.getByRole("switch", { name: "Email for Forum replies" }).getAttribute("aria-checked")) !== "true") throw new Error("the switch did not come back on");
  });
  await asStaff(BISI);
  await step(p, "Staff have the same page at /staff/settings (no SMS or WhatsApp)", async () => {
    await p.goto(`${UNI}/staff/settings`);
    await p.getByRole("switch", { name: /Email for Support tickets/ }).waitFor();
    if (await p.getByRole("switch", { name: /SMS|WhatsApp/i }).count()) throw new Error("an SMS or WhatsApp switch shows");
  });
});

// ================================================================== E · the clock and the edge cases (QA 13)
const CLOCK_SUBJECT = "Test – Clock ticket nobody answers";
const KEEP_SUBJECT = "Test – Clock ticket answered in time";
await group("E", "The clock and edge cases (QA 13): 48 hours run out → moved up on its own; answered in time stays; read-only roles; another university's ids", async () => {
  await asStudent(ESE, `${ESE.name} signs in`);
  let clock = await myTicketBySubject(CLOCK_SUBJECT);
  let keep = await myTicketBySubject(KEEP_SUBJECT);
  await step(p, "Eseosa (Akure) raises two test tickets: they go to Mrs Bisi Ade at Akure Study Centre", async () => {
    if (!clock) clock = await mustSend("POST", "/support/my/tickets", { category: "TECHNICAL", subject: CLOCK_SUBJECT, body: "The CBT practice page will not load on my laptop (test for the 48-hour clock)." }, "raise");
    if (!keep) keep = await mustSend("POST", "/support/my/tickets", { category: "CONTENT", subject: KEEP_SUBJECT, body: "Week 5 notes PDF is blank on my phone (test: the coordinator answers in time)." }, "raise");
    console.log(`      ${clock.number} ${clock.message ?? ""} · ${keep.number}`);
  });
  await asStaff(BISI);
  await step(p, `Mrs Ade answers ${KEEP_SUBJECT} in time: Mark fixed`, async () => {
    const t = await ticketBySubject(KEEP_SUBJECT);
    if (t.status === "OPEN") await mustSend("POST", `/support/tickets/${t.id}/resolve`, { body: "Re-uploaded the notes as a smaller PDF. Try again now." }, "resolve");
  });
  await asStaff(ADMIN);
  await step(p, "Dev: both tickets' clocks moved back 47 hours → the queue shows 1 h left", async () => {
    for (const subject of [CLOCK_SUBJECT, KEEP_SUBJECT]) {
      const t = await ticketBySubject(subject);
      if (t.level === "COORDINATOR" && !t.clock?.overdue && (t.clock?.hoursLeft ?? 48) > 2) await mustSend("POST", `/dev/support/tickets/${t.id}/age`, { hours: 47 }, "age");
    }
    await p.goto(`${UNI}/staff/support/tickets?level=ALL&q=${encodeURIComponent("Clock ticket")}`);
    const row = p.getByRole("row", { name: new RegExp(CLOCK_SUBJECT) });
    await row.waitFor();
    // (a later clean-up marks the test tickets fixed: then the status shows instead of a clock)
    if ((await ticketBySubject(CLOCK_SUBJECT)).status === "OPEN") await row.getByText(/\d+ h left|\d+ min left|Overdue/).waitFor();
    console.log(`      ${(await p.getByRole("row", { name: new RegExp(CLOCK_SUBJECT) }).innerText()).replace(/\s+/g, " ")}`);
  });
  const ranAt = Date.now();
  await step(p, "Dev: two more hours, then the clock job → the unanswered ticket moved up on its own; the one answered in time stays", async () => {
    const t = await ticketBySubject(CLOCK_SUBJECT);
    if (t.level === "COORDINATOR") {
      await mustSend("POST", `/dev/support/tickets/${t.id}/age`, { hours: 2 }, "age");
      const k = await ticketBySubject(KEEP_SUBJECT);
      await mustSend("POST", `/dev/support/tickets/${k.id}/age`, { hours: 2 }, "age");
      console.log(`      job: ${short(await mustSend("POST", "/dev/support/sla/run", {}, "sla run"))}`);
    }
    const after = await body(`/support/tickets/${t.id}`);
    console.log(`      ${after.number}: ${after.levelLabel} · ${after.statusLabel} · ${after.history.map((h) => h.label).join(" → ")}`);
    if (after.level !== "ODEL_OFFICE" || !after.history.some((h) => h.action === "ESCALATED_AUTOMATICALLY")) throw new Error("the ticket did not move up on its own");
    const kept = await ticketBySubject(KEEP_SUBJECT);
    if (kept.level !== "COORDINATOR") throw new Error(`the ticket answered in time moved to ${kept.levelLabel}`);
    await p.goto(`${UNI}/staff/support/tickets/${t.id}`);
    await p.getByText(/Passed 48 hours|after 48 hours/).first().waitFor();
  });
  await step(p, "Everyone involved is told: the overdue email to Eseosa, Mrs Ade and the ODeL office (dev log)", async () => {
    // the time it moved up on its own (an earlier run may have done it)
    const moved = (await body(`/support/tickets/${(await ticketBySubject(CLOCK_SUBJECT)).id}`)).history.find((h) => h.action === "ESCALATED_AUTOMATICALLY");
    const since = moved ? Date.parse(moved.at) : ranAt;
    for (const to of [ESE.email, BISI.email, NGOZI.email]) {
      const mail = await waitEmail(to, since - 60_000, (e) => e.subject.includes(CLOCK_SUBJECT) || /48 hours|moved up/i.test(e.subject), { timeout: 90_000 });
      console.log(`      to ${to}: "${mail.subject}" · ${mail.status}`);
    }
  });
  // A student at a centre with no coordinator (QA 13.3): a test student at Test – Ibadan Study Centre, added and activated through the API.
  const KEMI = { key: "student:9901", matric: "WU/ODL/24/9901", name: "Kemi Test-Ibadan", email: "kemi.ibadan9901@wesley.test", password: DEFAULT_PW };
  await asStaff(ADMIN);
  await step(p, `Setup: ${KEMI.name} (${KEMI.matric}), a test student at ${TEST_CENTRE.name} (no coordinator), added if missing`, async () => {
    const found = (await body(`/students?q=${encodeURIComponent(KEMI.matric)}`)).items;
    if (found.length) return;
    await mustSend("POST", "/students", { surname: "Test-Ibadan", firstName: "Kemi", matricNumber: KEMI.matric, programmeCode: "BSC-CSC", level: 200, centreCode: TEST_CENTRE.code, email: KEMI.email, sendWelcome: false }, "add student");
  });
  await leave();
  await step(p, `${KEMI.name} activates her account (the code from the dev email log) and signs in`, async () => {
    await p.goto(`${UNI}/sign-in`);
    const status = (await apiSend(p, "POST", "/auth/student/activation/start", { login: KEMI.matric }));
    if (status.status === 200) {
      const mail = await waitEmail(KEMI.email, Date.now() - 60_000, (e) => /activation code/i.test(e.subject));
      const activationCode = (mail.body ?? "").match(/\b(\d{6})\b/)[1];
      const verified = await mustSend("POST", "/auth/student/activation/verify", { activationId: status.body.activationId, code: activationCode }, "verify");
      const token = verified.activationToken;
      await mustSend("POST", "/auth/student/activation/password", { activationToken: token, password: KEMI.password, confirmPassword: KEMI.password }, "password");
      await mustSend("POST", "/auth/student/activation/complete", { activationToken: token, acceptPrivacyNotice: true, privacyNoticeVersion: "2026-11" }, "complete");
      await leave().catch(() => {});
      await ctx.clearCookies();
    } else console.log(`      activation start: ${status.status} ${status.body?.error} (already active)`);
    await studentIn(KEMI);
  }, { allow: [409, 400] });
  await step(p, `${KEMI.name} raises a ticket → "sent to the ODeL office. ${TEST_CENTRE.name} has no coordinator yet."; the history says why`, async () => {
    const subject = "Test – Where is my study centre's timetable?";
    let t = await myTicketBySubject(subject);
    if (!t) {
      await p.goto(`${UNI}/help/tickets/new`);
      await expectText(/Your coordinator at Test – Ibadan Study Centre answers first|Your centre coordinator answers first/);
      await pickOption(p, "What is it about?", /Something else/);
      await p.getByLabel("Subject").fill(subject);
      await p.getByLabel("What happened?").fill("I cannot find the tutorial timetable for my centre (test: a centre with no coordinator).");
      await p.getByRole("button", { name: "Send ticket" }).click();
      await p.getByRole("heading", { name: "Ticket sent" }).waitFor();
      const line = await p.getByRole("status").first().innerText();
      console.log(`      ${line}`);
      if (!/sent to the ODeL office\. Test – Ibadan Study Centre has no coordinator yet/.test(line)) throw new Error(`the line reads "${line}"`);
      t = await myTicketBySubject(subject);
    }
    if (t.level !== "ODEL_OFFICE") throw new Error(`the ticket is at ${t.levelLabel}`);
    await p.goto(`${UNI}/help/tickets/${t.id}`);
    await expectText(/no coordinator/i);
  });
  await asStaff(MGMT);
  const main = await mainTicket();
  await step(p, "Management: the queue and a ticket read; no write buttons; You can read it but not change it.", async () => {
    await p.goto(`${UNI}/staff/support/tickets?level=ALL`);
    await p.getByRole("link", { name: new RegExp(TICKET_SUBJECT) }).first().waitFor();
    await p.goto(`${UNI}/staff/support/tickets/${main.id}`);
    await p.getByText("You can read it but not change it.").waitFor();
    for (const b of ["Move up", "Mark fixed", "Send back", "Send reply", "Add note"]) if (await p.getByRole("button", { name: b, exact: true }).count()) throw new Error(`${b} shows to management`);
  });
  await step(p, "Negative: management writes by address → 403 read_only (a note, a template, an article, a forum hide)", async () => {
    const tries = [
      ["POST", `/support/tickets/${main.id}/messages`, { body: "x", internal: true }],
      ["PUT", "/notifications/templates/forum.reply/EMAIL", { subject: "x", body: "x" }],
      ["POST", "/support/help/manage/articles", { title: "Test", body: "Test body text", category: "OTHER", audience: "EVERYONE" }],
    ];
    const out = [];
    for (const [m, path, b] of tries) {
      const r = await apiSend(p, m, path, b);
      out.push(`${m} ${path.split("/").slice(0, 4).join("/")} → ${r.status} ${r.body?.error}`);
      if (r.status !== 403 || r.body?.error !== "read_only") throw new Error(`${m} ${path} answered ${r.status} ${r.body?.error}`);
    }
    console.log(`      ${out.join(" | ")}`);
    await p.goto(`${UNI}/staff/templates/forum.reply`);
    await p.getByLabel("Email text").waitFor();
    if (await p.getByRole("button", { name: "Save" }).count()) throw new Error("Save shows to management");
  }, { allow: [403] });
  await asStaff(AFOLABI);
  await step(p, "The director reads the queue, the forum and the templates; no write buttons", async () => {
    await p.goto(`${UNI}/staff/support/tickets/${main.id}`);
    await p.getByText("You can read it but not change it.").waitFor();
    await p.goto(`${UNI}/staff/forum`);
    await p.getByRole("link", { name: /CSC 201/ }).first().waitFor();
  });
  await step(p, "Negative: another university's ids → We could not find that (a made-up id and a ticket of another university if the console shows one)", async () => {
    for (const path of ["/support/tickets/00000000-0000-4000-8000-000000000001", "/support/forums/threads/00000000-0000-4000-8000-000000000001", "/support/help/articles/00000000-0000-4000-8000-000000000001"]) {
      const r = await A(path);
      if (r.status !== 404) throw new Error(`${path} answered ${r.status}`);
    }
    if (OTHER_TICKET.id) {
      const r = await A(`/support/tickets/${OTHER_TICKET.id}`);
      console.log(`      another university's ticket ${OTHER_TICKET.number}: ${r.status}`);
      if (r.status !== 404) throw new Error(`another university's ticket answered ${r.status}`);
    } else console.log("      (no other university's ticket on the console queue)");
    await p.goto(`${UNI}/staff/support/tickets/00000000-0000-4000-8000-000000000001`);
    await expectText(/could not find that/i);
  }, { allow: [404] });
});

// ================================================================== Z · phones and tablets (QA 14)
await group("Z", "Phones (390×844) and tablets (768×1024): student help and tickets; staff queue, ticket, forum, groups, templates", async () => {
  await asStudent(STU);
  const t = await myTicketBySubject(TICKET_SUBJECT);
  const forum = await body(`/support/forums/courses/${await courseIdForStudent()}`);
  await phone();
  for (const [path, name] of [["/help", "Help"], ["/help/tickets", "My tickets"], [`/help/tickets/${t.id}`, "Her ticket"], ["/help/tickets/new", "Raise a ticket"], [`/forum/${forum.id}`, "CSC 201 forum"], ["/settings", "Settings"]])
    await step(p, `390×844 · Adeola · ${name}`, async () => { await p.goto(`${UNI}${path}`); await noSideways(p); });
  await step(p, "390×844 · the ticket's facts sit under the conversation; the reopen dialog fits", async () => {
    await p.goto(`${UNI}/help/tickets/${t.id}`);
    const conv = await p.getByRole("list", { name: "Conversation" }).boundingBox();
    const facts = await p.getByText("About this ticket").first().boundingBox();
    if (!conv || !facts || facts.y < conv.y) throw new Error("the facts are not under the conversation");
  });
  await desk();
  await asStaff(BISI);
  const main = await mainTicket();
  for (const [w, h] of [[390, 844], [768, 1024]]) {
    await p.setViewportSize({ width: w, height: h });
    for (const [path, name] of [["/staff/support/tickets?level=ALL", "Support tickets"], [`/staff/support/tickets/${main.id}`, "A ticket"], [`/staff/forum/${forum.id}`, "CSC 201 forum"], ["/staff/help", "Staff help"], ["/staff/settings", "Settings"]])
      await step(p, `${w}×${h} · Mrs Ade · ${name}`, async () => { await p.goto(`${UNI}${path}`); await noSideways(p); });
  }
  await desk();
  await asStaff(OJO);
  for (const [w, h] of [[390, 844], [768, 1024]]) {
    await p.setViewportSize({ width: w, height: h });
    for (const [path, name] of [["/staff/groups", "My groups"], ["/staff/groups/messages", "Sent messages"], [`/staff/forum/${forum.id}/reports`, "Reported posts"]])
      await step(p, `${w}×${h} · Mr Ojo · ${name}`, async () => { await p.goto(`${UNI}${path}`); await noSideways(p); });
  }
  await desk();
  await asStaff(ADMIN);
  for (const [w, h] of [[390, 844], [768, 1024]]) {
    await p.setViewportSize({ width: w, height: h });
    for (const [path, name] of [["/staff/templates", "Message templates"], ["/staff/templates/forum.reply", "Template editor"], ["/staff/support/articles", "Help articles"], ["/staff/forum/conduct", "Forum conduct"]])
      await step(p, `${w}×${h} · Mrs Adebayo · ${name}`, async () => { await p.goto(`${UNI}${path}`); await noSideways(p); });
  }
  await desk();
});

// ================================================================== K · clean up
await group("K", "Clean up: test tickets closed, the reporting store back to today, what stays on Wesley", async () => {
  await asStaff(ADMIN);
  await step(p, "The reporting store as it is today again (a normal dev refresh after the 15-days-on run)", async () => { await devRefresh(); });
  await step(p, "Test tickets still open are marked fixed by the level that has them (they close on their own after 7 days)", async () => {
    const list = (await body("/support/tickets?level=ALL&status=ACTIVE&size=100&q=Test")).items.filter((x) => x.subject.startsWith("Test –") && x.status !== "RESOLVED");
    for (const x of list) {
      if (x.level === "PROVIDER") { console.log(`      ${x.number} is with the platform team: left for the console`); continue; }
      const r = await apiSend(p, "POST", `/support/tickets/${x.id}/resolve`, { body: "Test ticket from the walkthrough: closing it." });
      console.log(`      ${x.number} ${x.subject}: ${r.status}`);
    }
  }, { allow: [403, 409] });
  await step(p, `The articles written in this run are deleted ("${NEW_ARTICLE}", "${STAFF_ARTICLE}"), so the next run's search has no answer again`, async () => {
    for (const title of [NEW_ARTICLE, STAFF_ARTICLE]) {
      const found = (await body(`/support/help/manage/articles?q=${encodeURIComponent(title)}&size=50`)).items.filter((a) => a.title === title);
      for (const a of found) await mustSend("DELETE", `/support/help/manage/articles/${a.id}`, null, "delete article");
    }
  });
  await step(p, "What stays: Adeola's ticket (reopened, with the platform team), the CSC 201 forum (rules, her question, Eseosa's hidden answers), the platform-wide article", async () => {
    const t = await mainTicket();
    console.log(`      ${t.number} ${t.levelLabel} · ${t.statusLabel}`);
  });
});


// ================================================================== end of groups
await browser.close();
const passed = results.filter((r) => r.ok).length;
console.log(`\nRun ${RUN}. ${passed} of ${results.length} steps passed.`);
process.exit(passed === results.length ? 0 : 1);
