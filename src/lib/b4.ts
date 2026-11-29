import type { BadgeTone } from "@/components/ui/badge";
import type { ClassState, LiveClass, RecordingStatus, StudentClass } from "./types-b4";

export const STATE_TONE: Record<ClassState, BadgeTone> = {
  UPCOMING: "neutral",
  STARTING_SOON: "warning",
  LIVE: "success",
  ENDED: "neutral",
  CANCELLED: "danger",
};

export const RECORDING_TONE: Record<RecordingStatus, BadgeTone> = {
  NONE: "neutral",
  WAITING: "info",
  COPYING: "info",
  PREPARING: "warning",
  PUBLISHED: "success",
  HIDDEN: "neutral",
  NOT_FOUND: "danger",
  NOT_RECORDED: "neutral",
  FAILED: "danger",
  MANUAL: "warning",
};

/** Recording states the page keeps re-checking (something is happening elsewhere). */
export const recordingMoving = (s: RecordingStatus | undefined | null) => s === "WAITING" || s === "COPYING" || s === "PREPARING";

/** "18:00" → "6:00 pm". */
export function clock12(hhmm: string): string {
  const [h, m] = hhmm.split(":").map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;
}

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** "2027-02-11" → "Thursday 11 February". */
export function longDay(d: string): string {
  const x = new Date(`${d}T12:00:00Z`);
  return `${DAYS[x.getUTCDay()]} ${x.getUTCDate()} ${MONTHS[x.getUTCMonth()]}`;
}

/** "2027-02-11" → "Thu 11 Feb". */
export function shortDay(d: string): string {
  const x = new Date(`${d}T12:00:00Z`);
  return `${DAYS[x.getUTCDay()].slice(0, 3)} ${x.getUTCDate()} ${MONTHS[x.getUTCMonth()].slice(0, 3)}`;
}

export const weekdayOf = (d: string) => DAYS[new Date(`${d}T12:00:00Z`).getUTCDay()];

/** Today in Lagos as YYYY-MM-DD. */
export const todayLagos = () => new Date(Date.now() + 3600_000).toISOString().slice(0, 10);

export const addDays = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86400_000).toISOString().slice(0, 10);

/** Monday of the week that holds `d`. */
export function mondayOf(d: string): string {
  const x = new Date(`${d}T12:00:00Z`);
  return addDays(d, -((x.getUTCDay() + 6) % 7));
}

/** "in 2 h 5 min", "in 7 min", "in 40 s" for a countdown. */
export function untilLabel(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 60) return `${s} s`;
  const m = Math.ceil(s / 60);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  if (h < 48) return `${h} h${m % 60 ? ` ${m % 60} min` : ""}`;
  return `${Math.round(h / 24)} days`;
}

export const lengthLabel = (min: number) => (min % 60 === 0 ? `${min / 60} hour${min === 60 ? "" : "s"}` : min > 60 ? `${Math.floor(min / 60)} h ${min % 60} min` : `${min} min`);

export const LENGTHS = [30, 45, 60, 90, 120, 150, 180, 240];

/** "Thu 11 Feb · 6:00–7:00 pm" → "6:00–7:00 pm". */
export const timeOf = (whenLabel: string) => whenLabel.split(" · ").slice(1).join(" · ") || whenLabel;

export const isPast = (c: LiveClass) => c.state === "ENDED";

/** Where a published recording plays (the B3 player on the student side). */
export const recordingHref = (r: { offeringId: string | null; itemId: string | null } | null | undefined) => (r?.offeringId && r.itemId ? `/courses/${r.offeringId}/items/${r.itemId}` : null);

export const studentRecordingReady = (c: StudentClass) => c.recording?.status === "PUBLISHED" && !!recordingHref(c.recording);

/** A pasted link's service, from the address (for the hint under the field). */
export function providerOf(url: string): string | null {
  try {
    const h = new URL(url).host.toLowerCase();
    if (h.endsWith("zoom.us") || h.includes("zoom.")) return "Zoom";
    if (h.includes("teams.microsoft") || h.includes("teams.live")) return "Microsoft Teams";
    if (h === "meet.google.com") return "Google Meet";
    return null;
  } catch {
    return null;
  }
}

/** True while a cancelled class could still be put back on (before its end). Read once per render. */
export const beforeEnd = (endsAt: string) => Date.parse(endsAt) > Date.now();
