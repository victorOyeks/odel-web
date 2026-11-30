// B11 (Close the semester, start the next) journey against the LOCAL backend (gateway :9300) and this web app (next start,
// ODEL_API_URL=http://localhost:9300). A fresh university is set up through the API like the backend's SemesterCloseJourneyTest:
// B.Sc. and a two-year Diploma, CSC 201 / STA 201 (1st), CSC 202 (2nd), CSC 301 (300L, no lecturer next session); Adeola, Tola
// (B.Sc.), Tunde (Diploma 200L, final level) and Kemi registered and paid, Kemi's payment then reversed; results go straight to the
// director (settings) and are typed by Dr Bello. Then the screens in Chromium: Sessions & semesters → the close page blocked by
// STA 201 → it is published → Check again → close with the confirm → already closed → Dr Bello's read-only notice → open the 2nd
// semester (fee read-only) → Adeola's semester card and archived courses → Kemi's earlier fee → management read-only → the 2nd
// closes → Adeola's registration closed → the wizard (dates, copy review, promotion with search, confirm) → undo, apply again,
// expired → Tunde's congratulations and registration.
// Run: ODEL_INTERNAL_API_KEY=<local dev key> WEB=localhost:3011 SHOTS=<folder> bun tests/live/b11-local.mjs
// (reset the local provider first: scratchpad reset-provider-2fa.sh + reset-provider-password.sh)
// No secrets in this file: the provider's console password is made up per run; staff two-step secrets come from the API at set-up.
import { chromium } from "playwright";
import { createHmac, randomBytes } from "node:crypto";
import { mkdirSync } from "node:fs";

const GW = process.env.GW ?? "http://127.0.0.1:9300";
const WEB = process.env.WEB ?? "localhost:3000";
const NOTIFY = process.env.NOTIFY ?? "http://127.0.0.1:9303";
const INTERNAL_KEY = process.env.ODEL_INTERNAL_API_KEY;
if (!INTERNAL_KEY) throw new Error("Set ODEL_INTERNAL_API_KEY to the local stack's internal key (it reads the dev emails).");
const SHOTS = process.env.SHOTS ?? `${process.env.HOME}/Desktop/ODeL test screenshots/B11 web (${new Date().toISOString().slice(0, 10)})`;
mkdirSync(SHOTS, { recursive: true });
const run = Date.now().toString(36).slice(-5);
const slug = `wes-b11w-${run}`;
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

// ---------------------------------------------------------------- set-up through the API (as SemesterCloseJourneyTest)
const today = new Date(Date.now() + 3600_000).toISOString().slice(0, 10);
const addDays = (d, n) => new Date(Date.parse(`${d}T12:00:00Z`) + n * 86400_000).toISOString().slice(0, 10);
const year = Number(today.slice(0, 4)) - (Number(today.slice(5, 7)) >= 8 ? 0 : 1);
const sessionName = `${year}/${year + 1}`;
const nextName = `${year + 1}/${year + 2}`;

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
const EM = (n) => `${n}@${DOMAIN}`;
const ngozi = await signedIn(EM("ngozi.adebayo"));
const id = (r, what) => must(r, 201, what).id;
const faculty = id(await ngozi.post("/api/v1/academic/faculties", { name: "Faculty of Science", code: "SCI" }), "faculty");
const dept = id(await ngozi.post("/api/v1/academic/departments", { facultyId: faculty, name: "Computer Science", code: "CSC" }), "dept");
const bsc = id(await ngozi.post("/api/v1/academic/programmes", { departmentId: dept, name: "B.Sc. Computer Science", code: "BSC-CSC-ODL", degree: "B.Sc.", durationYears: 4, entryLevels: [100, 200], minUnitsToGraduate: 150 }), "bsc");
const dip = id(await ngozi.post("/api/v1/academic/programmes", { departmentId: dept, name: "Diploma in Computer Science", code: "DIP-CSC-ODL", degree: "Diploma", durationYears: 2, entryLevels: [100] }), "diploma");
const akure = id(await ngozi.post("/api/v1/academic/centres", { name: "Akure Study Centre", code: "AKR", address: "1 Oba Adesida Road", state: "Ondo", phone: "0803 555 0117" }), "akure");
const course = {};
for (const [code, title, level, semester] of [["CSC 201", "Data Structures", 200, 1], ["STA 201", "Statistics for Computing", 200, 1], ["CSC 202", "Operating Systems", 200, 2], ["CSC 301", "Software Engineering", 300, 1]]) {
  const offeredTo = [{ programmeId: bsc, kind: "COMPULSORY" }];
  if (level === 200) offeredTo.push({ programmeId: dip, kind: "COMPULSORY" });
  course[code] = id(await ngozi.post("/api/v1/academic/courses", { code, title, units: 3, level, semester, offeredTo }), code);
}
const sess = must(await ngozi.post("/api/v1/academic/sessions", { name: sessionName, makeActive: true, semesters: [{ number: 1, startsOn: addDays(today, -100), endsOn: addDays(today, 30), registration: { opensOn: addDays(today, -1), closesOn: addDays(today, 5) } }, { number: 2, startsOn: addDays(today, 40), endsOn: addDays(today, 160) }] }), 201, "session");
const first = sess.semesters[0].id;
const second = sess.semesters[1].id;
const person = async (fullName, email, role, scopeType, scopeId) => id(await ngozi.post("/api/v1/people", { fullName, email, roles: [{ role, scopeType, ...(scopeId ? { scopeId } : {}) }] }), fullName);
const belloId = await person("Dr Funmi Bello", EM("funmi.bello"), "LECTURER", "DEPARTMENT", dept);
await person("Dr Ronke Afolabi", EM("ronke.afolabi"), "ODEL_DIRECTOR", "UNIVERSITY");
await person("Prof. Bayo Adebayo", EM("bayo.adebayo"), "MANAGEMENT", "UNIVERSITY");
await person("Mrs Bisi Ade", EM("bisi.ade"), "CENTRE_COORDINATOR", "CENTRE", akure);
for (const code of ["CSC 201", "STA 201", "CSC 202"]) must(await ngozi.put(`/api/v1/academic/staffing/courses/${course[code]}`, { lecturerId: belloId, notify: false }), 200, `staffing ${code}`);
const bello = await signedIn(EM("funmi.bello"));
const director = await signedIn(EM("ronke.afolabi"));
must(await ngozi.put("/api/v1/results/settings", { steps: ["DIRECTOR"] }), 200, "results steps");
must(await ngozi.put("/api/v1/registration/rules", { levels: [{ level: 200, minUnits: 3, maxUnits: 24, maxElectives: 3 }, { level: 300, minUnits: 3, maxUnits: 24, maxElectives: 3 }] }), 200, "reg rules");

log("students");
const STUDENTS = [
  ["adeola", "Okafor", "Adeola", "WU/ODL/24/0153", "BSC-CSC-ODL"],
  ["tola", "Bakare", "Tola", "WU/ODL/24/0220", "BSC-CSC-ODL"],
  ["tunde", "Bello", "Tunde", "WU/ODL/23/0099", "DIP-CSC-ODL"],
  ["kemi", "Ade", "Kemi", "WU/ODL/24/0301", "BSC-CSC-ODL"],
];
const sid = {};
const matric = {};
const studentApi = {};
const fee = async (key, semesterId, status) => must(await ngozi.put("/api/v1/dev/registration/fee-status", { studentId: sid[key], semesterId, status }), 204, `fee ${key}`);
const register = async (key) => must(await studentApi[key].post("/api/v1/registration/me/submit", { electiveIds: [], confirm: true }), 201, `register ${key}`);
for (const [key, surname, firstName, m, programmeCode] of STUDENTS) {
  const mail = `${key}@students-${run}.test`;
  matric[key] = m;
  sid[key] = id(await ngozi.post("/api/v1/students", { surname, firstName, matricNumber: m, programmeCode, level: 200, centreCode: "AKR", email: mail, sendWelcome: false }), m);
  const b = new Api(HOST);
  const act = must(await b.post("/api/v1/auth/student/activation/start", { login: m }), 200, "activation").activationId;
  const e = await waitEmail(mail, (x) => /activation code/.test(x.subject));
  const code = e.body.match(/\b(\d{6})\b/)[1];
  const t = must(await b.post("/api/v1/auth/student/activation/verify", { activationId: act, code }), 200, "verify").activationToken;
  must(await b.post("/api/v1/auth/student/activation/password", { activationToken: t, password: PASSWORD, confirmPassword: PASSWORD }), 204, "password");
  must(await b.post("/api/v1/auth/student/activation/complete", { activationToken: t, acceptPrivacyNotice: true, privacyNoticeVersion: "2026-11" }), 200, "complete");
  studentApi[key] = b;
  await fee(key, first, "PAID");
  await register(key);
}
await fee("kemi", first, "NOT_PAID"); // Kemi's payment is reversed after she registered

/** Dr Bello types coursework and exam (or marks it Incomplete), submits; the director approves and publishes. */
async function publish(semesterId, code, scores) {
  const sheets = must(await ngozi.get(`/api/v1/results/sheets?semesterId=${semesterId}`), 200, "sheets").items;
  const sheet = sheets.find((s) => s.course.code === code).id;
  for (const [key, [ca, exam]] of Object.entries(scores)) {
    must(await bello.put(`/api/v1/results/sheets/${sheet}/rows/${sid[key]}`, exam >= 0 ? { ca, exam } : { ca }), 200, `row ${code} ${key}`);
    if (exam < 0) must(await bello.put(`/api/v1/results/sheets/${sheet}/rows/${sid[key]}`, { decision: "INCOMPLETE" }), 200, "incomplete");
  }
  must(await bello.post(`/api/v1/results/sheets/${sheet}/submit`, { confirm: true }), 200, `submit ${code}`);
  must(await director.post(`/api/v1/results/sheets/${sheet}/approve`, {}), 200, `approve ${code}`);
  must(await director.post("/api/v1/results/publish", { semesterId, when: "NOW", confirm: true }), 200, `publish ${code}`);
}
log("CSC 201 published, STA 201 not yet; a tutorial after the close");
const offerings = must(await bello.get(`/api/v1/content/courses?semesterId=${first}`), 200, "content courses").items;
const csc201 = offerings.find((c) => c.course.code === "CSC 201").offeringId;
must(await bello.put(`/api/v1/content/offerings/${csc201}`, { outline: "Lists, stacks, queues and trees.", objectives: [] }), 200, "outline");
must(await ngozi.post(`/api/v1/centre/centres/${akure}/sessions`, { kind: "TUTORIAL", courseId: course["CSC 201"], date: addDays(today, 3), startTime: "10:00", endTime: "12:00", tellStudents: false }), 201, "tutorial");
await publish(first, "CSC 201", { adeola: [24, 48], tola: [10, 31], tunde: [20, 42], kemi: [20, 44] });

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
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${SHOTS}/${tag} ${name} (1440x900).png`, fullPage: true });
  if (phone) {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${SHOTS}/${tag} ${name} (390x844).png`, fullPage: true });
    await page.setViewportSize({ width: 1440, height: 900 });
  }
  log("shot", tag, name);
}
async function student(key) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const st = await ctx.newPage();
  PAGES.push(st);
  await st.goto(url("/sign-in"));
  await st.getByLabel(/Matric number or email/).fill(matric[key]);
  await st.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await st.getByRole("button", { name: /^Sign in/ }).click();
  await st.waitForURL((u) => !u.pathname.startsWith("/sign-in"));
  return st;
}
const expectText = (page, text) => page.getByText(text).first().waitFor({ timeout: 20000 });

async function closeInUi(page, label) {
  await page.getByRole("button", { name: `Close ${label}` }).click();
  const dlg = page.getByRole("dialog", { name: `Close ${label}?` });
  await dlg.getByLabel("I understand that closing cannot be undone").check();
  await dlg.getByRole("button", { name: "Close the semester" }).click();
  await expectText(page, `${label} is closed`);
}

async function main() {
  const first1 = `${sessionName} · 1st semester`;
  const second2 = `${sessionName} · 2nd semester`;

  // 1. Sessions & semesters, the close page blocked by STA 201
  const ra = await as(EM("ronke.afolabi"));
  await ra.goto(url("/staff/academic-setup/sessions"));
  await ra.getByRole("region", { name: `${sessionName} · this session` }).waitFor();
  await shot(ra, "Sessions and semesters - 1st open");
  await ra.getByRole("region", { name: `${sessionName} · this session` }).getByRole("link", { name: "Close semester" }).click();
  await ra.getByRole("heading", { name: `Close ${first1}`, level: 1 }).waitFor();
  await expectText(ra, "Must be done before closing");
  await expectText(ra, "Carry-overs");
  await ra.getByText(/Show the list/).first().click();
  await shot(ra, "Close page - blocked by STA 201");
  const refused = await director.post(`/api/v1/academic/semesters/${first}/close`, { confirm: true });
  if (refused.status !== 409) throw new Error(`close while blocked: ${refused.status}`);

  // 2. STA 201 published (Adeola and Tola fail it, Kemi Incomplete) → Check again → close
  await publish(first, "STA 201", { adeola: [10, 25], tola: [10, 31], tunde: [20, 42], kemi: [20, -1] });
  await ra.getByRole("button", { name: "Check again" }).click();
  await ra.getByRole("button", { name: `Close ${first1}` }).and(ra.locator(":enabled")).waitFor({ timeout: 20000 });
  await shot(ra, "Close page - ready");
  await ra.getByRole("button", { name: `Close ${first1}` }).click();
  await ra.getByRole("dialog", { name: `Close ${first1}?` }).getByRole("button", { name: "Close the semester" }).click();
  await expectText(ra, "Tick the box to confirm");
  await shot(ra, "Close confirm - names the semester", true);
  await ra.getByRole("dialog").getByLabel("I understand that closing cannot be undone").check();
  await ra.getByRole("dialog").getByRole("button", { name: "Close the semester" }).click();
  await expectText(ra, `${first1} is closed`);
  await expectText(ra, "What the close did");
  await shot(ra, "Closed - what the close did", true);
  const again = must(await director.post(`/api/v1/academic/semesters/${first}/close`, { confirm: true }), 200, "close again");
  if (again.result !== "already_closed") throw new Error("close twice");
  await ra.goto(url(`/staff/academic-setup/sessions/semesters/${first}/close`));
  await expectText(ra, "This semester is already closed");
  await shot(ra, "Already closed");

  // 3. Dr Bello's read-only notice; Mrs Ade's too
  const fb = await as(EM("funmi.bello"));
  await fb.goto(url("/staff"));
  await expectText(fb, `${first1} is closed · read-only`);
  await shot(fb, "Lecturer - read-only notice");
  const ba = await as(EM("bisi.ade"));
  await ba.goto(url("/staff/centre"));
  await expectText(ba, `${first1} is closed · read-only`);
  await shot(ba, "Coordinator - read-only notice", true);
  await fb.goto(url(`/staff/academic-setup/sessions/semesters/${first}/close`));
  await expectText(fb, "This page is for the ODeL admin");
  await shot(fb, "Lecturer - close page refused");

  // 4. open the 2nd semester (the fee read-only)
  await ra.goto(url(`/staff/academic-setup/sessions/semesters/${second}/open`));
  await ra.getByRole("heading", { name: `Open ${second2}`, level: 1 }).waitFor();
  await ra.getByLabel("Registration opens", { exact: true }).fill(today);
  await ra.getByLabel("Registration closes", { exact: true }).fill(addDays(today, 200));
  await ra.getByRole("button", { name: `Open ${second2}` }).click();
  await ra.getByRole("dialog", { name: `Open ${second2}?` }).getByRole("button", { name: "Open the semester" }).click();
  await expectText(ra, "Registration must close before the second semester ends");
  await shot(ra, "Open 2nd semester - window too late");
  await ra.getByLabel("Registration opens", { exact: true }).fill(addDays(today, -1));
  await ra.getByLabel("Registration closes", { exact: true }).fill(addDays(today, 5));
  await ra.getByRole("button", { name: `Open ${second2}` }).click();
  await ra.getByRole("dialog", { name: `Open ${second2}?` }).getByRole("button", { name: "Open the semester" }).click();
  await expectText(ra, `${second2} is open`);
  await shot(ra, "Open 2nd semester - opened, fee read-only", true);
  await ra.goto(url("/staff/academic-setup/sessions"));
  await shot(ra, "Sessions and semesters - 1st closed");

  // 5. Adeola: the semester card and the archived 1st semester's courses; Kemi's earlier fee
  const ad = await student("adeola");
  await ad.goto(url("/"));
  await expectText(ad, `${first1} is closed`);
  await shot(ad, "Student home - semester closed card", true);
  await ad.goto(url(`/courses?semesterId=${first}`));
  await expectText(ad, "Archived");
  await shot(ad, "Student - archived courses", true);
  const km = await student("kemi");
  await km.goto(url("/registration"));
  await expectText(km, "Pay your earlier semester's fee first");
  await shot(km, "Student registration - earlier fee not paid", true);
  for (const key of ["adeola", "tola", "tunde"]) {
    await fee(key, second, "PAID");
    await register(key);
  }
  await fee("kemi", first, "PAID");
  await fee("kemi", second, "PAID");
  await register("kemi");

  // 6. management reads the 2nd semester's close page with no buttons
  await publish(second, "CSC 202", { adeola: [24, 48], tola: [10, 20], tunde: [20, 42], kemi: [20, 44] });
  const mg = await as(EM("bayo.adebayo"));
  await mg.goto(url("/staff/academic-setup/sessions"));
  await expectText(mg, "You can view this page but not change it");
  await shot(mg, "Management - sessions read-only");
  await mg.goto(url(`/staff/academic-setup/sessions/semesters/${second}/close`));
  await expectText(mg, "Carry-overs");
  await shot(mg, "Management - close page read-only");
  const mgClose = await (await signedIn(EM("bayo.adebayo"))).post(`/api/v1/academic/semesters/${second}/close`, { confirm: true });
  if (mgClose.status !== 403) throw new Error(`management close: ${mgClose.status}`);

  // 7. the next session cannot start while the 2nd is open; then the 2nd closes
  await ra.goto(url("/staff/academic-setup/sessions/next"));
  await expectText(ra, "The next session cannot start yet");
  await shot(ra, "Next session - 2nd semester still open");
  await ra.goto(url(`/staff/academic-setup/sessions/semesters/${second}/close`));
  await ra.getByRole("heading", { name: `Close ${second2}`, level: 1 }).waitFor();
  await closeInUi(ra, second2);
  await shot(ra, "2nd semester closed - next step");
  await ad.goto(url("/registration"));
  await expectText(ad, "is closed");
  await shot(ad, "Student registration - semester closed", true);

  // 8. the wizard
  await ra.getByRole("link", { name: "Start the next session" }).click();
  await ra.getByRole("heading", { name: `Start ${nextName}`, level: 1 }).waitFor();
  await shot(ra, "Wizard 1 - dates, fee read-only", true);
  await ra.getByRole("button", { name: /Save draft and continue|Save and continue/ }).click();
  await ra.getByRole("heading", { name: /Needs attention/ }).waitFor({ timeout: 30000 });
  await shot(ra, "Wizard 2 - copy review", true);
  await ra.getByRole("link", { name: "Continue to promotion" }).click();
  await ra.getByRole("heading", { name: /Exceptions/ }).waitFor({ timeout: 30000 });
  await shot(ra, "Wizard 3 - promotion preview", true);
  await ra.getByRole("searchbox", { name: "Search the exceptions" }).fill("Tunde");
  await ra.waitForURL(/q=Tunde/);
  await expectText(ra, "Tunde Bello");
  await shot(ra, "Wizard 3 - exceptions searched");
  await ra.getByRole("link", { name: "Continue to confirm" }).click();
  await ra.getByLabel("I have checked the dates, the copy and the promotion").check();
  await shot(ra, "Wizard 4 - confirm");
  await ra.getByRole("button", { name: `Start ${nextName}` }).click();
  await ra.getByRole("dialog", { name: `Start ${nextName}?` }).getByRole("button", { name: "Start the session" }).click();
  await ra.getByRole("heading", { name: `${nextName} has started`, level: 1 }).waitFor({ timeout: 30000 });
  await shot(ra, "Started - undo with countdown", true);

  // 9. undo, apply again, then after 24 hours
  await ra.getByRole("button", { name: "Undo the promotion" }).click();
  await ra.getByRole("dialog", { name: "Undo the promotion?" }).getByRole("button", { name: "Undo the promotion" }).click();
  await ra.getByRole("heading", { name: "The promotion is undone", level: 1 }).waitFor({ timeout: 30000 });
  await shot(ra, "Promotion undone");
  await ra.getByRole("link", { name: "Preview and apply the promotion again" }).click();
  await ra.getByRole("link", { name: "Continue to confirm" }).click();
  await ra.getByLabel("I have checked the dates, the copy and the promotion").check();
  await ra.getByRole("button", { name: `Start ${nextName}` }).click();
  await ra.getByRole("dialog", { name: `Start ${nextName}?` }).getByRole("button", { name: "Start the session" }).click();
  await ra.getByRole("heading", { name: `${nextName} has started`, level: 1 }).waitFor({ timeout: 30000 });
  await ra.goto(url("/staff/academic-setup/sessions"));
  await expectText(ra, "Review or undo the promotion");
  await shot(ra, "Sessions and semesters - new session, undo offered");
  const sessions = must(await director.get("/api/v1/academic/sessions"), 200, "sessions").items;
  const nextId = sessions.find((s) => s.name === nextName).id;
  const promo = must(await director.get(`/api/v1/academic/sessions/${nextId}/promotion?size=1`), 200, "promotion").applied;
  must(await director.post(`/api/v1/dev/academic/promotions/${promo.id}/backdate`, { hours: 25 }), 200, "backdate");
  await ra.goto(url(`/staff/academic-setup/sessions/next?step=done&sessionId=${nextId}`));
  await expectText(ra, "The 24 hours to undo ended");
  await shot(ra, "Undo expired");

  // 10. Tunde graduated; Adeola in 300L
  const tb = await student("tunde");
  await tb.goto(url("/"));
  await expectText(tb, "Congratulations!");
  await shot(tb, "Graduate home - congratulations", true);
  await tb.goto(url("/registration"));
  await expectText(tb, "You have graduated");
  await shot(tb, "Graduate registration", true);
  await ad.goto(url("/"));
  await shot(ad, "Student home - new session", true);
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
