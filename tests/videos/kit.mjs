// ODeL training videos · the recording kit.
//
// Each video is one script (01-first-sign-in.mjs, …) that drives the real dev site in Playwright's Chromium at human pace and
// records it at 1600×900. On top of the real pages the kit draws:
//   - a caption bar (one plain sentence per step, shown before the step, long enough to read: 1 s per 3 words, at least 2.5 s);
//   - a visible mouse pointer that follows the mouse and pulses on a click (recordings have no cursor of their own);
//   - title, cover and end cards (a cover card hides a page that must not be filmed, e.g. while the QR code is up);
//   - masks that always hide two-step secrets: the QR code, the "Can't scan?" key and the backup codes are never painted.
// After recording, the WebM is converted to MP4 (H.264) on the dev server (ffmpeg is not on the Mac) and saved with a caption
// script (.txt, with timestamps) to ~/Desktop/ODeL training videos/.
//
// Run a video (the dev server's ssh key must be at ~/.ssh/odel-test-vps):
//   bun tests/videos/01-first-sign-in.mjs
// Never shown in a video: two-step set-up secrets or QR codes, backup codes, the dev master code, the provider console, other
// universities. The kit never types the dev master code: two-step codes are real authenticator codes (see totpCode).

import { chromium } from "playwright";
import { createHmac } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdirSync, renameSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";

export const DEV_SERVER_IP = "76.13.43.243";
export const DEMO = "https://wesley-demo.odel-dev.oyeksglobal.com";
export const OUTPUT_FOLDER = `${homedir()}/Desktop/ODeL training videos`;
const SSH_KEY = `${homedir()}/.ssh/odel-test-vps`;
const SSH_TARGET = `devoyeks@${DEV_SERVER_IP}`;
/** DRY=1 rehearses a script headless: nothing is recorded or converted, and captions only flash. */
export const DRY = !!process.env.DRY;
const WIDTH = 1600;
const HEIGHT = 900;

// ---------------------------------------------------------------- what the page draws (runs inside every page)

/**
 * Installed in every page before its own scripts run. Draws the caption bar, the pointer and the cover card from the state
 * kept in sessionStorage (so they survive a page change), and hides two-step secrets with CSS from the first paint.
 */
function overlayInPage() {
  const STATE_KEY = "odel-video-state";
  const css = `
    #odel-video-caption,#odel-video-pointer,#odel-video-pulse,#odel-video-cover{margin:0;border:0;padding:0;background:none;overflow:visible;inset:auto;color:inherit}
    #odel-video-caption{position:fixed;left:50%;transform:translateX(-50%);z-index:2147483646;max-width:1180px;width:max-content;
      padding:18px 30px;border-radius:16px;background:rgba(17,20,32,.86);color:#fff;font:600 29px/1.35 "Segoe UI",Roboto,Arial,sans-serif;
      text-align:center;box-shadow:0 10px 30px rgba(0,0,0,.25);pointer-events:none;transition:opacity .35s}
    #odel-video-caption.bottom{bottom:34px}#odel-video-caption.top{top:84px}#odel-video-caption.hidden{opacity:0}
    #odel-video-caption.side{left:auto;right:56px;top:50%;transform:translateY(-50%);width:auto;max-width:500px;text-align:left}
    #odel-video-pointer{position:fixed;z-index:2147483647;width:26px;height:26px;margin:-3px 0 0 -3px;pointer-events:none;
      transition:transform .12s;filter:drop-shadow(0 2px 3px rgba(0,0,0,.35))}
    #odel-video-pointer.hidden{display:none}
    #odel-video-pulse{position:fixed;z-index:2147483646;width:44px;height:44px;margin:-22px 0 0 -22px;border-radius:50%;
      border:3px solid #C27808;pointer-events:none;opacity:0}
    #odel-video-pulse.on{animation:odel-video-pulse .55s ease-out}
    @keyframes odel-video-pulse{from{opacity:.95;transform:scale(.35)}to{opacity:0;transform:scale(1.25)}}
    #odel-video-cover{position:fixed;inset:0;width:100vw;height:100vh;box-sizing:border-box;z-index:2147483645;display:flex;flex-direction:column;align-items:center;justify-content:center;
      gap:18px;background:#1A2368;color:#fff;pointer-events:none;font-family:"Segoe UI",Roboto,Arial,sans-serif;text-align:center;padding:60px}
    #odel-video-cover.hidden{display:none}
    #odel-video-cover .icon{font-size:76px;line-height:1}
    #odel-video-cover .title{font-size:46px;font-weight:700;max-width:1100px;line-height:1.2}
    #odel-video-cover .sub{font-size:26px;opacity:.85;max-width:1000px;line-height:1.4}
    #odel-video-cover .bar{width:90px;height:6px;border-radius:3px;background:#C27808}
    .odel-video-spot{box-shadow:inset 0 0 0 3px #C27808 !important;background:#fff8ec !important;transition:background .3s}
    /* Two-step secrets: never painted, on any page. */
    [aria-label="QR code to scan with your authenticator app"],form p.select-all,ul[aria-label="Backup codes"]>li{visibility:hidden !important}
    div:has(> [aria-label="QR code to scan with your authenticator app"]){background:repeating-linear-gradient(45deg,#eef0f4 0 10px,#e2e5ec 10px 20px) !important}
    form p.select-all::after,ul[aria-label="Backup codes"]::before{visibility:visible;content:"Hidden in this video";font-family:"Segoe UI",Roboto,Arial,sans-serif;
      font-size:14px;color:#6e7689}
    form p.select-all{position:relative}form p.select-all::after{position:absolute;left:0;top:0}
    ul[aria-label="Backup codes"]{position:relative;min-height:110px}
    ul[aria-label="Backup codes"]::before{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:16px}`;

  function readState() {
    try {
      return JSON.parse(sessionStorage.getItem(STATE_KEY) ?? "{}");
    } catch {
      return {};
    }
  }

  function element(id, tag = "div") {
    let el = document.getElementById(id);
    if (!el) {
      el = document.createElement(tag);
      el.id = id;
      el.setAttribute("aria-hidden", "true");
      document.documentElement.appendChild(el);
      if (tag === "div") {
        // In the top layer (a popover), so it stays above the page's own modal dialogs and their dimmed backdrop.
        el.setAttribute("popover", "manual");
        el.showPopover();
      }
    }
    return el;
  }

  /** A modal dialog opened after the overlay goes above it; showing the overlay again puts it back on top. */
  function raiseAboveDialogs() {
    if (!document.querySelector("dialog:modal")) return;
    for (const id of ["odel-video-cover", "odel-video-caption", "odel-video-pulse", "odel-video-pointer"]) {
      const el = document.getElementById(id);
      if (el && el.matches(":popover-open")) {
        el.hidePopover();
        el.showPopover();
      }
    }
  }

  function render() {
    if (!document.documentElement) return;
    // Inside a frame (an email in the inbox, a payment page's parts) only the masks apply: the top page draws the overlay.
    if (window !== window.top) return;
    const state = readState();
    const style = element("odel-video-style", "style");
    style.textContent = css;
    // Created in this order, so they stack in this order: the cover, then the caption, the click ring and the pointer on top.

    const cover = element("odel-video-cover");
    cover.className = state.cover ? "" : "hidden";
    cover.innerHTML = state.cover
      ? `<div class="icon">${state.cover.icon ?? ""}</div><div class="title"></div><div class="bar"></div><div class="sub"></div>`
      : "";
    if (state.cover) {
      cover.querySelector(".title").textContent = state.cover.title;
      cover.querySelector(".sub").textContent = state.cover.sub ?? "";
    }

    const caption = element("odel-video-caption");
    caption.textContent = state.caption ?? "";
    caption.className = `${state.captionPlace ?? "bottom"}${state.caption ? "" : " hidden"}`;
    element("odel-video-pulse");

    const pointer = element("odel-video-pointer");
    if (!pointer.firstChild) {
      pointer.innerHTML = `<svg width="26" height="26" viewBox="0 0 26 26"><path d="M3 2 L3 21 L8 16.5 L11.5 24 L15 22.5 L11.6 15 L18.5 15 Z" fill="#111" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>`;
    }
    pointer.className = state.pointerHidden ? "hidden" : "";
    if (state.x !== undefined) {
      pointer.style.left = `${state.x}px`;
      pointer.style.top = `${state.y}px`;
    }
    raiseAboveDialogs();
  }

  function saveMouse(event) {
    // In a same-origin frame (the email in the inbox), the top page's pointer follows the mouse across the frame too.
    if (window !== window.top) {
      try {
        const frame = window.frameElement.getBoundingClientRect();
        window.top.odelVideoPointerAt?.(event.clientX + frame.left, event.clientY + frame.top, event.type === "mousedown");
      } catch {}
      return;
    }
    const state = readState();
    state.x = event.clientX;
    state.y = event.clientY;
    sessionStorage.setItem(STATE_KEY, JSON.stringify(state));
    raiseAboveDialogs();
    const pointer = document.getElementById("odel-video-pointer");
    if (pointer) {
      pointer.style.left = `${event.clientX}px`;
      pointer.style.top = `${event.clientY}px`;
    }
  }

  window.odelVideoPointerAt = (x, y, down) => {
    saveMouse({ clientX: x, clientY: y });
    if (down) pulse({ clientX: x, clientY: y });
  };

  function pulse(event) {
    if (window !== window.top) return saveMouse(event);
    const ring = document.getElementById("odel-video-pulse");
    if (!ring) return;
    ring.style.left = `${event.clientX}px`;
    ring.style.top = `${event.clientY}px`;
    ring.classList.remove("on");
    void ring.offsetWidth;
    ring.classList.add("on");
  }

  // Masked text (e.g. a settlement account's name): every text node that contains one is rewritten before it is painted.
  function maskTextNodes(root) {
    const masks = readState().masks ?? [];
    if (!masks.length || !root) return;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      let text = node.nodeValue;
      for (const m of masks) if (m.text && text.toLowerCase().includes(m.text.toLowerCase())) text = text.replace(new RegExp(m.text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi"), m.with);
      if (text !== node.nodeValue) node.nodeValue = text;
    }
    for (const el of root.querySelectorAll ? root.querySelectorAll("input") : []) {
      for (const m of masks) if (m.text && el.value && el.value.toLowerCase().includes(m.text.toLowerCase())) el.style.color = "transparent";
    }
  }
  new MutationObserver(() => maskTextNodes(document.body)).observe(document, { childList: true, subtree: true, characterData: true });
  window.odelVideoMask = () => maskTextNodes(document.body);

  window.odelVideoRender = () => {
    render();
    maskTextNodes(document.body);
  };
  render();
  document.addEventListener("DOMContentLoaded", render);
  window.addEventListener("mousemove", saveMouse, true);
  window.addEventListener("mousedown", pulse, true);
}

// ---------------------------------------------------------------- the recording

/**
 * Starts a recording: one browser window, one page, recorded from its first frame. `name` is the file name without extension
 * (e.g. "01 Your first sign-in and the setup checklist"). `storageState`: a session signed in off camera (backstage.mjs state()).
 */
export async function startVideo({ name, storageState, headed = false }) {
  const videoFolder = `${tmpdir()}/odel-training-video-${process.pid}`;
  mkdirSync(videoFolder, { recursive: true });
  // headed: a visible window (Cloudflare in front of Paystack's checkout stops a headless browser). The recording is the same.
  const browser = await chromium.launch({
    headless: DRY || !headed,
    args: [`--host-resolver-rules=MAP *.odel-dev.oyeksglobal.com ${DEV_SERVER_IP}, MAP odel-dev.oyeksglobal.com ${DEV_SERVER_IP}`],
  });
  const context = await browser.newContext({
    viewport: { width: WIDTH, height: HEIGHT },
    deviceScaleFactor: 1,
    storageState, // a browser session signed in off camera (backstage.mjs), or none
    // DRY=1: a rehearsal of the script (nothing recorded, captions shown only briefly)
    ...(DRY ? {} : { recordVideo: { dir: videoFolder, size: { width: WIDTH, height: HEIGHT } } }),
    locale: "en-GB",
    timezoneId: "Africa/Lagos",
  });
  await context.addInitScript(overlayInPage);
  // The kit's own pages (title card, inbox, end card) are served on the university's address, so the overlay works there too.
  await context.route(`${DEMO}/__video/**`, (route) => {
    const page = kitPages.get(new URL(route.request().url()).pathname);
    return route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: page ?? "<!doctype html><title>missing</title>" });
  });
  const page = await context.newPage();
  page.setDefaultTimeout(30_000);
  const video = { name, browser, context, page, startedAt: Date.now(), captions: [], videoFolder, state: {} };
  page.on("pageerror", (error) => console.log(`   page error: ${String(error.message).slice(0, 300)}`));
  return video;
}

const kitPages = new Map();

/** Serves an HTML page of the kit's own (a card, an inbox) at DEMO/__video/<slug> and opens it. */
export async function showKitPage(video, slug, html) {
  kitPages.set(`/__video/${slug}`, html);
  await video.page.goto(`${DEMO}/__video/${slug}`);
  await video.page.waitForLoadState("load");
  await syncOverlay(video);
}

/** Writes the overlay state into the page and redraws it. Call after every change of page. */
export async function syncOverlay(video) {
  await video.page
    .evaluate((state) => {
      const saved = JSON.parse(sessionStorage.getItem("odel-video-state") ?? "{}");
      const merged = { ...saved, ...state };
      sessionStorage.setItem("odel-video-state", JSON.stringify(merged));
      if (window.odelVideoRender) window.odelVideoRender();
    }, video.state)
    .catch(() => {});
}

const wait = (video, ms) => video.page.waitForTimeout(ms);

/** How long a caption stays before its step: 1 second per 3 words, at least 2.5 seconds. */
export function readingTime(text) {
  if (DRY) return 200;
  const words = text.split(/\s+/).filter(Boolean).length;
  return Math.max(2500, Math.round((words / 3) * 1000));
}

/**
 * Shows a caption and waits until it can be read; the step runs after this returns, with the caption still up.
 * `place`: "bottom" (default) or "top" when the action is at the bottom of the screen; "side" beside a phone (phonePage).
 */
export async function caption(video, text, { place = "bottom", extra = 0 } = {}) {
  video.state.caption = text;
  video.state.captionPlace = place;
  await syncOverlay(video);
  video.captions.push({ at: Date.now() - video.startedAt, text });
  console.log(`   ${clock(Date.now() - video.startedAt)}  ${text}`);
  // A dry run with SHOTS=<folder> keeps a screenshot of every caption's screen, to check the steps without a recording.
  if (DRY && process.env.SHOTS) {
    mkdirSync(process.env.SHOTS, { recursive: true });
    await video.page.waitForTimeout(400);
    await video.page.screenshot({ path: `${process.env.SHOTS}/${String(video.captions.length).padStart(3, "0")}.png` }).catch(() => {});
  }
  await wait(video, readingTime(text) + extra);
}

/**
 * Hides a piece of text wherever it appears from now on (pages and frames of this recording), e.g. the owner's name as the
 * settlement account's name: `mask(video, name, "Account name hidden")`. The text itself is never logged.
 */
export async function mask(video, text, replacement) {
  video.state.masks = [...(video.state.masks ?? []), { text, with: replacement }];
  await syncOverlay(video);
  for (const frame of video.page.frames()) await frame.evaluate((masks) => {
    const saved = JSON.parse(sessionStorage.getItem("odel-video-state") ?? "{}");
    sessionStorage.setItem("odel-video-state", JSON.stringify({ ...saved, masks }));
    if (window.odelVideoMask) window.odelVideoMask();
  }, video.state.masks).catch(() => {});
}

export async function clearCaption(video) {
  video.state.caption = "";
  await syncOverlay(video);
}

/** A full-screen card over the page (a title, an end card, or to hide a page that must not be filmed). */
export async function cover(video, { title, sub = "", icon = "", note = title }) {
  video.state.cover = { title, sub, icon };
  video.state.pointerHidden = true;
  await syncOverlay(video);
  video.captions.push({ at: Date.now() - video.startedAt, text: `[Card] ${note}${sub ? ` · ${sub}` : ""}` });
  console.log(`   ${clock(Date.now() - video.startedAt)}  [card] ${title}`);
}

export async function uncover(video) {
  video.state.cover = null;
  video.state.pointerHidden = false;
  await syncOverlay(video);
}

// ---------------------------------------------------------------- moving and typing like a person

let mouseAt = { x: WIDTH / 2, y: HEIGHT / 2 };

/** Glides the pointer to the middle of `locator` (scrolled into view first). */
export async function pointAt(video, locator, { pause = 500 } = {}) {
  await locator.scrollIntoViewIfNeeded();
  const box = await locator.boundingBox();
  if (!box) throw new Error(`cannot point at ${locator}: not on screen`);
  // A link that wraps over two lines: aim at the middle of its first line, not at the gap between the lines.
  const first = await locator.evaluate((el) => {
    const whole = el.getBoundingClientRect();
    const line = el.getClientRects()[0] ?? whole;
    return { dx: line.left - whole.left, dy: line.top - whole.top, width: line.width, height: line.height };
  }).catch(() => ({ dx: 0, dy: 0, width: box.width, height: box.height }));
  const target = { x: Math.round(box.x + first.dx + first.width / 2), y: Math.round(box.y + first.dy + first.height / 2) };
  const distance = Math.hypot(target.x - mouseAt.x, target.y - mouseAt.y);
  const steps = Math.max(12, Math.min(45, Math.round(distance / 18)));
  await video.page.mouse.move(target.x, target.y, { steps });
  mouseAt = target;
  await wait(video, pause);
}

/**
 * Points at `locator`, then clicks it (the pointer pulses). `leaving: true` for a click that opens another page: the caption
 * stays on this page until it goes, and the next page starts without it.
 */
export async function clickOn(video, locator, { pause = 500, after = 900, leaving = false } = {}) {
  await pointAt(video, locator, { pause });
  if (leaving) {
    video.state.caption = "";
    await video.page.evaluate(() => {
      const saved = JSON.parse(sessionStorage.getItem("odel-video-state") ?? "{}");
      sessionStorage.setItem("odel-video-state", JSON.stringify({ ...saved, caption: "" }));
    });
  }
  await video.page.mouse.down();
  await wait(video, 90);
  await video.page.mouse.up();
  await wait(video, after);
}

/** Clicks into a field and types into it key by key. */
export async function typeInto(video, locator, text, { delay = 110 } = {}) {
  await clickOn(video, locator, { after: 300 });
  await video.page.keyboard.type(text, { delay });
  await wait(video, 600);
}

/** Outlines an element for a moment ("look here"), with the pointer resting on it. */
export async function spotlight(video, locator, on = true) {
  await locator.evaluate((el, show) => el.classList.toggle("odel-video-spot", show), on).catch(() => {});
}

/** Where a caption goes so it does not cover `locator`: "top" when the element is in the lower part of the screen. */
export async function placeFor(locator) {
  const box = await locator.boundingBox();
  if (box && box.y + box.height > HEIGHT - 190) return "top";
  return "bottom";
}

/** Scrolls an element to the middle of the screen, smoothly. */
export async function scrollToMiddle(video, locator) {
  await locator.evaluate((el) => el.scrollIntoView({ behavior: "smooth", block: "center" }));
  await wait(video, 900);
}

/** Waits for the page to settle after a change of page, then redraws the overlay. */
export async function settle(video, ms = 1200) {
  await video.page.waitForLoadState("load").catch(() => {});
  await video.page.waitForLoadState("networkidle", { timeout: 8000 }).catch(() => {});
  await syncOverlay(video);
  await wait(video, ms);
}

// ---------------------------------------------------------------- two-step codes (RFC 6238), never the dev master code

function base32(secret) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = 0;
  let value = 0;
  const bytes = [];
  for (const char of secret.replace(/\s|=/g, "").toUpperCase()) {
    value = (value << 5) | alphabet.indexOf(char);
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

/** The authenticator app's current 6-digit code for `secret` (the server takes a code for about 90 seconds, once). */
export async function totpCode(secret) {
  const step = Math.floor(Date.now() / 1000 / 30);
  const message = Buffer.alloc(8);
  message.writeBigUInt64BE(BigInt(step));
  const hash = createHmac("sha1", base32(secret)).update(message).digest();
  const offset = hash[hash.length - 1] & 15;
  return String((hash.readUInt32BE(offset) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}

// ---------------------------------------------------------------- the dev server (ssh): emails and the MP4

/** Runs a program, trying again up to 5 times (15 s apart) when the connection to the dev server drops (exit code 255 or 1 from scp). */
function withRetry(program, args, options = {}) {
  for (let attempt = 1; ; attempt++) {
    try {
      return execFileSync(program, args, options);
    } catch (error) {
      const dropped = error.status === 255 || (program === "scp" && /Connection|unreachable|lost/i.test(String(error.stderr ?? error.message)));
      if (!dropped || attempt >= 5) throw error;
      console.log(`   (${program}: the connection dropped, trying again in 15 s)`);
      execFileSync("sleep", ["15"]);
    }
  }
}

function ssh(command, input) {
  return withRetry("ssh", ["-i", SSH_KEY, "-o", "ConnectTimeout=15", "-o", "BatchMode=yes", SSH_TARGET, command], { input }).toString();
}

/**
 * The HTML of the newest email to `to` on the demo university whose subject matches `subject`, read from the dev database
 * (read-only). Every email on dev is recorded there, also the ones that are never sent.
 */
export function latestEmailHtml(to, subject) {
  const sql = `set default_transaction_read_only = on;
    select html_body from notification.outbound_messages m join tenant.tenants t on t.id = m.tenant_id
    where t.slug = 'wesley-demo' and m.channel = 'EMAIL' and lower(m.to_address) = lower('${to.replace(/'/g, "")}')
      and m.subject ilike '%${subject.replace(/'/g, "")}%'
    order by m.created_at desc limit 1;`;
  const psql = `set -a; . /opt/odel-dev/.env.dev 2>/dev/null; set +a; PGPASSWORD="$ODEL_DB_PASSWORD" psql -h "$ODEL_DB_HOST" -p "$ODEL_DB_PORT" -U "$ODEL_DB_USER" -d "$ODEL_DB_NAME" -At -q -v ON_ERROR_STOP=1 -f -`;
  const html = ssh(psql, sql).trim();
  if (!html) throw new Error(`no email to ${to} about "${subject}" on wesley-demo`);
  return html;
}

const clock = (ms) => {
  const seconds = Math.max(0, Math.round(ms / 1000));
  return `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
};

/**
 * Ends the recording: closes the browser, converts the WebM to MP4 (H.264) on the dev server, and saves the MP4 and the caption
 * script (.txt with timestamps, for the voiceover) to ~/Desktop/ODeL training videos/. Returns the paths and the length.
 */
export async function finishVideo(video, { heading }) {
  const length = Date.now() - video.startedAt;
  if (DRY) {
    await video.context.close();
    await video.browser.close();
    return { mp4: "(dry run: nothing recorded)", script: "", webm: "", length: clock(length) };
  }
  const recorded = await video.page.video().path();
  await video.context.close();
  await video.browser.close();

  mkdirSync(OUTPUT_FOLDER, { recursive: true });
  const webm = `${video.videoFolder}/${video.name.replace(/\W+/g, "-")}.webm`;
  renameSync(recorded, webm);
  const mp4 = `${OUTPUT_FOLDER}/${video.name}.mp4`;

  // The caption script first, so a failed conversion loses nothing (convert the kept WebM again with toMp4).
  const lines = [heading, `Wesley University ODeL training video · on-screen captions with their start times (mm:ss)`, `Length: ${clock(length)}`, ""];
  for (const line of video.captions) lines.push(`${clock(line.at)}  ${line.text}`);
  const script = `${OUTPUT_FOLDER}/${video.name} - captions.txt`;
  writeFileSync(script, `${lines.join("\n")}\n`);
  console.log(`   WebM kept at ${webm} until converted`);
  toMp4(webm, mp4);
  return { mp4, script, webm, length: clock(length) };
}

/** Uploads the WebM to the dev server's /tmp, converts it with ffmpeg, downloads the MP4 and deletes the server copies. */
export function toMp4(webm, mp4) {
  const remoteName = `/tmp/odel-video-${process.pid}`;
  withRetry("scp", ["-q", "-i", SSH_KEY, "-o", "BatchMode=yes", "-o", "ConnectTimeout=15", webm, `${SSH_TARGET}:${remoteName}.webm`]);
  try {
    // Constant 30 fps, H.264 (yuv420p plays everywhere), the moov atom first so it starts playing at once.
    ssh(`ffmpeg -y -loglevel error -i ${remoteName}.webm -vf fps=30 -c:v libx264 -preset slow -crf 18 -tune stillimage -pix_fmt yuv420p -movflags +faststart -an ${remoteName}.mp4`);
    withRetry("scp", ["-q", "-i", SSH_KEY, "-o", "BatchMode=yes", "-o", "ConnectTimeout=15", `${SSH_TARGET}:${remoteName}.mp4`, mp4]);
  } finally {
    ssh(`rm -f ${remoteName}.webm ${remoteName}.mp4`);
  }
}

/** A simple full-page card (title or end card) in the university's colours, with its crest. */
export function cardPage({ eyebrow, title, sub, crestUrl }) {
  const escape = (text) => String(text).replace(/[&<>"]/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[char]);
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${escape(title)}</title><style>
    body{margin:0;height:100vh;display:flex;align-items:center;justify-content:center;font-family:"Segoe UI",Roboto,Arial,sans-serif;
      background:radial-gradient(80% 70% at 15% 10%,#2a357f 0,#1A2368 55%,#121a52 100%);color:#fff}
    .box{display:flex;flex-direction:column;align-items:center;gap:26px;text-align:center;padding:40px}
    .crest{width:150px;height:150px;border-radius:30px;background:#fff;display:flex;align-items:center;justify-content:center;padding:14px;box-sizing:border-box}
    .crest img{max-width:100%;max-height:100%}
    .eyebrow{font-size:26px;letter-spacing:.08em;text-transform:uppercase;color:#f3c77a;font-weight:600}
    .bar{width:110px;height:6px;border-radius:3px;background:#C27808}
    h1{margin:0;font-size:60px;line-height:1.15;max-width:1250px}
    .sub{font-size:28px;opacity:.85}
  </style></head><body><div class="box">
    ${crestUrl ? `<div class="crest"><img src="${escape(crestUrl)}" alt=""></div>` : ""}
    <div class="eyebrow">${escape(eyebrow)}</div><h1>${escape(title)}</h1><div class="bar"></div>${sub ? `<div class="sub">${escape(sub)}</div>` : ""}
  </div></body></html>`;
}

/**
 * A plain inbox (no product branding) with one opened message: the real email's HTML in the reading pane. `to` is the
 * person's address (top right), `subject` the message's subject, `html` the email from latestEmailHtml().
 */
export function inboxPage({ to, initials, from, subject, html, others = [] }) {
  const escape = (text) => String(text).replace(/[&<>"]/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[char]);
  const srcdoc = html.replace("<head>", "<head><base target=\"_top\">").replace("<html>", "<html><head><base target=\"_top\"></head>")
    .replace(/&/g, "&amp;").replace(/"/g, "&quot;");
  const older = (others.length ? others : [["Mon", "Registry", "Senate meeting: agenda for Thursday"], ["Fri", "Bursary", "Distance learning budget, second quarter"]])
    .map(([when, sender, line]) => `<div class="item old"><span class="when">${escape(when)}</span><div class="from">${escape(sender)}</div><div class="sub">${escape(line)}</div></div>`).join("");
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
    <div class="top"><b>Mail</b><div class="search">Search mail</div><div class="me">${escape(to)}<span class="av">${escape(initials)}</span></div></div>
    <div class="main">
      <div class="folders"><div class="on">Inbox</div><div>Starred</div><div>Sent</div><div>Drafts</div></div>
      <div class="list">
        <div class="item on"><span class="when">Today</span><div class="from">${escape(from)}</div><div class="sub">${escape(subject)}</div></div>
        ${older}
      </div>
      <div class="read">
        <div class="head"><h1 class="subject">${escape(subject)}</h1>
          <div class="meta"><span class="av">W</span><span><b>${escape(from)}</b><br>to me</span></div></div>
        <iframe srcdoc="${srcdoc}" title="Message"></iframe>
      </div>
    </div>
  </body></html>`;
}

/** The subject of the newest email to `to` on the demo university whose subject matches `subject` (read-only). */
export function latestEmailSubject(to, subject) {
  const sql = `set default_transaction_read_only = on;
    select m.subject from notification.outbound_messages m join tenant.tenants t on t.id = m.tenant_id
    where t.slug = 'wesley-demo' and m.channel = 'EMAIL' and lower(m.to_address) = lower('${to.replace(/'/g, "")}')
      and m.subject ilike '%${subject.replace(/'/g, "")}%'
    order by m.created_at desc limit 1;`;
  const psql = `set -a; . /opt/odel-dev/.env.dev 2>/dev/null; set +a; PGPASSWORD="$ODEL_DB_PASSWORD" psql -h "$ODEL_DB_HOST" -p "$ODEL_DB_PORT" -U "$ODEL_DB_USER" -d "$ODEL_DB_NAME" -At -q -v ON_ERROR_STOP=1 -f -`;
  return ssh(psql, sql).trim();
}

/**
 * A phone (390 × 844, the student's view) standing on the page, showing `src` (a path on the university's address) in its
 * screen. The phone's screen is a frame of the same site, so it uses the browser's current sign-in.
 */
export function phonePage({ src, side = "" }) {
  const escape = (text) => String(text).replace(/[&<>"]/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[char]);
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Phone</title><style>
    body{margin:0;height:100vh;display:flex;align-items:flex-start;justify-content:center;gap:70px;padding-top:24px;box-sizing:border-box;font-family:"Segoe UI",Roboto,Arial,sans-serif;
      background:radial-gradient(70% 70% at 30% 20%,#eef1fb 0,#dfe3f3 60%,#cfd5ec 100%)}
    .phone{width:414px;height:868px;border-radius:52px;background:#101322;padding:12px;box-sizing:border-box;box-shadow:0 30px 60px rgba(16,19,34,.35);transform:scale(.8);transform-origin:center top;margin-bottom:-174px}
    .screen{width:390px;height:844px;border-radius:40px;overflow:hidden;background:#fff}
    iframe{width:390px;height:844px;border:0;display:block}
    .side{max-width:420px;color:#1A2368;font-size:28px;line-height:1.35;font-weight:600;margin-top:300px}
  </style></head><body>
    <div class="phone"><div class="screen"><iframe src="${escape(src)}" title="Phone screen"></iframe></div></div>
    ${side ? `<div class="side">${escape(side)}</div>` : ""}
  </body></html>`;
}
