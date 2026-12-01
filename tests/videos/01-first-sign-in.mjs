// Training video 1 · "Your first sign-in and the setup checklist" (the ODeL admin, Mrs Ngozi Adebayo, on the demo university).
//
// Before each take her account must be back to "never signed in" (two-step not set up): see reset-first-admin.sh.
// Run: bun tests/videos/01-first-sign-in.mjs
//
// What is framed or cut, and why:
//   - the invitation is the real email from the dev database, shown in a plain inbox frame (not the dev email log);
//   - the dev site's Google stand-in page is covered by a card (on the live site Google's own page shows there);
//   - the two-step set-up page is covered while she "scans"; the QR code, the key and the backup codes are masked throughout;
//   - the code she types is a real authenticator code from the secret the set-up returned (never the dev master code).

import {
  DEMO,
  caption,
  cardPage,
  clearCaption,
  clickOn,
  cover,
  finishVideo,
  latestEmailHtml,
  placeFor,
  pointAt,
  scrollToMiddle,
  settle,
  showKitPage,
  spotlight,
  startVideo,
  totpCode,
  typeInto,
  uncover,
} from "./kit.mjs";

const NAME = "01 Your first sign-in and the setup checklist";
const HEADING = "1. Your first sign-in and the setup checklist";
const ADMIN_EMAIL = "n.adebayo@wesleyuni.edu.ng";
const UNIVERSITY = "Wesley University, Ondo";

const video = await startVideo({ name: NAME });
const page = video.page;

// The two-step secret the set-up returns: kept in memory only, to type a real authenticator code.
let mfaSecret = null;
page.on("response", async (response) => {
  if (response.request().method() === "POST" && response.url().endsWith("/api/v1/auth/mfa/setup") && response.ok()) {
    mfaSecret = (await response.json()).secret;
  }
});

const crestUrl = `${DEMO}/api/v1/public/logos/82c30238-cba1-4c3c-8896-02dbb783b0af/ede1cd0f888e.png`;

// ---------------------------------------------------------------- title card
await showKitPage(video, "title", cardPage({ eyebrow: "Wesley University ODeL", title: HEADING, sub: "For the ODeL admin", crestUrl }));
video.captions.push({ at: 0, text: `[Title card] Wesley University ODeL · ${HEADING}` });
await page.waitForTimeout(4500);

// ---------------------------------------------------------------- 1. the invitation email
const emailHtml = latestEmailHtml(ADMIN_EMAIL, "invited");
await showKitPage(video, "inbox", inboxPage(emailHtml));
await caption(video, "Mrs Ngozi Adebayo runs the ODeL office. Her invitation to the new staff portal has arrived by email.");
await pointAt(video, page.locator(".subject"));
await caption(video, "It says she signs in with her university Google account. There is no separate password to remember.");
const signInLink = page.frameLocator("iframe").getByRole("link");
await pointAt(video, signInLink);
await caption(video, "She opens the sign-in link in the email.");
await clickOn(video, signInLink, { after: 300, leaving: true });
await page.waitForURL(/\/staff\/sign-in/);
await settle(video);

// ---------------------------------------------------------------- 2. sign-in with Google, then two-step set-up
await caption(video, "The link opens Wesley's staff sign-in page, in the university's own colours.");
const google = page.getByRole("link", { name: "Continue with university Google account" });
await pointAt(video, google);
await caption(video, "She chooses Continue with university Google account.");
await clickOn(video, google, { after: 0 });
await cover(video, {
  icon: "🔑",
  title: "Google asks which account to use",
  sub: `She chooses her @wesleyuni.edu.ng work account`,
  note: "Google sign-in (shown as a card)",
});
await page.waitForURL(/auth\/dev\/google/);
await clearCaption(video);
await page.waitForTimeout(3500);
await page.getByRole("button", { name: /Ngozi Adebayo/ }).click();
await page.waitForURL(/sign-in\/set-up/);
await cover(video, {
  icon: "📱",
  title: "Scan the QR code with your authenticator app",
  sub: "For example Google Authenticator or Microsoft Authenticator, on her phone",
});
await settle(video, 300);
await caption(video, "The first time she signs in, she protects her account with two-step sign-in.");
await caption(video, "She scans the QR code on the screen with an authenticator app. We hide the code in this video.");
await uncover(video);
await page.getByRole("button", { name: "Turn on two-step sign-in" }).waitFor();
await page.waitForTimeout(800);
await caption(video, "The app now shows a new 6-digit code every 30 seconds. She types the current code.");
if (!mfaSecret) throw new Error("the two-step set-up did not return a secret");
await typeInto(video, page.locator('input[inputmode="numeric"]').first(), await totpCode(mfaSecret), { delay: 220 });
const turnOn = page.getByRole("button", { name: "Turn on two-step sign-in" });
await pointAt(video, turnOn);
await caption(video, "Then she turns on two-step sign-in.");
await clickOn(video, turnOn, { after: 0 });
await clearCaption(video);
await page.getByRole("button", { name: /saved them/ }).waitFor();
await settle(video, 600);
await caption(video, "Next come her backup codes, for the day she loses her phone. Each code works once. We hide them here.");
await pointAt(video, page.getByRole("button", { name: "Download" }));
await caption(video, "She downloads or prints them and keeps them somewhere safe, away from this computer.");
const continueButton = page.getByRole("button", { name: /saved them/ });
await pointAt(video, continueButton);
await caption(video, "Then she continues to the portal.");
await clickOn(video, continueButton, { after: 0, leaving: true });
await page.waitForURL(/\/staff\/setup/);
await settle(video, 800);
mfaSecret = null;

// ---------------------------------------------------------------- 3. the setup checklist
await caption(video, "She lands on the setup checklist: nine steps that get Wesley's ODeL programme ready for students.");
const progress = page.getByText(/of 9 steps complete/);
await pointAt(video, progress);
await caption(video, "This bar shows how far the set-up has come. Nothing is done yet.");

const steps = [
  ["Session and semesters", "Step 1: the academic session, for example 2026/2027, with its two semesters and their dates."],
  ["Academic structure", "Step 2: the faculties, departments and programmes that students study in."],
  ["Course catalogue", "Step 3: the courses of each programme, with their level, semester and units."],
  ["Study centres", "Step 4: the study centres, where students meet for tutorials and sit their exams."],
  ["People and roles", "Step 5: she invites lecturers, centre coordinators and other staff, and gives each one a role."],
  ["Assign staff to courses and centres", "Step 6: she says who teaches each course and who runs each centre."],
  ["Grading rules", "Step 7: the grading rules. A 5-point scale, 30% coursework and 70% exam, is ready for her to review."],
  ["Import students", "Step 8: she imports the students from the university portal's CSV file. It opens once steps 1, 2 and 4 are done."],
  ["Send welcome messages", "Step 9: welcome emails go out, so each student can activate their account."],
];
const rows = page.locator('section[aria-label="Setup steps"] ol > li');
for (let index = 0; index < steps.length; index++) {
  const text = steps[index][1];
  const row = rows.nth(index);
  await scrollToMiddle(video, row);
  await spotlight(video, row, true);
  await pointAt(video, row.locator("p").first(), { pause: 200 });
  await caption(video, text, { place: await placeFor(row) });
  await spotlight(video, row, false);
}
await clearCaption(video);
await page.evaluate(() => window.scrollTo({ top: 0, behavior: "smooth" }));
await page.waitForTimeout(900);
const firstStart = page.getByRole("link", { name: "Start: Session and semesters" });
await pointAt(video, firstStart);
await caption(video, "She works through the steps in order. Each Start button opens the page for that step.");
await caption(video, "As each step is finished it is ticked here, and the bar fills up.");

// ---------------------------------------------------------------- 4. the bell, help and signing out
const bell = page.getByRole("button", { name: /Notifications/ });
await pointAt(video, bell);
await caption(video, "The bell at the top shows messages for her, like this welcome.", { place: "bottom" });
await clickOn(video, bell, { after: 3500 });
await page.keyboard.press("Escape");
await page.waitForTimeout(600);

const help = page.getByRole("link", { name: "Help", exact: true });
await scrollToMiddle(video, help);
await pointAt(video, help);
await caption(video, "Help is near the bottom of the menu on the left.");
await clickOn(video, help, { after: 0, leaving: true });
await page.waitForURL(/\/staff\/help/);
await settle(video);
await pointAt(video, page.getByPlaceholder(/Search help/));
await caption(video, "Here she can search the help articles for answers to common questions.");
const raise = page.getByRole("button", { name: /^(add )?Raise a ticket$/ }).or(page.getByRole("link", { name: /^(add )?Raise a ticket$/ })).first();
await pointAt(video, raise);
await caption(video, "When she needs a person to help, Raise a ticket sends her question to the platform support team.");

const signOut = page.getByRole("button", { name: "Sign out" }).first();
await scrollToMiddle(video, signOut);
await pointAt(video, signOut);
await caption(video, "When she is done, she signs out at the bottom of the menu.");
await clickOn(video, signOut, { after: 600 });
const confirm = page.getByRole("dialog").getByRole("button", { name: "Sign out" });
await pointAt(video, confirm);
await caption(video, "She confirms. On a shared computer, she also closes the browser.");
await clickOn(video, confirm, { after: 0, leaving: true });
await page.waitForURL(/sign-in/);
await settle(video);
await caption(video, "Next time she signs in the same way: her Google account, then the code from her app.");
await clearCaption(video);

// ---------------------------------------------------------------- end card
video.state.pointerHidden = true;
await showKitPage(video, "end", cardPage({ eyebrow: "Wesley University ODeL", title: "Next: 2. Academic setup", sub: `${UNIVERSITY} · ODeL staff portal`, crestUrl }));
video.captions.push({ at: Date.now() - video.startedAt, text: "[End card] Next: 2. Academic setup" });
await page.waitForTimeout(4000);

const result = await finishVideo(video, { heading: `${NAME}` });
console.log(`\nSaved ${result.mp4} (${result.length})\nCaptions ${result.script}\nWebM ${result.webm}`);

// ---------------------------------------------------------------- the inbox frame around the real email

/** A plain inbox (no product branding) with one opened message: the real invitation's HTML in the reading pane. */
function inboxPage(html) {
  const srcdoc = html.replace("<head>", "<head><base target=\"_top\">").replace("<html>", "<html><head><base target=\"_top\"></head>")
    .replace(/&/g, "&amp;").replace(/"/g, "&quot;");
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Inbox</title><style>
    *{box-sizing:border-box}body{margin:0;height:100vh;display:flex;flex-direction:column;font-family:"Segoe UI",Roboto,Arial,sans-serif;color:#1d1d24;background:#f3f4f7}
    .top{height:64px;display:flex;align-items:center;gap:18px;padding:0 24px;background:#fff;border-bottom:1px solid #e3e5eb}
    .top b{font-size:20px;color:#3a3f4f}.search{flex:0 1 560px;height:40px;border-radius:20px;background:#f0f1f5;display:flex;align-items:center;padding:0 18px;color:#8a90a0;font-size:15px}
    .me{margin-left:auto;display:flex;align-items:center;gap:10px;font-size:14px;color:#525a6c}
    .av{width:36px;height:36px;border-radius:50%;background:#dfe3f3;color:#1A2368;display:flex;align-items:center;justify-content:center;font-weight:700}
    .main{flex:1;display:flex;min-height:0}
    .folders{width:210px;padding:18px 12px;display:flex;flex-direction:column;gap:4px;font-size:15px;color:#525a6c}
    .folders div{padding:9px 14px;border-radius:18px}.folders .on{background:#e3e7f6;color:#1A2368;font-weight:600}
    .list{width:400px;background:#fff;border-right:1px solid #e3e5eb;border-left:1px solid #e3e5eb}
    .item{padding:16px 20px;border-bottom:1px solid #eef0f4;font-size:14px}.item.on{background:#eef1fb;border-left:4px solid #1A2368}
    .item .from{font-weight:700;font-size:15px}.item .sub{margin-top:4px;color:#1d1d24}.item .when{float:right;color:#8a90a0;font-size:13px}
    .item.old .from{font-weight:400}.item.old{color:#6e7689}
    .read{flex:1;display:flex;flex-direction:column;background:#fff;min-width:0}
    .head{padding:22px 32px 14px;border-bottom:1px solid #eef0f4}
    .subject{font-size:24px;font-weight:600;margin:0 0 12px;display:inline-block}
    .meta{display:flex;align-items:center;gap:12px;font-size:14px;color:#525a6c}.meta b{color:#1d1d24}
    iframe{flex:1;border:0;width:100%}
  </style></head><body>
    <div class="top"><b>Mail</b><div class="search">Search mail</div><div class="me">${ADMIN_EMAIL}<span class="av">NA</span></div></div>
    <div class="main">
      <div class="folders"><div class="on">Inbox</div><div>Starred</div><div>Sent</div><div>Drafts</div></div>
      <div class="list">
        <div class="item on"><span class="when">Today</span><div class="from">${UNIVERSITY} ODeL</div><div class="sub">You are invited to ${UNIVERSITY}'s ODeL staff portal</div></div>
        <div class="item old"><span class="when">Mon</span><div class="from">Registry</div><div class="sub">Senate meeting: agenda for Thursday</div></div>
        <div class="item old"><span class="when">Fri</span><div class="from">Bursary</div><div class="sub">Distance learning budget, second quarter</div></div>
      </div>
      <div class="read">
        <div class="head"><h1 class="subject">You are invited to ${UNIVERSITY}'s ODeL staff portal</h1>
          <div class="meta"><span class="av">W</span><span><b>${UNIVERSITY} ODeL</b><br>to me</span></div></div>
        <iframe srcdoc="${srcdoc}" title="Message"></iframe>
      </div>
    </div>
  </body></html>`;
}
