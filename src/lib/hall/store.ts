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

export async function getAttempts(): Promise<HallAttempt[]> {
  const db = await open();
  if (!db) return lsAll<HallAttempt>("attempts");
  return request(db.transaction("attempts").objectStore("attempts").getAll() as IDBRequest<HallAttempt[]>);
}
export async function getAttempt(id: string): Promise<HallAttempt | null> {
  const db = await open();
  if (!db) return lsAll<HallAttempt>("attempts").find((a) => a.attemptId === id) ?? null;
  return ((await request(db.transaction("attempts").objectStore("attempts").get(id))) as HallAttempt | undefined) ?? null;
}
export async function putAttempt(a: HallAttempt): Promise<void> {
  a.updatedAt = Date.now();
  const db = await open();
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
  const db = await open();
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
/** Adds raw events (fillers for sequence numbers this computer never had, after a move). */
export async function addEvents(events: OutEvent[]): Promise<void> {
  if (!events.length) return;
  const db = await open();
  if (!db) return lsWrite("outbox", [...lsAll<OutEvent>("outbox"), ...events]);
  const tx = db.transaction("outbox", "readwrite");
  events.forEach((e) => tx.objectStore("outbox").put(e));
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
