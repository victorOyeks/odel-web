// Training video 11 · "Getting help: tickets, help centre and forums" (Zainab Musa, Mrs Bisi Ade, Dr Funmi Bello).
//
// Before a take: videos 1–10 are done. Off camera, idempotent:
//   - the ODeL office's help articles for students (paying the fee, registering courses, signing in, watching lectures), written
//     and published as Mrs Adebayo does in Help articles;
//   - people signed in.
// Run: ODEL_DEV_CODE=… ODEL_DEV_DEFAULT_PASSWORD=… bun tests/videos/11-getting-help.mjs   (DRY=1: a rehearsal)
//
// On camera: Zainab searches Help, reads an article and says it helped; a search with no answer; she raises a ticket; Mrs Ade's
// ticket queue, she answers and marks it fixed; Zainab confirms and rates the help; the CSC 201 forum: Zainab asks a question,
// Dr Bello replies as moderator, Zainab reads the reply; her notification settings.

import * as backstage from "./backstage.mjs";
import {
  DEMO, caption, cardPage, clearCaption, clickOn, cover, finishVideo, placeFor, pointAt, scrollToMiddle, settle, showKitPage,
  startVideo, typeInto, uncover,
} from "./kit.mjs";
import { ADMIN, COORDINATOR, LECTURER, STUDENTS, UNIVERSITY } from "./story.mjs";

const NAME = "11 Getting help - tickets, help centre and forums";
const HEADING = "11. Getting help: tickets, help centre and forums";
const crestUrl = `${DEMO}/api/v1/public/logos/82c30238-cba1-4c3c-8896-02dbb783b0af/ede1cd0f888e.png`;
const PASSWORD = process.env.ODEL_DEV_DEFAULT_PASSWORD ?? "";
if (!PASSWORD) throw new Error("Set ODEL_DEV_DEFAULT_PASSWORD");
const ZAINAB = STUDENTS.find((s) => s.first === "Zainab");

const ARTICLES = [
  {
    title: "How to pay your platform fee",
    category: "PAYMENTS",
    searchWords: "fee pay payment paystack card transfer ussd receipt",
    body: [
      "Each semester has a platform fee. You pay it before you can register your courses.",
      "",
      "1. Sign in and open Home. The Platform fee card shows the amount for this semester.",
      "2. Choose Pay. Pick card, bank transfer or USSD, then continue to Paystack's secure payment page.",
      "3. Follow the steps on Paystack's page. Do not close it until it sends you back to the portal.",
      "4. The portal shows Payment received. Your receipt is emailed to you and kept under Payments.",
      "",
      "If money left your account but the portal does not show it after 30 minutes, raise a ticket under Fees and payments and give the date and the amount. Never pay anyone in cash or into a personal account.",
    ].join("\n"),
  },
  {
    title: "Registering your courses for the semester",
    category: "REGISTRATION",
    searchWords: "register registration courses units elective slip add drop change late",
    body: [
      "You register once your fee is paid and the registration window is open.",
      "",
      "1. Open Registration. Your compulsory courses are already included.",
      "2. Add electives if you want them. The page keeps you within your level's unit limits.",
      "3. Choose Review registration, tick to confirm, and submit.",
      "4. Download your registration slip. It has a code anyone can check.",
      "",
      "To change a course after you submit, choose Request a course change on the Registration page. Your centre coordinator decides. After the window closes, ask for late registration on the same page.",
    ].join("\n"),
  },
  {
    title: "Signing in to the student portal",
    category: "ACCOUNT",
    searchWords: "sign in login password forgot matric activate account locked",
    body: [
      "You sign in with your matric number (or your email) and your password.",
      "",
      "First time? Use the link in your welcome email to activate your account and choose a password.",
      "",
      "Forgot your password? On the sign-in page choose Forgot password. We email you a code to set a new one.",
      "",
      "Still cannot sign in? Raise a ticket under Signing in and my account, or ask your study centre. Never share your password or the codes we send you, not even with staff.",
    ].join("\n"),
  },
  {
    title: "Watching lectures and course videos",
    category: "CONTENT",
    searchWords: "video lecture watch play recording download data course materials",
    body: [
      "Your courses' lectures, notes and recordings are under My courses, week by week.",
      "",
      "1. Open My courses and choose the course.",
      "2. Open the week, then the lecture. Mark it done when you finish, so you can see your progress.",
      "3. On slow or costly data, choose a lower quality or Audio only. Notes can be downloaded and read offline.",
      "4. Recordings of live classes appear under Live classes, in Past classes.",
      "",
      "If a video will not play, see Videos will not play, or raise a ticket under Videos and course materials.",
    ].join("\n"),
  },
];

// ---------------------------------------------------------------- off camera
const existing = await backstage.must(ADMIN, "GET", "/support/help/manage/articles?size=50");
for (const a of ARTICLES) {
  if ((existing.items ?? []).some((x) => x.title === a.title)) continue;
  await backstage.must(ADMIN, "POST", "/support/help/manage/articles", { ...a, audience: "STUDENTS", publish: true });
}
if (process.env.SEED_ONLY) {
  console.log("seeded");
  await backstage.closeBackstage();
  process.exit(0);
}
const zainab = { matric: ZAINAB.matric, password: PASSWORD };
const states = {
  zainab: await backstage.state(zainab), coordinator: await backstage.state(COORDINATOR), lecturer: await backstage.state(LECTURER),
};
const SUBJECT = "Can I write my next exams at the Lagos centre?";
const QUESTION = "How do I read two numbers typed on one line?";
const mine = await backstage.must(zainab, "GET", "/support/my/tickets?status=OPEN");
if ((mine.items ?? []).some((x) => x.subject === SUBJECT)) throw new Error("Zainab's ticket is already there: this take raises it");

// ---------------------------------------------------------------- on camera
const video = await startVideo({ name: NAME, storageState: states.zainab });
const page = video.page;
async function as(who, card) {
  await cover(video, card);
  await page.waitForTimeout(2200);
  await video.context.clearCookies();
  await video.context.addCookies(states[who].cookies);
}

await showKitPage(video, "title", cardPage({ eyebrow: "Wesley University ODeL", title: HEADING, sub: "For students, centre coordinators and lecturers", crestUrl }));
video.captions.push({ at: 0, text: `[Title card] Wesley University ODeL · ${HEADING}` });
await page.waitForTimeout(4500);

// ---------------------------------------------------------------- the help centre
await page.goto(`${DEMO}/help`);
await page.getByRole("heading", { name: "Help", level: 1 }).waitFor();
await settle(video, 1000);
await caption(video, "Zainab Musa, a student at Akure, opens Help. Answers to common questions come first.");
const box = page.getByRole("searchbox", { name: "Search help articles" });
await clickOn(video, box, { after: 300 });
await box.pressSequentially("pay fee", { delay: 160 });
await page.getByRole("link", { name: /How to pay your platform fee/ }).first().waitFor();
await settle(video, 600);
await caption(video, "She types her question. The search looks as she types.");
await clickOn(video, page.getByRole("link", { name: /How to pay your platform fee/ }).first(), { after: 0, leaving: true });
await page.getByRole("heading", { name: "How to pay your platform fee" }).waitFor();
await settle(video, 1000);
await caption(video, "The ODeL office writes these articles for the university's students.");
const yes = page.getByRole("button", { name: "Yes", exact: true });
await scrollToMiddle(video, yes);
await pointAt(video, yes);
await caption(video, "She tells them it helped, so they know which answers work.", { place: await placeFor(yes) });
await clickOn(video, yes, { after: 1200 });

await page.goto(`${DEMO}/help`);
await settle(video, 800);
await clickOn(video, box, { after: 300 });
await box.pressSequentially("write exams at another centre", { delay: 90 });
await page.getByRole("heading", { name: /^No answer for/ }).waitFor();
await settle(video, 700);
await caption(video, "Her next question has no article yet. The page offers a ticket instead.");
const raise = page.locator("section").filter({ hasText: "No answer for" }).getByRole("link", { name: "Raise a ticket" });
await clickOn(video, raise, { after: 0, leaving: true });
await page.getByLabel("Subject").waitFor();
await settle(video, 900);
const answersFirst = page.getByText(/answers first/).first();
await pointAt(video, answersFirst);
await caption(video, "Her coordinator at Akure answers first. If she cannot, it moves up to the ODeL office.");
await clickOn(video, page.getByLabel("What is it about?"), { after: 600 });
await clickOn(video, page.getByRole("listbox").getByRole("option", { name: "Exams and CBT" }), { after: 500 });
const subject = page.getByLabel("Subject");
await subject.fill("");
await typeInto(video, subject, SUBJECT, { delay: 45 });
await typeInto(video, page.getByLabel("What happened?"), "I am moving to Lagos for work in January. Can I write my second-semester exams at the Ikeja centre instead of Akure?", { delay: 25 });
const send = page.getByRole("button", { name: "Send ticket" });
await pointAt(video, send);
await caption(video, "She can attach a screenshot if it helps. She sends the ticket.", { place: await placeFor(send) });
await clickOn(video, send, { after: 0 });
await page.getByRole("heading", { name: "Ticket sent" }).waitFor();
await settle(video, 900);
await caption(video, "Sent, with a ticket number. Someone must answer within 48 hours.");
await clearCaption(video);

// ---------------------------------------------------------------- the coordinator answers
await as("coordinator", { icon: "🏫", title: "Mrs Bisi Ade gets the ticket", sub: "Coordinator, Akure Study Centre" });
await page.goto(`${DEMO}/staff/support/tickets`);
await page.getByRole("heading", { name: /Support tickets/ }).first().waitFor();
await settle(video, 900);
await uncover(video);
await page.waitForTimeout(600);
await caption(video, "Mrs Ade's Support tickets list her centre's open tickets, with the time left to answer.");
await clickOn(video, page.getByRole("link", { name: new RegExp(SUBJECT.replace(/[?]/g, "\\?")) }).first(), { after: 0, leaving: true });
await page.getByRole("button", { name: "Mark fixed" }).filter({ visible: true }).first().waitFor();
await settle(video, 1000);
await caption(video, "She reads it. She can reply, ask a question, add a staff-only note, or move it up.");
await clickOn(video, page.getByRole("button", { name: "Mark fixed" }).filter({ visible: true }).first(), { after: 800 });
const fixed = page.getByRole("dialog", { name: "Mark fixed" });
await typeInto(video, fixed.getByLabel("Your answer"), "Yes. Before second-semester registration, ask me to move you to the Lagos (Ikeja) centre. The ODeL office approves it, and your exams are then booked at Ikeja.", { delay: 18 });
await caption(video, "She answers and marks it fixed. Zainab is asked to confirm.", { place: "top" });
await clickOn(video, fixed.getByRole("button", { name: "Mark fixed" }), { after: 0 });
await page.getByText(/marked fixed/i).first().waitFor();
await settle(video, 900);
await clearCaption(video);

// ---------------------------------------------------------------- the student confirms
await as("zainab", { icon: "🎓", title: "Zainab gets an email: her ticket has an answer", sub: "She opens it in Help → My tickets" });
const ticket = (await backstage.must(zainab, "GET", "/support/my/tickets?status=OPEN")).items.find((x) => x.subject === SUBJECT)
  ?? (await backstage.must(zainab, "GET", "/support/my/tickets?status=CLOSED")).items.find((x) => x.subject === SUBJECT);
await page.goto(`${DEMO}/help/tickets/${ticket.id}`);
await settle(video, 900);
await uncover(video);
await page.waitForTimeout(600);
await caption(video, "Mrs Ade's answer is on the ticket. Zainab confirms it is sorted.");
await clickOn(video, page.getByRole("button", { name: "Yes, it is fixed" }), { after: 800 });
const rate = page.getByRole("dialog", { name: "How was the help?" });
await clickOn(video, rate.getByRole("button", { name: "Very good", exact: true }), { after: 500 });
await caption(video, "She rates the help. The ODeL office sees how quickly and how well tickets are answered.", { place: "top" });
await clickOn(video, rate.getByRole("button", { name: "Close the ticket" }), { after: 0 });
await page.getByText(/Ticket closed · thank you/).first().waitFor();
await settle(video, 900);
await clearCaption(video);

// ---------------------------------------------------------------- the course forum
const forum = await backstage.must(zainab, "GET", `/support/forums/courses/${(await backstage.must(LECTURER, "GET", "/assessments/courses")).items.find((c) => c.code === "CSC 201").id}`);
await page.goto(`${DEMO}/forum/${forum.id}`);
await settle(video, 1000);
await caption(video, "Each course has a forum, for questions other students may share. This is CSC 201's.");
await clickOn(video, page.getByRole("button", { name: "Ask a question" }), { after: 900 });
const ask = page.getByRole("dialog", { name: "Ask a question" });
await typeInto(video, ask.getByLabel("Your question in one line"), QUESTION, { delay: 45 });
await typeInto(video, ask.getByLabel("Details"), "For the grade calculator I want to type two scores on one line, like 45 70. input() gives me one string. How do I get two numbers?", { delay: 20 });
await clickOn(video, ask.getByRole("button", { name: "Post" }), { after: 0 });
await page.getByRole("heading", { name: QUESTION }).waitFor();
await settle(video, 900);
await caption(video, "Posted. She follows the thread, so she hears when someone replies.");
await clearCaption(video);

await as("lecturer", { icon: "👩🏾‍🏫", title: "Dr Funmi Bello moderates the CSC 201 forum", sub: "Lecturer" });
const thread = (await backstage.must(LECTURER, "GET", `/support/forums/${forum.id}/threads?size=50`)).items.find((x) => x.title === QUESTION);
await page.goto(`${DEMO}/staff/forum/threads/${thread.id}`);
await page.getByRole("heading", { name: QUESTION }).waitFor();
await settle(video, 900);
await uncover(video);
await page.waitForTimeout(600);
await caption(video, "Dr Bello replies as moderator. She can also pin a useful thread, or hide a post that breaks the rules.");
await typeInto(video, page.getByLabel("Reply", { exact: true }), "Split the line, then turn each part into a number: a, b = input().split() and then a = int(a), b = int(b). Week 3's notes have an example.", { delay: 18 });
await clickOn(video, page.getByRole("button", { name: "Post reply" }), { after: 0 });
await page.getByText(/Reply posted/).first().waitFor();
await settle(video, 900);
await clearCaption(video);

await as("zainab", { icon: "🎓", title: "Zainab reads the reply", sub: "The bell told her" });
await page.goto(`${DEMO}/forum/threads/${thread.id}`);
await page.getByRole("heading", { name: QUESTION }).waitFor();
await settle(video, 900);
await uncover(video);
await page.waitForTimeout(600);
const reply = page.getByText(/Split the line/).first();
await scrollToMiddle(video, reply);
await pointAt(video, reply);
await caption(video, "Dr Bello's reply is marked as the lecturer's, so students know they can trust it.", { place: await placeFor(reply) });

// ---------------------------------------------------------------- notification settings
await page.goto(`${DEMO}/settings`);
await settle(video, 1000);
await caption(video, "Under Settings, Zainab chooses which emails she gets. The bell in the app always shows everything.");
const forumEmails = page.getByRole("switch", { name: "Email for Forum replies" });
await scrollToMiddle(video, forumEmails);
await pointAt(video, forumEmails);
await caption(video, "She turns off emails for forum replies. Payment receipts and sign-in emails always come.", { place: await placeFor(forumEmails) });
await clickOn(video, forumEmails, { after: 0 });
await page.getByText(/Forum reply emails are off/).first().waitFor();
await settle(video, 1200);
await clearCaption(video);

video.state.pointerHidden = true;
await showKitPage(video, "end", cardPage({ eyebrow: "Wesley University ODeL", title: "Next: 12. Dashboards and reports for leadership", sub: `${UNIVERSITY} · ODeL`, crestUrl }));
video.captions.push({ at: Date.now() - video.startedAt, text: "[End card] Next: 12. Dashboards and reports for leadership" });
await page.waitForTimeout(4000);

const result = await finishVideo(video, { heading: NAME });
await backstage.closeBackstage();
console.log(`\nSaved ${result.mp4} (${result.length})\nCaptions ${result.script}`);
