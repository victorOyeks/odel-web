// Training video 12 · "Dashboards and reports for leadership" (Prof. Olumide Akinwale, ODeL director; Prof. Tunde Adebayo, management).
//
// Before a take: videos 1–11 are done (the 1st semester's results are published). Off camera: the reporting store is worked out
// again (as its night run does), so the dashboards show today's numbers; people signed in.
// Run: ODEL_DEV_CODE=… ODEL_DEV_DEFAULT_PASSWORD=… bun tests/videos/12-dashboards.mjs   (DRY=1: a rehearsal)
//
// On camera: the director's programme health (students, fees paid, weekly activity, results), the centres, course readiness and a
// message to a lecturer whose course has no content yet, a report previewed and downloaded; management's read-only overview, the
// read-only notice, and the NUC report pack built and downloaded. The settlement account's name is masked wherever it appears.

import * as backstage from "./backstage.mjs";
import {
  DEMO, caption, cardPage, clearCaption, clickOn, cover, finishVideo, mask, placeFor, pointAt, scrollToMiddle, settle, showKitPage,
  startVideo, typeInto, uncover,
} from "./kit.mjs";
import { ADMIN, DIRECTOR, MANAGEMENT, UNIVERSITY } from "./story.mjs";

const NAME = "12 Dashboards and reports for leadership";
const HEADING = "12. Dashboards and reports for leadership";
const crestUrl = `${DEMO}/api/v1/public/logos/82c30238-cba1-4c3c-8896-02dbb783b0af/ede1cd0f888e.png`;

// ---------------------------------------------------------------- off camera
for (let i = 0; i < 30; i++) {
  const r = await backstage.api(DIRECTOR, "POST", "/dev/reporting/refresh", {});
  if (r.status === 200) break;
  if (r.status !== 409) throw new Error(`reporting refresh: ${r.status} ${JSON.stringify(r.body).slice(0, 200)}`);
  await new Promise((resolve) => setTimeout(resolve, 2000));
}
const settings = await backstage.must(ADMIN, "GET", "/fees/settings").catch(() => null);
const accountName = settings?.settlementAccount?.accountName ?? null; // masked on camera, never logged
const states = { director: await backstage.state(DIRECTOR), management: await backstage.state(MANAGEMENT) };
if (process.env.SEED_ONLY) {
  console.log("seeded");
  await backstage.closeBackstage();
  process.exit(0);
}

// ---------------------------------------------------------------- on camera
const video = await startVideo({ name: NAME, storageState: states.director });
const page = video.page;
if (accountName) await mask(video, accountName, "Account name hidden");
async function as(who, card) {
  await cover(video, card);
  await page.waitForTimeout(2200);
  await video.context.clearCookies();
  await video.context.addCookies(states[who].cookies);
}

await showKitPage(video, "title", cardPage({ eyebrow: "Wesley University ODeL", title: HEADING, sub: "For the ODeL director and university management", crestUrl }));
video.captions.push({ at: 0, text: `[Title card] Wesley University ODeL · ${HEADING}` });
await page.waitForTimeout(4500);

// ---------------------------------------------------------------- programme health
await page.goto(`${DEMO}/staff/dashboard`);
await page.locator("main h1").first().waitFor();
await settle(video, 1200);
await caption(video, "Prof. Olumide Akinwale, the ODeL director, starts on Programme health: the whole programme on one page.");
const tiles = page.getByText("Fee paid").first();
await pointAt(video, tiles);
await caption(video, "How many students there are, how many have paid this semester's fee, and how many were active this week.");
const updated = page.getByText(/^Updated/).first();
await pointAt(video, updated);
await caption(video, "The numbers are worked out every night. Refresh now works them out again.");
const byCentre = page.getByText("Weekly active by centre").first();
await scrollToMiddle(video, byCentre);
await pointAt(video, byCentre);
await caption(video, "Activity by centre and week shows a centre that is falling behind.", { place: await placeFor(byCentre) });
const passRate = page.getByText(/Pass rate by centre/).first();
await scrollToMiddle(video, passRate);
await pointAt(video, passRate);
await caption(video, "With the 1st semester's results published, pass rates by centre appear here too.", { place: await placeFor(passRate) });

// ---------------------------------------------------------------- centres
await page.goto(`${DEMO}/staff/dashboard/centres`);
await settle(video, 1000);
await caption(video, "Centres compares the study centres: students, fees paid, activity, working computers and pass rates.");
const akure = page.getByRole("link", { name: /Akure Study Centre/ }).first();
await clickOn(video, akure, { after: 0, leaving: true });
await page.waitForURL(/dashboard\/centres\/[0-9a-f-]{36}/);
await settle(video, 1200);
await caption(video, "Opening a centre shows its own numbers, week by week, and its coordinator.");

// ---------------------------------------------------------------- programmes and pass rates
await page.goto(`${DEMO}/staff/dashboard/programmes`);
await settle(video, 1000);
await caption(video, "Programmes shows the same figures for each programme: students, fees paid, activity and pass rate.");
const accounting = page.getByRole("row", { name: /B\.Sc\. Accounting/ }).first();
await pointAt(video, accounting);
await caption(video, "The Accounting and Mathematics students have not paid yet, so the office follows them up.");
await page.goto(`${DEMO}/staff/dashboard/results`);
await settle(video, 1000);
await caption(video, "Pass rates: how many courses are published, and the pass rate by faculty and programme.");

// ---------------------------------------------------------------- course readiness and a message
await page.goto(`${DEMO}/staff/dashboard/courses`);
await settle(video, 1000);
await caption(video, "Course readiness shows, for each course, the latest content, live classes held and where its results are.");
const noContent = page.getByRole("link", { name: /^No content for 2 weeks/ }).first();
await clickOn(video, noContent, { after: 0, leaving: true });
await settle(video, 1000);
await caption(video, "He filters the courses with no new content for two weeks.");
const gst = page.getByRole("row", { name: /GST 201/ }).first();
await pointAt(video, gst);
await caption(video, "GST 201 has nothing yet. He writes to its lecturer, Mrs Yetunde Alade, from here.");
await clickOn(video, gst.getByRole("button", { name: "Message lecturer" }), { after: 900 });
const dialog = page.getByRole("dialog", { name: "Message lecturer" });
await typeInto(video, dialog.getByLabel("Subject"), "GST 201 course content", { delay: 50 });
await typeInto(video, dialog.getByLabel("Message"), "Good morning Mrs Alade. GST 201 has no content on the portal yet and the semester is well under way. Please add the first weeks' notes by Friday, or tell me if you need help from the ODeL office.", { delay: 14 });
const send = dialog.getByRole("button", { name: "Send" });
await pointAt(video, send);
await caption(video, "She gets it by email and in the bell. He can copy her head of department.", { place: "top" });
await clickOn(video, send, { after: 0 });
await dialog.waitFor({ state: "hidden" });
await settle(video, 1000);

// ---------------------------------------------------------------- a report
await page.goto(`${DEMO}/staff/dashboard/reports`);
await settle(video, 1000);
await caption(video, "Reports: choose a report and how to group it, look at it, then download it.");
await clickOn(video, page.getByRole("combobox", { name: "Report" }), { after: 600 });
await clickOn(video, page.getByRole("option", { name: /Results \(pass rate\)/ }), { after: 600 });
await caption(video, "He picks the results report, grouped by centre.");
await clickOn(video, page.getByRole("button", { name: /Show report/ }), { after: 0 });
await settle(video, 1500);
const preview = page.locator("main table").first();
await scrollToMiddle(video, preview);
await pointAt(video, preview);
await caption(video, "The preview shows the figures before he downloads them.", { place: await placeFor(preview) });
const excel = page.getByRole("button", { name: /Download Excel/ });
await scrollToMiddle(video, excel);
await pointAt(video, excel);
await caption(video, "Download Excel or PDF, ready for a meeting.", { place: await placeFor(excel) });
const download = page.waitForEvent("download", { timeout: 60_000 }).catch(() => null);
await clickOn(video, excel, { after: 0 });
await download;
await settle(video, 1200);
await clearCaption(video);

// ---------------------------------------------------------------- management
await as("management", { icon: "🏛️", title: "Prof. Tunde Adebayo, university management", sub: "Sees everything, changes nothing" });
await page.goto(`${DEMO}/staff/dashboard`);
await page.locator("main h1").first().waitFor();
await settle(video, 1000);
await uncover(video);
await page.waitForTimeout(600);
await caption(video, "Management sees the same dashboards as the director: programme health, centres, courses and results.");
await page.goto(`${DEMO}/staff/academic-setup/sessions`);
await settle(video, 1000);
const readOnly = page.getByText("You can view this page but not change it").first();
await pointAt(video, readOnly);
await caption(video, "Pages that change things are read-only for management, and say so.", { place: await placeFor(readOnly) });
await page.goto(`${DEMO}/staff/dashboard/reports`);
await settle(video, 1000);
const pack = page.getByRole("button", { name: "Build and download the pack" });
await scrollToMiddle(video, pack);
await pointAt(video, pack);
await caption(video, "The NUC report pack: every report the regulator asks for, as PDF and Excel, in one download.", { place: await placeFor(pack) });
const packDownload = page.waitForEvent("download", { timeout: 180_000 }).catch(() => null);
await clickOn(video, pack, { after: 0 });
await packDownload;
await settle(video, 1500);
const past = page.getByText("Past packs").first();
await scrollToMiddle(video, past);
await pointAt(video, past);
await caption(video, "Each pack built is kept here, so the same figures can be downloaded again later.", { place: await placeFor(past) });
await clearCaption(video);

video.state.pointerHidden = true;
await showKitPage(video, "end", cardPage({ eyebrow: "Wesley University ODeL", title: "Next: 13. Closing the semester and starting the next", sub: `${UNIVERSITY} · ODeL`, crestUrl }));
video.captions.push({ at: Date.now() - video.startedAt, text: "[End card] Next: 13. Closing the semester and starting the next" });
await page.waitForTimeout(4000);

const result = await finishVideo(video, { heading: NAME });
await backstage.closeBackstage();
console.log(`\nSaved ${result.mp4} (${result.length})\nCaptions ${result.script}`);
