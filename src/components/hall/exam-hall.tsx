"use client";

// The exam hall (X-10 … X-16b, E-25 … E-30): a locked full-screen layout for the centre's computers (1366×768 and up).
// Sign in with matric number and slip code at the seat; the paper is downloaded first and kept on this computer; every answer
// change gets the next sequence number and goes into the outbox (IndexedDB) before it is sent, so nothing is lost when the
// internet or the power goes; the server's clock rules (offset from serverTime); time up submits by itself, online or
// offline, and the final batch is sent when the server can be reached. Sign-in works only on a computer set up for the
// room with the invigilator's setup code (its secret kept here, sent as X-Cbt-Computer). Contract: docs/api-b5-cbt.md §5 and §9.
import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import type { Clock, HallEnrolled, HallPaper, HallRoom, HallSignIn, PaperQuestion, RemovedSync, SyncResult } from "@/lib/types-b5";
import type { PublicTenant } from "@/lib/types";
import { credentialHash, deviceId, dropEvents, FILLER, forgetComputer, forgetRemoved, getComputer, getRemoved, putComputer, putRemoved, type HallComputerKept, type OutEvent, type RemovedKept, getAttempts, getPaper, outbox, outboxCount, planResume, putAttempt, putPaper, replaceOutbox, saveAnswer, saveFlag, savePosition, type HallAttempt } from "@/lib/hall/store";
import { Logo } from "@/components/ui/logo";
import { Icon } from "@/components/ui/icon";
import { cn } from "@/lib/cn";

type Phase = "loading" | "setup" | "signin" | "waiting" | "exam" | "done";
interface ApiOut<T> {
  ok: boolean;
  status: number;
  data?: T;
  error?: { error: string; message?: string; room?: { centre?: string; room?: string }; fields?: Record<string, string> } & Partial<Omit<RemovedSync, "error" | "message" | "room">>;
  network?: boolean;
}

/** This computer's set-up secret for the room (X-Cbt-Computer on every hall call); null until it is set up. */
let computerSecret: string | null = null;
/** The server says this computer may not be used here (not set up, removed, another room, run out): set it up again. */
const isComputerRefusal = (r: ApiOut<unknown>) => !r.network && typeof r.error?.error === "string" && r.error.error.indexOf("computer_") === 0;

/** Hall calls: no cookie, no CSRF header; the computer's secret in X-Cbt-Computer (or {@code secret}: a removed computer's), the attempt token in X-Cbt-Token. A 15-second limit so a dead network fails fast. */
async function hallFetch<T>(method: "GET" | "POST", path: string, body?: unknown, token?: string, secret?: string): Promise<ApiOut<T>> {
  const ctl = typeof AbortController !== "undefined" ? new AbortController() : null;
  const timer = setTimeout(() => ctl?.abort(), 15_000);
  try {
    const headers: Record<string, string> = { accept: "application/json" };
    if (body !== undefined) headers["content-type"] = "application/json";
    if (token) headers["x-cbt-token"] = token;
    const pcSecret = secret ?? computerSecret;
    if (pcSecret) headers["x-cbt-computer"] = pcSecret;
    const res = await fetch(`/api/v1/cbt/hall${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), credentials: "omit", cache: "no-store", signal: ctl?.signal });
    const text = await res.text();
    let json: unknown = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = null;
    }
    if (res.ok) return { ok: true, status: res.status, data: json as T };
    if (res.status >= 500 && !(json && typeof json === "object" && "error" in json)) return { ok: false, status: res.status, network: true };
    return { ok: false, status: res.status, error: (json as { error: string; message?: string }) ?? { error: "server" } };
  } catch {
    return { ok: false, status: 0, network: true };
  } finally {
    clearTimeout(timer);
  }
}

const normMatric = (m: string) => m.toUpperCase().replace(/\s+/g, "");
/** An outbox event as the sync takes it. */
const wire = (e: OutEvent) => (typeof e.flag === "boolean" ? { seq: e.seq, questionId: e.questionId, flag: e.flag, at: e.at } : { seq: e.seq, questionId: e.questionId, answer: e.answer, at: e.at });
const changes = (n: number, what = "change") => `${n} ${what}${n === 1 ? "" : "s"}`;
/**
 * What the removed computer tells the candidate (docs/api-b5-cbt.md §5): what was sent, what was refused as typed after the
 * removal, and what is still waiting here. {@code left}: changes still on this computer; {@code stuck}: they cannot go from here.
 */
function removedText(r: RemovedKept, left: number | null, stuck = false) {
  const parts = [`The invigilator removed this computer from the room${r.removedLabel ? ` at ${r.removedLabel}` : ""}.`];
  if (left === null) parts.push("Sending the answers saved here before then…");
  if (r.kept) parts.push(`${changes(r.kept)} saved here before then ${r.kept === 1 ? "was" : "were"} sent to the server: ${r.kept === 1 ? "it carries" : "they carry"} on on the computer you move to.`);
  if (r.afterRemoval) parts.push(`${changes(r.afterRemoval)} made here after the removal ${r.afterRemoval === 1 ? "was" : "were"} not accepted.`);
  if (left && !stuck) parts.push(`${changes(left, "saved change")} ${left === 1 ? "is" : "are"} still waiting to be sent. Leave this computer on and connected: ${left === 1 ? "it is" : "they are"} sent when the internet is back.`);
  if (left && stuck) parts.push(`${changes(left, "saved change")} could not be sent from this computer. Tell the invigilator.`);
  if (left === 0 && !r.kept && !r.afterRemoval) parts.push("Everything saved here had already reached the server.");
  parts.push("Ask the invigilator which computer to use and sign in there: your answers carry on.");
  return parts.join(" ");
}
const showCode = (v: string) => {
  const c = v.toUpperCase().replace(/[^0-9A-Z]/g, "").slice(0, 6);
  return c.length > 3 ? `${c.slice(0, 3)}-${c.slice(3)}` : c;
};
function clockText(sec: number) {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  return `${h ? `${h}:` : ""}${String(m).padStart(h ? 2 : 1, "0")}:${String(r).padStart(2, "0")}`;
}
const answeredOf = (q: PaperQuestion, v: unknown) => {
  if (v == null) return false;
  if (q.type === "THEORY") return typeof (v as { text?: string }).text === "string" && (v as { text: string }).text.trim().length > 0;
  return ((v as { optionIds?: string[] }).optionIds ?? []).length > 0;
};

export function ExamHall({ tenant, hallKey, seat }: { tenant: PublicTenant; hallKey: string; seat: string | null }) {
  const [phase, setPhase] = useState<Phase>("loading");
  const [room, setRoom] = useState<HallRoom | null>(null);
  const [roomError, setRoomError] = useState<string | null>(null);
  const [a, setA] = useState<HallAttempt | null>(null);
  const [paper, setPaper] = useState<HallPaper | null>(null);
  const [online, setOnline] = useState(true);
  const [pending, setPending] = useState(0);
  const [notice, setNotice] = useState<{ tone: "info" | "success" | "warning"; text: string } | null>(null);
  const [resume, setResume] = useState<HallAttempt | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [pc, setPc] = useState<HallComputerKept | null>(null);
  const [setupRoom, setSetupRoom] = useState<{ centre?: string; room?: string } | null>(null);
  const [setupProblem, setSetupProblem] = useState<string | null>(null);
  const [setupDone, setSetupDone] = useState<string | null>(null);

  const aRef = useRef<HallAttempt | null>(null);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const inflight = useRef(false);
  const again = useRef(false);
  const offlineSince = useRef<number | null>(null);
  const sentWhileOffline = useRef(0);
  /** The invigilator removed this computer: nothing more is answered here (the saved changes are still sent, below). */
  const removedRef = useRef(false);
  const flushing = useRef(false);

  /** Every change to the attempt goes through here, one after another, so two quick answers never share a sequence number. */
  const mutate = useCallback((fn: (cur: HallAttempt) => Promise<HallAttempt> | HallAttempt) => {
    const p = queue.current.then(async () => {
      const cur = aRef.current;
      if (!cur) return null;
      let next = await fn(cur);
      // the question she is on moves at once (go, below), outside this queue: a change that started before the move keeps it
      const latest = aRef.current;
      if (latest && latest.attemptId === next.attemptId && latest.current !== next.current) next = { ...next, current: latest.current };
      aRef.current = next;
      setA(next);
      return next;
    });
    queue.current = p.catch(() => undefined);
    return p;
  }, []);

  const refreshPending = useCallback(async () => {
    const cur = aRef.current;
    if (cur) setPending(await outboxCount(cur.attemptId));
  }, []);

  /** The server refused this computer (removed by the invigilator, run out, not set up): forget it and show the set-up screen. */
  const lostComputer = useCallback(
    (message: string | undefined, roomNames?: { centre?: string; room?: string }) => {
      forgetComputer(hallKey);
      computerSecret = null;
      setPc(null);
      if (roomNames) setSetupRoom(roomNames);
      setSetupProblem(message ?? "This computer is not set up for this room. Ask the invigilator to set it up.");
      setPhase("setup");
    },
    [hallKey],
  );

  // ------------------------------------------------------------ a removed computer sends what it saved before the removal
  // With the token and secret it held (kept apart, so a reload or a dropped connection carries on): the server keeps what was
  // made before the removal and refuses the rest (changes_after_removal), always answering 401 computer_removed with the result.
  const flushRemoved = useCallback(async () => {
    if (flushing.current) return;
    let r0: RemovedKept | null = getRemoved(hallKey);
    if (!r0) return;
    flushing.current = true;
    try {
      // gap fillers only close this computer's numbering: they mean nothing once it is removed
      const fill = (await outbox(r0.attemptId, 100_000)).filter((e) => e.questionId === FILLER).map((e) => e.seq);
      if (fill.length) await dropEvents(r0.attemptId, fill);
      for (let i = 0; i < 500; i++) {
        const evs = await outbox(r0.attemptId);
        if (!evs.length) {
          forgetRemoved(hallKey);
          setSetupProblem(removedText(r0, 0));
          return;
        }
        const res: ApiOut<unknown> = await hallFetch<unknown>("POST", "/sync", { events: evs.map(wire), lastSeq: null, final: false, finalSeq: null, offlineSince: null }, r0.token, r0.secret);
        if (res.network) {
          setOnline(false);
          setSetupProblem(removedText(r0, await outboxCount(r0.attemptId)));
          return; // tried again every 10 s and when the internet is back
        }
        setOnline(true);
        const e: ApiOut<unknown>["error"] = res.error;
        if (e?.error !== "computer_removed" || !Array.isArray(e.acked)) break; // refused outright: nothing more can go from here
        const gone = e.acked.concat((e.rejected ?? []).map((x: { seq: number }) => x.seq));
        await dropEvents(r0.attemptId, gone);
        r0 = { ...r0, kept: r0.kept + (e.kept ?? 0), afterRemoval: r0.afterRemoval + (e.afterRemoval ?? 0), removedAt: e.removedAt ?? r0.removedAt, removedLabel: e.removedLabel ?? r0.removedLabel };
        putRemoved(hallKey, r0);
        if (!gone.length) break;
      }
      // what cannot go from here: drop what was typed after the removal (refused anyway), keep the rest for a sign-in here later
      const left = await outbox(r0.attemptId, 100_000);
      const cut = r0.removedAt ? Date.parse(r0.removedAt) : NaN;
      const late = Number.isFinite(cut) ? left.filter((x) => Date.parse(x.at) > cut).map((x) => x.seq) : [];
      if (late.length) await dropEvents(r0.attemptId, late);
      forgetRemoved(hallKey);
      setSetupProblem(removedText(r0, left.length - late.length, true));
    } finally {
      flushing.current = false;
    }
  }, [hallKey]);

  // ------------------------------------------------------------ the sync
  const syncNow = useCallback(async (): Promise<void> => {
    if (inflight.current) {
      again.current = true;
      return;
    }
    inflight.current = true;
    try {
      do {
        again.current = false;
        const cur = aRef.current;
        if (!cur || cur.submitted || removedRef.current) break;
        const evs = await outbox(cur.attemptId);
        const t0 = Date.now();
        const r = await hallFetch<SyncResult>(
          "POST",
          "/sync",
          { events: evs.map(wire), lastSeq: cur.nextSeq - 1, final: cur.final, finalSeq: cur.final ? cur.finalSeq : null, offlineSince: offlineSince.current ? new Date(offlineSince.current).toISOString() : null },
          cur.token,
        );
        if (r.network) {
          if (offlineSince.current === null) offlineSince.current = Date.now();
          setOnline(false);
          break;
        }
        if (r.error?.error === "computer_removed" && Array.isArray(r.error.acked) && computerSecret) {
          // removed on the console while she writes here: she stops answering here and moves to another computer; this batch
          // was taken (made before the removal kept, after it refused), and the rest of what was saved here is sent next
          removedRef.current = true;
          const e = r.error;
          await dropEvents(cur.attemptId, (e.acked ?? []).concat((e.rejected ?? []).map((x) => x.seq)));
          const kept: RemovedKept = { attemptId: cur.attemptId, token: cur.token, secret: computerSecret, removedAt: e.removedAt ?? null, removedLabel: e.removedLabel ?? null, kept: e.kept ?? 0, afterRemoval: e.afterRemoval ?? 0 };
          putRemoved(hallKey, kept);
          setResume(aRef.current);
          lostComputer(removedText(kept, null), e.room);
          void flushRemoved();
          break;
        }
        if (isComputerRefusal(r)) {
          // removed on the console while she writes here: she moves to another computer and signs in there
          setResume(aRef.current);
          lostComputer(r.error?.message, r.error?.room);
          break;
        }
        if (r.status === 401) {
          setProblem(r.error?.message ?? "Sign in again with your matric number and slip code.");
          setResume(aRef.current);
          setPhase("signin");
          break;
        }
        if (!r.ok || !r.data) {
          setProblem(r.error?.message ?? "The server did not take the answers. They are safe on this computer; we keep trying.");
          break;
        }
        const d = r.data;
        if (offlineSince.current !== null) sentWhileOffline.current += evs.length;
        const back = offlineSince.current !== null;
        offlineSince.current = null;
        setOnline(true);
        setProblem(null);
        const gone = d.acked.concat((d.rejected ?? []).map((x) => x.seq));
        await dropEvents(cur.attemptId, gone);
        const offset = Date.parse(d.serverTime) + (Date.now() - t0) / 2 - Date.now();
        const updated = await mutate((x) => {
          const n: HallAttempt = { ...x, offsetMs: offset, clock: d.clock, endsAt: d.clock.endsAt ? Date.parse(d.clock.endsAt) : x.endsAt };
          if (d.submitted && !x.submitted) {
            n.submitted = true;
            n.final = true;
            n.submittedLabel = new Date(Date.now() + offset).toLocaleTimeString("en-NG", { hour: "numeric", minute: "2-digit", timeZone: "Africa/Lagos" });
          }
          return putAttempt(n).then(() => n);
        });
        if (back) {
          const sent = sentWhileOffline.current;
          sentWhileOffline.current = 0;
          setNotice({ tone: "success", text: sent ? `Back online · ${sent} saved change${sent === 1 ? "" : "s"} sent to the server.` : "Back online." });
        }
        if (updated?.submitted) setPhase("done");
        if (evs.length >= 200 || (d.missing.length && evs.length)) again.current = true;
      } while (again.current);
    } finally {
      inflight.current = false;
      await refreshPending();
    }
  }, [mutate, refreshPending, lostComputer, flushRemoved, hallKey]);

  // A removed computer keeps sending what it saved before the removal: every 10 s, and when the internet comes back.
  useEffect(() => {
    if (phase !== "setup" && phase !== "signin") return;
    if (!getRemoved(hallKey)) return;
    void flushRemoved();
    const t = setInterval(() => void flushRemoved(), 10_000);
    const on = () => void flushRemoved();
    window.addEventListener("online", on);
    return () => {
      clearInterval(t);
      window.removeEventListener("online", on);
    };
  }, [phase, hallKey, flushRemoved]);

  // ------------------------------------------------------------ start: the room and any attempt kept on this computer
  useEffect(() => {
    let alive = true;
    (async () => {
      const mine = getComputer(hallKey);
      computerSecret = mine?.secret ?? null;
      setPc(mine);
      const kept = (await getAttempts()).filter((x) => x.hallKey === hallKey).sort((x, y) => y.updatedAt - x.updatedAt);
      const r = await hallFetch<HallRoom>("GET", `/rooms/${encodeURIComponent(hallKey)}`);
      if (!alive) return;
      const open = kept.find((x) => !x.submitted);
      if (open) setResume(open);
      if (!r.ok && r.network) setOnline(false);
      if (isComputerRefusal(r) || (!mine && !(r.ok && r.data))) {
        // not set up here (or the server no longer knows this computer): the set-up screen
        if (mine) forgetComputer(hallKey);
        computerSecret = null;
        setPc(null);
        setSetupRoom(r.error?.room ?? null);
        if (mine) setSetupProblem(r.error?.message ?? null);
        if (!r.network && r.status === 404) setRoomError(r.error?.message ?? "This computer is not set up for an exam room. Ask the invigilator.");
        setPhase("setup");
        return;
      }
      if (r.ok && r.data) setRoom(r.data);
      else if (!r.network) setRoomError(r.error?.message ?? "This computer is not set up for an exam room. Ask the invigilator.");
      setPhase("signin");
    })();
    return () => {
      alive = false;
    };
  }, [hallKey]);

  // Keep this page and the files it loaded in the hall cache (public/sw.js serves them when a reload finds no internet).
  useEffect(() => {
    const keep = () => {
      try {
        if (typeof caches === "undefined") return;
        const urls = new Set<string>([location.href]);
        document.querySelectorAll<HTMLScriptElement>("script[src]").forEach((s) => urls.add(s.src));
        document.querySelectorAll<HTMLLinkElement>("link[href]").forEach((l) => urls.add(l.href));
        (performance.getEntriesByType?.("resource") ?? []).forEach((e) => urls.add(e.name));
        const mine = Array.from(urls).filter((u) => u.indexOf(location.origin) === 0 && (u === location.href || /\/(_next\/static|fonts|pwa-icon)\//.test(u)));
        void caches.open("odel-hall-v1").then((c) => Promise.all(mine.map((u) => c.add(u).catch(() => undefined))));
      } catch {
        /* no Cache API: the page still works while it stays open */
      }
    };
    const t = setTimeout(keep, 2500);
    return () => clearTimeout(t);
  }, [phase]);

  // ------------------------------------------------------------ a ticking clock, the heartbeat and the browser's own online flag
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    const goOff = () => {
      if (offlineSince.current === null) offlineSince.current = Date.now();
      setOnline(false);
    };
    const goOn = () => void syncNow();
    window.addEventListener("offline", goOff);
    window.addEventListener("online", goOn);
    return () => {
      clearInterval(t);
      window.removeEventListener("offline", goOff);
      window.removeEventListener("online", goOn);
    };
  }, [syncNow]);
  useEffect(() => {
    if (phase !== "exam" && phase !== "waiting" && !(phase === "done" && a && !a.submitted)) return;
    const every = phase === "waiting" ? 5000 : online ? 10_000 : 5000;
    const t = setInterval(() => void syncNow(), every);
    return () => clearInterval(t);
  }, [phase, online, a, syncNow]);

  // Leaving the page by accident (a stray Back or close) asks first while the exam is open or answers wait to be sent.
  useEffect(() => {
    const busy = phase === "exam" || phase === "waiting" || (phase === "done" && a && !a.submitted);
    if (!busy) return;
    const h = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [phase, a]);

  // ------------------------------------------------------------ the clock as this computer sees it
  const serverNow = now + (a?.offsetMs ?? 0);
  const clock: Clock | null = a?.clock ?? null;
  const remaining = !clock ? null : clock.status === "RUNNING" && a?.endsAt ? Math.max(0, Math.round((a.endsAt - serverNow) / 1000)) : clock.status === "ENDED" ? 0 : (clock.remainingSeconds ?? null);
  const running = clock?.status === "RUNNING" || (clock?.status === "ENDED" && !!a);

  const finalise = useCallback(
    async (reason: "SUBMITTED" | "TIME_UP") => {
      await mutate((x) => {
        if (x.final) return x;
        const n: HallAttempt = { ...x, final: true, finalSeq: x.nextSeq - 1, finalReason: reason, finalAt: Date.now() };
        return putAttempt(n).then(() => n);
      });
      setPhase("done");
      await syncNow();
    },
    [mutate, syncNow],
  );
  // Time up (E-28), checked by the clock's tick below: submits by itself, online or offline.
  const onTick = useEffectEvent(() => {
    const x = aRef.current;
    const c = x?.clock;
    const ph = phase === "waiting" && running ? "exam" : phase;
    if (x && c && !x.final && ph === "exam" && (c.status === "ENDED" || (c.status === "RUNNING" && x.endsAt !== null && x.endsAt - (Date.now() + x.offsetMs) <= 0))) void finalise("TIME_UP");
  });
  useEffect(() => {
    const t = setInterval(onTick, 1000);
    return () => clearInterval(t);
  }, []);

  // ------------------------------------------------------------ sign in (X-10), online or (on this computer) offline
  async function signIn(matric: string, code: string): Promise<string | null> {
    const hash = await credentialHash(matric, code);
    const r = await hallFetch<HallSignIn>("POST", "/sign-in", { hallKey, matricNumber: matric.trim(), slipCode: code, seat, deviceId: deviceId() });
    if (r.network) {
      // No internet: the same person may carry on with what this computer holds (E-30 + E-25); the server hears later.
      const kept = (await getAttempts()).find((x) => x.hallKey === hallKey && x.credHash === hash && !x.submitted);
      if (!kept) return "There is no internet, so we cannot check your slip code. Ask the invigilator to check the connection, then try again.";
      const p = await getPaper(kept.attemptId);
      if (!p) return "Your paper is not on this computer yet and there is no internet. Ask the invigilator to check the connection.";
      offlineSince.current ??= Date.now();
      setOnline(false);
      aRef.current = kept;
      setA(kept);
      setPaper(p);
      setResume(null);
      setNotice({ tone: "warning", text: "You are back in. There is no internet yet: keep going, your answers are saved on this computer." });
      setPhase(kept.final ? "done" : kept.clock?.status === "WAITING" ? "waiting" : "exam");
      await refreshPending();
      return null;
    }
    if (isComputerRefusal(r)) {
      lostComputer(r.error?.message, r.error?.room);
      return null;
    }
    if (!r.ok || !r.data) return r.error?.message ?? "We could not sign you in. Ask the invigilator.";
    const s = r.data;
    setOnline(true);
    const offset = Date.parse(s.serverTime) - Date.now();
    removedRef.current = false;
    // signed in again on this computer (set up again) before its removed changes were all sent: what was typed after the
    // removal is dropped (the server refuses it), what was saved before it carries on below like any unsent change
    const rm = getRemoved(hallKey);
    if (rm && rm.attemptId === s.attemptId) {
      const cut = rm.removedAt ? Date.parse(rm.removedAt) : NaN;
      if (Number.isFinite(cut)) await dropEvents(s.attemptId, (await outbox(s.attemptId, 100_000)).filter((x) => Date.parse(x.at) > cut).map((x) => x.seq));
      forgetRemoved(hallKey);
    }
    const kept = (await getAttempts()).find((x) => x.attemptId === s.attemptId);
    const base: HallAttempt = kept ?? {
      attemptId: s.attemptId,
      hallKey,
      matric: normMatric(matric),
      credHash: hash,
      token: s.token,
      receiptCode: s.receiptCode,
      candidate: s.candidate,
      exam: s.exam,
      nextSeq: 1,
      answers: {},
      flags: [],
      current: 0,
      final: false,
      finalSeq: null,
      finalReason: null,
      finalAt: null,
      submitted: false,
      submittedLabel: null,
      offsetMs: offset,
      clock: s.clock,
      endsAt: null,
      movedNote: null,
      updatedAt: Date.now(),
    };
    const next: HallAttempt = { ...base, hallKey, credHash: hash, token: s.token, candidate: s.candidate, exam: s.exam, receiptCode: s.receiptCode, offsetMs: offset, clock: s.clock, endsAt: s.clock.endsAt ? Date.parse(s.clock.endsAt) : null };
    // Carry on from the server's copy (another computer after a move or a dead computer; or this one after a reload): its
    // answers with this computer's unsent changes on top, numbering past both, unsent events renumbered only if another
    // computer used their numbers (docs/api-b5-cbt.md §5).
    let restored = 0;
    if (s.resumed && typeof s.lastSeq === "number") {
      const pend = kept ? await outbox(s.attemptId, 100_000) : [];
      const plan = planResume(s.attemptId, kept ? kept.nextSeq : 1, pend, { lastSeq: s.lastSeq, nextSeq: s.nextSeq ?? s.lastSeq + 1, missing: s.missing ?? [], answers: s.answers ?? [], flagged: s.flagged ?? [] }, s.serverTime);
      if (!kept) restored = Object.keys(plan.answers).length;
      next.nextSeq = plan.nextSeq;
      next.answers = plan.answers;
      next.flags = plan.flags;
      next.movedNote = null;
      await replaceOutbox(next, plan.outbox);
    }
    await putAttempt(next);
    aRef.current = next;
    setA(next);
    setResume(null);
    setProblem(null);
    if (s.pausedSecondsCredited > 0) setNotice({ tone: "info", text: `Welcome back. We gave you back ${Math.round(s.pausedSecondsCredited / 60) || 1} minute${s.pausedSecondsCredited >= 120 ? "s" : ""} for the time this computer was off.` });
    else if (s.resumed && restored) setNotice({ tone: "info", text: `Welcome back. Your ${restored} answer${restored === 1 ? " is" : "s are"} on this computer now: carry on where you stopped.` });
    else if (s.resumed) setNotice({ tone: "info", text: "Welcome back. Your answers are where you left them." });
    if (s.seatNote) setNotice({ tone: "warning", text: s.seatNote });
    // The paper first (cached before the start), then the questions once the invigilator starts.
    let p = await getPaper(s.attemptId);
    if (!p) {
      const pr = await hallFetch<HallPaper>("GET", "/paper", undefined, s.token);
      if (isComputerRefusal(pr)) {
        lostComputer(pr.error?.message, pr.error?.room);
        return null;
      }
      if (!pr.ok || !pr.data) return pr.error?.message ?? "The exam paper could not be fetched. Ask the invigilator; try again in a minute.";
      p = pr.data;
      await putPaper(p);
    }
    setPaper(p);
    if (next.final) setPhase("done");
    else setPhase(s.clock.status === "WAITING" ? "waiting" : "exam");
    await refreshPending();
    void syncNow();
    return null;
  }

  // ------------------------------------------------------------ answering
  const questions = useMemo(() => paper?.paper.questions ?? [], [paper]);
  const textTimers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const debounce = useRef<ReturnType<typeof setTimeout> | null>(null);

  const answer = useCallback(
    (qid: string, value: unknown) => {
      const cur = aRef.current;
      if (!cur || cur.final || removedRef.current || !(cur.clock?.status === "RUNNING")) return;
      void mutate((x) => saveAnswer(x, qid, value, new Date(Date.now() + x.offsetMs).toISOString())).then(() => {
        void refreshPending();
        if (debounce.current) clearTimeout(debounce.current);
        debounce.current = setTimeout(() => void syncNow(), 300);
      });
    },
    [mutate, refreshPending, syncNow],
  );
  const flushText = useCallback(
    (qid: string) => {
      const t = textTimers.current[qid];
      if (t) clearTimeout(t);
      delete textTimers.current[qid];
      setDrafts((d) => {
        if (qid in d) {
          const v = d[qid];
          const before = (aRef.current?.answers[qid] as { text?: string } | undefined)?.text ?? "";
          if (v !== before) answer(qid, v.trim() ? { text: v } : null);
          const rest = { ...d };
          delete rest[qid];
          return rest;
        }
        return d;
      });
    },
    [answer],
  );
  const typeText = (qid: string, v: string) => {
    setDrafts((d) => ({ ...d, [qid]: v }));
    if (textTimers.current[qid]) clearTimeout(textTimers.current[qid]);
    textTimers.current[qid] = setTimeout(() => flushText(qid), 1200);
  };
  const go = (i: number) => {
    const cur = questions[a?.current ?? 0];
    if (cur?.type === "THEORY") flushText(cur.questionId);
    const n = Math.max(0, Math.min(questions.length - 1, i));
    const x = aRef.current;
    if (!x || x.current === n) return;
    // saved at once, not behind answers still being saved: a reload right after the move comes back on this question
    const y = { ...x, current: n };
    aRef.current = y;
    setA(y);
    void savePosition(y.attemptId, n);
  };
  // A flag is a numbered change like an answer, so it reaches the server and follows her to another computer (never marked).
  const toggleFlag = (qid: string) => {
    const cur = aRef.current;
    if (!cur || cur.final || removedRef.current) return;
    void mutate((x) => saveFlag(x, qid, x.flags.indexOf(qid) < 0, new Date(Date.now() + x.offsetMs).toISOString())).then(() => {
      void refreshPending();
      if (debounce.current) clearTimeout(debounce.current);
      debounce.current = setTimeout(() => void syncNow(), 300);
    });
  };

  // ------------------------------------------------------------ screens
  const header = (
    <header className="flex h-14 shrink-0 items-center gap-3 border-b border-line bg-surface px-4">
      <Logo name={tenant.name} logoUrl={tenant.logoUrl} className="h-9 w-10" />
      <div className="flex min-w-0 flex-col">
        <span className="truncate text-label text-ink">{a?.exam.course ?? room?.sitting?.course ?? "Exam hall"}</span>
        <span className="truncate text-body-sm text-ink-2">{room ? `${room.centre} · ${room.room}` : setupRoom?.room ? `${setupRoom.centre} · ${setupRoom.room}` : tenant.name}</span>
      </div>
      <span className="flex-1" />
      {a && phase !== "signin" ? (
        <span className="hidden flex-col text-right lg:flex">
          <span className="text-label text-ink">{a.candidate.fullName}</span>
          <span className="font-mono text-body-sm text-ink-2">
            {a.candidate.matricNumber} · Seat {a.candidate.seat}
          </span>
        </span>
      ) : null}
      <ConnectionPill online={online} pending={a && phase !== "signin" && phase !== "setup" ? pending : null} />
      <FullScreenButton />
    </header>
  );

  if (phase === "loading")
    return (
      <Shell header={header}>
        <div className="flex flex-1 items-center justify-center text-body text-ink-2" role="status">
          <Icon name="progress_activity" className="spin mr-2" /> Getting the exam room ready…
        </div>
      </Shell>
    );

  if (phase === "setup")
    return (
      <Shell header={header}>
        <SetUpComputer
          names={room ? { centre: room.centre, room: room.room } : setupRoom}
          roomError={roomError}
          online={online}
          problem={setupProblem}
          seat={seat}
          onSetUp={async (code, label) => {
            const r = await hallFetch<HallEnrolled>("POST", "/computers", { hallKey, setupCode: code, label: label || null });
            if (r.network) {
              setOnline(false);
              return { message: "There is no internet on this computer. Setting it up needs the internet: ask the invigilator to check the connection, then try again." };
            }
            setOnline(true);
            if (!r.ok || !r.data) return { message: r.error?.message ?? "This computer could not be set up. Ask the invigilator.", fields: r.error?.fields };
            const d = r.data;
            const kept: HallComputerKept = { secret: d.computerSecret, label: d.computer.label, centre: d.centre, room: d.room, expiresAt: d.computer.expiresAt, expiresLabel: d.computer.expiresLabel };
            putComputer(hallKey, kept);
            computerSecret = d.computerSecret;
            setPc(kept);
            setSetupProblem(null);
            setRoomError(null);
            const rr = await hallFetch<HallRoom>("GET", `/rooms/${encodeURIComponent(hallKey)}`);
            if (rr.ok && rr.data) setRoom(rr.data);
            setProblem(null);
            setSetupDone(d.message);
            setPhase("signin");
            return null;
          }}
        />
      </Shell>
    );

  if (phase === "signin")
    return (
      <Shell header={header}>
        <SignIn room={room} roomError={roomError} online={online} resume={resume} problem={problem} onSignIn={signIn} hallKey={hallKey} pc={pc} setupDone={setupDone} />
      </Shell>
    );

  if (!a || !paper) return null;

  if (phase === "waiting" && !running)
    return (
      <Shell header={header}>
        <div className="mx-auto flex w-full max-w-xl flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
          <span className="flex size-16 items-center justify-center rounded-full bg-success-subtle text-success">
            <Icon name="task_alt" size={32} />
          </span>
          <h1 className="text-h2 text-ink">You are signed in, {a.candidate.fullName.split(" ")[0]}</h1>
          <p className="text-body-lg text-ink-2">
            Your paper ({questions.length} questions) is downloaded and saved on this computer. The questions open when the invigilator starts the exam. You have {a.exam.durationMinutes} minutes from the start.
          </p>
          <ul className="flex w-full flex-col gap-2 rounded-lg border border-line bg-surface p-4 text-left text-body text-ink-2">
            <li>Choose an answer with the mouse, or press A, B, C or D.</li>
            <li>Move with Next and Previous, or the arrow keys. Flag a question to come back to it.</li>
            <li>If the internet goes, keep going: every answer is saved on this computer and sent when it is back.</li>
            <li>If the computer goes off, come back to it (or the seat the invigilator gives you) and sign in again.</li>
          </ul>
          <p className="text-body-sm text-ink-3" role="status">
            Waiting for the invigilator to start…
          </p>
        </div>
      </Shell>
    );

  if (phase === "done") return <Shell header={header}><Done a={a} questions={questions} pending={pending} online={online} onNext={() => { aRef.current = null; setA(null); setPaper(null); setResume(null); setPhase("signin"); }} /></Shell>;

  // ---- exam
  const i = Math.min(a.current, questions.length - 1);
  const q = questions[i];
  const answers = a.answers;
  const done = questions.filter((x) => answeredOf(x, drafts[x.questionId] !== undefined ? { text: drafts[x.questionId] } : answers[x.questionId])).length;
  const paused = clock?.status === "PAUSED";
  const five = remaining !== null && remaining <= 300 && remaining > 0;

  return (
    <Shell header={header}>
      <ExamBody
        a={a}
        q={q}
        i={i}
        questions={questions}
        sections={paper.paper.sections}
        drafts={drafts}
        done={done}
        remaining={remaining}
        five={five}
        online={online}
        pending={pending}
        notice={notice}
        problem={problem}
        paused={paused ? (clock?.pausedReason ?? "The invigilator has paused the room.") : null}
        onNotice={() => setNotice(null)}
        onAnswer={answer}
        onType={typeText}
        onBlurText={flushText}
        onGo={go}
        onFlag={toggleFlag}
        onSubmit={() => {
          if (q.type === "THEORY") flushText(q.questionId);
          void finalise("SUBMITTED");
        }}
      />
    </Shell>
  );
}

function Shell({ header, children }: { header: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="flex h-dvh min-h-[600px] min-w-[1024px] flex-col overflow-hidden bg-canvas select-none">
      {header}
      {children}
    </div>
  );
}

function ConnectionPill({ online, pending }: { online: boolean; pending: number | null }) {
  if (pending === null)
    return (
      <span role="status" className={cn("flex h-9 items-center gap-1.5 rounded-full px-3 text-label-sm", online ? "bg-success-subtle text-success-ink" : "bg-inverse text-white")}>
        <Icon name={online ? "wifi" : "wifi_off"} size={20} />
        {online ? "Online" : "Offline"}
      </span>
    );
  return (
    <span
      role="status"
      aria-live="polite"
      className={cn("flex h-9 items-center gap-1.5 rounded-full px-3 text-label-sm", online ? (pending ? "bg-info-subtle text-info-ink" : "bg-success-subtle text-success-ink") : "bg-inverse text-white")}
    >
      <Icon name={online ? (pending ? "sync" : "wifi") : "wifi_off"} size={20} />
      {online ? (pending ? `Sending ${pending}…` : "All answers saved") : `Offline · ${pending} saved here`}
    </span>
  );
}

function FullScreenButton() {
  const [full, setFull] = useState(false);
  useEffect(() => {
    const h = () => setFull(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", h);
    return () => document.removeEventListener("fullscreenchange", h);
  }, []);
  const el = typeof document !== "undefined" ? (document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => void }) : null;
  return (
    <button
      type="button"
      onClick={() => {
        if (document.fullscreenElement) void document.exitFullscreen?.();
        else if (el?.requestFullscreen) void el.requestFullscreen().catch(() => undefined);
        else el?.webkitRequestFullscreen?.();
      }}
      className="flex size-10 cursor-pointer items-center justify-center rounded-md text-icon hover:bg-subtle"
      aria-label={full ? "Leave full screen" : "Full screen"}
      title={full ? "Leave full screen" : "Full screen"}
    >
      <Icon name="fullscreen" />
    </button>
  );
}

function SignIn({ room, roomError, online, resume, problem, onSignIn, hallKey, pc, setupDone }: { room: HallRoom | null; roomError: string | null; online: boolean; resume: HallAttempt | null; problem: string | null; onSignIn: (m: string, c: string) => Promise<string | null>; hallKey: string; pc: HallComputerKept | null; setupDone: string | null }) {
  const [matric, setMatric] = useState(resume?.candidate.matricNumber ?? "");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [seenResume, setSeenResume] = useState(resume);
  if (seenResume !== resume) {
    setSeenResume(resume);
    if (resume) setMatric(resume.candidate.matricNumber);
  }
  const submit = async () => {
    if (!matric.trim()) return setError("Type your matric number, as on your slip.");
    if (code.replace(/[^0-9A-Z]/gi, "").length !== 6) return setError("Type the 6-character slip code from your exam slip, for example K7Q-2MX.");
    setBusy(true);
    setError(null);
    const e = await onSignIn(matric, code);
    setBusy(false);
    if (e) setError(e);
  };
  return (
    <div className="flex flex-1 items-center justify-center overflow-y-auto p-6">
      <div className="grid w-full max-w-[1100px] grid-cols-[1fr_440px] gap-8">
        <section className="flex flex-col justify-center gap-4">
          <p className="text-overline text-ink-3 uppercase">Computer-based exam</p>
          {room?.sitting ? (
            <>
              <h1 className="text-display text-ink">{room.sitting.course}</h1>
              <p className="text-h4 text-ink-2">{room.sitting.label}</p>
              <p className="text-body-lg text-ink-2">
                {room.centre} · {room.room}
              </p>
              {room.message ? <p className="text-body text-ink-2">{room.message}</p> : null}
            </>
          ) : !room && resume ? (
            <>
              <h1 className="text-display text-ink">{resume.exam.course}</h1>
              <p className="text-h4 text-ink-2">{resume.exam.label}</p>
              <p className="text-body-lg text-ink-2">{`Seat ${resume.candidate.seat}`}</p>
            </>
          ) : roomError ? (
            <>
              <h1 className="text-h2 text-ink">This computer is not ready</h1>
              <p className="text-body-lg text-danger">{roomError}</p>
            </>
          ) : (
            <h1 className="text-h2 text-ink">{online ? (room?.message ?? "No exam is booked in this room now.") : "Exam hall"}</h1>
          )}
          <ul className="mt-2 flex flex-col gap-2 text-body text-ink-2">
            <li className="flex gap-2">
              <Icon name="badge" className="text-icon-2" /> Sign in at your own seat with your matric number and the slip code on your exam slip.
            </li>
            <li className="flex gap-2">
              <Icon name="cloud_off" className="text-icon-2" /> Your answers are saved on this computer as you go, even if the internet drops.
            </li>
            <li className="flex gap-2">
              <Icon name="timer" className="text-icon-2" /> The timer follows the exam server&apos;s clock. Your time ends with the room.
            </li>
          </ul>
        </section>
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
          className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-7 shadow-pop"
          aria-label="Sign in to your exam"
        >
          <h2 className="text-h3 text-ink">{resume ? `Welcome back, ${resume.candidate.fullName.split(" ")[0]}` : "Sign in to your exam"}</h2>
          {resume ? (
            <p className="rounded-md bg-info-subtle p-3 text-body text-ink">
              Your answers are saved on this computer{resume.nextSeq > 1 ? ` (${Object.keys(resume.answers).length} answered)` : ""}. Sign in again to carry on where you stopped.
            </p>
          ) : null}
          {setupDone && !resume ? (
            <p role="status" className="rounded-md bg-success-subtle p-3 text-body text-ink">
              {setupDone}
            </p>
          ) : null}
          {problem ? <p className="rounded-md bg-warning-subtle p-3 text-body text-ink">{problem}</p> : null}
          {!online ? <p className="rounded-md bg-inverse p-3 text-body text-white">No internet on this computer. {resume ? "You can still sign in to carry on: your answers are kept here." : "Ask the invigilator to check the connection."}</p> : null}
          <label className="flex flex-col gap-1">
            <span className="text-label text-ink">Matric number</span>
            <input
              value={matric}
              onChange={(e) => setMatric(e.target.value.toUpperCase())}
              autoComplete="off"
              autoFocus={!resume}
              spellCheck={false}
              placeholder="WU/ODL/24/0153"
              className="h-14 rounded-md border border-line-strong px-4 font-mono text-h4 text-ink outline-none focus:outline-2 focus:outline-focus"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-label text-ink">Slip code</span>
            <input
              value={code}
              onChange={(e) => setCode(showCode(e.target.value))}
              autoComplete="off"
              autoFocus={!!resume}
              spellCheck={false}
              placeholder="K7Q-2MX"
              aria-describedby="code-hint"
              className="h-14 rounded-md border border-line-strong px-4 font-mono text-h4 tracking-widest text-ink uppercase outline-none focus:outline-2 focus:outline-focus"
            />
            <span id="code-hint" className="text-body-sm text-ink-2">
              On your exam slip, beside this exam. No 0, O, 1, I or L in slip codes.
            </span>
          </label>
          {error ? (
            <p role="alert" className="rounded-md bg-danger-subtle p-3 text-body text-ink">
              {error}
            </p>
          ) : null}
          <button type="submit" disabled={busy || (!room?.sitting && online && !resume)} className="flex h-14 cursor-pointer items-center justify-center gap-2 rounded-md bg-brand text-label-lg text-white hover:brightness-110 disabled:cursor-not-allowed disabled:bg-muted disabled:text-ink-3">
            {busy ? <Icon name="progress_activity" className="spin" /> : null}
            {resume ? "Sign in and carry on" : "Sign in"}
          </button>
          <p className="text-body-sm text-ink-3">
            Problem signing in? Put your hand up for the invigilator. {pc ? `Computer ${pc.label ?? "set up"} · set up until ${pc.expiresLabel}. ` : ""}Room code {hallKey}.
          </p>
        </form>
      </div>
    </div>
  );
}

function ExamBody(p: {
  a: HallAttempt;
  q: PaperQuestion;
  i: number;
  questions: PaperQuestion[];
  sections: HallPaper["paper"]["sections"];
  drafts: Record<string, string>;
  done: number;
  remaining: number | null;
  five: boolean;
  online: boolean;
  pending: number;
  notice: { tone: "info" | "success" | "warning"; text: string } | null;
  problem: string | null;
  paused: string | null;
  onNotice: () => void;
  onAnswer: (qid: string, v: unknown) => void;
  onType: (qid: string, v: string) => void;
  onBlurText: (qid: string) => void;
  onGo: (i: number) => void;
  onFlag: (qid: string) => void;
  onSubmit: () => void;
}) {
  const { a, q, i, questions } = p;
  const [confirm, setConfirm] = useState(false);
  const flagged = a.flags.indexOf(q.questionId) >= 0;
  const value = a.answers[q.questionId] as { optionIds?: string[]; text?: string } | undefined;
  const picked = value?.optionIds ?? [];
  const section = p.sections.find((s) => s.key === q.section);
  const firstOfSection = i === 0 || questions[i - 1].section !== q.section;
  const choose = q.choose ?? 1;
  const multi = q.type === "MULTIPLE";
  const pick = (id: string) => {
    if (multi) {
      const next = picked.indexOf(id) >= 0 ? picked.filter((x) => x !== id) : picked.concat(id);
      p.onAnswer(q.questionId, next.length ? { optionIds: next } : null);
    } else p.onAnswer(q.questionId, picked[0] === id ? null : { optionIds: [id] });
  };
  const onKey = (e: ReactKeyboardEvent) => {
    // An option chosen with the mouse leaves the focus on its (hidden) radio or checkbox: the shortcuts still work there, and
    // preventDefault stops the browser's own arrow keys from moving the choice to the next option instead of the next question.
    const el = e.target as HTMLInputElement;
    const typing = el.tagName === "TEXTAREA" || (el.tagName === "INPUT" && el.type !== "radio" && el.type !== "checkbox");
    if (typing || confirm || p.paused) return;
    const k = e.key.toUpperCase();
    if (k === "ARROWRIGHT" || k === "N") p.onGo(i + 1);
    else if (k === "ARROWLEFT" || k === "P") p.onGo(i - 1);
    else if (k === "F") p.onFlag(q.questionId);
    else if (q.type !== "THEORY" && k.length === 1 && k >= "A" && k <= "F") {
      const o = (q.options ?? []).find((x) => x.label === k);
      if (o) pick(o.id);
    } else return;
    e.preventDefault();
  };
  const draft = p.drafts[q.questionId];
  const text = draft !== undefined ? draft : (value?.text ?? "");
  const words = text.trim() ? text.trim().split(/\s+/).length : 0;
  const unanswered = questions.filter((x) => !answeredOf(x, p.drafts[x.questionId] !== undefined ? { text: p.drafts[x.questionId] } : a.answers[x.questionId]));
  const sectionB = questions.filter((x) => x.section === "B");
  const theoryNeeded = p.sections.find((s) => s.key === "B")?.answerCount ?? sectionB.length;
  const unansweredA = unanswered.filter((x) => x.section !== "B");
  const theoryDone = sectionB.length - unanswered.filter((x) => x.section === "B").length;

  return (
    <div className="flex min-h-0 flex-1 flex-col" onKeyDown={onKey} tabIndex={-1}>
      {/* status strip: time, warnings, connection */}
      <div className={cn("flex shrink-0 items-center gap-4 border-b border-line px-4 py-2", p.five ? "bg-warning-subtle" : "bg-surface")}>
        <span className="flex items-center gap-2" role="timer" aria-live="off">
          <Icon name="timer" className={p.five ? "text-warning" : "text-icon-2"} />
          <span className={cn("font-mono text-h3", p.five ? "text-warning-ink" : "text-ink")} aria-label="Time left">
            {p.remaining === null ? "—" : clockText(p.remaining)}
          </span>
          <span className="text-body-sm text-ink-2">left{a.clock?.endsAtLabel ? ` · ends ${a.clock.endsAtLabel}` : ""}{a.clock?.extraMinutes ? ` · includes ${a.clock.extraMinutes} min extra time` : ""}</span>
        </span>
        {p.five ? (
          <span role="alert" className="text-label text-warning-ink">
            Five minutes left. Check your answers: the exam submits by itself when the time is up.
          </span>
        ) : null}
        <span className="flex-1" />
        <span className="text-body text-ink-2">
          {p.done} of {questions.length} answered
        </span>
      </div>
      {!p.online ? (
        <div role="alert" className="flex shrink-0 items-center gap-3 bg-inverse px-4 py-2 text-body text-white">
          <Icon name="wifi_off" className="text-white" />
          <span>
            <strong>No internet.</strong> Keep going: your answers are saved on this computer ({p.pending} waiting) and are sent as soon as the connection is back. Do not close this page.
          </span>
        </div>
      ) : null}
      {p.notice ? (
        <div role="status" className={cn("flex shrink-0 items-center gap-3 px-4 py-2 text-body", p.notice.tone === "success" ? "bg-success-subtle" : p.notice.tone === "warning" ? "bg-warning-subtle" : "bg-info-subtle")}>
          <Icon name={p.notice.tone === "success" ? "check_circle" : p.notice.tone === "warning" ? "warning" : "info"} />
          <span className="flex-1 text-ink">{p.notice.text}</span>
          <button type="button" onClick={p.onNotice} className="cursor-pointer text-label text-brand">
            OK
          </button>
        </div>
      ) : null}
      {a.movedNote ? <div className="shrink-0 bg-info-subtle px-4 py-2 text-body text-ink">{a.movedNote}</div> : null}
      {p.problem ? <div className="shrink-0 bg-warning-subtle px-4 py-2 text-body text-ink">{p.problem}</div> : null}

      <div className="relative grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_300px]">
        <main className="flex min-h-0 flex-col">
          <div className="min-h-0 flex-1 overflow-y-auto px-8 py-6">
            {firstOfSection && section ? <p className="mb-3 text-overline text-ink-3 uppercase">{section.title}</p> : null}
            <div className="flex items-start gap-3">
              <h1 className="text-h3 text-ink">Question {q.number}</h1>
              <span className="mt-1 text-body-sm text-ink-2">
                {q.marks} mark{q.marks === 1 ? "" : "s"}
                {multi ? ` · choose ${choose}` : ""}
              </span>
              <span className="flex-1" />
              {flagged ? (
                <span className="flex items-center gap-1 text-label-sm text-warning-ink">
                  <Icon name="flag" size={16} /> Flagged for review
                </span>
              ) : null}
            </div>
            <p className="mt-3 max-w-[880px] text-body-lg whitespace-pre-wrap text-ink select-text">{q.text}</p>
            {q.type === "THEORY" ? (
              <div className="mt-5 flex max-w-[880px] flex-col gap-2">
                <label htmlFor={`ans-${q.questionId}`} className="text-label text-ink">
                  Your answer
                </label>
                <textarea
                  id={`ans-${q.questionId}`}
                  value={text}
                  maxLength={20_000}
                  onChange={(e) => p.onType(q.questionId, e.target.value)}
                  onBlur={() => p.onBlurText(q.questionId)}
                  disabled={!!p.paused}
                  spellCheck={false}
                  className="h-[280px] resize-none rounded-md border border-line-strong bg-surface p-4 text-body-lg text-ink outline-none select-text focus:outline-2 focus:outline-focus"
                />
                <span className="text-body-sm text-ink-2">
                  {words} word{words === 1 ? "" : "s"} · saved as you type{text.length > 18_000 ? ` · ${20_000 - text.length} characters left` : ""}
                </span>
              </div>
            ) : (
              <fieldset className="mt-5 flex max-w-[880px] flex-col gap-2.5">
                <legend className="sr-only">Options for question {q.number}</legend>
                {(q.options ?? []).map((o) => {
                  const on = picked.indexOf(o.id) >= 0;
                  return (
                    <label key={o.id} className={cn("flex min-h-14 cursor-pointer items-center gap-4 rounded-lg border px-4 py-3 text-body-lg", on ? "border-2 border-brand bg-brand-subtle" : "border-line bg-surface hover:bg-subtle")}>
                      <input type={multi ? "checkbox" : "radio"} name={`q-${q.questionId}`} checked={on} onChange={() => pick(o.id)} disabled={!!p.paused} className="sr-only" />
                      <span aria-hidden="true" className={cn("flex size-9 shrink-0 items-center justify-center rounded-full border font-mono text-label", on ? "border-brand bg-brand text-white" : "border-line-strong text-ink-2")}>
                        {o.label}
                      </span>
                      <span className="text-ink">{o.text}</span>
                    </label>
                  );
                })}
              </fieldset>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-3 border-t border-line bg-surface px-8 py-3">
            <button type="button" onClick={() => p.onGo(i - 1)} disabled={i === 0} className="flex h-12 cursor-pointer items-center gap-2 rounded-md border-[1.5px] border-brand px-5 text-label text-brand disabled:cursor-not-allowed disabled:border-line disabled:text-ink-3">
              <Icon name="chevron_left" /> Previous
            </button>
            <button type="button" onClick={() => p.onFlag(q.questionId)} aria-pressed={flagged} className={cn("flex h-12 cursor-pointer items-center gap-2 rounded-md px-4 text-label", flagged ? "bg-warning-subtle text-warning-ink" : "text-ink-2 hover:bg-subtle")}>
              <Icon name="flag" /> {flagged ? "Unflag" : "Flag for review"}
            </button>
            {q.type !== "THEORY" && picked.length ? (
              <button type="button" onClick={() => p.onAnswer(q.questionId, null)} className="flex h-12 cursor-pointer items-center px-3 text-label text-ink-2 hover:underline">
                Clear answer
              </button>
            ) : null}
            <span className="flex-1" />
            <span className="hidden items-center gap-1 text-body-sm text-ink-3 xl:flex">
              <Icon name="keyboard" size={16} /> A–D choose · ← → move · F flag
            </span>
            {i < questions.length - 1 ? (
              <button type="button" onClick={() => p.onGo(i + 1)} className="flex h-12 cursor-pointer items-center gap-2 rounded-md bg-brand px-6 text-label text-white hover:brightness-110">
                Next <Icon name="chevron_right" />
              </button>
            ) : (
              <button type="button" onClick={() => setConfirm(true)} className="flex h-12 cursor-pointer items-center gap-2 rounded-md bg-brand px-6 text-label text-white hover:brightness-110">
                Review and submit
              </button>
            )}
          </div>
        </main>

        <aside className="flex min-h-0 flex-col gap-3 border-l border-line bg-surface p-4" aria-label="Questions">
          <div className="flex items-center gap-2">
            <h2 className="flex-1 text-h4 text-ink">Questions</h2>
            <span className="text-body-sm text-ink-2">
              {p.done}/{questions.length}
            </span>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">
            {p.sections.map((s) => (
              <div key={s.key} className="mb-3">
                <p className="mb-2 text-label-sm text-ink-2">{s.key === "B" ? `Section B · answer ${theoryNeeded}` : "Section A"}</p>
                <div className="grid grid-cols-6 gap-1.5">
                  {questions.map((x, j) =>
                    x.section !== s.key ? null : (
                      <NavCell key={x.questionId} n={x.number} current={j === i} answered={answeredOf(x, p.drafts[x.questionId] !== undefined ? { text: p.drafts[x.questionId] } : a.answers[x.questionId])} flagged={a.flags.indexOf(x.questionId) >= 0} onClick={() => p.onGo(j)} />
                    ),
                  )}
                </div>
              </div>
            ))}
          </div>
          <ul className="flex flex-col gap-1 text-body-sm text-ink-2">
            <li className="flex items-center gap-2">
              <span className="size-4 rounded bg-brand" /> Answered
            </li>
            <li className="flex items-center gap-2">
              <span className="size-4 rounded border border-line-strong" /> Not answered
            </li>
            <li className="flex items-center gap-2">
              <Icon name="flag" size={16} className="text-warning" /> Flagged
            </li>
          </ul>
          <button type="button" onClick={() => setConfirm(true)} className="flex h-12 cursor-pointer items-center justify-center rounded-md border-[1.5px] border-brand text-label text-brand hover:bg-brand-subtle">
            Submit exam
          </button>
        </aside>

        {p.paused ? (
          <div className="absolute inset-0 flex items-center justify-center bg-inverse/70" role="alertdialog" aria-label="Paused">
            <div className="flex max-w-md flex-col items-center gap-3 rounded-xl bg-surface p-8 text-center shadow-pop">
              <Icon name="pause_circle" size={32} className="text-warning" />
              <h2 className="text-h3 text-ink">The exam is paused</h2>
              <p className="text-body text-ink-2">{p.paused}. Your time has stopped and your answers are saved. Stay at your seat; the questions come back when the invigilator resumes.</p>
            </div>
          </div>
        ) : null}
      </div>

      {confirm ? (
        <div className="fixed inset-0 z-10 flex items-center justify-center bg-inverse/60" role="alertdialog" aria-modal="true" aria-labelledby="submit-title">
          <div className="flex w-[520px] max-w-[calc(100%-32px)] flex-col gap-4 rounded-xl bg-surface p-7 shadow-pop">
            <h2 id="submit-title" className="text-h3 text-ink">
              Submit your exam?
            </h2>
            <p className="text-body-lg text-ink">
              You answered {p.done} of {questions.length} questions.
            </p>
            {unansweredA.length ? <p className="text-body text-ink-2">Not answered in Section A: {unansweredA.slice(0, 12).map((x) => `Q${x.number}`).join(", ")}{unansweredA.length > 12 ? ` and ${unansweredA.length - 12} more` : ""}.</p> : null}
            {sectionB.length ? <p className="text-body text-ink-2">Section B: {theoryDone} of {theoryNeeded} theory answers written{theoryDone > theoryNeeded ? " (your best answers count)" : ""}.</p> : null}
            {a.flags.length ? <p className="text-body text-warning-ink">{a.flags.length} question{a.flags.length === 1 ? " is" : "s are"} flagged for review.</p> : null}
            <p className="text-body text-ink-2">After you submit you cannot change any answer.{!p.online ? " There is no internet now: your answers stay on this computer and are sent when it is back." : ""}</p>
            <div className="flex justify-end gap-3">
              <button type="button" autoFocus onClick={() => setConfirm(false)} className="flex h-12 cursor-pointer items-center rounded-md px-5 text-label text-brand hover:bg-brand-subtle">
                Go back to my answers
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirm(false);
                  p.onSubmit();
                }}
                className="flex h-12 cursor-pointer items-center rounded-md bg-brand px-6 text-label text-white hover:brightness-110"
              >
                Submit exam
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function NavCell({ n, current, answered, flagged, onClick }: { n: number; current: boolean; answered: boolean; flagged: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={current ? "step" : undefined}
      aria-label={`Question ${n}${answered ? ", answered" : ", not answered"}${flagged ? ", flagged" : ""}`}
      className={cn(
        "relative flex h-10 cursor-pointer items-center justify-center rounded-md font-mono text-label-sm",
        answered ? "bg-brand text-white" : "border border-line-strong bg-surface text-ink",
        current && "outline-3 outline-offset-1 outline-focus",
      )}
    >
      {n}
      {flagged ? <Icon name="flag" size={16} className="absolute -top-1.5 -right-1.5 rounded-full bg-surface text-warning" /> : null}
    </button>
  );
}

/** "k7q2mx" → "K7Q 2MX": the setup code as the console shows it (a space, where a slip code has a dash). */
const showSetup = (v: string) => {
  const c = v.toUpperCase().replace(/[^0-9A-Z]/g, "").slice(0, 6);
  return c.length > 3 ? `${c.slice(0, 3)} ${c.slice(3)}` : c;
};

/** A computer that is not set up for this room: the invigilator's setup code (and the seat) sets it up. Needs the internet. */
function SetUpComputer({ names, roomError, online, problem, seat, onSetUp }: { names: { centre?: string; room?: string } | null; roomError: string | null; online: boolean; problem: string | null; seat: string | null; onSetUp: (code: string, label: string) => Promise<{ message: string; fields?: Record<string, string> } | null> }) {
  // a QR code on the console carries the code in the link (&setup=…); typed by hand otherwise
  const [code, setCode] = useState(() => (typeof window === "undefined" ? "" : showSetup(new URLSearchParams(window.location.search).get("setup") ?? "")));
  const [label, setLabel] = useState(seat ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ message: string; fields?: Record<string, string> } | null>(null);
  const submit = async () => {
    if (code.replace(/[^0-9A-Z]/gi, "").length !== 6) return setError({ message: "Type the 6-character setup code on the invigilator's screen, for example K7Q 2MX." });
    setBusy(true);
    setError(null);
    const e = await onSetUp(code, label.trim());
    setBusy(false);
    if (e) setError(e);
  };
  const where = names?.room ? `${names.centre ? `${names.centre} · ` : ""}${names.room}` : null;
  return (
    <div className="flex flex-1 items-center justify-center overflow-y-auto p-6">
      <div className="grid w-full max-w-[1100px] grid-cols-[1fr_440px] gap-8">
        <section className="flex flex-col justify-center gap-4">
          <span className="flex size-16 items-center justify-center rounded-full bg-warning-subtle text-warning-ink">
            <Icon name="computer" size={32} />
          </span>
          <h1 className="text-display text-ink">This computer is not set up for this room</h1>
          <p className="text-body-lg text-ink-2">{roomError ?? "Ask the invigilator to set it up. Candidates can only sign in on the room's set-up computers."}</p>
          {where ? <p className="text-h4 text-ink">{where}</p> : null}
          <ul className="mt-2 flex flex-col gap-2 text-body text-ink-2">
            <li className="flex gap-2">
              <Icon name="key" className="text-icon-2" /> The invigilator opens &quot;Set up a computer&quot; on the exam-day console and reads out the setup code.
            </li>
            <li className="flex gap-2">
              <Icon name="wifi" className="text-icon-2" /> Setting up needs the internet. After that this computer works for every exam in this room, even when the internet drops.
            </li>
            <li className="flex gap-2">
              <Icon name="event" className="text-icon-2" /> It stays set up for 30 days. Candidates never type the setup code.
            </li>
          </ul>
        </section>
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
          className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-7 shadow-pop"
          aria-label="Set up this computer"
        >
          <h2 className="text-h3 text-ink">Set up this computer</h2>
          {problem ? (
            <p role="alert" className="rounded-md bg-warning-subtle p-3 text-body text-ink">
              {problem}
            </p>
          ) : null}
          {!online ? <p className="rounded-md bg-inverse p-3 text-body text-white">No internet on this computer. Setting it up needs the internet: ask the invigilator to check the connection.</p> : null}
          <label className="flex flex-col gap-1">
            <span className="text-label text-ink">Setup code</span>
            <input
              value={code}
              onChange={(e) => setCode(showSetup(e.target.value))}
              autoComplete="off"
              autoFocus
              spellCheck={false}
              placeholder="K7Q 2MX"
              aria-describedby="setup-hint"
              aria-invalid={!!error?.fields?.setupCode || undefined}
              className="h-16 rounded-md border border-line-strong px-4 text-center font-mono text-h2 tracking-[0.3em] text-ink uppercase outline-none focus:outline-2 focus:outline-focus"
            />
            <span id="setup-hint" className="text-body-sm text-ink-2">
              On the invigilator&apos;s screen. It works for 10 minutes. No 0, O, 1, I or L.
            </span>
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-label text-ink">Seat on this computer (optional)</span>
            <input
              value={label}
              onChange={(e) => setLabel(e.target.value.toUpperCase())}
              autoComplete="off"
              spellCheck={false}
              placeholder="A-14"
              aria-invalid={!!error?.fields?.label || undefined}
              className="h-14 rounded-md border border-line-strong px-4 font-mono text-h4 text-ink outline-none focus:outline-2 focus:outline-focus"
            />
            {error?.fields?.label ? <span className="text-body-sm text-danger">{error.fields.label}</span> : <span className="text-body-sm text-ink-2">The seat label on the desk, so the console shows which computer is which.</span>}
          </label>
          {error ? (
            <p role="alert" className="rounded-md bg-danger-subtle p-3 text-body text-ink">
              {error.message}
            </p>
          ) : null}
          <button type="submit" disabled={busy} className="flex h-14 cursor-pointer items-center justify-center gap-2 rounded-md bg-brand text-label-lg text-white hover:brightness-110 disabled:cursor-not-allowed disabled:bg-muted disabled:text-ink-3">
            {busy ? <Icon name="progress_activity" className="spin" /> : null}
            Set up this computer
          </button>
        </form>
      </div>
    </div>
  );
}

function Done({ a, questions, pending, online, onNext }: { a: HallAttempt; questions: PaperQuestion[]; pending: number; online: boolean; onNext: () => void }) {
  const answered = questions.filter((q) => answeredOf(q, a.answers[q.questionId])).length;
  const sent = a.submitted;
  return (
    <div className="flex flex-1 items-center justify-center p-6">
      <div className="flex w-full max-w-[620px] flex-col items-center gap-4 rounded-xl border border-line bg-surface p-8 text-center">
        <span className={cn("flex size-16 items-center justify-center rounded-full", sent ? "bg-success-subtle text-success" : "bg-warning-subtle text-warning")}>
          <Icon name={sent ? "task_alt" : "cloud_upload"} size={32} />
        </span>
        <h1 className="text-h2 text-ink">{sent ? "Exam submitted" : a.finalReason === "TIME_UP" ? "Time is up" : "Submitted on this computer"}</h1>
        {sent ? (
          <p className="text-body-lg text-ink-2">
            {a.exam.course} · submitted {a.submittedLabel ? `at ${a.submittedLabel}` : "just now"} · {answered} of {questions.length} answered. Every answer is on the server and a copy of this receipt is emailed to you.
          </p>
        ) : (
          <p className="text-body-lg text-ink-2">
            {a.finalReason === "TIME_UP" ? "Your exam was submitted by itself. " : ""}
            {online ? "Sending your last answers to the server…" : `There is no internet, so your last ${pending} change${pending === 1 ? " is" : "s are"} kept safely on this computer and sent by itself when the connection is back.`} Do not close this page or switch off the computer. Tell the invigilator.
          </p>
        )}
        <div className="flex flex-col items-center gap-1 rounded-lg bg-subtle px-6 py-4">
          <span className="text-label-sm text-ink-2">Your receipt code</span>
          <span className="font-mono text-h2 tracking-wider text-ink">{a.receiptCode}</span>
          <span className="text-body-sm text-ink-2">Write it down. It proves you submitted.</span>
        </div>
        {sent ? (
          <button type="button" onClick={onNext} className="flex h-12 cursor-pointer items-center rounded-md border-[1.5px] border-brand px-5 text-label text-brand hover:bg-brand-subtle">
            Finish · leave the computer for the next candidate
          </button>
        ) : (
          <p role="status" className="flex items-center gap-2 text-body text-ink-2">
            <Icon name={online ? "sync" : "wifi_off"} /> {pending ? `${pending} change${pending === 1 ? "" : "s"} waiting to be sent` : "Waiting for the server to confirm"}
          </p>
        )}
      </div>
    </div>
  );
}
