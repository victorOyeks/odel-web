// B6 (Results) journey against the LOCAL backend (gateway :9300) and this web app (next start, ODEL_API_URL=http://localhost:9300).
// A fresh university is set up through the API (like the backend's ResultsJourneyTest): seven 200L courses, every exam a paper exam
// whose scores the lecturer types in exam-service (B5), Chidi's CSC 201 exam left incomplete there; earlier results imported. Then
// the screens are driven in Chromium: Dr Bello's CSC 201 sheet (coursework uploaded with a row report, Chidi marked absent, submit
// and the lock) → the HOD returns it → she fixes Chidi's score and resubmits → HOD, faculty board, director, Senate → publish
// (scheduled, cancelled, now) → Adeola's results, statement and its check → the portal rejects one record, retry after the fix →
// Dr Lawal's CSC 203 change → Adeola's new GPA / CGPA → Senate notes it → the audit trail.
// Run: WEB=localhost:3006 SHOTS=<folder> bun tests/live/b6-local.mjs  (reset the local provider first: scratchpad
// reset-provider-2fa.sh + reset-provider-password.sh)
// No secrets in this file: the provider's console password is made up per run; staff two-step secrets come from the API at set-up.
import { chromium } from "playwright";
import { createHmac, randomBytes } from "node:crypto";
import { mkdirSync } from "node:fs";

const GW = process.env.GW ?? "http://127.0.0.1:9300";
const WEB = process.env.WEB ?? "localhost:3000";
const NOTIFY = process.env.NOTIFY ?? "http://127.0.0.1:9303";
const INTERNAL_KEY = process.env.ODEL_INTERNAL_API_KEY ?? "dev-internal-key"; // the local dev default (same as the e2e tests)
const SHOTS = process.env.SHOTS ?? `${process.env.HOME}/Desktop/ODeL test screenshots/B6 web (${new Date().toISOString().slice(0, 10)})`;
mkdirSync(SHOTS, { recursive: true });
const run = Date.now().toString(36).slice(-5);
const slug = `wes-b6w-${run}`;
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
const lastSession = `${year - 1}/${year}`;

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
const programme = id(await ngozi.post("/api/v1/academic/programmes", { departmentId: dept, name: "B.Sc. Computer Science", code: "BSC-CSC-ODL", degree: "B.Sc.", durationYears: 4, entryLevels: [100, 200], minUnitsToGraduate: 150 }), "programme");
id(await ngozi.post("/api/v1/academic/centres", { name: "Akure Study Centre", code: "AKR", address: "1 Oba Adesida Road", state: "Ondo", phone: "0803 555 0117" }), "akure");
const CATALOGUE = [
  ["CSC 201", "Data Structures and Algorithms", 3, "COMPULSORY"],
  ["CSC 203", "Computer Architecture", 3, "COMPULSORY"],
  ["CSC 205", "Discrete Mathematics", 2, "COMPULSORY"],
  ["GST 201", "Entrepreneurship Studies", 2, "COMPULSORY"],
  ["STA 201", "Statistics for Computing", 3, "COMPULSORY"],
  ["CSC 209", "Web Technologies", 2, "ELECTIVE"],
  ["MTH 211", "Linear Algebra I", 3, "ELECTIVE"],
];
const course = {};
for (const [code, title, units, kind] of CATALOGUE) course[code] = id(await ngozi.post("/api/v1/academic/courses", { code, title, units, level: 200, semester: 1, offeredTo: [{ programmeId: programme, kind }] }), code);
const sess = must(await ngozi.post("/api/v1/academic/sessions", { name: `${year}/${year + 1}`, makeActive: true, semesters: [{ number: 1, startsOn: addDays(today, -100), endsOn: addDays(today, 30), registration: { opensOn: addDays(today, -1), closesOn: addDays(today, 5), lateClosesOn: addDays(today, 10) } }, { number: 2, startsOn: addDays(today, 40), endsOn: addDays(today, 160) }] }), 201, "session");
const semesterId = sess.semesters[0].id;
const person = async (fullName, email, roles) => id(await ngozi.post("/api/v1/people", { fullName, email, roles }), fullName);
const EM = (n) => `${n}@${DOMAIN}`;
const kayodeId = await person("Mr Kayode Ojo", EM("kayode.ojo"), [{ role: "EXAM_OFFICER", scopeType: "UNIVERSITY" }]);
const belloId = await person("Dr Funmi Bello", EM("funmi.bello"), [{ role: "LECTURER", scopeType: "COURSE", scopeId: course["CSC 201"] }]);
const lawalId = await person("Dr Musa Lawal", EM("musa.lawal"), [{ role: "LECTURER", scopeType: "COURSE", scopeId: course["CSC 203"] }]);
const igeId = await person("Dr Grace Ige", EM("grace.ige"), [{ role: "LECTURER", scopeType: "DEPARTMENT", scopeId: dept }]);
await person("Prof. Kehinde Adeyemi", EM("kehinde.adeyemi"), [{ role: "HOD", scopeType: "DEPARTMENT", scopeId: dept }]);
await person("Prof. Aisha Lawal", EM("aisha.lawal"), [{ role: "DEAN", scopeType: "FACULTY", scopeId: faculty }]);
await person("Dr Ronke Afolabi", EM("ronke.afolabi"), [{ role: "ODEL_DIRECTOR", scopeType: "UNIVERSITY" }]);
await person("Mr Gbenga Adewale", EM("gbenga.adewale"), [{ role: "REGISTRY", scopeType: "UNIVERSITY" }]);
for (const [code] of CATALOGUE) {
  const lect = code === "CSC 201" ? belloId : code === "CSC 203" ? lawalId : igeId;
  must(await ngozi.put(`/api/v1/academic/staffing/courses/${course[code]}`, { lecturerId: lect, examOfficerId: kayodeId, notify: false }), 200, `staffing ${code}`);
}
const lecturerOf = async (code) => signedIn(code === "CSC 201" ? EM("funmi.bello") : code === "CSC 203" ? EM("musa.lawal") : EM("grace.ige"));

log("students");
// [key, surname, first, matric, electives]; scores: course → [CA, exam] (exam -1 = left incomplete in exam-service)
const STUDENTS = [
  ["adeola", "Okafor", "Adeola", "WU/ODL/24/0153", ["CSC 209", "MTH 211"]],
  ["chidi", "Nwosu", "Chidi", "WU/ODL/24/0154", ["MTH 211"]],
  ["tola", "Bakare", "Tola", "WU/ODL/24/0220", ["MTH 211"]],
  ["kemi", "Ade", "Kemi", "WU/ODL/24/0301", ["MTH 211"]],
];
const SCORES = {
  adeola: { "CSC 201": [24, 48], "CSC 203": [21, 34], "CSC 205": [25, 50], "GST 201": [20, 45], "STA 201": [10, 25], "CSC 209": [22, 40], "MTH 211": [18, 35] },
  chidi: { "CSC 201": [20, -1], "CSC 203": [20, 40], "CSC 205": [20, 40], "GST 201": [20, 40], "STA 201": [20, 40], "MTH 211": [20, 40] },
  tola: { "CSC 201": [12, 30], "CSC 203": [10, 20], "CSC 205": [15, 32], "GST 201": [12, 30], "STA 201": [8, 20], "MTH 211": [12, 30] },
  kemi: { "CSC 201": [20, 40], "CSC 203": [20, 40], "CSC 205": [20, 40], "GST 201": [20, 40], "STA 201": [20, 40], "MTH 211": [20, 40] },
};
const sid = {};
for (const [key, surname, first, matric, electives] of STUDENTS) {
  const mail = `${key}@students-${run}.test`;
  sid[key] = id(await ngozi.post("/api/v1/students", { surname, firstName: first, matricNumber: matric, programmeCode: "BSC-CSC-ODL", level: 200, centreCode: "AKR", email: mail, sendWelcome: false }), matric);
  const b = new Api(HOST);
  const act = must(await b.post("/api/v1/auth/student/activation/start", { login: matric }), 200, "activation").activationId;
  const e = await waitEmail(mail, (x) => /activation code/.test(x.subject));
  const code = e.body.match(/\b(\d{6})\b/)[1];
  const t = must(await b.post("/api/v1/auth/student/activation/verify", { activationId: act, code }), 200, "verify").activationToken;
  must(await b.post("/api/v1/auth/student/activation/password", { activationToken: t, password: PASSWORD, confirmPassword: PASSWORD }), 204, "password");
  must(await b.post("/api/v1/auth/student/activation/complete", { activationToken: t, acceptPrivacyNotice: true, privacyNoticeVersion: "2026-11" }), 200, "complete");
  must(await ngozi.put("/api/v1/dev/registration/fee-status", { studentId: sid[key], semesterId, status: "PAID" }), 204, "reg fee");
  must(await b.post("/api/v1/registration/me/submit", { electiveIds: electives.map((c) => course[c]), confirm: true }), 201, `register ${key}`);
}
log("earlier results");
const hist = [];
const H = (key, matric, sem, rows) => rows.forEach(([c, u, g, p]) => hist.push({ matricNumber: matric, session: lastSession, semester: sem, courseCode: c, courseTitle: `${c} (earlier)`, units: u, grade: g, point: p }));
H("adeola", "WU/ODL/24/0153", 1, [["CSC 101", 3, "A", 5], ["MTH 101", 3, "A", 5], ["PHY 101", 3, "B", 4], ["CHM 101", 3, "B", 4], ["GST 101", 2, "C", 3], ["GST 103", 2, "D", 2], ["CSC 103", 2, "D", 2]]);
H("adeola", "WU/ODL/24/0153", 2, [["CSC 102", 3, "A", 5], ["MTH 102", 3, "B", 4], ["PHY 102", 3, "B", 4], ["STA 102", 3, "C", 3], ["GST 102", 2, "C", 3], ["CSC 104", 2, "D", 2], ["CSC 106", 2, "D", 2]]);
H("tola", "WU/ODL/24/0220", 2, [["CSC 102", 3, "E", 1], ["MTH 102", 3, "E", 1], ["PHY 102", 3, "E", 1], ["STA 102", 3, "E", 1], ["GST 102", 2, "E", 1], ["CSC 104", 2, "E", 1], ["CSC 106", 2, "E", 1]]);
must(await ngozi.post("/api/v1/results/history/imports", { rows: hist }), 200, "history import");

log("paper exams and scores (B5)");
const kayode = await signedIn(EM("kayode.ojo"));
for (const [code] of CATALOGUE) {
  const ex = id(await kayode.post("/api/v1/exam/exams", { courseId: course[code], mode: "PAPER" }), `exam ${code}`);
  const link = must(await kayode.post(`/api/v1/exam/exams/${ex}/question-paper/upload-link`, { fileName: `${code.replace(" ", "")}-paper.pdf`, size: 40 }), 200, "paper link");
  const put = await fetch(link.url.startsWith("http") ? link.url : GW + link.url, { method: "PUT", headers: { "X-Odel-Host": HOST, "Content-Type": "application/pdf" }, body: `%PDF-1.4\n% ${code} paper\n` });
  if (!put.ok) throw new Error(`paper upload ${put.status}`);
  must(await kayode.put(`/api/v1/exam/exams/${ex}/question-paper`, { key: link.key, fileName: `${code.replace(" ", "")}-paper.pdf` }), 200, "paper");
  must(await kayode.put(`/api/v1/exam/exams/${ex}`, { totalMarks: 70, printAt: new Date(Date.now() + 2 * 86400_000).toISOString(), scoresDueOn: addDays(today, 9), durationMinutes: 120 }), 200, "exam set");
  must(await kayode.post(`/api/v1/exam/exams/${ex}/publish`), 200, "exam publish");
  const lect = await lecturerOf(code);
  const takers = Object.entries(SCORES).filter(([, v]) => v[code]);
  const rows = takers.filter(([, v]) => v[code][1] >= 0).map(([k, v]) => ({ matricNumber: STUDENTS.find((s) => s[0] === k)[3], score: v[code][1] }));
  const batch = must(await lect.post(`/api/v1/exam/exams/${ex}/scores/check`, { rows }), 201, "scores check");
  for (const [k, v] of takers) if (v[code][1] < 0) must(await lect.put(`/api/v1/exam/exams/${ex}/scores/batches/${batch.id}/missing/${sid[k]}`, { decision: "INCOMPLETE" }), 200, "incomplete");
  must(await lect.post(`/api/v1/exam/exams/${ex}/scores/batches/${batch.id}/confirm`), 200, "scores confirm");
  must(await lect.post(`/api/v1/exam/exams/${ex}/marking/complete`), 200, "marking complete");
}

log("the other sheets: coursework typed, submitted and approved up to Senate");
const hod = await signedIn(EM("kehinde.adeyemi"));
const deanApi = await signedIn(EM("aisha.lawal"));
const director = await signedIn(EM("ronke.afolabi"));
await signedIn(EM("gbenga.adewale"));
const sheet = {};
for (const [code] of CATALOGUE) {
  const lect = await lecturerOf(code);
  const list = must(await lect.get("/api/v1/results/sheets"), 200, "sheets");
  for (const s of list.items) sheet[s.course.code] = s.id;
}
for (const [code] of CATALOGUE.filter(([c]) => c !== "CSC 201")) {
  const lect = await lecturerOf(code);
  for (const [k, v] of Object.entries(SCORES)) if (v[code]) must(await lect.put(`/api/v1/results/sheets/${sheet[code]}/rows/${sid[k]}`, { ca: v[code][0] }), 200, `ca ${code}`);
  must(await lect.post(`/api/v1/results/sheets/${sheet[code]}/submit`, { confirm: true }), 200, `submit ${code}`);
  must(await hod.post(`/api/v1/results/sheets/${sheet[code]}/approve`, {}), 200, `hod ${code}`);
  must(await deanApi.post(`/api/v1/results/sheets/${sheet[code]}/approve`, {}), 200, `dean ${code}`);
  must(await director.post(`/api/v1/results/sheets/${sheet[code]}/approve`, {}), 200, `director ${code}`);
}
// the test portal does not know CSC 209 yet: Adeola's CSC 209 record is rejected until the ICT unit adds it
must(await ngozi.put("/api/v1/dev/results/portal", { unknownCourses: ["CSC 209"] }), 200, "portal list");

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
async function shot(page, name, phone = true) {
  n += 1;
  const tag = String(n).padStart(2, "0");
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/${tag} ${name} (1440x900).png`, fullPage: true });
  if (phone) {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${SHOTS}/${tag} ${name} (390x844).png`, fullPage: true });
    await page.setViewportSize({ width: 1440, height: 900 });
  }
  log("shot", tag, name);
}
const vis = (page, label) => page.getByLabel(label).filter({ visible: true });
async function student(matric) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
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
  // 1. RS-01 / RS-02 Dr Bello's CSC 201 sheet
  const fb = await as(EM("funmi.bello"));
  await fb.goto(url("/staff/results"));
  await fb.getByRole("heading", { name: "My result sheets" }).waitFor();
  await shot(fb, "RS-01 my result sheets");
  await fb.getByRole("link", { name: /CSC 201 · Data Structures/ }).first().click();
  await fb.getByRole("heading", { name: /Missing scores/ }).waitFor();
  await shot(fb, "RS-02 score sheet with missing scores");
  const csv = ["matric_number,full_name,ca", "WU/ODL/24/0153,Adeola Okafor,24", "WU/ODL/24/0154,Chidi Nwosu,20", "WU/ODL/24/0220,Tola Bakare,12", "WU/ODL/24/0301,Kemi Ade,35", "WU/ODL/24/9999,Nobody,20"].join("\n");
  await fb.getByRole("button", { name: "Upload coursework" }).click();
  await fb.locator('input[type="file"]').setInputFiles({ name: "csc201-coursework.csv", mimeType: "text/csv", buffer: Buffer.from(csv + "\n") });
  await fb.getByRole("button", { name: "Check the file" }).click();
  await fb.getByText(/ready · \d+ need fixing/).waitFor({ timeout: 20000 });
  await shot(fb, "RS-02 coursework upload row report", false);
  await fb.getByRole("button", { name: /^Add \d+ score/ }).click();
  await fb.getByText(/Coursework added for/).waitFor();
  await vis(fb, "Coursework for Kemi Ade").fill("20");
  await vis(fb, "Coursework for Kemi Ade").press("Enter");
  await fb.waitForTimeout(1500);
  await fb.getByRole("button", { name: "Decide for Chidi" }).click();
  await shot(fb, "RS-02c missing score choices", false);
  await fb.getByRole("dialog").getByText(/Absent without a reason/).click();
  await fb.getByRole("dialog").getByRole("button", { name: "Save" }).click();
  await fb.getByText(/Chidi marked absent/).waitFor();
  await fb.getByRole("button", { name: "Preview and submit" }).click();
  await fb.getByLabel(/The scores are final/).check();
  await shot(fb, "RS-03 RS-04 preview and confirm", false);
  await fb.getByRole("dialog").getByRole("button", { name: "Submit" }).click();
  await fb.getByText(/the sheet is locked/).first().waitFor();
  await shot(fb, "RS-05 submitted and locked");

  // 2. RS-08 / RS-10 the HOD returns it
  const ka = await as(EM("kehinde.adeyemi"));
  await ka.goto(url("/staff/results"));
  await ka.getByRole("heading", { name: /Computer Science/ }).first().waitFor();
  await shot(ka, "RS-08 HOD inbox");
  await ka.goto(url(`/staff/results/sheets/${sheet["CSC 201"]}`));
  await ka.getByRole("button", { name: "Return…" }).click();
  await ka.getByLabel(/What needs fixing/).fill("Chidi Nwosu's special-slot exam has now been marked (51/70). Please replace the Absent before resubmitting.");
  await shot(ka, "RS-10 return with a comment", false);
  await ka.getByRole("button", { name: "Return CSC 201" }).click();
  await ka.getByText(/Returned to Dr Funmi Bello/).waitFor();

  // 3. RS-06 she fixes the score and resubmits with an answer
  await fb.goto(url(`/staff/results/sheets/${sheet["CSC 201"]}`));
  await fb.getByText(/special-slot exam has now been marked/).first().waitFor();
  await vis(fb, "Exam for Chidi Nwosu").fill("51");
  await vis(fb, "Exam for Chidi Nwosu").press("Enter");
  // the server marks the fix since the return (old → new), and keeps it after a reload
  await fb.getByText("Changed since the return", { exact: true }).first().waitFor();
  await fb.getByText(/^was CA .* \(absent\) → \d+ [A-F]$/).first().waitFor();
  await fb.reload();
  await fb.getByText("Changed since the return", { exact: true }).first().waitFor();
  await shot(fb, "RS-06b returned, fixed");
  await fb.getByRole("button", { name: "Preview and resubmit" }).click();
  await fb.getByLabel(/Your answer to/).fill("Chidi's make-up exam is now in (51).");
  await fb.getByLabel(/The scores are final/).check();
  await fb.getByRole("dialog").getByRole("button", { name: "Resubmit" }).click();
  await fb.getByText(/Resubmitted/).first().waitFor();
  await shot(fb, "RS-05b resubmitted with the timeline");

  // 4. HOD sees what changed since her return and approves the course, the dean the department, the director the faculty, the Registry records Senate
  await ka.goto(url("/staff/results"));
  await ka.getByText("Changed since the return: 1 student").first().waitFor();
  await shot(ka, "RS-06b HOD inbox flags the change since the return");
  await ka.goto(url(`/staff/results/sheets/${sheet["CSC 201"]}`));
  await ka.getByText("Changed since the return", { exact: true }).first().waitFor();
  await ka.getByRole("button", { name: "Approve CSC 201" }).click();
  await ka.getByRole("dialog").getByRole("button", { name: "Approve" }).click();
  await ka.getByText(/With the faculty board/).first().waitFor();
  await ka.goto(url("/staff/results/broadsheet"));
  await ka.getByRole("heading", { name: /Broadsheet/ }).waitFor();
  await shot(ka, "RS-09 department broadsheet");
  const al = await as(EM("aisha.lawal"));
  await al.goto(url("/staff/results"));
  await al.getByRole("button", { name: /^Approve Computer Science/ }).click();
  await al.getByLabel("I have looked at the sheets and the flags").check();
  await shot(al, "RS-12 faculty board confirm", false);
  await al.getByRole("dialog").getByRole("button", { name: "Approve" }).click();
  await al.getByText(/approved · with the ODeL director/).waitFor();
  const ra = await as(EM("ronke.afolabi"));
  await ra.goto(url("/staff/results"));
  await shot(ra, "RS-13a director inbox");
  await ra.getByRole("button", { name: /^Approve Faculty of Science/ }).click();
  await ra.getByLabel("I have looked at the sheets and the flags").check();
  await ra.getByRole("dialog").getByRole("button", { name: "Approve" }).click();
  await ra.getByText(/approved · waiting for senate/i).waitFor();
  const ga = await as(EM("gbenga.adewale"));
  await ga.goto(url("/staff/results"));
  await ga.getByRole("heading", { name: "Senate approvals" }).waitFor();
  // RS-17a: the waiting sheets by faculty and department
  await ga.getByRole("heading", { name: /^Faculty of Science · Computer Science/ }).waitFor();
  await ga.getByText(/^Waiting for Senate · \d+ course sheets · \d+ students · 1 faculty$/).waitFor();
  await shot(ga, "RS-17a waiting for Senate by faculty and department");
  await ga.getByLabel("Senate minute reference").fill("SEN/2027/04/12");
  await shot(ga, "RS-17 record Senate approval");
  await ga.getByRole("button", { name: "Record Senate approval" }).click();
  await ga.getByText(/Senate approval recorded/).waitFor();

  // 5. RS-15g the Registry finds a student to hold (no "cannot search"), then RS-15 holds and publishing: scheduled, cancelled, then now
  await ga.goto(url("/staff/results/publish"));
  await ga.getByRole("button", { name: "Hold a student's results…" }).click();
  await ga.getByRole("textbox", { name: "Student", exact: true }).fill("Kemi");
  await ga.getByRole("button", { name: /Kemi Ade/ }).waitFor();
  if (await ga.getByText(/cannot search/).count()) throw new Error("the Registry still cannot search students");
  await shot(ga, "RS-15g Registry finds the student to hold", false);
  await ga.keyboard.press("Escape");
  await ra.goto(url("/staff/results/publish"));
  await ra.getByRole("button", { name: "Hold a student's results…" }).click();
  await ra.getByRole("textbox", { name: "Student", exact: true }).fill("Kemi");
  await ra.getByRole("button", { name: /Kemi Ade/ }).click();
  await ra.getByText("Exam conduct case not yet decided", { exact: true }).click();
  await ra.getByRole("textbox", { name: "The case" }).fill("GST 201 paper exam · with the misconduct panel");
  await ra.getByRole("button", { name: "Hold results" }).click();
  await ra.getByText(/Held · Kemi Ade/).waitFor();
  await shot(ra, "RS-15 publish with released and held");
  await ra.getByText("At a set date and time").click();
  await ra.getByRole("button", { name: /^Schedule for/ }).click();
  await ra.getByLabel(/I have checked/).check();
  await ra.getByRole("dialog").getByRole("button", { name: "Schedule" }).click();
  await ra.getByText(/Results will be published on/).waitFor();
  await shot(ra, "RS-15d scheduled", false);
  await ra.getByRole("button", { name: "Cancel schedule" }).click();
  await ra.getByText("Now", { exact: true }).click();
  await ra.getByRole("button", { name: /^Publish to/ }).click();
  await ra.getByLabel(/I have checked/).check();
  await shot(ra, "RS-15e publish now confirm", false);
  await ra.getByRole("dialog").getByRole("button", { name: "Publish now" }).click();
  await ra.getByText(/results published ·/).waitFor({ timeout: 30000 });

  // G-02 Adeola's results and her statement
  const ad = await student("WU/ODL/24/0153");
  await ad.goto(url("/"));
  await shot(ad, "Home results card");
  await ad.goto(url("/results"));
  await ad.getByText("3.28").first().waitFor({ timeout: 20000 });
  await ad.getByText("3.50").first().waitFor();
  await ad.getByText(/Carry-over: STA 201/).waitFor();
  const code = (await ad.locator("span.font-mono.text-h4").first().innerText()).trim();
  await shot(ad, "G-02 semester results GPA 3.28 CGPA 3.50");
  const pdf = await ad.request.get(url(`/api/v1/results/me/semesters/${semesterId}/statement.pdf`));
  log("statement", pdf.status(), pdf.headers()["content-type"]);
  await ad.goto(url("/results/history"));
  await shot(ad, "G-03 CGPA history");
  await ad.goto(url("/results/progress"));
  await shot(ad, "G-04 progress to graduation");
  const anonPage = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  PAGES.push(anonPage);
  await anonPage.goto(url(`/verify-results?code=${encodeURIComponent(code)}`));
  await anonPage.getByText("This statement is genuine.").waitFor();
  await shot(anonPage, "Statement check genuine");
  const kemi = await student("WU/ODL/24/0301");
  await kemi.goto(url("/results"));
  await kemi.getByText(/held/i).first().waitFor();
  await shot(kemi, "G-01c held conduct case");
  const tola = await student("WU/ODL/24/0220");
  await tola.goto(url("/results"));
  await shot(tola, "E-33 probation");

  // 6. RS-16 the portal rejects Adeola's CSC 209 record; the ICT unit adds the course; retry
  await ra.goto(url("/staff/results/sync"));
  await ra.getByText(/rejected/).first().waitFor({ timeout: 30000 });
  await shot(ra, "RS-16 portal sync");
  await ra.getByRole("link", { name: "See why" }).first().click();
  await ra.getByRole("link", { name: /Rejected \(/ }).click();
  await ra.getByRole("button", { name: "Details" }).first().click();
  await ra.getByText(/then retry/).first().waitFor();
  await shot(ra, "RS-16c record detail", false);
  await ra.keyboard.press("Escape");
  must(await ngozi.put("/api/v1/dev/results/portal", { unknownCourses: [] }), 200, "portal list cleared");
  await ra.getByRole("button", { name: "Sync again" }).click();
  await ra.getByText(/accepted/).first().waitFor();
  await shot(ra, "RS-16b retried", false);

  // 7. RS-07 Dr Lawal asks to change Adeola's CSC 203 exam (34 → 42); RS-11 HOD; RS-11b director
  const ml = await as(EM("musa.lawal"));
  await ml.goto(url(`/staff/results/sheets/${sheet["CSC 203"]}`));
  await ml.getByRole("row", { name: /Adeola Okafor/ }).getByRole("button", { name: "Request a change" }).click();
  await ml.getByLabel(/New exam score/).fill("42");
  await ml.getByLabel("Why it changes").fill("Question 3 was re-marked: 8 marks were not added.");
  await ml.getByLabel("Evidence").fill("Script page 4 re-marked");
  await shot(ml, "RS-07 request a change", false);
  await ml.getByRole("button", { name: "Send to the HOD" }).click();
  await ml.getByText(/Sent to the HOD/).waitFor();
  await ka.goto(url("/staff/results/changes"));
  await ka.getByRole("button", { name: "Approve", exact: true }).click();
  await ka.getByRole("dialog").getByRole("button", { name: "Approve" }).click();
  await ka.getByText(/Approved · sent to the ODeL director/).waitFor();
  await ra.goto(url("/staff/results/changes"));
  await ra.getByRole("button", { name: "Sign off", exact: true }).click();
  await ra.getByRole("dialog").getByRole("button", { name: "Sign off and apply" }).click();
  await ra.getByText(/GPA 3.28 → 3.44, CGPA 3.50 → 3.56/).waitFor({ timeout: 20000 });
  await shot(ra, "RS-11b signed off with the new GPA and CGPA");
  await ad.goto(url("/results"));
  await ad.getByText("Result corrected").waitFor({ timeout: 20000 });
  await shot(ad, "E-34 result corrected GPA 3.44 CGPA 3.56");
  await anonPage.goto(url(`/verify-results?code=${encodeURIComponent(code)}`));
  await anonPage.getByText(/replaced by an amended one/).waitFor();
  await shot(anonPage, "Statement check replaced", false);
  await ga.goto(url("/staff/results/senate"));
  await ga.getByLabel("Senate minute reference").fill("SEN/2027/07/03");
  await ga.getByRole("button", { name: /Record that Senate noted/ }).click();
  await ga.getByText(/noted by Senate/).waitFor();
  await shot(ga, "RS-17c changes noted");

  // 8. RS-14 the audit trail
  await ra.goto(url("/staff/results/audit"));
  await shot(ra, "RS-14 audit trail");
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
