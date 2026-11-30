"use client";

// The exam hall's store on this computer (docs/api-b5-cbt.md §5 and §9): the attempt, its paper, the answers as the
// candidate sees them and the outbox of answer events with their sequence numbers. IndexedDB, so a reload or a power cut
// loses nothing; localStorage when IndexedDB is not available (an old or locked-down browser). Plain callbacks and
// Promises only: no very new browser APIs, so it runs in an older Chrome.
import type { Clock, HallPaper } from "@/lib/types-b5";

export interface HallAttempt {
  attemptId: string;
  hallKey: string;
  matric: string;
  /** Hash of matric + slip code, to let her back in on this computer while the internet is down (E-30). */
  credHash: string;
  token: string;
  receiptCode: string;
  candidate: { fullName: string; matricNumber: string; seat: string };
  exam: { course: string; durationMinutes: number; label: string };
  /** Next sequence number to give an answer change (starts at 1). */
  nextSeq: number;
  answers: Record<string, unknown>;
  flags: string[];
  current: number;
  /** Time is up or she pressed Submit: no more changes; the final batch goes when the server can be reached. */
  final: boolean;
  finalSeq: number | null;
  finalReason: "SUBMITTED" | "TIME_UP" | null;
  finalAt: number | null;
  submitted: boolean;
  submittedLabel: string | null;
  /** serverTime − Date.now(), from the last answer from the server. */
  offsetMs: number;
  clock: Clock | null;
  /** The clock's end as the server last said (epoch ms), used while offline. */
  endsAt: number | null;
  movedNote: string | null;
  updatedAt: number;
}
export interface OutEvent {
  id: string;
  attemptId: string;
  seq: number;
  questionId: string;
  answer: unknown;
  /** Set on a flag event ("flag for review" on or off): it carries no answer and never changes the answers. */
  flag?: boolean;
  at: string;
}

const DB = "odel-exam-hall";
const VERSION = 1;
let opening: Promise<IDBDatabase | null> | null = null;

function open(): Promise<IDBDatabase | null> {
  if (opening) return opening;
  opening = new Promise((resolve) => {
    try {
      if (typeof indexedDB === "undefined") return resolve(null);
      const req = indexedDB.open(DB, VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains("attempts")) db.createObjectStore("attempts", { keyPath: "attemptId" });
        if (!db.objectStoreNames.contains("papers")) db.createObjectStore("papers", { keyPath: "attemptId" });
        if (!db.objectStoreNames.contains("outbox")) db.createObjectStore("outbox", { keyPath: "id" }).createIndex("attemptId", "attemptId");
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return opening;
}

// ---- localStorage fallback (one JSON value per store)
const LS = (store: string) => `odel-hall:${store}`;
function lsAll<T>(store: string): T[] {
  try {
    return JSON.parse(localStorage.getItem(LS(store)) ?? "[]") as T[];
  } catch {
    return [];
  }
}
function lsWrite<T>(store: string, rows: T[]) {
  try {
    localStorage.setItem(LS(store), JSON.stringify(rows));
  } catch {
    /* full: nothing more we can do; the server copy still counts */
  }
}

function done(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}
function request<T>(r: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

// ---- the question she is on. Saved the moment she moves (not behind the answers waiting to be saved), so a reload right after a
// move comes back on that question: kept in localStorage at once (synchronous, survives an immediate reload) and written into the
// attempt in IndexedDB straight away; every later write of the attempt carries it, so an older copy never puts her back.
const positions = new Map<string, number>();
const POS = (attemptId: string) => `odel-hall:pos:${attemptId}`;
function keptPosition(attemptId: string): number | null {
  try {
    const v = localStorage.getItem(POS(attemptId));
    const n = v === null ? NaN : parseInt(v, 10);
    return Number.isFinite(n) && n >= 0 ? n : null;
  } catch {
    return null;
  }
}
function withPosition(a: HallAttempt): HallAttempt {
  const n = positions.get(a.attemptId) ?? keptPosition(a.attemptId);
  if (n !== null && n !== undefined && n !== a.current) a.current = n;
  return a;
}
/** Saves the question she moved to, at once. */
export async function savePosition(attemptId: string, current: number): Promise<void> {
  positions.set(attemptId, current);
  try {
    localStorage.setItem(POS(attemptId), String(current));
  } catch {
    /* no localStorage: IndexedDB below */
  }
  const db = await open();
  if (!db) {
    const rows = lsAll<HallAttempt>("attempts");
    const a = rows.find((x) => x.attemptId === attemptId);
    if (a) lsWrite("attempts", rows.map((x) => (x === a ? { ...a, current } : x)));
    return;
  }
  const tx = db.transaction("attempts", "readwrite");
  const st = tx.objectStore("attempts");
  const r = st.get(attemptId);
  r.onsuccess = () => {
    const a = r.result as HallAttempt | undefined;
    if (a && a.current !== current) st.put({ ...a, current });
  };
  return done(tx);
}

export async function getAttempts(): Promise<HallAttempt[]> {
  const db = await open();
  if (!db) return lsAll<HallAttempt>("attempts").map(withPosition);
  return (await request(db.transaction("attempts").objectStore("attempts").getAll() as IDBRequest<HallAttempt[]>)).map(withPosition);
}
export async function getAttempt(id: string): Promise<HallAttempt | null> {
  const db = await open();
  if (!db) {
    const a = lsAll<HallAttempt>("attempts").find((x) => x.attemptId === id);
    return a ? withPosition(a) : null;
  }
  const a = (await request(db.transaction("attempts").objectStore("attempts").get(id))) as HallAttempt | undefined;
  return a ? withPosition(a) : null;
}
export async function putAttempt(a: HallAttempt): Promise<void> {
  a.updatedAt = Date.now();
  const db = await open();
  withPosition(a);
  if (!db) return lsWrite("attempts", [...lsAll<HallAttempt>("attempts").filter((x) => x.attemptId !== a.attemptId), a]);
  const tx = db.transaction("attempts", "readwrite");
  tx.objectStore("attempts").put(a);
  return done(tx);
}
export async function getPaper(id: string): Promise<HallPaper | null> {
  const db = await open();
  if (!db) return lsAll<HallPaper>("papers").find((p) => p.attemptId === id) ?? null;
  return ((await request(db.transaction("papers").objectStore("papers").get(id))) as HallPaper | undefined) ?? null;
}
export async function putPaper(p: HallPaper): Promise<void> {
  const db = await open();
  if (!db) return lsWrite("papers", [...lsAll<HallPaper>("papers").filter((x) => x.attemptId !== p.attemptId), p]);
  const tx = db.transaction("papers", "readwrite");
  tx.objectStore("papers").put(p);
  return done(tx);
}

/**
 * Saves one answer change: gives it the next sequence number, puts it in the outbox and updates the attempt, in one
 * transaction (both or neither). Returns the updated attempt.
 */
export async function saveAnswer(a: HallAttempt, questionId: string, answer: unknown, serverAt: string): Promise<HallAttempt> {
  const seq = a.nextSeq;
  const ev: OutEvent = { id: `${a.attemptId}:${seq}`, attemptId: a.attemptId, seq, questionId, answer, at: serverAt };
  const next: HallAttempt = { ...a, nextSeq: seq + 1, answers: { ...a.answers }, updatedAt: Date.now() };
  if (answer === null) delete next.answers[questionId];
  else next.answers[questionId] = answer;
  return saveEvent(next, ev);
}

/**
 * Flags a question for review (or unflags it) the same way: a numbered event in the outbox, so the flag reaches the server and
 * follows her to another computer (docs/api-b5-cbt.md §5). Never an answer.
 */
export async function saveFlag(a: HallAttempt, questionId: string, flagged: boolean, serverAt: string): Promise<HallAttempt> {
  const seq = a.nextSeq;
  const ev: OutEvent = { id: `${a.attemptId}:${seq}`, attemptId: a.attemptId, seq, questionId, answer: null, flag: flagged, at: serverAt };
  const rest = a.flags.filter((f) => f !== questionId);
  const next: HallAttempt = { ...a, nextSeq: seq + 1, flags: flagged ? rest.concat(questionId) : rest, updatedAt: Date.now() };
  return saveEvent(next, ev);
}

async function saveEvent(next: HallAttempt, ev: OutEvent): Promise<HallAttempt> {
  const a = next;
  const db = await open();
  withPosition(next);
  if (!db) {
    lsWrite("outbox", [...lsAll<OutEvent>("outbox"), ev]);
    lsWrite("attempts", [...lsAll<HallAttempt>("attempts").filter((x) => x.attemptId !== a.attemptId), next]);
    return next;
  }
  const tx = db.transaction(["attempts", "outbox"], "readwrite");
  tx.objectStore("outbox").put(ev);
  tx.objectStore("attempts").put(next);
  await done(tx);
  return next;
}

/** Events not yet acknowledged, lowest sequence first. */
export async function outbox(attemptId: string, limit = 200): Promise<OutEvent[]> {
  const db = await open();
  const all = db ? ((await request(db.transaction("outbox").objectStore("outbox").index("attemptId").getAll(attemptId))) as OutEvent[]) : lsAll<OutEvent>("outbox").filter((e) => e.attemptId === attemptId);
  return all.sort((x, y) => x.seq - y.seq).slice(0, limit);
}
export async function outboxCount(attemptId: string): Promise<number> {
  const db = await open();
  if (!db) return lsAll<OutEvent>("outbox").filter((e) => e.attemptId === attemptId).length;
  return request(db.transaction("outbox").objectStore("outbox").index("attemptId").count(attemptId));
}
/** Removes acknowledged (or refused) events from the outbox. */
export async function dropEvents(attemptId: string, seqs: number[]): Promise<void> {
  if (!seqs.length) return;
  const db = await open();
  if (!db) return lsWrite("outbox", lsAll<OutEvent>("outbox").filter((e) => !(e.attemptId === attemptId && seqs.indexOf(e.seq) >= 0)));
  const tx = db.transaction("outbox", "readwrite");
  const s = tx.objectStore("outbox");
  seqs.forEach((q) => s.delete(`${attemptId}:${q}`));
  return done(tx);
}
/** A short hash (not a secret store: it only lets the same person back in on this computer while offline). */
export async function credentialHash(matric: string, code: string): Promise<string> {
  const text = `${matric.toUpperCase().replace(/\s+/g, "")}|${code.toUpperCase().replace(/[^0-9A-Z]/g, "")}`;
  try {
    if (typeof crypto !== "undefined" && crypto.subtle && typeof TextEncoder !== "undefined") {
      const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
      return Array.prototype.map.call(new Uint8Array(buf), (b: number) => (b < 16 ? "0" : "") + b.toString(16)).join("");
    }
  } catch {
    /* fall through */
  }
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return `f${(h >>> 0).toString(16)}`;
}

export function deviceId(): string {
  try {
    let id = localStorage.getItem("odel-hall:device");
    if (!id) {
      id = `d-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
      localStorage.setItem("odel-hall:device", id);
    }
    return id;
  } catch {
    return "d-unknown";
  }
}

// ---- this computer's set-up for a room (docs/api-b5-cbt.md §5 "Hall computers")
// The secret the server gave when the invigilator's setup code was typed here. Sent as X-Cbt-Computer on every hall call;
// kept in localStorage (synchronous, survives reloads and power cuts, works offline). One per hall link.

export interface HallComputerKept {
  secret: string;
  label: string | null;
  centre: string | null;
  room: string | null;
  expiresAt: string;
  expiresLabel: string;
}
const PC = (hallKey: string) => `odel-hall:computer:${hallKey}`;

export function getComputer(hallKey: string): HallComputerKept | null {
  try {
    const v = localStorage.getItem(PC(hallKey));
    return v ? (JSON.parse(v) as HallComputerKept) : null;
  } catch {
    return null;
  }
}

export function putComputer(hallKey: string, c: HallComputerKept): void {
  try {
    localStorage.setItem(PC(hallKey), JSON.stringify(c));
  } catch {
    /* storage blocked: the page keeps the secret while it stays open */
  }
}

export function forgetComputer(hallKey: string): void {
  try {
    localStorage.removeItem(PC(hallKey));
  } catch {
    /* nothing kept */
  }
}

// ---- a computer removed during the exam (docs/api-b5-cbt.md §5 "Changes the removed computer had not sent yet")
// The invigilator removed this computer while she wrote here. What was saved here before the removal still goes to the server
// (with the token and secret this computer held), what was typed after is refused. Kept apart from the set-up (which is
// forgotten at once) so a reload or a dropped connection can carry on sending.

export interface RemovedKept {
  attemptId: string;
  token: string;
  secret: string;
  removedAt: string | null;
  removedLabel: string | null;
  /** Changes accepted so far (made before the removal), and refused as made after it. */
  kept: number;
  afterRemoval: number;
}
const RM = (hallKey: string) => `odel-hall:removed:${hallKey}`;

export function getRemoved(hallKey: string): RemovedKept | null {
  try {
    const v = localStorage.getItem(RM(hallKey));
    return v ? (JSON.parse(v) as RemovedKept) : null;
  } catch {
    return null;
  }
}

export function putRemoved(hallKey: string, r: RemovedKept): void {
  try {
    localStorage.setItem(RM(hallKey), JSON.stringify(r));
  } catch {
    /* storage blocked: the page keeps sending while it stays open */
  }
}

export function forgetRemoved(hallKey: string): void {
  try {
    localStorage.removeItem(RM(hallKey));
  } catch {
    /* nothing kept */
  }
}

// ---- carrying on an attempt at sign-in (docs/api-b5-cbt.md §5 "Her answers come back at sign-in")

export interface ServerAnswer {
  questionId: string;
  answer: unknown;
  seq: number;
  answeredAt: string | null;
}
export interface ServerCopy {
  lastSeq: number;
  nextSeq: number;
  /** Gaps below lastSeq, as the server gives them ("6-7", "9"); numbers are taken too. */
  missing: (string | number)[];
  answers: ServerAnswer[];
  /** The questions flagged for review on the server, with the seq of the flag event (plain ids are taken too). */
  flagged?: ({ questionId: string; seq: number } | string)[];
}
export interface ResumePlan {
  nextSeq: number;
  answers: Record<string, unknown>;
  /** The questions flagged for review: the server's, with this computer's unsent flag changes on top. */
  flags: string[];
  /** The outbox as it should be after the sign-in (kept, renumbered, fillers). */
  outbox: OutEvent[];
  /** Unsent events this computer held that were numbered again above the server's (another computer used their numbers). */
  renumbered: number;
  /** Events this computer held that the server already has, or a newer answer from another computer replaced. */
  dropped: number;
}

export const FILLER = "__filler__";

/** "6-7" → 6, 7; a number stays; at most 5,000 seqs. */
export function expandGaps(missing: (string | number)[]): Set<number> {
  const out = new Set<number>();
  for (const m of missing) {
    if (typeof m === "number") out.add(m);
    else {
      const [a, b] = m.split("-").map((x) => parseInt(x, 10));
      if (!Number.isFinite(a)) continue;
      for (let s = a; s <= (Number.isFinite(b) ? b : a) && out.size < 5000; s++) out.add(s);
    }
  }
  return out;
}

const same = (x: unknown, y: unknown) => JSON.stringify(x ?? null) === JSON.stringify(y ?? null);

/**
 * What this computer should hold after signing in, from what it kept (the next seq and the unsent outbox; nothing on a new
 * computer) and the server's copy (pure):
 * - the answers are the server's, with this computer's unsent changes on top, in order;
 * - numbering carries on from the higher of the two, so a seq is never used twice;
 * - an unsent event whose number the server already holds is either this one (stored, the answer was lost: dropped) or another
 *   computer's (she moved, then came back): then every unsent event is numbered again from lastSeq + 1 in its old order, except
 *   those a newer answer to the same question replaced on the other computer;
 * - gaps the server lists that no kept event fills (a computer that died with unsent answers) get a filler, which the server
 *   refuses as not on her paper and so closes the gap (otherwise her final batch would wait for them).
 */
export function planResume(attemptId: string, nextSeq: number, pending: OutEvent[], srv: ServerCopy, at: string): ResumePlan {
  const last = Math.max(0, srv.lastSeq || 0);
  const gaps = expandGaps(srv.missing ?? []);
  const byQ = new Map<string, ServerAnswer>();
  for (const x of srv.answers ?? []) {
    const cur = byQ.get(x.questionId);
    if (!cur || cur.seq < x.seq) byQ.set(x.questionId, x);
  }
  const flagSeq = new Map<string, number>();
  for (const f of srv.flagged ?? []) {
    if (typeof f === "string") flagSeq.set(f, 0);
    else if (f && typeof f.questionId === "string") flagSeq.set(f.questionId, f.seq ?? 0);
  }
  const isFlag = (e: OutEvent) => typeof e.flag === "boolean";
  const sorted = [...pending].sort((x, y) => x.seq - y.seq);
  const storedHere = (e: OutEvent) => {
    if (isFlag(e)) {
      const fs = flagSeq.get(e.questionId);
      // a flag is stored when the server shows it with this seq; an unflag when the server does not show it flagged from before it
      return e.flag ? fs === e.seq : fs === undefined || fs > e.seq;
    }
    const s = byQ.get(e.questionId);
    return !!s && s.seq === e.seq && same(s.answer, e.answer);
  };
  // the server holds this number, and not as this event: another computer used it
  const clash = sorted.some((e) => e.seq <= last && !gaps.has(e.seq) && e.questionId !== FILLER && !storedHere(e));
  let dropped = 0;
  let renumbered = 0;
  const out: OutEvent[] = [];
  let next = Math.max(nextSeq || 1, last + 1);
  if (!clash) {
    for (const e of sorted) {
      if (e.seq <= last && !gaps.has(e.seq)) dropped++;
      else out.push(e);
    }
  } else {
    next = last + 1;
    for (const e of sorted) {
      if (e.seq <= last && !gaps.has(e.seq) && (e.questionId === FILLER || storedHere(e))) {
        dropped++;
        continue;
      }
      if (e.questionId === FILLER) continue;
      const s = isFlag(e) ? undefined : byQ.get(e.questionId);
      if (s && s.answeredAt && Date.parse(s.answeredAt) > Date.parse(e.at)) {
        dropped++; // she answered it again on the other computer, later
        continue;
      }
      if (e.seq !== next) renumbered++;
      out.push({ ...e, seq: next, id: `${attemptId}:${next}` });
      next++;
    }
  }
  // gaps nobody will fill
  const held = new Set(out.map((e) => e.seq));
  for (const g of gaps) if (g <= last && !held.has(g)) out.push({ id: `${attemptId}:${g}`, attemptId, seq: g, questionId: FILLER, answer: null, at });
  out.sort((x, y) => x.seq - y.seq);
  const answers: Record<string, unknown> = {};
  for (const [q, x] of byQ) if (x.answer != null) answers[q] = x.answer;
  const flags = [...flagSeq.keys()];
  for (const e of out) {
    if (e.questionId === FILLER) continue;
    if (isFlag(e)) {
      const i = flags.indexOf(e.questionId);
      if (e.flag && i < 0) flags.push(e.questionId);
      else if (!e.flag && i >= 0) flags.splice(i, 1);
      continue;
    }
    if (e.answer === null) delete answers[e.questionId];
    else answers[e.questionId] = e.answer;
  }
  return { nextSeq: next, answers, flags, outbox: out, renumbered, dropped };
}

/** Replaces this attempt's outbox (and the attempt) in one transaction. */
export async function replaceOutbox(a: HallAttempt, events: OutEvent[]): Promise<void> {
  a.updatedAt = Date.now();
  const db = await open();
  withPosition(a);
  if (!db) {
    lsWrite("outbox", [...lsAll<OutEvent>("outbox").filter((e) => e.attemptId !== a.attemptId), ...events]);
    lsWrite("attempts", [...lsAll<HallAttempt>("attempts").filter((x) => x.attemptId !== a.attemptId), a]);
    return;
  }
  const old = (await request(db.transaction("outbox").objectStore("outbox").index("attemptId").getAllKeys(a.attemptId))) as IDBValidKey[];
  withPosition(a);
  const tx = db.transaction(["attempts", "outbox"], "readwrite");
  const s = tx.objectStore("outbox");
  old.forEach((k) => s.delete(k));
  events.forEach((e) => s.put(e));
  tx.objectStore("attempts").put(a);
  return done(tx);
}
