// B7 (Centres and dashboards) journey against the LOCAL backend (gateway :9300) and this web app (next start, ODEL_API_URL=http://localhost:9300).
// A fresh university is set up through the API (like the backend's CentresJourneyTest): Akure (CBT Room 1 with 30 computers, Hall B)
// coordinated by Mrs Bisi Ade, Lagos (Ikeja) with Kola, Ondo with no students; Adeola, Dayo and Tunde registered for MTH 211, Grace not;
// reporting-service's night run as if 15 days on (the inactive students). Then the screens in Chromium: CD-01 dashboard → CD-02c
// inactive students ticked and messaged, delivery → CD-03 Adeola's record, note, CD-08b → CD-04 two computers out (30 → 28), one back
// (29), a check → CD-05 sessions → CD-06c check-in QR; Adeola checks in on her phone (390×844); Grace typed code refused; closed →
// CD-06 register with an offline mark, CD-06d → CD-07 change request, the ODeL admin approves → DR-01 … DR-08 Dr Afolabi, message the
// lecturer → MG-01 Prof. Adebayo, download, nothing to change → another centre refused.
// Run: WEB=localhost:3007 SHOTS=<folder> bun tests/live/b7-local.mjs  (reset the local provider first: scratchpad
// reset-provider-2fa.sh + reset-provider-password.sh)
// No secrets in this file: the provider's console password is made up per run; staff two-step secrets come from the API at set-up.
import { chromium } from "playwright";
import { createHmac, randomBytes } from "node:crypto";
import { mkdirSync } from "node:fs";

const GW = process.env.GW ?? "http://127.0.0.1:9300";
const WEB = process.env.WEB ?? "localhost:3000";
const NOTIFY = process.env.NOTIFY ?? "http://127.0.0.1:9303";
const INTERNAL_KEY = process.env.ODEL_INTERNAL_API_KEY ?? "dev-internal-key"; // the local dev default (same as the e2e tests)
const SHOTS = process.env.SHOTS ?? `${process.env.HOME}/Desktop/ODeL test screenshots/B7 web (${new Date().toISOString().slice(0, 10)})`;
mkdirSync(SHOTS, { recursive: true });
const run = Date.now().toString(36).slice(-5);
const slug = `wes-b7w-${run}`;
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
const tenant = must(await chuka.post("/api/v1/platform/tenants", { name: `Wesley University (${slug})`, shortName: "Wesley ODeL", slug, googleDomain: DOMAIN, firstAdmin: { fullName: "Mrs Ngozi Adebayo", email: `ngozi.adebayo@${DOMAIN}` }, branding: { primaryColor: "#1A2368", accentColor: "#C27808" } }), 201, "tenant");
void tenant;
const API = {};
const signedIn = async (email) => (API[email] ??= await staffSignIn(email));
const ngozi = await signedIn(`ngozi.adebayo@${DOMAIN}`);
const id = (r, what) => must(r, 201, what).id;
const faculty = id(await ngozi.post("/api/v1/academic/faculties", { name: "Faculty of Science", code: "SCI" }), "faculty");
const dept = id(await ngozi.post("/api/v1/academic/departments", { facultyId: faculty, name: "Mathematics and Computing", code: "MCS" }), "dept");
const programme = id(await ngozi.post("/api/v1/academic/programmes", { departmentId: dept, name: "B.Sc. Computer Science", code: "BSC-CSC-ODL", degree: "B.Sc.", durationYears: 4, entryLevels: [100, 200] }), "programme");
const akure = id(await ngozi.post("/api/v1/academic/centres", { name: "Akure Study Centre", code: "AKR", address: "1 Oba Adesida Road", state: "Ondo", phone: "0803 412 7712" }), "akure");
const lagos = id(await ngozi.post("/api/v1/academic/centres", { name: "Lagos (Ikeja) Study Centre", code: "LAG", address: "12 Allen Avenue", state: "Lagos", phone: "0803 555 0142" }), "lagos");
id(await ngozi.post("/api/v1/academic/centres", { name: "Ondo (main campus)", code: "OND", address: "3 Yaba Street", state: "Ondo", phone: "0803 555 0199" }), "ondo");
const room1 = id(await ngozi.post(`/api/v1/academic/centres/${akure}/rooms`, { name: "CBT Room 1", seats: 30, computers: 30 }), "room1");
const hallB = id(await ngozi.post(`/api/v1/academic/centres/${akure}/rooms`, { name: "Hall B", seats: 100, computers: 0 }), "hallB");
void room1;
must(await ngozi.put(`/api/v1/academic/centres/${akure}`, { name: "Akure Study Centre", code: "AKR", address: "1 Oba Adesida Road", state: "Ondo", phone: "0803 412 7712", runsCbt: true }), 200, "akure cbt");
const CATALOGUE = [["CSC 201", "Data Structures", 3, "COMPULSORY"], ["CSC 203", "Computer Architecture", 3, "COMPULSORY"], ["CSC 205", "Discrete Mathematics", 2, "COMPULSORY"], ["GST 201", "Entrepreneurship", 2, "COMPULSORY"], ["CSC 209", "Web Technologies", 2, "ELECTIVE"], ["MTH 211", "Linear Algebra I", 3, "ELECTIVE"], ["CSC 211", "Operating Systems", 3, "ELECTIVE"]];
const course = {};
for (const [code, title, units, kind] of CATALOGUE) course[code] = id(await ngozi.post("/api/v1/academic/courses", { code, title, units, level: 200, semester: 1, offeredTo: [{ programmeId: programme, kind }] }), code);
const sess = must(await ngozi.post("/api/v1/academic/sessions", { name: `${year}/${year + 1}`, makeActive: true, semesters: [{ number: 1, startsOn: addDays(today, -60), endsOn: addDays(today, 90), registration: { opensOn: addDays(today, -1), closesOn: addDays(today, 5), lateClosesOn: addDays(today, 10) } }, { number: 2, startsOn: addDays(today, 100), endsOn: addDays(today, 220) }] }), 201, "session");
const semesterId = sess.semesters[0].id;
const EM = (n) => `${n}@${DOMAIN}`;
const person = async (fullName, email, roles) => id(await ngozi.post("/api/v1/people", { fullName, email, roles }), fullName);
const adeId = await person("Mrs Bisi Ade", EM("bisi.ade"), [{ role: "CENTRE_COORDINATOR", scopeType: "CENTRE", scopeId: akure }]);
must(await ngozi.put(`/api/v1/academic/staffing/centres/${akure}`, { coordinatorId: adeId, notify: false }), 200, "coordinator");
const kunleId = await person("Prof. Kunle Ade", EM("kunle.ade"), [{ role: "LECTURER", scopeType: "COURSE", scopeId: course["MTH 211"] }]);
await person("Dr Bola Ojo", EM("bola.ojo"), [{ role: "HOD", scopeType: "DEPARTMENT", scopeId: dept }]);
await person("Dr Ronke Afolabi", EM("ronke.afolabi"), [{ role: "ODEL_DIRECTOR", scopeType: "UNIVERSITY" }]);
await person("Prof. Bayo Adebayo", EM("bayo.adebayo"), [{ role: "MANAGEMENT", scopeType: "UNIVERSITY" }]);
must(await ngozi.put(`/api/v1/academic/staffing/courses/${course["MTH 211"]}`, { lecturerId: kunleId, notify: false }), 200, "staffing MTH 211");

log("students");
const STUDENTS = [
  ["adeola", "Okafor", "Adeola", "WU/ODL/24/0153", "AKR", "MTH 211"],
  ["dayo", "Ige", "Dayo", "WU/ODL/24/0058", "AKR", "MTH 211"],
  ["tunde", "Ajayi", "Tunde", "WU/ODL/24/0166", "AKR", "MTH 211"],
  ["grace", "Eze", "Grace", "WU/ODL/25/0107", "AKR", "CSC 211"],
  ["kola", "Obi", "Kola", "WU/ODL/25/0310", "LAG", "MTH 211"],
];
const sid = {};
for (const [key, surname, first, matric, centre, elective] of STUDENTS) {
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
  must(await b.post("/api/v1/registration/me/submit", { electiveIds: [course["CSC 209"], course[elective]], confirm: true }), 201, `register ${key}`);
}
log("reporting: the night run as if 15 days on (everyone quiet since is inactive)");
const refresh = async (body) => {
  for (let i = 0; i < 60; i++) {
    const r = await ngozi.post("/api/v1/dev/reporting/refresh", body);
    if (r.status === 200) return r.json;
    if (r.status !== 409) throw new Error(`refresh ${r.status} ${r.text.slice(0, 200)}`);
    await new Promise((res) => setTimeout(res, 1000));
  }
  throw new Error("refresh kept running");
};
await refresh({ nightly: true, at: new Date(Date.now() + 15 * 86400_000).toISOString() });

log("Saturday's MTH 211 revision tutorial, moved to start in 5 minutes");
const ade = await signedIn(EM("bisi.ade"));
const tut = must(await ade.post(`/api/v1/centre/centres/${akure}/sessions`, { kind: "TUTORIAL", courseId: course["MTH 211"], title: "MTH 211 revision tutorial", roomId: hallB, date: addDays(today, 1), startTime: "10:00", endTime: "12:00", facilitator: "Mr Dele Ojo", tellStudents: true }), 201, "tutorial");
const startAt = Date.parse(`${addDays(today, 1)}T10:00:00+01:00`);
must(await ade.post(`/api/v1/dev/centre/sessions/${tut.id}/shift`, { minutes: Math.round((Date.now() + 5 * 60_000 - startAt) / 60_000) }), 200, "shift");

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
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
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
async function phoneStudent(matric) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await ctx.addInitScript(() => {
    if (navigator.mediaDevices) navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException("Permission denied", "NotAllowedError"));
  });
  const st = await ctx.newPage();
  PAGES.push(st);
  await st.goto(url("/sign-in"));
  await st.getByLabel(/Matric number or email/).fill(matric);
  await st.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await st.getByRole("button", { name: /^Sign in/ }).click();
  await st.waitForURL((u) => !u.pathname.startsWith("/sign-in"));
  return st;
}

async function main() {
  // CD-01
  const bisi = await as(EM("bisi.ade"));
  await bisi.goto(url("/staff"));
  await bisi.getByRole("heading", { name: "Akure Study Centre", level: 1 }).waitFor();
  await bisi.getByText(/inactive student/).first().waitFor();
  await shot(bisi, "CD-01 Akure centre dashboard");
  // CD-02c inactive, ticked, messaged
  await bisi.goto(url("/staff/centre/students?activity=INACTIVE"));
  await bisi.getByText(/students · Inactive 14\+ days/).waitFor();
  const ticks = bisi.locator("table").getByRole("checkbox", { name: /^Tick (?!every)/ });
  const count = await ticks.count();
  log("inactive rows", count);
  for (let i = 0; i < Math.min(2, count); i++) await ticks.nth(i).check();
  await shot(bisi, "CD-02c inactive students ticked");
  if (count) {
    await bisi.getByRole("button", { name: /^Message \d+ students?$/ }).click();
    const d = bisi.getByRole("dialog");
    await d.getByLabel("Subject").fill("We miss you at Akure");
    await d.getByLabel("Message").fill("We have not seen you on the portal for two weeks. Call the centre on 0803 412 7712 if you need help.");
    await shot(bisi, "CD-08 message the ticked students");
    await d.getByRole("button", { name: "Send" }).click();
    await bisi.getByText(/Message sent to/).first().waitFor();
    await bisi.getByRole("link", { name: "See delivery" }).click();
    await bisi.getByRole("table", { name: "Delivery per recipient" }).waitFor();
    await shot(bisi, "CD-08 delivery per recipient");
  }
  // CD-03 Adeola's record, note, message
  await bisi.goto(url("/staff/centre/students"));
  await bisi.getByRole("searchbox", { name: "Search students" }).fill("0153");
  await bisi.waitForURL(/q=0153/);
  await bisi.locator("table").getByRole("link", { name: "Adeola Okafor" }).click();
  await bisi.getByRole("heading", { name: "Adeola Okafor", level: 1 }).waitFor();
  await bisi.getByRole("button", { name: "Add a note" }).click();
  await bisi.getByRole("dialog").getByLabel("Note").fill("Phone screen cracked; uses the centre lab for live classes.");
  await bisi.getByRole("dialog").getByRole("button", { name: "Save note" }).click();
  await bisi.getByText("Phone screen cracked; uses the centre lab for live classes.").last().waitFor();
  await bisi.getByRole("button", { name: "Message Adeola" }).click();
  await bisi.getByRole("dialog").getByLabel("Subject").fill("Your Saturday place");
  await bisi.getByRole("dialog").getByLabel("Message").fill("Your place at the MTH 211 revision tutorial is kept. Scan the code on the screen when you arrive.");
  await bisi.getByRole("dialog").getByRole("button", { name: "Send" }).click();
  await bisi.getByText(/Message sent to/).first().waitFor();
  await shot(bisi, "CD-03 Adeola's record with a note, CD-08b sent");
  // CD-04
  await bisi.goto(url("/staff/centre/computers"));
  await bisi.getByRole("button", { name: "CBT Room 1" }).click();
  await bisi.getByRole("heading", { name: /CBT Room 1 · 30 of 30 working/ }).waitFor();
  const first = await bisi.getByRole("list", { name: "Seats" }).getByRole("button").first().getAttribute("aria-label");
  const L = first.slice(0, 1);
  await bisi.getByRole("button", { name: "Mark out of service" }).click();
  const od = bisi.getByRole("dialog", { name: "Mark computers out of service" });
  await od.getByLabel("Computers (seat numbers)").fill(`${L}-27, ${L}-28`);
  await od.getByLabel("What is wrong (optional)").fill("Monitors do not power on");
  await od.getByText("30 → 28").waitFor();
  await shot(bisi, "CD-04b two computers out of service 30 to 28");
  await od.getByRole("button", { name: "Mark out of service" }).click();
  await bisi.getByRole("heading", { name: /CBT Room 1 · 28 of 30 working/ }).waitFor();
  await bisi.getByRole("button", { name: `${L}-27 out of service, put back in service` }).click();
  await bisi.getByRole("dialog").getByLabel("What was done (optional)").fill("New monitor");
  await bisi.getByRole("dialog").getByRole("button", { name: "Mark as fixed" }).click();
  await bisi.getByText(`${L}-27 back in service · CBT Room 1 has 29 working`).waitFor();
  await shot(bisi, "CD-04d back in service 29 working");
  await bisi.getByRole("button", { name: "Record a check" }).click();
  await bisi.getByRole("dialog", { name: "Record a check" }).getByRole("button", { name: "Save check" }).click();
  await bisi.getByText(/^Check recorded · /).waitFor();
  // CD-05, CD-06c
  await bisi.goto(url("/staff/centre/sessions"));
  await bisi.getByRole("link", { name: "MTH 211 revision tutorial" }).first().waitFor();
  await shot(bisi, "CD-05 in-person sessions");
  await bisi.goto(url(`/staff/centre/sessions/${tut.id}/check-in`));
  await bisi.getByRole("button", { name: "Open check-in" }).click();
  const qr = bisi.getByRole("img", { name: "Check-in QR code" });
  await qr.waitFor();
  await shot(bisi, "CD-06c check-in QR");
  const token = await qr.getAttribute("data-token");
  // CI: Adeola on her phone
  const adeola = await phoneStudent("WU/ODL/24/0153");
  await adeola.goto(url("/"));
  await adeola.getByText(/Check-in is open/).waitFor();
  await shot(adeola, "CI-01 Home card check-in is open", true);
  await adeola.goto(url(`/check-in?t=${encodeURIComponent(token)}`));
  await adeola.getByRole("heading", { name: /You're checked in/ }).waitFor();
  await shot(adeola, "CI-03 Adeola checked in", true);
  await adeola.goto(url(`/check-in?t=${encodeURIComponent(token)}`));
  await adeola.getByRole("heading", { name: "You are already checked in" }).waitFor();
  await shot(adeola, "CI-03 already checked in", true);
  // CI-02e Grace: no camera, typed code, not on the list
  const grace = await phoneStudent("WU/ODL/25/0107");
  await grace.goto(url("/check-in"));
  await grace.getByRole("button", { name: "Scan the code" }).click();
  await grace.getByText(/Camera not allowed/).waitFor();
  await shot(grace, "CI-02e no camera type the code", true);
  const code = await bisi.locator("[data-code]").getAttribute("data-code");
  await grace.getByLabel("Code under the QR").fill(`${code.slice(0, 3)} ${code.slice(3)}`);
  await grace.getByRole("button", { name: "Check in" }).click();
  await grace.getByText("You are not on this list").waitFor();
  await shot(grace, "CI-02c Grace not on the list", true);
  await bisi.getByRole("status", { name: /1 of 3 checked in/ }).waitFor({ timeout: 15000 });
  await bisi.getByText(/Grace Eze/).waitFor({ timeout: 15000 });
  await shot(bisi, "CD-06f QR with one checked in and one refused");
  // CI-02b an old code: wait for the code to change twice
  await adeola.waitForTimeout(42_000);
  const dayo = await phoneStudent("WU/ODL/24/0058");
  await dayo.goto(url(`/check-in?t=${encodeURIComponent(token)}`));
  await dayo.getByText("The code has changed").waitFor();
  await shot(dayo, "CI-02b code changed", true);
  // CD-06g close; CI-02d
  await bisi.getByRole("button", { name: "Close check-in" }).click();
  await bisi.getByRole("heading", { name: "Check-in closed" }).waitFor();
  await shot(bisi, "CD-06g check-in closed");
  // a scanned code after closing (a typed code then matches no open check-in: "That code is not right")
  await dayo.goto(url(`/check-in?t=${encodeURIComponent(token)}`));
  await dayo.getByText("Check-in has closed").waitFor();
  await shot(dayo, "CI-02d after check-in closed", true);
  // CD-06 register, offline, not marked
  await bisi.goto(url(`/staff/centre/sessions/${tut.id}`));
  const reg = bisi.getByRole("list", { name: "Register" });
  await reg.getByRole("radiogroup", { name: "Mark Tunde Ajayi" }).getByRole("radio", { name: "Present" }).click();
  await bisi.context().setOffline(true);
  await bisi.getByText("You are offline").waitFor();
  await reg.getByRole("radiogroup", { name: "Mark Dayo Ige" }).getByRole("radio", { name: "Late" }).click();
  await shot(bisi, "CD-06b register offline");
  await bisi.context().setOffline(false);
  await bisi.getByText("Back online · attendance sent").waitFor({ timeout: 15000 });
  await shot(bisi, "CD-06b back online attendance sent");
  await reg.getByRole("radiogroup", { name: "Mark Tunde Ajayi" }).getByRole("radio", { name: "Late" }).click();
  await reg.getByRole("radiogroup", { name: "Mark Tunde Ajayi" }).getByRole("radio", { name: "Late" }).click();
  await bisi.getByRole("button", { name: "Save attendance" }).click();
  const ask = bisi.getByRole("alertdialog");
  if (await ask.isVisible().catch(() => false) || await ask.waitFor({ timeout: 4000 }).then(() => true).catch(() => false)) {
    await shot(bisi, "CD-06d some not marked");
    await ask.getByRole("button", { name: "Mark them absent" }).click();
  }
  await bisi.getByText(/Attendance saved/).waitFor();
  await shot(bisi, "CD-06 attendance saved");
  // CD-05d correction
  await bisi.goto(url(`/staff/centre/sessions/${tut.id}`));
  const absent = reg.getByRole("listitem").filter({ hasText: "Absent" }).first();
  if (await absent.count()) {
    await absent.getByRole("button", { name: /^Correct/ }).click();
    await bisi.getByRole("dialog").getByLabel("Reason").fill("Arrived after the register was taken");
    await bisi.getByRole("dialog").getByRole("button", { name: "Save correction" }).click();
    await bisi.getByText(/Attendance corrected/).waitFor();
  }
  await shot(bisi, "CD-05d saved register with a correction");
  // CD-07
  await bisi.goto(url("/staff/centre/profile"));
  await bisi.getByRole("button", { name: "Request a change" }).click();
  await bisi.getByRole("dialog").getByLabel("New value").fill("Mon–Sat 8:00 am – 7:00 pm");
  await bisi.getByRole("dialog").getByLabel("Why (optional)").fill("Students ask to stay after work.");
  await bisi.getByRole("dialog").getByRole("button", { name: "Send request" }).click();
  await bisi.getByText(/change requested/).first().waitFor();
  await shot(bisi, "CD-07c change requested");
  const ng = await as(`ngozi.adebayo@${DOMAIN}`);
  await ng.goto(url("/staff/centres/change-requests"));
  await ng.getByRole("button", { name: "Approve" }).first().click();
  await ng.getByText(/^Approved · /).waitFor();
  await shot(ng, "W-14 change request approved");
  // another centre refused
  await bisi.goto(url(`/staff/centre?centre=${lagos}`));
  await bisi.getByRole("heading", { name: "This is not your centre" }).waitFor();
  await shot(bisi, "Another centre refused");
  // CD-09
  await bisi.goto(url("/staff/centre/reports"));
  await bisi.getByRole("button", { name: "Show report" }).click();
  await bisi.getByRole("region", { name: "Report preview" }).or(bisi.getByText(/rows/).first()).first().waitFor();
  await shot(bisi, "CD-09 centre report preview");

  // DR
  await refresh({});
  const rk = await as(EM("ronke.afolabi"));
  await rk.goto(url("/staff"));
  await rk.getByRole("heading", { name: "Programme health" }).waitFor();
  await shot(rk, "DR-01 programme health");
  await rk.getByRole("button", { name: "Refresh now" }).click();
  await rk.getByText(/Refresh started|refresh again from|A refresh is running/).waitFor();
  await rk.goto(url("/staff/dashboard/centres"));
  await rk.getByRole("table", { name: "Study centres" }).waitFor();
  await shot(rk, "DR-06 all centres");
  await rk.getByRole("link", { name: /^Akure/ }).first().click();
  await rk.getByRole("heading", { level: 1 }).waitFor();
  await shot(rk, "DR-02 Akure in detail");
  await rk.getByRole("link", { name: "Students", exact: true }).click();
  await rk.getByRole("table", { name: "Students" }).waitFor();
  await shot(rk, "DR-02c Akure students read only");
  await rk.goto(url("/staff/dashboard/courses"));
  await rk.getByRole("table", { name: "Courses" }).waitFor();
  await shot(rk, "DR-03 course readiness");
  await rk.getByRole("link", { name: /MTH 211/ }).first().click();
  await rk.getByRole("button", { name: "Message lecturer" }).click();
  const ml = rk.getByRole("dialog", { name: "Message lecturer" });
  await ml.getByRole("checkbox", { name: /Copy the HOD/ }).check();
  await ml.getByLabel("Subject").fill("MTH 211 content for weeks 4 and 5");
  await ml.getByLabel("Message").fill("Students have had no new MTH 211 content for two weeks. Please upload weeks 4 and 5 by Friday.");
  await shot(rk, "DR-05 message the lecturer copy the HOD");
  await ml.getByRole("button", { name: "Send" }).click();
  await rk.getByText(/Message sent to/).first().waitFor();
  await shot(rk, "DR-03b course in detail message sent");
  await rk.goto(url("/staff/dashboard/reports"));
  await rk.getByRole("button", { name: "Show report" }).click();
  await rk.getByRole("heading", { name: /Enrolment by centre/ }).waitFor();
  await shot(rk, "DR-04 enrolment report preview");
  await rk.goto(url("/staff/dashboard/programmes"));
  await rk.getByRole("table", { name: "Programmes" }).waitFor();
  await shot(rk, "DR-08 programmes");

  // MG
  const mg = await as(EM("bayo.adebayo"));
  await mg.goto(url("/staff"));
  await mg.getByRole("heading", { name: "Overview" }).waitFor();
  await shot(mg, "MG-01 overview read only");
  const dl = mg.waitForEvent("download");
  await mg.getByRole("button", { name: "Download overview (PDF)" }).click();
  log("management download", (await dl).suggestedFilename());
  await mg.goto(url("/staff/dashboard/reports"));
  await mg.getByRole("button", { name: "Show report" }).click();
  await mg.getByRole("heading", { name: /Enrolment by centre/ }).waitFor();
  await shot(mg, "MG-02 reports");
  const mgApi = await signedIn(EM("bayo.adebayo"));
  const r = await mgApi.post(`/api/v1/centre/centres/${akure}/messages`, { to: { filter: { activity: "INACTIVE" } }, subject: "x", body: "x" });
  log("management write", r.status, r.json?.error);
  if (r.status !== 403) throw new Error("management could write");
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
