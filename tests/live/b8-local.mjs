// B8 (Assessments) journey against the LOCAL backend (gateway :9300) and this web app (next start, ODEL_API_URL=http://localhost:9300).
// A fresh university is set up through the API (like the backend's AssessmentsJourneyTest): Akure and Lagos; CSC 201 lectured by
// Dr Funmi Bello with Mr Dele Ojo facilitating Akure (Lagos has nobody); Dr Musa Lawal lectures CSC 203; the HOD and management;
// Adeola, Tunde and Grace (Akure) and Bola (Lagos) registered for CSC 201. Then the screens in Chromium: AB-01 → the bank (a new
// question) → a quiz built in the builder (cannot publish empty, from the bank, publish) → an assignment with a rubric (no
// facilitator for Lagos) → Adeola on her phone (390×844): the quiz with autosave, a second tab and Resume here, the result; the
// assignment (too large refused, receipt) → Tunde and Grace hand in near-identical work (API) and the originality job runs →
// Mr Ojo marks Adeola with the rubric → Dr Bello: originality on hold (keeps Tunde, clears Grace), release preview and confirm, short
// answers, weighting (an error, then 30), the gradebook sent to the score sheet ("From assessments", typing refused) → the HOD and
// management read only → Dr Lawal refused CSC 201 → Adeola's feedback and coursework.
// Run: WEB=localhost:3008 SHOTS=<folder> bun tests/live/b8-local.mjs  (reset the local provider first: scratchpad
// reset-provider-2fa.sh + reset-provider-password.sh)
// No secrets in this file: the provider's console password is made up per run; staff two-step secrets come from the API at set-up.
import { chromium } from "playwright";
import { createHmac, randomBytes } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";

const GW = process.env.GW ?? "http://127.0.0.1:9300";
const WEB = process.env.WEB ?? "localhost:3000";
const NOTIFY = process.env.NOTIFY ?? "http://127.0.0.1:9303";
const INTERNAL_KEY = process.env.ODEL_INTERNAL_API_KEY ?? "dev-internal-key"; // the local dev default (same as the e2e tests)
const SHOTS = process.env.SHOTS ?? `${process.env.HOME}/Desktop/ODeL test screenshots/B8 web (${new Date().toISOString().slice(0, 10)})`;
mkdirSync(SHOTS, { recursive: true });
const run = Date.now().toString(36).slice(-5);
const slug = `wes-b8w-${run}`;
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
/** A datetime-local value in Lagos time, `minutes` from now. */
const lagosLocal = (minutes) => new Date(Date.now() + 3600_000 + minutes * 60_000).toISOString().slice(0, 16);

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
const CATALOGUE = [["CSC 201", "Data Structures and Algorithms", 3, "COMPULSORY"], ["CSC 203", "Computer Architecture", 3, "COMPULSORY"], ["CSC 205", "Discrete Mathematics", 2, "COMPULSORY"], ["GST 201", "Entrepreneurship", 2, "COMPULSORY"], ["CSC 209", "Web Technologies", 2, "ELECTIVE"], ["MTH 211", "Linear Algebra I", 3, "ELECTIVE"]];
const course = {};
for (const [code, title, units, kind] of CATALOGUE) course[code] = id(await ngozi.post("/api/v1/academic/courses", { code, title, units, level: 200, semester: 1, offeredTo: [{ programmeId: programme, kind }] }), code);
const sess = must(await ngozi.post("/api/v1/academic/sessions", { name: `${year}/${year + 1}`, makeActive: true, semesters: [{ number: 1, startsOn: addDays(today, -60), endsOn: addDays(today, 90), registration: { opensOn: addDays(today, -1), closesOn: addDays(today, 5), lateClosesOn: addDays(today, 10) } }, { number: 2, startsOn: addDays(today, 100), endsOn: addDays(today, 220) }] }), 201, "session");
const semesterId = sess.semesters[0].id;
const EM = (n) => `${n}@${DOMAIN}`;
const person = async (fullName, email, roles) => id(await ngozi.post("/api/v1/people", { fullName, email, roles }), fullName);
const belloId = await person("Dr Funmi Bello", EM("funmi.bello"), [{ role: "LECTURER", scopeType: "COURSE", scopeId: course["CSC 201"] }]);
const ojoId = await person("Mr Dele Ojo", EM("dele.ojo"), [{ role: "FACILITATOR", scopeType: "COURSE", scopeId: course["CSC 201"] }]);
const lawalId = await person("Dr Musa Lawal", EM("musa.lawal"), [{ role: "LECTURER", scopeType: "COURSE", scopeId: course["CSC 203"] }]);
await person("Prof. Kehinde Adeyemi", EM("kehinde.adeyemi"), [{ role: "HOD", scopeType: "DEPARTMENT", scopeId: dept }]);
await person("Prof. Bayo Adebayo", EM("bayo.adebayo"), [{ role: "MANAGEMENT", scopeType: "UNIVERSITY" }]);
must(await ngozi.put(`/api/v1/academic/staffing/courses/${course["CSC 201"]}`, { lecturerId: belloId, facilitators: [{ centreId: akure, userId: ojoId }], notify: false }), 200, "staffing CSC 201");
must(await ngozi.put(`/api/v1/academic/staffing/courses/${course["CSC 203"]}`, { lecturerId: lawalId, notify: false }), 200, "staffing CSC 203");

log("students");
const STUDENTS = [
  ["adeola", "Okafor", "Adeola", "WU/ODL/24/0153", "AKR"],
  ["tunde", "Ajayi", "Tunde", "WU/ODL/24/0166", "AKR"],
  ["grace", "Eze", "Grace", "WU/ODL/24/0171", "AKR"],
  ["bola", "Ojo", "Bola", "WU/ODL/24/0190", "LAG"],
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

const bello = await signedIn(EM("funmi.bello"));
log("bank questions (API) for the picker");
const BANK = [
  { type: "MCQ", text: "What is the index of the first element of an array in Java?", options: ["0", "1", "-1", "It depends"], answer: "0", marks: 1, topic: "Arrays" },
  { type: "TRUE_FALSE", text: "An array's length can change after it is created.", answer: "false", marks: 1, topic: "Arrays" },
  { type: "SHORT_ANSWER", text: "Explain why inserting at the front of an array is slow.", modelAnswer: "Every element moves one place to the right: O(n).", marks: 2, topic: "Arrays" },
];
for (const q of BANK) must(await bello.post(`/api/v1/assessments/courses/${course["CSC 201"]}/questions`, q), 201, "question");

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
  const st = await ctx.newPage();
  PAGES.push(st);
  await st.goto(url("/sign-in"));
  await st.getByLabel(/Matric number or email/).fill(matric);
  await st.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await st.getByRole("button", { name: /^Sign in/ }).click();
  await st.waitForURL((u) => !u.pathname.startsWith("/sign-in"));
  return st;
}
const visible = (loc, what, timeout = 15000) => loc.filter({ visible: true }).first().waitFor({ state: "visible", timeout }).catch(() => {
  throw new Error(`not visible: ${what}`);
});
/** The upload as the browser does it (link, file to storage, submission). */
async function handIn(key, assignmentId, fileName, text) {
  const b = studentApi[key];
  const body = Buffer.from(text, "utf8");
  const link = must(await b.post(`/api/v1/assessments/me/${assignmentId}/upload-link`, { fileName, size: body.length }), 200, `${key} link`);
  const target = link.url.startsWith("/") ? GW + link.url : link.url;
  const put = await fetch(target, { method: "PUT", headers: { ...(link.headers ?? {}), "X-Odel-Host": HOST }, body });
  if (!put.ok) throw new Error(`${key} put ${put.status}`);
  return must(await b.post(`/api/v1/assessments/me/${assignmentId}/submission`, { key: link.key, fileName }), 201, `${key} submission`);
}
const GRACE = "Deleting the last node of a singly linked list needs care. When the last node is deleted the tail pointer must also be moved back to the node before it, otherwise the list keeps a reference to a node that no longer exists and every later insert at the end is lost. My delete method walks from the head to the node before the tail, unlinks the tail and moves the tail pointer, and I tested it with lists of one, two and five nodes.";
const TUNDE = "My answer for the linked list assignment. " + GRACE.replace("My delete method", "The delete method");
const ADEOLA = "A linked list stores each value in a node that points to the next one. To insert at the end I keep a tail reference so the insert takes constant time. To delete the last node I walk to the second last node, set its next to null and make it the new tail; deleting from a list with one node leaves both head and tail empty. I checked each case with small examples.";

async function main() {
  const lecturer = await as(EM("funmi.bello"));
  const c201 = course["CSC 201"];

  // AB-01 and the bank
  await lecturer.goto(url("/staff/assessments"));
  await visible(lecturer.getByRole("link", { name: /CSC 201/ }), "CSC 201 card");
  await shot(lecturer, "Assessments - my courses");
  await lecturer.goto(url(`/staff/assessments/courses/${c201}`));
  await visible(lecturer.getByText("No assessments yet"), "AB-01b empty");
  await shot(lecturer, "AB-01b CSC 201 - no assessments yet");
  await lecturer.goto(url(`/staff/assessments/courses/${c201}/bank`));
  await lecturer.getByRole("button", { name: "New question" }).click();
  const qf = lecturer.getByRole("dialog", { name: "New question" });
  await qf.getByRole("combobox", { name: "Kind of question" }).click();
  await lecturer.getByRole("option", { name: "Fill in the blank" }).click();
  await qf.getByLabel("Question", { exact: true }).fill("Reading an element at a given index takes ______ time.");
  await qf.getByLabel("Accepted answers, one per line").fill("constant\nO(1)");
  await qf.getByLabel("Topic (optional)").fill("Arrays");
  await qf.getByRole("button", { name: "Add question" }).click();
  await visible(lecturer.getByText("Question added to the bank"), "bank toast");
  await shot(lecturer, "Question bank - four questions");

  // AB-02 … AB-04: a quiz
  await lecturer.goto(url(`/staff/assessments/courses/${c201}`));
  await lecturer.getByRole("button", { name: "New assessment" }).click();
  let panel = lecturer.getByRole("dialog", { name: /New assessment/ });
  await panel.getByLabel("Title").fill("Quiz 1 · Arrays");
  await panel.getByLabel("Opens").fill(lagosLocal(-5));
  await panel.getByLabel("Closes").fill(lagosLocal(3 * 24 * 60));
  await panel.getByRole("button", { name: "Create draft" }).click();
  await visible(lecturer.getByRole("heading", { name: "Quiz 1 · Arrays", level: 1 }), "quiz builder");
  const quizId = lecturer.url().split("/").pop().split("?")[0];
  await lecturer.getByRole("button", { name: "Publish" }).click();
  await lecturer.getByRole("dialog", { name: /Publish Quiz 1/ }).getByRole("button", { name: "Publish" }).click();
  await visible(lecturer.getByText("Cannot publish yet"), "AB-04b");
  await shot(lecturer, "AB-04b Cannot publish yet");
  await lecturer.getByLabel("Attempts allowed").fill("2");
  await lecturer.getByRole("button", { name: "Save draft" }).click();
  await visible(lecturer.getByText("Draft saved"), "draft saved");
  await lecturer.getByRole("button", { name: "Add from question bank" }).click();
  const picker = lecturer.getByRole("dialog", { name: "Add from the CSC 201 bank" });
  await visible(picker.getByRole("checkbox"), "bank rows");
  for (const box of await picker.getByRole("checkbox").all()) await box.check();
  await shot(lecturer, "AB-03h Add from the bank");
  await picker.getByRole("button", { name: /^Add 4 questions/ }).click();
  await visible(lecturer.getByRole("heading", { name: /Questions \(4\)/ }), "4 questions");
  await lecturer.getByRole("button", { name: "Move question 4 up" }).click();
  await visible(lecturer.getByText("Question moved to number 3"), "reorder");
  await shot(lecturer, "AB-02 AB-03 Quiz 1 settings and questions");
  await lecturer.getByRole("button", { name: "Publish" }).click();
  await shot(lecturer, "AB-04 Publish quiz");
  await lecturer.getByRole("dialog", { name: /Publish Quiz 1/ }).getByRole("button", { name: "Publish" }).click();
  await visible(lecturer.getByText(/^Published · opens/), "published");

  // AB-05: an assignment with a rubric
  await lecturer.goto(url(`/staff/assessments/courses/${c201}`));
  await lecturer.getByRole("button", { name: "New assessment" }).click();
  panel = lecturer.getByRole("dialog", { name: /New assessment/ });
  await panel.getByText("Assignment", { exact: true }).click();
  await panel.getByLabel("Title").fill("Assignment 1 · Linked lists");
  await panel.getByLabel("Opens").fill(lagosLocal(-5));
  await panel.getByLabel("Due").fill(lagosLocal(2 * 24 * 60));
  await panel.getByRole("button", { name: "Create draft" }).click();
  await visible(lecturer.getByRole("heading", { name: "Assignment 1 · Linked lists", level: 1 }), "assignment builder");
  const assignmentId = lecturer.url().split("/").pop().split("?")[0];
  await lecturer.getByLabel("Largest file (MB)").fill("1");
  await lecturer.getByRole("button", { name: "Add criterion" }).click();
  await lecturer.getByRole("textbox", { name: "Line 1" }).fill("Correct deletion of the last node");
  await lecturer.getByRole("button", { name: "Add criterion" }).click();
  await lecturer.getByRole("textbox", { name: "Line 2" }).fill("Tested with examples");
  await lecturer.getByRole("button", { name: "Save draft" }).click();
  await visible(lecturer.getByText("Draft saved"), "assignment saved");
  await visible(lecturer.getByText(/^No facilitator for Lagos/), "AB-05c Lagos");
  await shot(lecturer, "AB-05 Assignment builder with rubric and who marks");
  await lecturer.getByRole("button", { name: "Publish" }).click();
  await shot(lecturer, "AB-05b Publish assignment");
  await lecturer.getByRole("dialog", { name: /Publish Assignment 1/ }).getByRole("button", { name: "Publish" }).click();
  await visible(lecturer.getByText(/^Published · opens/), "assignment published");
  await lecturer.goto(url(`/staff/assessments/courses/${c201}`));
  await shot(lecturer, "AB-01 CSC 201 assessments");

  // AS-01 … AS-07: Adeola on her phone
  const adeola = await phoneStudent("WU/ODL/24/0153");
  await adeola.goto(url("/assessments"));
  await visible(adeola.getByRole("link", { name: /Quiz 1 · Arrays/ }), "student list");
  await shot(adeola, "AS-01 Adeola's assessments", true);
  await adeola.getByRole("link", { name: /Quiz 1 · Arrays/ }).click();
  await shot(adeola, "AS-02 Quiz intro", true);
  await adeola.getByRole("link", { name: "Start attempt 1 of 2" }).click();
  await visible(adeola.getByRole("timer"), "timer");
  const status = adeola.getByRole("status").filter({ hasText: /Saved$/ });
  const answerCurrent = async () => {
    const text = (await adeola.locator("#question-text").textContent()) ?? "";
    if (/first element/.test(text)) await adeola.getByText("0", { exact: true }).click();
    else if (/length can change/.test(text)) await adeola.getByText("False", { exact: true }).click();
    else if (/given index/.test(text)) {
      await adeola.getByRole("textbox", { name: "Your answer" }).fill("Constant");
      await adeola.getByRole("textbox", { name: "Your answer" }).blur();
    } else {
      await adeola.getByRole("textbox", { name: "Your answer" }).fill("Every element after the front has to move one place along, so it takes longer as the array grows.");
      await adeola.getByRole("textbox", { name: "Your answer" }).blur();
    }
    await visible(status, "Saved");
  };
  await answerCurrent();
  await shot(adeola, "AS-03 Player - first answer saved", true);
  await adeola.getByRole("button", { name: "Next question" }).click();
  await answerCurrent();
  // a second tab takes the attempt; the first tab's next save is refused (409 attempt_moved)
  const tab2 = await adeola.context().newPage();
  await tab2.goto(url(`/assessments/${quizId}/quiz`));
  await visible(tab2.getByText(/Welcome back · 2 answers are saved/), "resumed in tab 2");
  await shot(tab2, "E-38 Resumed in a second tab", true);
  await adeola.getByRole("button", { name: "Next question" }).click();
  await answerCurrent().catch(() => undefined);
  const moved = adeola.getByRole("alertdialog", { name: "This quiz is open somewhere else" });
  await visible(moved, "attempt moved");
  await shot(adeola, "E-37 Open somewhere else - Resume here", true);
  await tab2.close();
  await moved.getByRole("button", { name: "Resume here" }).click();
  await moved.waitFor({ state: "hidden" });
  await answerCurrent();
  await adeola.getByRole("button", { name: "Next question" }).click();
  await answerCurrent();
  await adeola.getByRole("button", { name: "Submit quiz" }).first().click();
  await adeola.getByRole("dialog", { name: "Submit your answers?" }).getByRole("button", { name: "Submit" }).click();
  await visible(adeola.getByText("Your answers were submitted"), "submitted");
  await shot(adeola, "AS-07 Quiz result", true);

  // AS-09 … AS-12: the assignment (too large, then a receipt)
  await adeola.goto(url(`/assessments/${assignmentId}`));
  const chooser = adeola.getByLabel("Choose your file");
  await chooser.setInputFiles({ name: "essay.pdf", mimeType: "application/pdf", buffer: Buffer.alloc(2 * 1024 * 1024, 37) });
  await visible(adeola.getByText(/Your file is 2 MB; the limit is 1 MB/), "too large");
  await shot(adeola, "E-42 File too large", true);
  await chooser.setInputFiles({ name: "adeola-linked-lists.txt", mimeType: "text/plain", buffer: Buffer.from(ADEOLA, "utf8") });
  await adeola.getByRole("button", { name: "Submit my work" }).click();
  await visible(adeola.getByText(/^Submitted · receipt /), "receipt");
  await shot(adeola, "AS-12 Receipt", true);

  // Tunde and Grace hand in near-identical work; the originality job runs
  await handIn("grace", assignmentId, "grace.txt", GRACE);
  await handIn("tunde", assignmentId, "tunde.txt", TUNDE);
  must(await bello.post("/api/v1/dev/assessments/jobs/run", {}), 200, "jobs");

  // MK-00 … MK-02: Mr Ojo marks Adeola
  const ojo = await as(EM("dele.ojo"));
  await ojo.goto(url("/staff/assessments/marking"));
  await visible(ojo.getByRole("link", { name: /Assignment 1 · Linked lists/ }), "marking queue");
  await shot(ojo, "MK-00 Mr Ojo's marking");
  await ojo.getByRole("link", { name: "Continue marking" }).first().click();
  await visible(ojo.locator("table").getByRole("link", { name: "Adeola Okafor" }), "submissions");
  await shot(ojo, "MK-01 Submissions - Akure group");
  await ojo.locator("table").getByRole("link", { name: "Adeola Okafor" }).click();
  await visible(ojo.getByRole("heading", { name: "Rubric" }), "marking screen");
  for (const fs of await ojo.locator("fieldset").filter({ has: ojo.getByRole("radio") }).all()) await fs.getByRole("radio").first().check();
  await ojo.getByLabel("Overall feedback").fill("Clear and correct. The tail is moved back when the last node goes. Well tested.");
  await shot(ojo, "MK-02 Mark Adeola with the rubric");
  await ojo.getByRole("button", { name: "Save mark" }).click();
  await visible(ojo.getByText(/^Marked · /), "marked");

  // MK-03: originality on hold
  await lecturer.goto(url(`/staff/assessments/courses/${c201}/on-hold`));
  await visible(lecturer.getByRole("link", { name: "Tunde Ajayi" }), "on hold list");
  await shot(lecturer, "MK-03b On hold for originality");
  await lecturer.getByRole("link", { name: "Tunde Ajayi" }).click();
  await visible(lecturer.getByText(/flagged \(30% or more\)/), "report");
  await shot(lecturer, "MK-03 Originality report");
  await lecturer.getByRole("button", { name: "Keep on hold" }).click();
  await visible(lecturer.getByText(/^Kept on hold/), "held");

  // MK-08 by centre and MK-01c release
  await lecturer.goto(url(`/staff/assessments/${assignmentId}/groups`));
  await visible(lecturer.getByRole("link", { name: "Akure Study Centre" }), "groups");
  await shot(lecturer, "MK-08 Marking by centre");
  await lecturer.goto(url(`/staff/assessments/${assignmentId}/submissions`));
  await lecturer.getByRole("button", { name: "Release marks" }).click();
  const rel = lecturer.getByRole("dialog", { name: /^Release \d+ marks?\?|Nothing new to release/ });
  await visible(rel, "release preview");
  await shot(lecturer, "MK-01c Release preview");
  await rel.getByRole("button", { name: "Release and tell students" }).click();
  await visible(lecturer.getByText(/^Marks released/), "released");

  // MK-05 short answers
  await lecturer.goto(url(`/staff/assessments/${quizId}/short-answers`));
  await visible(lecturer.getByLabel("Marks (of 2)"), "short answer");
  await lecturer.getByLabel("Marks (of 2)").first().fill("1.5");
  await shot(lecturer, "MK-05 Mark short answers");
  await lecturer.getByRole("button", { name: "Save mark" }).first().click();
  await visible(lecturer.getByText("Marked · 1.5 of 2"), "short marked");
  await lecturer.getByRole("button", { name: "Finish marking and tell students" }).click();
  await visible(lecturer.getByText(/^All short answers marked/), "short done");

  // AB-07 results
  await lecturer.goto(url(`/staff/assessments/${quizId}/results`));
  await visible(lecturer.getByText("Adeola Okafor"), "results");
  await shot(lecturer, "AB-07 Quiz results by student");
  await lecturer.goto(url(`/staff/assessments/${quizId}/results?tab=questions`));
  await shot(lecturer, "AB-07a Quiz results by question");

  // AB-06 weighting: 35 refused, then 30
  await lecturer.goto(url(`/staff/assessments/courses/${c201}/weights`));
  await lecturer.getByLabel("Counts for: Quiz 1 · Arrays").fill("15");
  await lecturer.getByLabel("Counts for: Assignment 1 · Linked lists").fill("20");
  await lecturer.getByRole("button", { name: "Save weighting" }).click();
  await visible(lecturer.getByText(/The weights add up to 35/), "weights error");
  await shot(lecturer, "AB-06b Weights do not add up");
  await lecturer.getByLabel("Counts for: Quiz 1 · Arrays").fill("10");
  await lecturer.getByRole("button", { name: "Save weighting" }).click();
  await visible(lecturer.getByText(/^Weighting saved/), "weights saved");

  // MK-06 / MK-07 gradebook to the score sheet
  await lecturer.goto(url(`/staff/assessments/courses/${c201}/gradebook`));
  await visible(lecturer.getByRole("heading", { name: "CSC 201 · Gradebook" }), "gradebook");
  await shot(lecturer, "MK-06 Gradebook");
  await lecturer.getByRole("button", { name: "Send to the score sheet" }).click();
  await lecturer.getByRole("dialog", { name: /Send coursework/ }).getByRole("button", { name: "Send" }).click();
  await visible(lecturer.getByText(/^Sent to the CSC 201 score sheet/), "sent");
  await shot(lecturer, "MK-06d Gradebook after sending");
  const sheets = must(await bello.get("/api/v1/results/sheets"), 200, "sheets");
  const sheet = sheets.items.find((s) => s.course?.code === "CSC 201");
  if (sheet) {
    await lecturer.goto(url(`/staff/results/sheets/${sheet.id}`));
    await visible(lecturer.getByText("Coursework from assessments"), "score sheet from assessments");
    await shot(lecturer, "RS-02 Score sheet - coursework from assessments");
    const row = must(await bello.get(`/api/v1/results/sheets/${sheet.id}`), 200, "sheet").rows[0];
    const typed = await bello.put(`/api/v1/results/sheets/${sheet.id}/rows/${row.studentId}`, { ca: 20 });
    log("typing CA over assessments", typed.status, typed.json?.error);
  } else log("no CSC 201 sheet listed");

  // read only and refusals
  const hod = await as(EM("kehinde.adeyemi"));
  await hod.goto(url(`/staff/assessments/courses/${c201}`));
  await visible(hod.getByText("View only"), "HOD view only");
  await shot(hod, "HOD - view only");
  log("HOD publish", (await (await signedIn(EM("kehinde.adeyemi"))).post(`/api/v1/assessments/${quizId}/close`)).json?.error);
  const mgt = await as(EM("bayo.adebayo"));
  await mgt.goto(url(`/staff/assessments/courses/${c201}/gradebook`));
  await shot(mgt, "Management - gradebook read only");
  const lawal = await as(EM("musa.lawal"));
  await lawal.goto(url(`/staff/assessments/courses/${c201}`));
  await visible(lawal.getByText(/You do not teach CSC 201/), "lawal refused");
  await shot(lawal, "Another lecturer refused");

  // Adeola: feedback and coursework
  await adeola.goto(url(`/assessments/${assignmentId}`));
  await visible(adeola.getByRole("heading", { name: "Your mark" }), "feedback");
  await shot(adeola, "AS-16 Feedback", true);
  await adeola.goto(url("/assessments/coursework"));
  await shot(adeola, "AS-17 My coursework", true);
  await adeola.goto(url(`/assessments/${quizId}`));
  await shot(adeola, "AS-02b Quiz intro after attempt 1", true);
  log("done", SHOTS);
}

try {
  await main();
} catch (e) {
  log("FAILED", e.message);
  await failShots();
  process.exitCode = 1;
} finally {
  writeFileSync(`${SHOTS}/run.txt`, `host ${HOST}\n`);
  await browser.close();
}
