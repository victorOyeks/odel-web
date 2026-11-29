// B5 (Exams and CBT) journey against the LOCAL backend (gateway :9300) and this web app (next start on :3000, ODEL_API_URL=http://localhost:9300).
// A fresh university is set up through the API (like the backend's CbtJourneyTest); then the screens are driven in Chromium:
// bank → import with fixes → approve, lock → exam rules, preview, publish → sitting today, publish → seats, slips → the student's
// slip code → console start → the hall at 1366×768 with an offline period and a reload → submit → end the room → theory marking.
// Run: SHOTS=<folder> bun tests/live/b5-local.mjs   (reset the local provider first: scratchpad reset-provider-2fa.sh + reset-provider-password.sh)
// No secrets in this file: the provider's console password is made up per run; staff two-step secrets come from the API at set-up.
import { chromium } from "playwright";
import { createHmac, randomBytes } from "node:crypto";
import { mkdirSync } from "node:fs";

const GW = process.env.GW ?? "http://127.0.0.1:9300";
const WEB = process.env.WEB ?? "localhost:3000";
const NOTIFY = process.env.NOTIFY ?? "http://127.0.0.1:9303";
const INTERNAL_KEY = process.env.ODEL_INTERNAL_API_KEY ?? "dev-internal-key"; // the local dev default (same as the e2e tests)
const SHOTS = process.env.SHOTS ?? `${process.env.HOME}/Desktop/ODeL test screenshots/B5 web (${new Date().toISOString().slice(0, 10)})`;
mkdirSync(SHOTS, { recursive: true });
const run = Date.now().toString(36).slice(-5);
const slug = `wes-b5w-${run}`;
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
const ngozi = await staffSignIn(`ngozi.adebayo@${DOMAIN}`);
const id = (r, what) => must(r, 201, what).id;
const faculty = id(await ngozi.post("/api/v1/academic/faculties", { name: "Faculty of Science", code: "SCI" }), "faculty");
const dept = id(await ngozi.post("/api/v1/academic/departments", { facultyId: faculty, name: "Computer Science", code: "CSC" }), "dept");
const programme = id(await ngozi.post("/api/v1/academic/programmes", { departmentId: dept, name: "B.Sc. Computer Science", code: "BSC-CSC-ODL", degree: "B.Sc.", durationYears: 4, entryLevels: [100, 200] }), "programme");
const akure = id(await ngozi.post("/api/v1/academic/centres", { name: "Akure Study Centre", code: "AKR", address: "1 Oba Adesida Road", state: "Ondo", phone: "0803 555 0117" }), "akure");
must(await ngozi.post(`/api/v1/academic/centres/${akure}/rooms`, { name: "Room 1", seats: 30, computers: 30 }), 201, "room");
must(await ngozi.put(`/api/v1/academic/centres/${akure}`, { name: "Akure Study Centre", code: "AKR", state: "Ondo", runsCbt: true }), 200, "runs cbt");
const course = {};
for (const [code, title, kind, units] of [["CSC 201", "Data Structures and Algorithms", "COMPULSORY", 6], ["GST 201", "Entrepreneurship Studies", "COMPULSORY", 4], ["CSC 209", "Web Technologies", "ELECTIVE", 3], ["MTH 211", "Linear Algebra I", "ELECTIVE", 3]])
  course[code] = id(await ngozi.post("/api/v1/academic/courses", { code, title, units, level: 200, semester: 1, offeredTo: [{ programmeId: programme, kind }] }), code);
const sess = must(await ngozi.post("/api/v1/academic/sessions", { name: `${year}/${year + 1}`, makeActive: true, semesters: [{ number: 1, startsOn: addDays(today, -60), endsOn: addDays(today, 90), registration: { opensOn: addDays(today, -1), closesOn: addDays(today, 5), lateClosesOn: addDays(today, 10) } }, { number: 2, startsOn: addDays(today, 100), endsOn: addDays(today, 220) }] }), 201, "session");
const semesterId = sess.semesters[0].id;
const person = async (fullName, email, roles) => id(await ngozi.post("/api/v1/people", { fullName, email, roles }), fullName);
const kayodeId = await person("Mr Kayode Ojo", `kayode.ojo@${DOMAIN}`, [{ role: "EXAM_OFFICER", scopeType: "UNIVERSITY" }]);
const adeId = await person("Mrs Bisi Ade", `bisi.ade@${DOMAIN}`, [{ role: "CENTRE_COORDINATOR", scopeType: "CENTRE", scopeId: akure }]);
await person("Mr Segun Adeyemi", `segun.adeyemi@${DOMAIN}`, [{ role: "INVIGILATOR", scopeType: "CENTRE", scopeId: akure }]);
const belloId = await person("Dr Funmi Bello", `funmi.bello@${DOMAIN}`, [{ role: "LECTURER", scopeType: "DEPARTMENT", scopeId: dept }]);
must(await ngozi.put(`/api/v1/academic/staffing/centres/${akure}`, { coordinatorId: adeId, notify: false }), 200, "coordinator");
must(await ngozi.put(`/api/v1/academic/staffing/courses/${course["CSC 201"]}`, { lecturerId: belloId, examOfficerId: kayodeId, notify: false }), 200, "staffing");

log("students");
const students = [["Okafor", "Adeola", "WU/ODL/24/0153"], ["Ajayi", "Tunde", "WU/ODL/24/0155"], ["Peters", "Sola", "WU/ODL/24/0156"], ["Alao", "Yemi", "WU/ODL/24/0157"], ["Nwosu", "Chidi", "WU/ODL/24/0154"]];
const studentIds = {};
const anon = new Api(HOST);
for (const [surname, first, matric] of students) {
  const mail = `${first.toLowerCase()}.${surname.toLowerCase()}@students-${run}.test`;
  const sid = id(await ngozi.post("/api/v1/students", { surname, firstName: first, matricNumber: matric, programmeCode: "BSC-CSC-ODL", level: 200, centreCode: "AKR", email: mail, sendWelcome: false }), matric);
  studentIds[first] = sid;
  const b = new Api(HOST);
  const act = must(await b.post("/api/v1/auth/student/activation/start", { login: matric }), 200, "activation").activationId;
  const e = await waitEmail(mail, (x) => /activation code/.test(x.subject));
  const code = e.body.match(/\b(\d{6})\b/)[1];
  const t = must(await b.post("/api/v1/auth/student/activation/verify", { activationId: act, code }), 200, "verify").activationToken;
  must(await b.post("/api/v1/auth/student/activation/password", { activationToken: t, password: PASSWORD, confirmPassword: PASSWORD }), 204, "password");
  must(await b.post("/api/v1/auth/student/activation/complete", { activationToken: t, acceptPrivacyNotice: true, privacyNoticeVersion: "2026-11" }), 200, "complete");
  must(await ngozi.put("/api/v1/dev/registration/fee-status", { studentId: sid, semesterId, status: "PAID" }), 204, "reg fee");
  must(await b.post("/api/v1/registration/me/submit", { electiveIds: [course["CSC 209"], course["MTH 211"]], confirm: true }), 201, "register");
  if (first !== "Chidi") must(await anon.put("/api/v1/dev/cbt/fee-status", { studentId: sid, semesterId, status: "PAID" }), 200, "cbt fee");
}

// ---------------------------------------------------------------- the screens
const browser = await chromium.launch({ headless: process.env.HEADED ? false : true });
const PAGES = [];
const failShots = async () => {
  for (const [i, p] of PAGES.entries()) await p.screenshot({ path: `${SHOTS}/zz-failed-${i}.png`, fullPage: true }).catch(() => undefined);
};
async function as(email, role) {
  const b = await staffSignIn(email);
  if (role) {
    const s = (await b.get("/api/v1/session")).json;
    const r = s.roles.find((x) => x.role === role);
    if (r && s.activeRoleId !== r.id) await b.post("/api/v1/auth/role", { roleId: r.id });
  }
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.addCookies(Object.entries(b.cookies).map(([name, value]) => ({ name, value, domain: HOST.split(":")[0], path: "/" })));
  const p = await ctx.newPage();
  PAGES.push(p);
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
async function pick(page, label, text) {
  await page.getByLabel(label, { exact: true }).click();
  await page.getByRole("listbox").getByRole("option", { name: text }).first().click();
}

async function main() {
// 1. bank, import, review, lock (Mr Kayode Ojo)
const ko = await as(`kayode.ojo@${DOMAIN}`);
await ko.goto(url("/staff/question-banks"));
await ko.getByRole("button", { name: "Create a bank" }).click();
await pick(ko, "Course", /CSC 201/);
await ko.getByLabel("Topics").fill("Arrays\nLinked lists\nStacks and queues\nTrees");
await ko.getByRole("button", { name: "Create bank" }).click();
await ko.waitForURL(/question-banks\/[^/?]+/);
const bankId = ko.url().split("/question-banks/")[1].split("?")[0];
await ko.goto(url(`/staff/question-banks/${bankId}/import`));
const rows = ["type,topic,difficulty,marks,question,option_a,option_b,option_c,option_d,option_e,option_f,answer,marking_guide"];
const topics = ["Arrays", "Linked lists", "Stacks and queues", "Trees"];
for (const t of topics)
  for (const [d, k] of [["easy", 4], ["medium", 3], ["hard", 2]])
    for (let i = 1; i <= k; i++) rows.push(`single,${t},${d},1,"${t}: ${d} question ${i} — which statement is true?",The first statement,The second statement,The third statement,The fourth statement,,,${"ABCD"[i % 4]},`);
rows.push(`theory,Linked lists,medium,15,"Explain how you would reverse a singly linked list in place.",,,,,,,,"Three pointers (5); Relink each node (6); O(n) time and O(1) space (4)"`);
rows.push(`theory,Stacks and queues,medium,15,"Show how a stack checks that brackets are balanced.",,,,,,,,"Push opening brackets (5); Match on closing (5); Empty at the end (5)"`);
rows.push(`theory,Trees,medium,15,"Insert 50, 30, 70, 20, 40 and 60 into a binary search tree and explain.",,,,,,,,"Correct tree (8); Each step explained (7)"`);
rows.push(`single,Tree,easy,1,"Which traversal visits the root before its children?",Inorder,Preorder,Postorder,Level order,,,B,`);
rows.push(`single,Linked lists,easy,1,"What does a queue's dequeue operation return?",The front item,The back item,Nothing,The size,,,,`);
await ko.locator('input[type="file"]').setInputFiles({ name: "csc201-questions.csv", mimeType: "text/csv", buffer: Buffer.from(rows.join("\n") + "\n") });
await ko.getByRole("button", { name: "Check the file" }).click();
await ko.getByRole("heading", { name: /Rows to fix/ }).waitFor();
await shot(ko, "XO-04 import row report");
await ko.getByRole("button", { name: /^Fix row/ }).first().click();
await pick(ko, "Topic", "Trees");
await ko.getByRole("button", { name: "Check the row again" }).click();
await ko.getByRole("heading", { name: "Rows to fix (1)" }).waitFor();
await ko.getByRole("button", { name: "Skip" }).first().click();
await ko.getByRole("button", { name: /^Add \d+ questions/ }).click();
await ko.getByText(/questions added/).waitFor();
await ko.goto(url(`/staff/question-banks/${bankId}`));
await ko.getByRole("button", { name: /Approve all/ }).click();
await ko.getByText(/questions approved/).waitFor();
await shot(ko, "XO-02 bank questions");
await ko.getByRole("button", { name: "Lock for exam" }).click();
await ko.getByRole("button", { name: "Lock bank" }).click();
await ko.getByText(/locked for the exam/).first().waitFor();

// 2. the exam (XO-05, XO-06)
await ko.goto(url("/staff/exams"));
await ko.getByRole("button", { name: "Set an exam" }).click();
await pick(ko, "Course", /CSC 201/);
await ko.getByRole("button", { name: "Continue" }).click();
await ko.waitForURL(/\/staff\/exams\/[^/]+$/);
const examId = ko.url().split("/staff/exams/")[1];
for (const t of topics) await ko.getByRole("button", { name: new RegExp(`^${t} \\(`) }).click();
for (const t of topics) {
  await ko.getByLabel(`${t} easy`).fill("2");
  await ko.getByLabel(`${t} medium`).fill("2");
  await ko.getByLabel(`${t} hard`).fill("1");
}
for (const q of ["reverse a singly linked list", "brackets are balanced", "Insert 50"]) await ko.getByText(new RegExp(q)).first().click();
await ko.getByText("Saved", { exact: true }).waitFor({ timeout: 15000 });
await ko.getByLabel("Trees hard").fill("5");
await ko.getByText("Not enough questions").waitFor();
await shot(ko, "XO-05b too few questions");
await ko.getByLabel("Trees hard").fill("1");
await ko.waitForTimeout(1500);
await shot(ko, "XO-05 exam set");
await ko.goto(url(`/staff/exams/${examId}/preview`));
await ko.getByRole("heading", { name: /Sample paper 1/ }).waitFor();
await shot(ko, "XO-06 two papers");
await ko.goto(url(`/staff/exams/${examId}`));
await ko.getByRole("button", { name: "Publish exam" }).click();
await ko.getByRole("button", { name: "Publish", exact: true }).click();
await ko.getByText(/exam published/).waitFor();

// 3. the sitting today (XO-08)
const start = new Date(Date.now() + 3600_000 + 25 * 60_000);
start.setUTCMinutes(Math.ceil(start.getUTCMinutes() / 5) * 5, 0, 0);
const hm = start.toISOString().slice(11, 16);
await ko.goto(url("/staff/exam-timetable"));
await ko.getByRole("button", { name: "Schedule a sitting" }).click();
await ko.getByLabel("Date").fill(start.toISOString().slice(0, 10));
await ko.getByLabel("Starts (Lagos time)").fill(hm);
await ko.getByRole("heading", { name: "The plan" }).waitFor();
await ko.getByText(/candidates ·/).first().waitFor({ timeout: 15000 });
await shot(ko, "XO-08 schedule with the plan");
await ko.getByRole("button", { name: "Save sitting" }).click();
await ko.waitForURL(/exam-timetable\/[^/?]+/);
await ko.getByRole("button", { name: "Publish and tell students" }).click();
await ko.getByText(/Published ·/).waitFor();
await shot(ko, "Sitting published");

// 4. seats (Mrs Bisi Ade)
const ba = await as(`bisi.ade@${DOMAIN}`);
await ba.goto(url("/staff/exam-seats"));
await shot(ba, "CO-01 exam seats");
await ba.getByRole("link", { name: /Give seats|Open/ }).first().click();
await ba.getByRole("button", { name: /Allocate seats/ }).click();
await ba.getByText(/seated in/).waitFor();
await ba.getByRole("button", { name: "Confirm seats and send slips" }).click();
await ba.getByRole("button", { name: "Confirm and send" }).click();
await ba.getByText(/slips sent/).first().waitFor();
await shot(ba, "CO-02 seats confirmed");

// 5. the student's slip code (Adeola)
const st = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
PAGES.push(st);
await st.goto(url("/sign-in"));
await st.getByLabel(/Matric number or email/).fill("WU/ODL/24/0153");
await st.getByLabel("Password", { exact: true }).fill(PASSWORD);
await st.getByRole("button", { name: /^Sign in/ }).click();
await st.waitForURL((u) => !u.pathname.startsWith("/sign-in"));
await st.goto(url("/exams"));
await st.getByText("Slip code", { exact: true }).first().waitFor({ timeout: 20000 });
const slipCode = (await st.getByText(/^[2-9A-Z]{3}-[2-9A-Z]{3}$/).first().innerText()).trim();
await shot(st, "X-01 student exams and slip code");
log("slip code read from the page");

// 6. console (Mr Segun Adeyemi) and the hall (1366×768)
const sa = await as(`segun.adeyemi@${DOMAIN}`);
await sa.goto(url("/staff/exam-day"));
await sa.getByRole("link", { name: /CSC 201/ }).first().click();
await sa.getByRole("heading", { name: "Hall link" }).waitFor();
const hallPath = await sa.locator("code").first().innerText();
const hallCtx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
const hall = await hallCtx.newPage();
PAGES.push(hall);
await hall.goto(hallPath.replace(/^https?:\/\/[^/]+/, `http://${HOST}`));
await hall.getByRole("heading", { name: "Sign in to your exam" }).waitFor();
await hall.screenshot({ path: `${SHOTS}/${String(++n).padStart(2, "0")} X-10 hall sign-in (1366x768).png` });
await hall.getByLabel("Matric number").fill("WU/ODL/24/0153");
await hall.getByLabel("Slip code").fill(slipCode);
await hall.getByRole("button", { name: "Sign in", exact: true }).click();
await hall.getByText(/You are signed in/).waitFor({ timeout: 20000 });
await hall.screenshot({ path: `${SHOTS}/${String(++n).padStart(2, "0")} X-11 hall waiting for the start (1366x768).png` });
await sa.reload();
await shot(sa, "CO-04 console before the start");
await sa.getByRole("button", { name: "Start the exam" }).click();
await sa.getByRole("button", { name: "Start now" }).click();
await sa.getByText(/Running/).first().waitFor();
await hall.getByRole("heading", { name: "Question 1" }).waitFor({ timeout: 30000 });
for (let i = 0; i < 12; i++) {
  await hall.locator("fieldset label").nth(i % 3).click();
  await hall.getByRole("button", { name: /^Next/ }).click();
}
await hall.getByText("All answers saved").waitFor({ timeout: 20000 });
await hall.waitForTimeout(3000);
await hall.screenshot({ path: `${SHOTS}/${String(++n).padStart(2, "0")} X-12 hall answering (1366x768).png` });
await hallCtx.setOffline(true);
for (let i = 0; i < 6; i++) {
  await hall.locator("fieldset label").nth(1).click();
  await hall.getByRole("button", { name: /^Next/ }).click();
}
await hall.getByText(/No internet\./).waitFor();
await hall.screenshot({ path: `${SHOTS}/${String(++n).padStart(2, "0")} E-25 hall offline (1366x768).png` });
await hall.reload();
await hall.getByRole("heading", { name: /Welcome back/ }).waitFor({ timeout: 20000 });
await hall.screenshot({ path: `${SHOTS}/${String(++n).padStart(2, "0")} E-30 hall reload offline (1366x768).png` });
await hall.getByLabel("Slip code").fill(slipCode);
await hall.getByRole("button", { name: "Sign in and carry on" }).click();
await hall.getByRole("heading", { name: /Question \d+/ }).waitFor();
await sa.waitForTimeout(65_000); // the console marks the seat offline after 60 s
await sa.reload();
await shot(sa, "CO-05 console with an offline seat", false);
await hallCtx.setOffline(false);
await hall.getByText("All answers saved").waitFor({ timeout: 30000 });
await hall.screenshot({ path: `${SHOTS}/${String(++n).padStart(2, "0")} E-26 hall back online (1366x768).png` });
// two theory answers (Section B)
const navB = hall.getByRole("button", { name: /^Question (2[1-9]|3\d), not answered/ });
const theoryBtns = await hall.getByRole("button", { name: /^Question \d+, / }).all();
for (const b of theoryBtns.slice(-3, -1)) {
  await b.click();
  await hall.locator("textarea").fill("Keep three pointers: previous, current and next. Walk the list once, pointing each node back at the one before it. When current is null, previous is the new head. Each node is visited once: O(n) time and O(1) extra space.");
  await hall.locator("textarea").blur();
}
void navB;
await hall.getByText("All answers saved").waitFor({ timeout: 20000 });
await hall.getByRole("button", { name: "Submit exam" }).click();
await hall.screenshot({ path: `${SHOTS}/${String(++n).padStart(2, "0")} X-16 hall submit confirm (1366x768).png` });
await hall.getByRole("button", { name: "Submit exam" }).last().click();
await hall.getByRole("heading", { name: "Exam submitted" }).waitFor({ timeout: 30000 });
await hall.screenshot({ path: `${SHOTS}/${String(++n).padStart(2, "0")} X-16 hall submitted with receipt (1366x768).png` });

// end the room and the report
await sa.reload();
await sa.getByRole("button", { name: "End the exam" }).click();
await sa.getByLabel(/Why end before time is up|Note/).fill("All candidates present have finished; the rest did not come.");
await sa.getByRole("button", { name: "End the exam" }).last().click();
await sa.getByRole("heading", { name: "Session report" }).waitFor({ timeout: 20000 });
await shot(sa, "CO-06 session report");
await ko.goto(url("/staff/exam-day"));
await shot(ko, "XO-10 exam day all centres");

// 7. marking (Dr Funmi Bello)
const fb = await as(`funmi.bello@${DOMAIN}`);
await fb.goto(url("/staff/marking"));
await fb.getByRole("link", { name: /CSC 201/ }).first().click();
await fb.getByRole("heading", { name: /Marking · CSC 201/ }).waitFor();
await shot(fb, "LX-01 scripts to mark");
const mark = fb.getByRole("link", { name: /Start marking|Continue marking/ }).first();
if (await mark.isVisible()) {
  await mark.click();
  const boxes = fb.locator('aside input[inputmode="decimal"]');
  await boxes.first().waitFor({ timeout: 15000 });
  for (let i = 0; i < (await boxes.count()); i++) await boxes.nth(i).fill("3");
  await shot(fb, "LX-02 theory marking");
  await fb.getByRole("button", { name: "Save and next script" }).click();
  await fb.getByText(/saved|is marked/).first().waitFor();
} else log("no theory script to mark yet (exam-service has not received the submission)");
await fb.goto(url("/staff/marking"));
await shot(fb, "XO-09 marking progress");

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
