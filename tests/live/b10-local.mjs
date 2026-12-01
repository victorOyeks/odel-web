// B10 (Full operations) journey against the LOCAL backend (gateway :9300) and this web app (next start, ODEL_API_URL=http://localhost:9300).
// A fresh university is set up through the API (like the backend's OperationsJourneyTest): MTH 202 · Linear Algebra II with exam officer
// Mr Kayode Ojo, Akure (Room 1, Hall) with Mrs Bisi Ade, Registry Mr Femi Adewale, director Dr Ronke Afolabi; Adeola and Chidi registered
// (Chidi's results held). Then the screens in Chromium with a fake camera: PR-03 rules → PX camera refused → PX-01 … PX-06 (photos, two
// warnings, her phone refused, submitted) → PR-01 / PR-02 / PR-02b cleared → PX-07 → TR / RX (hold, release, sign, verify, Chidi refused)
// → broadsheet per programme, reports, NUC pack → CT-01 / CT-02b clash with the free room, out of use → CT-03 / CT-04 issue assigned and
// resolved → console: universities search, a feature switched off (feature_off) and on, platform health, a support view.
// Run: ODEL_INTERNAL_API_KEY=… STUDENT_PASSWORD=… WEB=localhost:3172 SHOTS=<folder> bun tests/live/b10-local.mjs
// (reset the local provider first: scratchpad reset-provider-2fa.sh + reset-provider-password.sh)
// No secrets in this file: the internal key and the student password come from the environment; the provider's console password is
// made up per run; staff two-step secrets come from the API at set-up.
import { chromium } from "playwright";
import { createHmac, randomBytes } from "node:crypto";
import { mkdirSync } from "node:fs";

const GW = process.env.GW ?? "http://127.0.0.1:9300";
const WEB = process.env.WEB ?? "localhost:3000";
const NOTIFY = process.env.NOTIFY ?? "http://127.0.0.1:9303";
const INTERNAL_KEY = process.env.ODEL_INTERNAL_API_KEY;
const PASSWORD = process.env.STUDENT_PASSWORD;
if (!INTERNAL_KEY || !PASSWORD) throw new Error("Set ODEL_INTERNAL_API_KEY and STUDENT_PASSWORD (the local dev values) in the environment.");
const SHOTS = process.env.SHOTS ?? `${process.env.HOME}/Desktop/ODeL test screenshots/B10 web (${new Date().toISOString().slice(0, 10)})`;
mkdirSync(SHOTS, { recursive: true });
const run = Date.now().toString(36).slice(-5);
const slug = `wes-b10w-${run}`;
const HOST = `${slug}.${WEB}`;
const DOMAIN = `${slug}.edu.ng`;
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
const tenantId = must(await chuka.post("/api/v1/platform/tenants", { name: `Wesley University (${slug})`, shortName: "Wesley ODeL", slug, googleDomain: DOMAIN, firstAdmin: { fullName: "Mrs Ngozi Adebayo", email: `ngozi.adebayo@${DOMAIN}` }, branding: { primaryColor: "#1A2368", accentColor: "#C27808" } }), 201, "tenant").id;
const API = {};
const signedIn = async (email) => (API[email] ??= await staffSignIn(email));
const ngozi = await signedIn(`ngozi.adebayo@${DOMAIN}`);
const id = (r, what) => must(r, 201, what).id;
const EM = (n) => `${n}@${DOMAIN}`;
const faculty = id(await ngozi.post("/api/v1/academic/faculties", { name: "Faculty of Science", code: "SCI" }), "faculty");
const dept = id(await ngozi.post("/api/v1/academic/departments", { facultyId: faculty, name: "Mathematics", code: "MTH" }), "dept");
const programme = id(await ngozi.post("/api/v1/academic/programmes", { departmentId: dept, name: "B.Sc. Mathematics", code: "BSC-MTH-ODL", degree: "B.Sc.", durationYears: 4, entryLevels: [100, 200] }), "programme");
const akure = id(await ngozi.post("/api/v1/academic/centres", { name: "Akure Study Centre", code: "AKR", address: "1 Oba Adesida Road", state: "Ondo", phone: "0803 555 0117" }), "akure");
const lagos = id(await ngozi.post("/api/v1/academic/centres", { name: "Lagos (Ikeja) Study Centre", code: "LAG", address: "2 Allen Avenue", state: "Lagos", phone: "0803 555 0142" }), "lagos");
const room1 = id(await ngozi.post(`/api/v1/academic/centres/${akure}/rooms`, { name: "Room 1", seats: 30, computers: 30 }), "room1");
id(await ngozi.post(`/api/v1/academic/centres/${akure}/rooms`, { name: "Hall", seats: 120, computers: 0 }), "hall");
const course = {};
for (const [code, title] of [["MTH 202", "Linear Algebra II"], ["MTH 203", "Real Analysis"], ["MTH 205", "Numerical Methods"], ["STA 201", "Statistics"], ["GST 201", "Entrepreneurship Studies"]])
  course[code] = id(await ngozi.post("/api/v1/academic/courses", { code, title, units: 3, level: 200, semester: 1, offeredTo: [{ programmeId: programme, kind: "COMPULSORY" }] }), code);
const sess = must(await ngozi.post("/api/v1/academic/sessions", { name: `${year}/${year + 1}`, makeActive: true, semesters: [{ number: 1, startsOn: addDays(today, -60), endsOn: addDays(today, 60), registration: { opensOn: addDays(today, -1), closesOn: addDays(today, 5), lateClosesOn: addDays(today, 10) } }, { number: 2, startsOn: addDays(today, 70), endsOn: addDays(today, 190) }] }), 201, "session");
const semesterId = sess.semesters[0].id;
const person = async (fullName, email, roles) => id(await ngozi.post("/api/v1/people", { fullName, email, roles }), fullName);
const kayodeId = await person("Mr Kayode Ojo", EM("kayode.ojo"), [{ role: "EXAM_OFFICER", scopeType: "UNIVERSITY" }]);
const kunleId = await person("Prof. Kunle Ade", EM("kunle.ade"), [{ role: "LECTURER", scopeType: "COURSE", scopeId: course["MTH 202"] }]);
const bisiId = await person("Mrs Bisi Ade", EM("bisi.ade"), [{ role: "CENTRE_COORDINATOR", scopeType: "CENTRE", scopeId: akure }]);
await person("Mr Femi Adewale", EM("femi.adewale"), [{ role: "REGISTRY", scopeType: "UNIVERSITY" }]);
await person("Dr Ronke Afolabi", EM("ronke.afolabi"), [{ role: "ODEL_DIRECTOR", scopeType: "UNIVERSITY" }]);
must(await ngozi.put(`/api/v1/academic/staffing/courses/${course["MTH 202"]}`, { lecturerId: kunleId, examOfficerId: kayodeId, notify: false }), 200, "staffing");
must(await ngozi.put(`/api/v1/academic/staffing/centres/${akure}`, { coordinatorId: bisiId, notify: false }), 200, "coordinator");

log("students");
const sid = {};
const mailOf = (k) => `${k}@students-${run}.test`;
for (const [key, surname, first, matric] of [["adeola", "Okafor", "Adeola", "WU/ODL/24/0153"], ["chidi", "Nwosu", "Chidi", "WU/ODL/24/0154"]]) {
  sid[key] = id(await ngozi.post("/api/v1/students", { surname, firstName: first, matricNumber: matric, programmeCode: "BSC-MTH-ODL", level: 200, centreCode: "AKR", email: mailOf(key), sendWelcome: false }), matric);
  const b = new Api(HOST);
  const act = must(await b.post("/api/v1/auth/student/activation/start", { login: matric }), 200, "activation").activationId;
  const e = await waitEmail(mailOf(key), (x) => /activation code/.test(x.subject));
  const t = must(await b.post("/api/v1/auth/student/activation/verify", { activationId: act, code: e.body.match(/\b(\d{6})\b/)[1] }), 200, "verify").activationToken;
  must(await b.post("/api/v1/auth/student/activation/password", { activationToken: t, password: PASSWORD, confirmPassword: PASSWORD }), 204, "password");
  must(await b.post("/api/v1/auth/student/activation/complete", { activationToken: t, acceptPrivacyNotice: true, privacyNoticeVersion: "2026-11" }), 200, "complete");
  must(await ngozi.put("/api/v1/dev/registration/fee-status", { studentId: sid[key], semesterId, status: "PAID" }), 204, "fee");
  must(await b.post("/api/v1/registration/me/submit", { electiveIds: [], confirm: true }), 201, `register ${key}`);
}

log("MTH 202: bank, CBT exam, then online (the window opened 5 minutes ago)");
const kayode = await signedIn(EM("kayode.ojo"));
const bank = must(await kayode.post("/api/v1/exam/banks", { courseId: course["MTH 202"], topics: ["Determinants"], reviewRequired: false }), 201, "bank");
for (const [m, right] of [["[[2, 1], [4, 3]]", "2"], ["[[3, 1], [2, 4]]", "10"], ["[[1, 2], [3, 4]]", "-2"], ["[[5, 0], [0, 1]]", "5"]]) {
  const others = ["2", "10", "-2", "5", "7"].filter((x) => x !== right).slice(0, 3);
  must(await kayode.post(`/api/v1/exam/banks/${bank.id}/questions`, { type: "SINGLE", text: `What is the determinant of the matrix ${m}?`, options: [{ text: right, correct: true }, ...others.map((t) => ({ text: t, correct: false }))], topicId: bank.topics[0].id, difficulty: "EASY" }), 201, "question");
}
const examId = must(await kayode.post("/api/v1/exam/exams", { courseId: course["MTH 202"], mode: "CBT" }), 201, "exam").id;
must(await kayode.put(`/api/v1/exam/exams/${examId}`, { durationMinutes: 60, rules: [{ topicId: bank.topics[0].id, easy: 4, medium: 0, hard: 0 }], scoresDueOn: addDays(today, 20) }), 200, "exam setup");
const opens = new Date(Date.now() - 5 * 60_000);
must(await kayode.put(`/api/v1/exam/exams/${examId}/online-rules`, { online: true, opensAt: opens.toISOString(), closesAt: new Date(opens.getTime() + 3 * 3600_000).toISOString() }), 200, "online rules");
must(await kayode.post(`/api/v1/exam/banks/${bank.id}/lock`, { until: addDays(today, 30) }), 200, "lock");
must(await kayode.post(`/api/v1/exam/exams/${examId}/publish`, {}), 200, "publish");

log("transcripts: earlier results imported; Chidi's results held");
const rows = [];
for (const matric of ["WU/ODL/24/0153", "WU/ODL/24/0154"]) {
  rows.push({ matricNumber: matric, session: `${year - 1}/${year}`, semester: 1, courseCode: "MTH 101", courseTitle: "Elementary Mathematics I", units: 3, grade: "A", point: 5, total: 74 });
  rows.push({ matricNumber: matric, session: `${year - 1}/${year}`, semester: 1, courseCode: "GST 101", courseTitle: "Use of English", units: 2, grade: "B", point: 4, total: 63 });
}
must(await ngozi.post("/api/v1/results/history/imports", { rows }), 200, "history import");
const adewale = await signedIn(EM("femi.adewale"));
must(await adewale.post("/api/v1/results/holds", { studentId: sid.chidi, semesterId, reason: "CONDUCT", note: "Exam misconduct panel, case 14" }), 201, "hold");

log("a MTH 202 revision tutorial in Room 1, two days on, 10:00–12:00");
const bisiApi = await signedIn(EM("bisi.ade"));
const day = addDays(today, 2);
must(await bisiApi.post(`/api/v1/centre/centres/${akure}/sessions`, { kind: "TUTORIAL", courseId: course["MTH 202"], title: "MTH 202 revision", roomId: room1, date: day, startTime: "10:00", endTime: "12:00", tellStudents: false }), 201, "tutorial");
const refresh = async () => {
  for (let i = 0; i < 60; i++) {
    const r = await ngozi.post("/api/v1/dev/reporting/refresh", { nightly: false });
    if (r.status === 200) return;
    if (r.status !== 409) throw new Error(`refresh ${r.status} ${r.text.slice(0, 200)}`);
    await new Promise((res) => setTimeout(res, 1000));
  }
};

// ---------------------------------------------------------------- the screens
const browser = await chromium.launch({ headless: !process.env.HEADED, args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] });
const PAGES = [];
const url = (p) => `http://${HOST}${p}`;
const curl = (p) => `http://console.${WEB}${p}`;
let n = 0;
async function shot(page, name, phone = false) {
  n += 1;
  const size = phone ? { width: 390, height: 844 } : { width: 1440, height: 900 };
  await page.setViewportSize(size);
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${SHOTS}/${String(n).padStart(2, "0")} ${name} (${size.width}x${size.height}).png`, fullPage: true });
  log("shot", n, name);
}
async function staffPage(email) {
  const b = await signedIn(email);
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  await ctx.addCookies(Object.entries(b.cookies).map(([name, value]) => ({ name, value, domain: HOST.split(":")[0], path: "/" })));
  const p = await ctx.newPage();
  PAGES.push(p);
  return p;
}
async function student(matric, { camera = true } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  if (!camera) await ctx.addInitScript(() => { if (navigator.mediaDevices) navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException("Permission denied", "NotAllowedError")); });
  const p = await ctx.newPage();
  PAGES.push(p);
  await p.goto(url("/sign-in"));
  await p.getByLabel(/Matric number or email/).fill(matric);
  await p.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await p.getByRole("button", { name: /^Sign in/ }).click();
  await p.waitForURL((u) => !u.pathname.startsWith("/sign-in"));
  return p;
}
/** A tab switch: the page goes hidden, then visible again (one TAB_SWITCH event). */
const leave = async (p) => {
  const set = (state) =>
    p.evaluate((st) => {
      Object.defineProperty(document, "visibilityState", { value: st, configurable: true });
      document.dispatchEvent(new Event("visibilitychange"));
    }, state);
  await set("hidden");
  await p.waitForTimeout(700);
  await set("visible");
};
const pick = async (page, scope, label, option) => {
  await scope.getByLabel(label, { exact: true }).click();
  await page.getByRole("listbox").getByRole("option", { name: option }).click();
};

async function main() {
  // PR-03
  const kp = await staffPage(EM("kayode.ojo"));
  await kp.goto(url(`/staff/exams/${examId}/online`));
  await kp.getByRole("heading", { name: /Online exam rules · MTH 202/ }).waitFor();
  await shot(kp, "PR-03 online exam rules");

  // PX-01b camera refused (Chidi's browser blocks the camera)
  const blocked = await student("WU/ODL/24/0154", { camera: false });
  await blocked.goto(url("/exams"));
  await blocked.getByRole("heading", { name: "Online exams (from home)" }).waitFor();
  await shot(blocked, "PX exams page with the online exam");
  await blocked.goto(url(`/exams/online/${examId}`));
  await blocked.getByRole("button", { name: "Check my camera" }).click();
  await blocked.getByText("Your camera is blocked").waitFor();
  await shot(blocked, "PX-01b camera refused");

  // PX-01 … PX-06 Adeola
  const a = await student("WU/ODL/24/0153");
  await a.goto(url(`/exams/online/${examId}`));
  await a.getByRole("button", { name: "Check my camera" }).click();
  await a.getByRole("heading", { name: "The exam rules" }).waitFor();
  await a.getByLabel("I have read the rules and I agree to sit the exam with my camera on").check();
  await shot(a, "PX-02 consent");
  await a.getByRole("button", { name: "Agree and continue" }).click();
  await a.getByRole("button", { name: "Start the exam" }).click();
  await a.getByText("Question 1 of 4 · 1 mark").waitFor();
  await a.getByRole("radiogroup").getByRole("radio").first().click();
  await a.getByText(/^Saved \d/).waitFor({ timeout: 15000 });
  await a.waitForTimeout(4000); // the first photo: upload link → PUT → confirm
  if (await a.getByText("Your camera photo did not send").count()) throw new Error("the photo did not send");
  await leave(a);
  await a.getByText("Warning 1 of 3").first().waitFor();
  await leave(a);
  await a.getByText("Warning 2 of 3").first().waitFor();
  await shot(a, "PX-04 the exam with camera and warning 2 of 3");
  const ph = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await ph.addCookies((await a.context().cookies()).filter((c) => c.name === "ODEL_SESSION"));
  const phone = await ph.newPage();
  PAGES.push(phone);
  await phone.goto(url(`/exams/online/${examId}`));
  await phone.getByRole("button", { name: "Carry on" }).click();
  await phone.getByText("This exam is open on another device").waitFor();
  await shot(phone, "PX second device refused", true);
  await a.getByRole("button", { name: "Question 4" }).click();
  await a.getByRole("button", { name: "Submit exam" }).click();
  await shot(a, "PX-04d submit the exam");
  await a.getByRole("alertdialog").getByRole("button", { name: "Submit now" }).click();
  await a.getByRole("heading", { name: "Your exam is submitted" }).waitFor();
  await shot(a, "PX-06 submitted");

  // PR-01 / PR-02 / PR-02b
  await kp.goto(url("/staff/proctoring"));
  await kp.locator("table").getByText(/Left the exam twice/).waitFor();
  await shot(kp, "PR-01 review queue");
  await kp.locator("table").getByRole("link", { name: "Adeola Okafor", exact: true }).click();
  await kp.getByRole("heading", { name: "Adeola Okafor", level: 1 }).waitFor();
  await shot(kp, "PR-02 sitting timeline and photos");
  await kp.getByRole("button", { name: "Decide" }).click();
  await kp.getByRole("dialog").getByLabel("Note (what you saw)").fill("Both tab switches were under ten seconds; the phone attempt was the same student, refused at once.");
  await kp.getByRole("dialog").getByRole("button", { name: "Save decision" }).click();
  await kp.getByText("Cleared · the student is told and the score is released").waitFor();
  await shot(kp, "PR-02b cleared");
  await a.goto(url(`/exams/online/${examId}`));
  await a.getByText("Reviewed · released for marking").first().waitFor();
  await shot(a, "PX-07 review result");
  await shot(a, "PX-07 review result", true);

  // TR / RX
  await a.setViewportSize({ width: 1440, height: 900 });
  await a.goto(url("/results/transcripts"));
  await a.getByRole("button", { name: "Request a transcript" }).first().click();
  const form = a.getByRole("dialog", { name: "Request a transcript" });
  await form.getByLabel("Who receives it").fill("MTN Foundation Scholarships");
  await form.getByLabel("Receiver's email address").fill(`scholarships-${run}@mtnfoundation.test`);
  await form.getByLabel("What is it for? (optional)").fill("Scholarship application");
  await shot(a, "TR-01 request an official transcript");
  await form.getByRole("button", { name: /^Request · ₦5,000/ }).click();
  await a.getByText(/Request sent · TRN-/).waitFor();
  await shot(a, "TR-02 being checked");
  const tUrl = a.url().split("?")[0];
  const chidi = await student("WU/ODL/24/0154");
  await chidi.goto(url("/results/transcripts"));
  await chidi.getByRole("button", { name: "Request a transcript" }).first().click();
  await chidi.getByRole("dialog").getByText("Student copy (not official) · ₦2,000").click();
  await chidi.getByRole("dialog").getByRole("button", { name: /^Request · ₦2,000/ }).click();
  await chidi.getByText("You cannot request a transcript yet").waitFor();
  await shot(chidi, "TR-01 refused results on hold");
  const fp = await staffPage(EM("femi.adewale"));
  await fp.goto(url("/staff/transcripts"));
  await fp.getByRole("link", { name: /TRN-\d+ · Adeola Okafor/ }).waitFor();
  await shot(fp, "RX-01 Registry list");
  await fp.getByRole("link", { name: /TRN-\d+ · Adeola Okafor/ }).click();
  await fp.getByRole("button", { name: "Put on hold" }).click();
  await fp.getByRole("dialog").getByLabel("Reason").fill("The receiver's details need confirming");
  await fp.getByRole("dialog").getByLabel("Message to the student (optional)").fill("MTN Foundation's email address was returned as not found. Please confirm the right address.");
  await fp.getByRole("dialog").getByRole("button", { name: "Put on hold" }).click();
  await fp.getByText(/on hold · Adeola Okafor is told/).waitFor();
  await shot(fp, "RX-02b on hold");
  await a.goto(tUrl);
  await a.getByText(/On hold · The receiver's details need confirming/).waitFor();
  await shot(a, "TR-02 on hold", true);
  await fp.getByRole("button", { name: "Release the hold" }).click();
  await fp.getByText(/Hold released/).waitFor();
  await fp.getByRole("button", { name: "Sign and issue" }).click();
  await fp.getByRole("alertdialog").getByRole("button", { name: "Sign now" }).click();
  await fp.getByText(/Signed · verification code TRN-/).waitFor();
  const code = (await fp.getByText(/Signed · verification code TRN-/).textContent()).match(/TRN-[A-Z0-9]{4}-[A-Z0-9]{4}/)[0];
  await shot(fp, "RX-02d signed with the code");
  await a.goto(tUrl);
  await a.getByText(code).first().waitFor();
  await shot(a, "TR-03 signed with download", true);
  const anon = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  PAGES.push(anon);
  await anon.goto(url(`/verify-results?code=${code}`));
  await anon.getByText("TRANSCRIPT", { exact: true }).waitFor();
  await shot(anon, "TR-04 verify a transcript", true);

  // broadsheet, reports, NUC pack
  await refresh();
  const rp = await staffPage(EM("ronke.afolabi"));
  await rp.goto(url(`/staff/results/broadsheet?departmentId=${dept}&level=200&programmeId=${programme}`));
  await rp.getByRole("heading", { name: /Broadsheet · B\.Sc\. Mathematics 200L/ }).waitFor();
  const xl = rp.waitForEvent("download");
  await rp.getByRole("button", { name: "Excel" }).click();
  log("broadsheet", (await xl).suggestedFilename());
  const pd = rp.waitForEvent("download");
  await rp.getByRole("button", { name: "PDF" }).click();
  log("broadsheet", (await pd).suggestedFilename());
  await shot(rp, "RS-09d broadsheet per programme");
  await rp.goto(url("/staff/dashboard/reports"));
  await pick(rp, rp, "Report", "Assessment completion");
  await rp.getByRole("button", { name: "Show report" }).click();
  await rp.getByRole("heading", { name: /Assessment completion/ }).waitFor();
  const zip = rp.waitForEvent("download");
  await rp.getByRole("button", { name: "Build and download the pack" }).click();
  log("NUC pack", (await zip).suggestedFilename());
  await rp.getByText(/Pack ready/).waitFor();
  await shot(rp, "RP-02d assessment completion and RP-04 NUC pack");

  // CT-01 / CT-02b
  const bp = await staffPage(EM("bisi.ade"));
  await bp.goto(url(`/staff/centre/timetable?week=${day}`));
  await bp.getByText("MTH 202 revision").first().waitFor();
  await bp.getByRole("button", { name: "Book a room" }).click();
  const book = bp.getByRole("dialog", { name: "Book a room" });
  await pick(bp, book, "Room", /^Room 1/);
  await book.getByLabel("Title").fill("Tutors' meeting");
  await book.getByLabel("Date").fill(day);
  await book.getByLabel("Starts").fill("11:00");
  await book.getByLabel("Ends").fill("13:00");
  await book.getByRole("button", { name: "Book the room" }).click();
  await book.getByText(/Room 1 has .* Free instead: Hall\./).waitFor();
  await shot(bp, "CT-02b clash offers the free room");
  await book.getByRole("button", { name: "Use Hall instead" }).click();
  await bp.getByText(/Hall booked/).waitFor();
  await shot(bp, "CT-01 room timetable with the booking");
  const r1 = bp.locator("section").filter({ has: bp.getByRole("heading", { name: "Room 1 · 30 seats" }) });
  await r1.getByRole("button", { name: "Out of use" }).click();
  await bp.getByRole("dialog").getByLabel("Why").fill("The roof is leaking");
  await bp.getByRole("dialog").getByRole("button", { name: "Mark out of use" }).click();
  await bp.getByText("Out of use · The roof is leaking").waitFor();
  await shot(bp, "CT-01b room out of use");
  await r1.getByRole("button", { name: "Back in use" }).click();
  await bp.getByText(/back in use/i).first().waitFor();

  // CT-03 / CT-04
  await bp.goto(url("/staff/issues"));
  await bp.getByRole("button", { name: "Log an issue" }).click();
  const lg = bp.getByRole("dialog");
  await lg.getByLabel("Title").fill("Generator down since morning");
  await lg.getByLabel("What is happening (optional)").fill("The 20 kVA generator will not start.");
  await lg.getByLabel("It affects an exam room in the next 7 days").check();
  await shot(bp, "CT-04 log an issue");
  await lg.getByRole("button", { name: "Log the issue" }).click();
  await bp.getByText(/Issue logged/).waitFor();
  await bp.getByRole("button", { name: "Add an update" }).click();
  await pick(bp, bp.getByRole("dialog"), "Status", "Assigned to someone");
  await bp.getByRole("dialog").getByLabel("Who is fixing it").fill("Mr Tunde (electrician)");
  await bp.getByRole("dialog").getByLabel("What has changed").fill("Electrician booked for 9 am tomorrow.");
  await bp.getByRole("dialog").getByRole("button", { name: "Post update" }).click();
  await bp.getByText("Update posted · Assigned").waitFor();
  await bp.getByRole("button", { name: "Add an update" }).click();
  await pick(bp, bp.getByRole("dialog"), "Status", "Resolved");
  await bp.getByRole("dialog").getByLabel("What has changed").fill("New starter fitted; tested for an hour.");
  await bp.getByRole("dialog").getByRole("button", { name: "Post update" }).click();
  await bp.getByText("Update posted · Resolved").waitFor();
  await shot(bp, "CT-03b issue history resolved");
  await bp.goto(url(`/staff/issues?centre=${lagos}`));
  await bp.getByRole("heading", { name: "This is not your centre" }).waitFor();
  await shot(bp, "CT-03 another centre refused");
  await kp.goto(url("/staff/issues?status=ALL"));
  await kp.getByRole("link", { name: "Generator down since morning", exact: true }).waitFor();
  await shot(kp, "CT-05 every centre's issues (exam officer)");

  // console
  const cctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await cctx.addCookies(Object.entries(chuka.cookies).map(([name, value]) => ({ name, value, domain: `console.${WEB}`.split(":")[0], path: "/" })));
  const cp = await cctx.newPage();
  PAGES.push(cp);
  await cp.goto(curl(`/?q=${slug}`));
  await cp.getByRole("link", { name: new RegExp(slug) }).first().waitFor();
  await shot(cp, "SA-01 universities search");
  await cp.goto(curl(`/features?tenant=${tenantId}`));
  await cp.getByRole("switch", { name: /Online proctored exams/ }).click();
  await cp.getByRole("dialog").getByLabel("Reason").fill("The university asked to pause online exams for a week.");
  await shot(cp, "SA-07b switch off with a reason");
  await cp.getByRole("dialog").getByRole("button", { name: "Switch off" }).click();
  await cp.getByText(/switched off · logged/).waitFor();
  await shot(cp, "SA-07 feature switches");
  await kp.waitForTimeout(31_000); // services keep the switch for 30 seconds
  await kp.goto(url("/staff/proctoring"));
  await kp.getByText(/Online proctored exams are switched off for your university/).waitFor();
  await shot(kp, "feature_off on the review queue");
  await cp.getByRole("switch", { name: /Online proctored exams/ }).click();
  await cp.getByRole("dialog").getByLabel("Reason").fill("Back on after the pause.");
  await cp.getByRole("dialog").getByRole("button", { name: "Switch on" }).click();
  await cp.getByText(/switched on · logged/).waitFor();
  await cp.goto(curl("/health"));
  await cp.getByRole("button", { name: "Check now" }).click();
  await cp.waitForTimeout(3000);
  await shot(cp, "SA-06 platform health");
  await cp.goto(curl(`/support?q=${encodeURIComponent(`adeola@students-${run}`)}`));
  await cp.getByRole("button", { name: "View account" }).first().click();
  await cp.getByRole("dialog").getByRole("button", { name: "Start the view" }).click();
  await cp.getByRole("dialog").getByText(/ticket/i).first().waitFor();
  await shot(cp, "SA-08b reason and ticket required");
  await cp.getByRole("dialog").getByLabel("Why do you need to look?").fill("Adeola cannot see her MTH 202 review result");
  await cp.getByRole("dialog").getByLabel("Linked ticket (required)").fill("TK-2047");
  await cp.getByRole("dialog").getByRole("button", { name: "Start the view" }).click();
  await cp.getByRole("button", { name: "End view" }).waitFor();
  await shot(cp, "SA-08c support view with the banner");
  await shot(cp, "SA-08c support view", true);
  const viewId = cp.url().split("/").pop();
  must(await chuka.post(`/api/v1/dev/support-views/${viewId}/expire`, {}), 204, "expire");
  await cp.reload();
  await cp.getByRole("heading", { name: "This support view has ended" }).waitFor();
  await shot(cp, "SA-08d support view ended");
  await cp.goto(curl(`/audit?tenantId=${tenantId}`));
  await cp.waitForTimeout(1000);
  await shot(cp, "SA-09 audit trail with the support view and the switch");
  log("done", SHOTS);
}
try {
  await main();
} catch (e) {
  console.error(e);
  for (const [i, p] of PAGES.entries()) await p.screenshot({ path: `${SHOTS}/zz-failed-${i}.png`, fullPage: true }).catch(() => undefined);
  process.exitCode = 1;
}
await browser.close();
