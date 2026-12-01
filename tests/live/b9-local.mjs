// B9 (Support and community) journey against the LOCAL backend (gateway :9300) and this web app (next start, ODEL_API_URL=http://localhost:9300).
// A fresh university is set up through the API (like the backend's SupportJourneyTest): Akure coordinated by Mrs Bisi Ade, CSC 201
// taught by Dr Funmi Bello with Mr Dele Ojo as its Akure facilitator; Adeola, Musa and Funke at Akure registered; reporting's night
// run as if 15 days on (inactive students). Then the screens: Adeola's help search with no answer and her ticket with a screenshot →
// Mrs Ade's queue, a staff-only note, a question (clock paused), Adeola's answer, move up → the ODeL office assigns, changes the
// category, moves up → the platform team marks it fixed on the console → Adeola confirms with a rating and reopens it; another
// ticket closed 8 days ago cannot be reopened → the ODeL admin writes an article for the search with no answer and edits a template
// (unknown placeholder refused, preview, reset) → the CSC 201 forum: Adeola asks, Dr Bello replies, Musa's post is reported and
// Mr Ojo hides it → Mr Ojo messages his inactive students → Adeola turns off forum reply emails → management reads only.
// Run: WEB=localhost:3109 SHOTS=<folder> bun tests/live/b9-local.mjs  (reset the local provider first: scratchpad
// reset-provider-2fa.sh + reset-provider-password.sh)
// No secrets in this file: the provider's console password is made up per run; staff two-step secrets come from the API at set-up.
import { chromium } from "playwright";
import { createHmac, randomBytes } from "node:crypto";
import { mkdirSync } from "node:fs";

const GW = process.env.GW ?? "http://127.0.0.1:9300";
const WEB = process.env.WEB ?? "localhost:3000";
const NOTIFY = process.env.NOTIFY ?? "http://127.0.0.1:9303";
const INTERNAL_KEY = process.env.ODEL_INTERNAL_API_KEY ?? "dev-internal-key"; // the local dev default (same as the e2e tests)
const SHOTS = process.env.SHOTS ?? `${process.env.HOME}/Desktop/ODeL test screenshots/B9 web (${new Date().toISOString().slice(0, 10)})`;
mkdirSync(SHOTS, { recursive: true });
const run = Date.now().toString(36).slice(-5);
const slug = `wes-b9w-${run}`;
const HOST = `${slug}.${WEB}`;
const DOMAIN = `${slug}.edu.ng`;
const PASSWORD = "Odel123!"; // the dev convention for student passwords
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

// ---------------------------------------------------------------- a pretend browser for set-up (like e2e Browser.java)
function b32(s) {
  const a = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = 0, v = 0;
  const out = [];
  for (const c of s.replace(/\s|=/g, "").toUpperCase()) {
    v = (v << 5) | a.indexOf(c);
    bits += 5;
    if (bits >= 8) {
      out.push((v >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}
const usedCodes = new Set();
async function totp(secret) {
  for (;;) {
    const now = Math.floor(Date.now() / 30000);
    for (const step of [now, now - 1]) {
      const msg = Buffer.alloc(8);
      msg.writeBigUInt64BE(BigInt(step));
      const h = createHmac("sha1", b32(secret)).update(msg).digest();
      const o = h[h.length - 1] & 15;
      const c = String(((h.readUInt32BE(o) & 0x7fffffff) % 1_000_000)).padStart(6, "0");
      if (!usedCodes.has(secret + c)) {
        usedCodes.add(secret + c);
        return c;
      }
    }
    await new Promise((r) => setTimeout(r, 3000));
  }
}
class Api {
  constructor(host) {
    this.host = host;
    this.cookies = {};
  }
  async send(method, path, body, form) {
    if (method !== "GET" && !this.cookies["XSRF-TOKEN"]) await this.send("GET", "/api/v1/public/context");
    const headers = { "X-Odel-Host": this.host };
    if (Object.keys(this.cookies).length) headers.Cookie = Object.entries(this.cookies).map(([k, v]) => `${k}=${v}`).join("; ");
    if (this.cookies["XSRF-TOKEN"]) headers["X-XSRF-TOKEN"] = this.cookies["XSRF-TOKEN"];
    let payload;
    if (form) {
      headers["Content-Type"] = "application/x-www-form-urlencoded";
      payload = new URLSearchParams(form).toString();
    } else if (body !== undefined) {
      headers["Content-Type"] = "application/json";
      payload = JSON.stringify(body);
    }
    const r = await fetch(GW + path, { method, headers, body: payload, redirect: "manual" });
    for (const sc of r.headers.getSetCookie()) {
      const pair = sc.split(";")[0];
      const i = pair.indexOf("=");
      const k = pair.slice(0, i), v = pair.slice(i + 1);
      if (!v || /max-age=0/i.test(sc)) delete this.cookies[k];
      else this.cookies[k] = v;
    }
    const text = await r.text();
    let json = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {}
    return { status: r.status, json, text, location: r.headers.get("location") };
  }
  get = (p) => this.send("GET", p);
  post = (p, b) => this.send("POST", p, b ?? {});
  put = (p, b) => this.send("PUT", p, b);
}
function must(r, status, what) {
  if (r.status !== status) throw new Error(`${what}: ${r.status} ${r.text.slice(0, 400)}`);
  return r.json;
}
async function devEmails(to) {
  const r = await fetch(`${NOTIFY}/internal/dev/emails?to=${encodeURIComponent(to)}`, { headers: { "X-Internal-Key": INTERNAL_KEY } });
  return r.json();
}
const seen = new Set();
const keyOf = (e) => e.id ?? `${e.subject}|${e.created_at ?? e.createdAt ?? ""}`;
async function waitEmail(to, test, seconds = 60) {
  const until = Date.now() + seconds * 1000;
  while (Date.now() < until) {
    for (const e of await devEmails(to)) if (test(e) && !seen.has(keyOf(e))) {
      seen.add(keyOf(e));
      return e;
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`no email for ${to}`);
}
async function staffSignIn(email) {
  const b = new Api(HOST);
  const start = await b.get("/api/v1/auth/google/start?returnTo=/staff");
  const state = start.location.slice(start.location.indexOf("state=") + 6);
  const picked = await b.send("POST", "/api/v1/auth/dev/google", undefined, { state, email });
  const loc = new URL(picked.location);
  b.host = loc.host;
  await b.get(loc.pathname + loc.search);
  const stage = (await b.get("/api/v1/session")).json.stage;
  if (stage === "MFA_SETUP") {
    const secret = must(await b.post("/api/v1/auth/mfa/setup"), 200, "mfa setup").secret;
    must(await b.post("/api/v1/auth/mfa/setup/confirm", { code: await totp(secret) }), 200, "mfa confirm");
  }
  const s = (await b.get("/api/v1/session")).json;
  if (s.stage === "CHOOSE_ROLE" || s.stage === "ROLE_REQUIRED") await b.post("/api/v1/auth/role", { roleId: s.roles[0].id });
  return b;
}



// ---------------------------------------------------------------- set-up through the API

const today = new Date(Date.now() + 3600_000).toISOString().slice(0, 10);
const addDays = (d, n) => new Date(Date.parse(`${d}T12:00:00Z`) + n * 86400_000).toISOString().slice(0, 10);
const year = Number(today.slice(0, 4)) - (Number(today.slice(5, 7)) >= 8 ? 0 : 1);

log("provider sign-in");
const chuka = new Api(`console.${WEB}`);
{
  const email = "chuka.obi@odel.dev";
  for (const e of await devEmails(email)) seen.add(keyOf(e));
  const flow = must(await chuka.post("/api/v1/auth/console/password/start", { email }), 200, "password start").flowId;
  const mail = await waitEmail(email, (e) => /Your ODeL console code: \d{6}/.test(e.subject));
  const code = mail.subject.match(/(\d{6})/)[1];
  const token = must(await chuka.post("/api/v1/auth/console/password/verify", { flowId: flow, code }), 200, "password verify").token;
  const pw = `Run-${randomBytes(6).toString("hex")}-9`;
  must(await chuka.post("/api/v1/auth/console/password/complete", { token, password: pw, confirmPassword: pw, returnTo: "/" }), 200, "password complete");
  const secret = must(await chuka.post("/api/v1/auth/mfa/setup"), 200, "console mfa").secret;
  must(await chuka.post("/api/v1/auth/mfa/setup/confirm", { code: await totp(secret) }), 200, "console mfa confirm");
}
log("university", slug);
must(await chuka.post("/api/v1/platform/tenants", { name: `Wesley University (${slug})`, shortName: "Wesley ODeL", slug, googleDomain: DOMAIN, firstAdmin: { fullName: "Mrs Ngozi Adebayo", email: `ngozi.adebayo@${DOMAIN}` }, branding: { primaryColor: "#1A2368", accentColor: "#C27808" } }), 201, "tenant");
const API = {};
const signedIn = async (email) => (API[email] ??= await staffSignIn(email));
const ngozi = await signedIn(`ngozi.adebayo@${DOMAIN}`);
const id = (r, what) => must(r, 201, what).id;
const faculty = id(await ngozi.post("/api/v1/academic/faculties", { name: "Faculty of Science", code: "SCI" }), "faculty");
const dept = id(await ngozi.post("/api/v1/academic/departments", { facultyId: faculty, name: "Computer Science", code: "CSC" }), "dept");
const programme = id(await ngozi.post("/api/v1/academic/programmes", { departmentId: dept, name: "B.Sc. Computer Science", code: "BSC-CSC-ODL", degree: "B.Sc.", durationYears: 4, entryLevels: [100, 200] }), "programme");
const akure = id(await ngozi.post("/api/v1/academic/centres", { name: "Akure Study Centre", code: "AKR", address: "1 Oba Adesida Road", state: "Ondo", phone: "0803 412 7712" }), "akure");
id(await ngozi.post("/api/v1/academic/centres", { name: "Lagos (Ikeja) Study Centre", code: "LAG", address: "12 Allen Avenue", state: "Lagos", phone: "0803 555 0142" }), "lagos");
const CATALOGUE = [["CSC 201", "Data Structures", 3, "COMPULSORY"], ["CSC 203", "Computer Architecture", 3, "COMPULSORY"], ["GST 201", "Entrepreneurship", 2, "COMPULSORY"], ["CSC 205", "Discrete Mathematics", 2, "COMPULSORY"], ["STA 201", "Statistics for Computing", 3, "COMPULSORY"], ["CSC 209", "Web Technologies", 2, "ELECTIVE"], ["MTH 211", "Linear Algebra I", 3, "ELECTIVE"]];
const course = {};
for (const [code, title, units, kind] of CATALOGUE) course[code] = id(await ngozi.post("/api/v1/academic/courses", { code, title, units, level: 200, semester: 1, offeredTo: [{ programmeId: programme, kind }] }), code);
const sess = must(await ngozi.post("/api/v1/academic/sessions", { name: `${year}/${year + 1}`, makeActive: true, semesters: [{ number: 1, startsOn: addDays(today, -60), endsOn: addDays(today, 90), registration: { opensOn: addDays(today, -1), closesOn: addDays(today, 5), lateClosesOn: addDays(today, 10) } }, { number: 2, startsOn: addDays(today, 100), endsOn: addDays(today, 220) }] }), 201, "session");
const semesterId = sess.semesters[0].id;
const EM = (n) => `${n}@${DOMAIN}`;
const person = async (fullName, email, roles) => id(await ngozi.post("/api/v1/people", { fullName, email, roles }), fullName);
const adeId = await person("Mrs Bisi Ade", EM("bisi.ade"), [{ role: "CENTRE_COORDINATOR", scopeType: "CENTRE", scopeId: akure }]);
must(await ngozi.put(`/api/v1/academic/staffing/centres/${akure}`, { coordinatorId: adeId, notify: false }), 200, "coordinator");
const belloId = await person("Dr Funmi Bello", EM("funmi.bello"), [{ role: "LECTURER", scopeType: "COURSE", scopeId: course["CSC 201"] }]);
const ojoId = await person("Mr Dele Ojo", EM("dele.ojo"), [{ role: "FACILITATOR", scopeType: "COURSE", scopeId: course["CSC 201"] }]);
await person("Dr Ronke Afolabi", EM("ronke.afolabi"), [{ role: "ODEL_DIRECTOR", scopeType: "UNIVERSITY" }]);
await person("Prof. Bayo Adebayo", EM("bayo.adebayo"), [{ role: "MANAGEMENT", scopeType: "UNIVERSITY" }]);
must(await ngozi.put(`/api/v1/academic/staffing/courses/${course["CSC 201"]}`, { lecturerId: belloId, facilitators: [{ centreId: akure, userId: ojoId }], notify: false }), 200, "staffing CSC 201");

log("students");
const STUDENTS = [
  ["adeola", "Okafor", "Adeola", "WU/ODL/24/0153", "AKR"],
  ["musa", "Ali", "Musa", "WU/ODL/24/0217", "AKR"],
  ["funke", "Ade", "Funke", "WU/ODL/24/0071", "AKR"],
];
const sid = {};
const studentApi = {};
for (const [key, surname, first, matric, centre] of STUDENTS) {
  const mail = `${key}@students-${run}.test`;
  sid[key] = id(await ngozi.post("/api/v1/students", { surname, firstName: first, matricNumber: matric, programmeCode: "BSC-CSC-ODL", level: 200, centreCode: centre, email: mail, sendWelcome: false }), matric);
  const b = new Api(HOST);
  const act = must(await b.post("/api/v1/auth/student/activation/start", { login: matric }), 200, "activation").activationId;
  const e = await waitEmail(mail, (x) => /activation code/.test(x.subject));
  const code = e.body.match(/\b(\d{6})\b/)[1];
  const t = must(await b.post("/api/v1/auth/student/activation/verify", { activationId: act, code }), 200, "verify").activationToken;
  must(await b.post("/api/v1/auth/student/activation/password", { activationToken: t, password: PASSWORD, confirmPassword: PASSWORD }), 204, "password");
  must(await b.post("/api/v1/auth/student/activation/complete", { activationToken: t, acceptPrivacyNotice: true, privacyNoticeVersion: "2026-11" }), 200, "complete");
  must(await ngozi.put("/api/v1/dev/registration/fee-status", { studentId: sid[key], semesterId, status: "PAID" }), 204, "reg fee");
  must(await b.post("/api/v1/registration/me/submit", { electiveIds: [course["CSC 209"], course["MTH 211"]], confirm: true }), 201, `register ${key}`);
  studentApi[key] = b;
}
log("reporting: the night run as if 15 days on (everyone quiet since is inactive)");
for (let i = 0; i < 60; i++) {
  const r = await ngozi.post("/api/v1/dev/reporting/refresh", { nightly: true, at: new Date(Date.now() + 15 * 86400_000).toISOString() });
  if (r.status === 200) break;
  if (r.status !== 409) throw new Error(`refresh ${r.status} ${r.text.slice(0, 200)}`);
  await new Promise((res) => setTimeout(res, 1000));
}
log("Musa's post with the assignment answers (Funke reports it)");
const forum = must(await studentApi.musa.get(`/api/v1/support/forums/courses/${course["CSC 201"]}`), 200, "forum");
const musaThread = must(await studentApi.musa.post(`/api/v1/support/forums/${forum.id}/threads`, { title: "Assignment 1 full answers", body: "Here are all the answers for Assignment 1, copy them before Monday.", week: 4 }), 201, "musa thread");
const musaPage = must(await studentApi.musa.get(`/api/v1/support/forums/threads/${musaThread.id}`), 200, "musa page");
must(await studentApi.funke.post(`/api/v1/support/forums/posts/${musaPage.posts[0].id}/report`, { reason: "Shares assignment answers" }), 200, "funke report");

// ---------------------------------------------------------------- the screens
const browser = await chromium.launch({ headless: process.env.HEADED ? false : true });
const PAGES = [];
const failShots = async () => {
  for (const [i, p] of PAGES.entries()) await p.screenshot({ path: `${SHOTS}/zz-failed-${i}.png`, fullPage: true }).catch(() => undefined);
};
const pageOf = {};
async function as(email) {
  if (pageOf[email]) return pageOf[email];
  const b = await signedIn(email);
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.addCookies(Object.entries(b.cookies).map(([name, value]) => ({ name, value, domain: HOST.split(":")[0], path: "/" })));
  const p = await ctx.newPage();
  PAGES.push(p);
  pageOf[email] = p;
  return p;
}
const url = (p) => `http://${HOST}${p}`;
let n = 0;
async function shot(page, name, phone = false) {
  n += 1;
  const tag = String(n).padStart(2, "0");
  const size = phone ? { width: 390, height: 844 } : { width: 1440, height: 900 };
  await page.setViewportSize(size);
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${SHOTS}/${tag} ${name} (${size.width}x${size.height}).png`, fullPage: true });
  log("shot", tag, name);
}
async function student(matric) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const st = await ctx.newPage();
  PAGES.push(st);
  await st.goto(url("/sign-in"));
  await st.getByLabel(/Matric number or email/).fill(matric);
  await st.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await st.getByRole("button", { name: /^Sign in/ }).click();
  await st.waitForURL((u) => !u.pathname.startsWith("/sign-in"));
  return st;
}
/** Picks an option of one of our dropdowns by its visible text. */
async function pick(page, label, text) {
  await page.getByLabel(label, { exact: true }).click();
  await page.getByRole("listbox").getByRole("option", { name: text }).first().click();
}
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");

async function main() {
  // H-01 / E-49 / H-04 / H-05 Adeola on her phone
  const adeola = await student("WU/ODL/24/0153");
  await adeola.goto(url("/help"));
  await adeola.getByRole("heading", { name: "Help", level: 1 }).waitFor();
  const box = adeola.getByRole("searchbox", { name: "Search help articles" });
  await box.fill("scholarship grant");
  await adeola.getByRole("heading", { name: "No answer for “scholarship grant”" }).waitFor();
  await box.press("Enter");
  await shot(adeola, "H-01 E-49 help search with no answer", true);
  await adeola.locator("section").filter({ hasText: "No answer for" }).getByRole("link", { name: "Raise a ticket" }).click();
  await pick(adeola, "What is it about?", "Videos and course materials");
  await pick(adeola, "Which course? (optional)", /CSC 201/);
  await adeola.getByLabel("Subject").fill("Videos will not play since the update");
  await adeola.getByLabel("What happened?").fill("Since the update, every CSC 201 video stops at 0:03 on my Tecno Spark 10.");
  await adeola.getByLabel("Choose files to attach").setInputFiles({ name: "video-error.png", mimeType: "image/png", buffer: PNG });
  await adeola.getByText("video-error.png").waitFor();
  await shot(adeola, "H-04 raise a ticket with a screenshot", true);
  await adeola.getByRole("button", { name: "Send ticket" }).click();
  await adeola.getByRole("heading", { name: "Ticket sent" }).waitFor();
  log("sent:", await adeola.getByRole("status").first().textContent());
  await shot(adeola, "H-05 ticket sent", true);
  await adeola.getByRole("link", { name: "Open the ticket" }).click();
  await adeola.getByRole("heading", { name: "Videos will not play since the update" }).waitFor();
  const ticketId = adeola.url().split("/").pop();

  // TQ-01 / TQ-02 Mrs Ade
  const bisi = await as(EM("bisi.ade"));
  await bisi.goto(url("/staff/support/tickets"));
  await bisi.getByRole("link", { name: /Videos will not play/ }).waitFor();
  await shot(bisi, "TQ-01 Akure ticket queue");
  await bisi.getByRole("link", { name: /Videos will not play/ }).click();
  await bisi.getByRole("radio", { name: "Staff-only note" }).click();
  await bisi.getByLabel("Note (only staff see it)").fill("Two other students at Akure have the same problem.");
  await bisi.getByRole("button", { name: "Add note" }).click();
  await bisi.getByText(/Note added/).first().waitFor();
  await bisi.getByRole("radio", { name: "Ask a question" }).click();
  await bisi.getByLabel("Your question").fill("Which app version do you see under More → About? And does it happen on Wi-Fi too?");
  await bisi.getByRole("button", { name: "Send question" }).click();
  await bisi.getByText(/Paused/).first().waitFor();
  await shot(bisi, "TQ-02 ticket with a staff note and a question (clock paused)");

  // E-51 Adeola answers
  await adeola.goto(url(`/help/tickets/${ticketId}`));
  await adeola.getByText("We need your answer").waitFor();
  if (await adeola.getByText("Two other students at Akure").count()) throw new Error("the student sees a staff-only note");
  await shot(adeola, "E-51 a question waiting for her answer", true);
  await adeola.getByLabel("Message").fill("It says 1.4.2. Same problem on the centre Wi-Fi.");
  await adeola.getByRole("button", { name: "Send", exact: true }).click();
  await adeola.getByText("Reply sent").first().waitFor();

  // TQ-02b move up
  await bisi.reload();
  await bisi.getByRole("button", { name: "Move up" }).click();
  await bisi.getByRole("dialog").getByLabel(/What you have tried/).fill("Cleared the app cache with her; still failing.");
  await bisi.getByRole("dialog").getByRole("button", { name: "Move up" }).click();
  await bisi.getByText("This ticket is with the ODeL office now").waitFor();
  await shot(bisi, "TQ-02c moved up, centre view (note still allowed)");

  // TQ-03 / TQ-04 the ODeL office
  const office = await as(`ngozi.adebayo@${DOMAIN}`);
  await office.goto(url("/staff/support/tickets"));
  await office.getByRole("link", { name: /Videos will not play/ }).waitFor();
  await shot(office, "TQ-03 ODeL office queue");
  await office.getByRole("link", { name: /Videos will not play/ }).click();
  await pick(office, "Category", "The app is not working");
  await office.getByText(/Category changed/).first().waitFor();
  await office.getByLabel("Assigned to", { exact: true }).click();
  const opts = await office.getByRole("listbox").getByRole("option").allTextContents();
  log("assign options", opts.join(" | "));
  await office.getByRole("listbox").getByRole("option").nth(1).click();
  await office.waitForTimeout(800);
  log("assign toast", await office.getByRole("status").first().textContent().catch(() => "-"));
  await shot(office, "TQ-04d assigned, category changed");
  await office.getByRole("button", { name: "Move up" }).click();
  await office.getByRole("dialog").getByRole("button", { name: "Move up" }).click();
  await office.getByText("This ticket is with the platform team now").waitFor();

  // TQ-05 / TQ-06 / TQ-06b the platform team on the console
  const cctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await cctx.addCookies(Object.entries(chuka.cookies).map(([name, value]) => ({ name, value, domain: `console.${WEB}`.split(":")[0], path: "/" })));
  const con = await cctx.newPage();
  PAGES.push(con);
  await con.goto(`http://console.${WEB}/support/tickets`);
  await con.getByRole("heading", { name: "Platform tickets" }).waitFor();
  // the queue holds every university's tickets (earlier runs too): this run's row names its university
  const mine = con.getByRole("row", { name: new RegExp(slug) }).getByRole("link", { name: /Videos will not play/ });
  await mine.first().waitFor();
  await shot(con, "TQ-05 platform queue");
  await mine.first().click();
  await con.getByText("It says 1.4.2. Same problem on the centre Wi-Fi.").first().waitFor();
  await shot(con, "TQ-06 platform ticket with the whole conversation");
  await con.getByRole("button", { name: "Mark fixed" }).click();
  await con.getByRole("dialog").getByLabel("Your answer").fill("Found it: version 1.4.2 could not read the new video format. Update to 1.4.3 from the store.");
  await con.getByRole("dialog").getByRole("button", { name: "Mark fixed" }).click();
  await con.getByText(/marked fixed/i).first().waitFor();
  await shot(con, "TQ-06b marked fixed");

  // H-08 / H-08b / E-52
  await adeola.goto(url(`/help/tickets/${ticketId}`));
  await adeola.getByText("The platform team says it is fixed").waitFor();
  await shot(adeola, "H-08 is it fixed", true);
  await adeola.getByRole("button", { name: "Yes, it is fixed" }).click();
  await adeola.getByRole("button", { name: "Very good" }).click();
  await shot(adeola, "H-08b rating", true);
  await adeola.getByRole("dialog").getByRole("button", { name: "Close the ticket" }).click();
  await adeola.getByText(/rated the help/).first().waitFor();
  await adeola.getByRole("button", { name: "Reopen" }).click();
  await adeola.getByLabel("Tell us what happens now").fill("Updated to 1.4.3. The video starts but has no sound.");
  await adeola.getByRole("dialog").getByRole("button", { name: "Reopen" }).click();
  await adeola.getByText(/Reopened|reopened/).first().waitFor();
  await shot(adeola, "E-52 reopened", true);

  // E-53 a ticket closed 8 days ago
  const old = must(await studentApi.adeola.post("/api/v1/support/my/tickets", { category: "PAYMENTS", subject: "Payment not showing", body: "I paid the platform fee (reference WU-PF-88213) but the app still says Not paid." }), 201, "second ticket");
  must(await (await signedIn(EM("bisi.ade"))).post(`/api/v1/support/tickets/${old.id}/resolve`, { body: "The bank confirmed it overnight. It now shows as Paid." }), 200, "resolve old");
  must(await studentApi.adeola.post(`/api/v1/support/my/tickets/${old.id}/close`, { rating: 5 }), 200, "close old");
  must(await ngozi.post(`/api/v1/dev/support/tickets/${old.id}/closed-days-ago`, { days: 8 }), 200, "closed 8 days ago");
  await adeola.goto(url(`/help/tickets/${old.id}`));
  await adeola.getByText(/more than 7 days ago/).first().waitFor();
  await shot(adeola, "E-53 closed more than 7 days ago", true);
  await adeola.goto(url("/help/tickets"));
  await shot(adeola, "H-06 my tickets", true);

  // FQ-01 / FQ-02b the ODeL admin
  await office.goto(url("/staff/support/articles?tab=no-answer"));
  await office.getByRole("rowheader", { name: "“scholarship grant”" }).waitFor();
  await shot(office, "FQ-01 searches with no answer");
  await office.getByRole("row", { name: /scholarship grant/ }).getByRole("link", { name: "Write an article" }).click();
  const art = office.getByRole("dialog", { name: "New article" });
  await art.getByLabel("Title").fill("Scholarships and grants");
  await art.getByLabel("Article").fill("1. Open Payments.\n2. Choose Scholarships.\n3. Upload your award letter.\n4. The ODeL office answers within 5 working days.");
  await art.getByLabel("Category", { exact: true }).click();
  await office.getByRole("listbox").getByRole("option", { name: "Fees and payments" }).click();
  await shot(office, "FQ-02b new article from a search");
  await art.getByRole("button", { name: "Publish" }).click();
  await office.getByRole("button", { name: "Scholarships and grants" }).waitFor();
  await shot(office, "FQ-01 help articles");
  await adeola.goto(url("/help"));
  await adeola.getByRole("searchbox", { name: "Search help articles" }).fill("scholarship grant");
  await adeola.getByRole("link", { name: /Scholarships and grants/ }).waitFor();
  await adeola.getByRole("link", { name: /Scholarships and grants/ }).click();
  await adeola.getByRole("button", { name: "Yes" }).click();
  await adeola.getByText("Thanks for telling us.").waitFor();
  await shot(adeola, "H-03 article, was this helpful", true);

  // NT-01 / NT-02
  await office.goto(url("/staff/templates"));
  await office.getByRole("searchbox", { name: "Search templates" }).fill("forum");
  await office.waitForURL(/q=forum/);
  await shot(office, "NT-01 message templates");
  await office.getByRole("link", { name: /Forum · reply|Forum reply/ }).first().click();
  const tb = office.getByLabel("Email text");
  await tb.waitFor();
  const original = await tb.inputValue();
  await tb.fill(`${original}\nYour matric number: {{matric}}`);
  await office.getByRole("button", { name: "Save" }).click();
  await office.getByText(/is not available in this message/).first().waitFor();
  await shot(office, "NT-02 unknown placeholder refused");
  await tb.fill(`${original}\nThe forum rules are pinned at the top.`);
  await office.getByRole("button", { name: "Preview" }).click();
  await office.getByText("Preview with sample data").waitFor();
  await office.waitForTimeout(800);
  await office.getByRole("button", { name: "Save" }).click();
  await office.getByText(/saved/).first().waitFor();
  await shot(office, "NT-02 saved with preview");
  await office.getByRole("button", { name: "Reset to default" }).click();
  await office.getByRole("dialog").getByRole("button", { name: "Reset" }).click();
  await office.getByText("Back to the default").waitFor();

  // F-01 / F-03 the course forum (her course page's Forum tab)
  const offerings = await adeola.evaluate(async () => (await fetch("/api/v1/content/me/offerings")).json());
  const csc = (offerings.items ?? []).find((o) => (o.course?.code ?? o.course) === "CSC 201");
  log("CSC 201 offering", csc?.offeringId ?? csc?.id ?? "none");
  await adeola.goto(url(csc ? `/courses/${csc.offeringId ?? csc.id}?tab=forum` : `/forum/${forum.id}`));
  await adeola.getByRole("link", { name: /Assignment 1 full answers/ }).waitFor();
  await shot(adeola, "F-01 CSC 201 forum on the course page", true);
  await adeola.getByRole("button", { name: "Ask a question" }).click();
  const ask = adeola.getByRole("dialog");
  await ask.getByLabel("Your question in one line").fill("How do I reverse a linked list in place?");
  await ask.getByLabel("Details").fill("Week 5's example builds a new list. Can it be done without one?");
  await shot(adeola, "F-03 ask a question", true);
  await ask.getByRole("button", { name: "Post" }).click();
  await adeola.getByRole("heading", { name: "How do I reverse a linked list in place?" }).waitFor();
  const threadPath = new URL(adeola.url()).pathname;
  // FM-03 Dr Bello replies
  const bello = await as(EM("funmi.bello"));
  await bello.goto(url(threadPath.replace("/forum/threads/", "/staff/forum/threads/")));
  await bello.getByLabel("Reply").fill("Yes: keep three pointers, prev, current and next, and turn each link around as you walk.");
  await bello.getByRole("button", { name: "Post reply" }).click();
  await bello.getByText("Reply posted").first().waitFor();
  await shot(bello, "FM-03 Dr Bello replies");
  await adeola.goto(url(threadPath));
  await adeola.getByText(/turn each link around/).first().waitFor();
  await shot(adeola, "F-02 thread with the lecturer's reply", true);
  // F-04 Adeola reports Musa's post
  await adeola.goto(url(`/forum/threads/${musaThread.id}`));
  await adeola.getByRole("button", { name: "Report" }).click();
  await adeola.getByRole("dialog").getByLabel("Why? (optional)").fill("Shares assignment answers");
  await adeola.getByRole("dialog").getByRole("button", { name: "Report" }).click();
  await adeola.getByText("You reported this post").waitFor();
  await shot(adeola, "F-04 post reported", true);
  // FM-01 / FM-02 Mr Ojo hides it
  const ojo = await as(EM("dele.ojo"));
  await ojo.goto(url(`/staff/forum/${forum.id}/reports`));
  await ojo.getByText("Here are all the answers for Assignment 1").first().waitFor();
  await shot(ojo, "FM-01 reported posts");
  await ojo.getByRole("button", { name: "Hide" }).click();
  await ojo.getByRole("dialog").getByRole("button", { name: "Hide post" }).click();
  await ojo.getByText(/Post hidden/).first().waitFor();
  await shot(ojo, "FM-02 post hidden");
  await adeola.goto(url(`/forum/${forum.id}`));
  await adeola.getByRole("link", { name: /How do I reverse a linked list/ }).waitFor();
  if (await adeola.getByRole("link", { name: /Assignment 1 full answers/ }).count()) throw new Error("a hidden post is still shown to students");
  const other = await adeola.evaluate(async (c) => (await fetch(`/api/v1/support/forums/courses/${c}`)).status, course["CSC 203"]);
  log("forum of CSC 203 (registered)", other);
  // FM-04
  await office.goto(url("/staff/forum/conduct"));
  await office.getByRole("rowheader", { name: "Musa Ali" }).first().waitFor();
  await shot(office, "FM-04 forum conduct");

  // FG-01 / FG-02 / FG-03 / FG-03b Mr Ojo's group
  await ojo.goto(url("/staff/groups"));
  await ojo.getByText(/CSC 201 · Akure Study Centre/).waitFor();
  await shot(ojo, "FG-01 my groups");
  await ojo.goto(url(`/staff/groups/${course["CSC 201"]}/${akure}?activity=INACTIVE`));
  await ojo.getByRole("heading", { name: /CSC 201 · Akure/ }).waitFor();
  await shot(ojo, "FG-02 inactive students");
  const msgBtn = ojo.getByRole("button", { name: /^Message the \d+ inactive$/ });
  if (await msgBtn.count()) {
    await msgBtn.click();
    const d = ojo.getByRole("dialog");
    await d.getByLabel("Message").fill("We have not seen you in CSC 201 for two weeks. Week 5 is open and Thursday's class is recorded.");
    await shot(ojo, "FG-03 message the inactive students");
    await d.getByRole("button", { name: "Send" }).click();
    await ojo.getByText(/Message sent to/).first().waitFor();
    await ojo.getByRole("link", { name: "See delivery" }).click();
    await ojo.getByRole("table", { name: "Delivery per student" }).waitFor();
    await shot(ojo, "FG-03b delivery");
  } else log("no inactive students to message (activity not known?)", await ojo.locator("main").innerText().then((t) => t.slice(0, 300)));
  await ojo.goto(url("/staff/groups/messages"));
  await shot(ojo, "FG-04 sent messages");

  // N-01 Adeola's settings
  await adeola.goto(url("/settings"));
  await adeola.getByRole("switch", { name: "Email for Forum replies" }).click();
  await adeola.getByText(/emails are off/).first().waitFor();
  await shot(adeola, "N-01 forum reply emails off", true);
  const refused = await adeola.evaluate(async () => {
    const x = document.cookie.match(/XSRF-TOKEN=([^;]+)/)?.[1] ?? "";
    const r = await fetch("/api/v1/notifications/preferences", { method: "PUT", headers: { "content-type": "application/json", "x-xsrf-token": decodeURIComponent(x) }, body: JSON.stringify({ category: "PAYMENTS", email: false }) });
    return { status: r.status, body: await r.json() };
  });
  log("payments email off", refused.status, refused.body.error);

  // management reads
  const mg = await as(EM("bayo.adebayo"));
  await mg.goto(url(`/staff/support/tickets/${ticketId}`));
  await mg.getByText("You can read it but not change it.").waitFor();
  await shot(mg, "management read-only ticket");
  const mgApi = await signedIn(EM("bayo.adebayo"));
  const w = await mgApi.post(`/api/v1/support/tickets/${ticketId}/messages`, { body: "x", internal: true });
  log("management write", w.status, w.json?.error);
  if (w.status !== 403) throw new Error("management could write");
  log("done", SHOTS);
}
try {
  await main();
} catch (e) {
  console.error(e);
  await failShots();
  process.exitCode = 1;
}
await browser.close();
